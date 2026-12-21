/**
 * Reward Codes lifecycle (ported from the Kyan domain model, Story 6).
 *
 * State machine:
 *   Active -> Redeemed | Expired | Cancelled   (Redeemed / Expired / Cancelled are terminal)
 *
 * Rules enforced here:
 * - Issuing a code deducts the FULL reward cost from CustomerProfile.pointsBalance (no partial cash split).
 * - Customers can never cancel an issued code themselves, and no automatic refund happens on cancel.
 * - On expiry the business policy decides: KeepDeducted (default) or RefundToCustomer.
 * - Every state change writes an immutable row to kyan_audit_logs.
 */
const express = require("express");
const crypto = require("crypto");
const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const { pool } = require("../config/db");
const { Reward, CustomerProfile, Transaction } = require("../models");
const { protect, allowRoles } = require("../middleware/auth.middleware");
const { resolveTenant } = require("../middleware/tenant.middleware");

const router = express.Router();
router.use(protect, resolveTenant);

const STAFF_ROLES = ["establishment_admin", "marketing_manager", "employee", "super_admin"];
const ADMIN_ROLES = ["establishment_admin", "super_admin"];
const EXPIRED_POLICIES = ["KeepDeducted", "RefundToCustomer"];

const ALLOWED_TRANSITIONS = {
  Pending: ["Active", "Cancelled"],
  Active: ["Redeemed", "Expired", "Cancelled"],
  Redeemed: [],
  Expired: [],
  Cancelled: [],
};

function canTransition(from, to) {
  return (ALLOWED_TRANSITIONS[from] || []).includes(to);
}

function requireTenant(req) {
  if (!req.tenantId) throw new ApiError(400, "حدد المنشأة (establishmentId)");
  return String(req.tenantId);
}

async function writeAudit(businessId, actorId, action, metadata = {}) {
  const id = `aud_${crypto.randomBytes(6).toString("hex")}`;
  await pool.query(
    `INSERT INTO kyan_audit_logs (id, business_id, actor_id, action, metadata) VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [id, businessId, String(actorId || "system"), action, JSON.stringify(metadata)],
  );
}

async function getPolicy(businessId) {
  const { rows } = await pool.query(`SELECT * FROM kyan_reward_policies WHERE business_id = $1`, [businessId]);
  return {
    expiredPolicy: rows[0]?.expired_policy || "KeepDeducted",
    defaultTtlMinutes: rows[0]?.default_ttl_minutes || 1440,
  };
}

function toDto(r) {
  return {
    id: r.id,
    rewardId: r.reward_id,
    customerId: r.customer_id,
    code: r.code,
    kind: r.kind,
    pointsDeducted: r.points_deducted,
    status: r.status,
    issuedAt: r.issued_at,
    expiresAt: r.expires_at,
    redeemedAt: r.redeemed_at,
    redeemedByStaffId: r.redeemed_by_staff_id,
    redeemedBranchId: r.redeemed_branch_id,
    refunded: r.refunded,
  };
}

function newCode() {
  return `KYAN-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

// Applies the expiry transition + refund policy to one Active, elapsed code row.
async function expireRow(row, actorId) {
  const upd = await pool.query(
    `UPDATE kyan_reward_codes SET status = 'Expired'
     WHERE id = $1 AND status = 'Active' AND expires_at <= NOW() RETURNING *`,
    [row.id],
  );
  if (!upd.rows[0]) return null;
  const { expiredPolicy } = await getPolicy(row.business_id);
  let refunded = false;
  if (expiredPolicy === "RefundToCustomer") {
    await CustomerProfile.findOneAndUpdate(
      { customerId: row.customer_id, establishmentId: row.business_id },
      { $inc: { pointsBalance: row.points_deducted } },
    );
    await pool.query(`UPDATE kyan_reward_codes SET refunded = TRUE WHERE id = $1`, [row.id]);
    refunded = true;
  }
  await writeAudit(row.business_id, actorId, "reward.expired", { codeId: row.id, refunded });
  return { ...toDto({ ...upd.rows[0], refunded }), refunded };
}

// GET /api/reward-codes?status=Active&customerId=...
router.get(
  "/",
  allowRoles(...STAFF_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const params = [businessId];
    let where = "business_id = $1";
    if (req.query.status) {
      params.push(String(req.query.status));
      where += ` AND status = $${params.length}`;
    }
    if (req.query.customerId) {
      params.push(String(req.query.customerId));
      where += ` AND customer_id = $${params.length}`;
    }
    const { rows } = await pool.query(
      `SELECT * FROM kyan_reward_codes WHERE ${where} ORDER BY issued_at DESC LIMIT 200`,
      params,
    );
    return ApiResponse(res, 200, rows.map(toDto));
  }),
);

// GET /api/reward-codes/policy
router.get(
  "/policy",
  allowRoles(...STAFF_ROLES),
  asyncHandler(async (req, res) => {
    return ApiResponse(res, 200, await getPolicy(requireTenant(req)));
  }),
);

// PUT /api/reward-codes/policy  { expiredPolicy, defaultTtlMinutes }
router.put(
  "/policy",
  allowRoles(...ADMIN_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const current = await getPolicy(businessId);
    const expiredPolicy = req.body?.expiredPolicy ?? current.expiredPolicy;
    const ttl = Number(req.body?.defaultTtlMinutes ?? current.defaultTtlMinutes);
    if (!EXPIRED_POLICIES.includes(expiredPolicy)) throw new ApiError(400, "سياسة غير صالحة");
    if (!Number.isInteger(ttl) || ttl < 1 || ttl > 525600) throw new ApiError(400, "مدة الصلاحية غير صالحة");
    await pool.query(
      `INSERT INTO kyan_reward_policies (business_id, expired_policy, default_ttl_minutes, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (business_id) DO UPDATE
       SET expired_policy = EXCLUDED.expired_policy, default_ttl_minutes = EXCLUDED.default_ttl_minutes, updated_at = NOW()`,
      [businessId, expiredPolicy, ttl],
    );
    await writeAudit(businessId, req.user?._id, "reward.policy.updated", { expiredPolicy, ttl });
    return ApiResponse(res, 200, { expiredPolicy, defaultTtlMinutes: ttl }, "تم حفظ السياسة");
  }),
);

// POST /api/reward-codes/issue  { customerId, rewardId, cashSupplementAmount?, ttlMinutes? }
router.post(
  "/issue",
  allowRoles(...STAFF_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const { customerId, rewardId } = req.body || {};
    if (!customerId || !rewardId) throw new ApiError(400, "customerId و rewardId مطلوبين");
    if (Number(req.body.cashSupplementAmount) > 0) {
      throw new ApiError(400, "الدفع الجزئي (نقاط + نقد) غير مسموح - الجائزة تُخصم نقاطها كاملة");
    }

    const reward = await Reward.findOne({ _id: rewardId, establishmentId: businessId });
    if (!reward) throw new ApiError(404, "الجائزة غير موجودة");
    if (reward.isActive === false) throw new ApiError(400, "الجائزة غير مفعّلة");

    // Atomic-style conditional deduction: only succeeds if the balance still covers the full cost.
    const profile = await CustomerProfile.findOneAndUpdate(
      { customerId, establishmentId: businessId, pointsBalance: { $gte: reward.pointsCost } },
      { $inc: { pointsBalance: -reward.pointsCost } },
      { new: true },
    );
    if (!profile) throw new ApiError(400, "رصيد النقاط غير كافي أو العميل غير موجود");

    const policy = await getPolicy(businessId);
    const ttl = Math.min(Math.max(Number(req.body.ttlMinutes) || policy.defaultTtlMinutes, 1), 525600);
    const id = `rwc_${crypto.randomBytes(8).toString("hex")}`;
    let inserted;
    try {
      const out = await pool.query(
        `INSERT INTO kyan_reward_codes
           (id, business_id, reward_id, customer_id, code, kind, points_deducted, status, issued_at, expires_at)
         VALUES ($1,$2,$3,$4,$5,'DigitalCoupon',$6,'Active',NOW(), NOW() + ($7 || ' minutes')::interval)
         RETURNING *`,
        [id, businessId, String(reward._id), String(customerId), newCode(), reward.pointsCost, String(ttl)],
      );
      inserted = out.rows[0];
    } catch (err) {
      // Give the points back if the code row could not be written.
      await CustomerProfile.findOneAndUpdate(
        { customerId, establishmentId: businessId },
        { $inc: { pointsBalance: reward.pointsCost } },
      );
      throw err;
    }

    await Transaction.create({
      customerId,
      establishmentId: businessId,
      type: "redeem",
      rewardId: reward._id,
      pointsSpent: reward.pointsCost,
      recordedBy: req.user?._id || null,
      notes: `Reward code ${inserted.code}`,
    });
    await writeAudit(businessId, req.user?._id, "reward.issued", {
      codeId: inserted.id,
      rewardId: String(reward._id),
      customerId: String(customerId),
      points: reward.pointsCost,
    });

    return ApiResponse(res, 201, { rewardCode: toDto(inserted), pointsBalance: profile.pointsBalance }, "تم إصدار كود الجائزة");
  }),
);

// POST /api/reward-codes/redeem  { code, branchId? }
router.post(
  "/redeem",
  allowRoles(...STAFF_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!code) throw new ApiError(400, "الكود مطلوب");

    const { rows } = await pool.query(`SELECT * FROM kyan_reward_codes WHERE business_id = $1 AND code = $2`, [
      businessId,
      code,
    ]);
    const existing = rows[0];
    if (!existing) throw new ApiError(404, "الكود غير موجود");
    if (new Date(existing.expires_at).getTime() <= Date.now()) throw new ApiError(400, "انتهت صلاحية الكود");
    if (!canTransition(existing.status, "Redeemed")) throw new ApiError(409, `لا يمكن استبدال كود بحالة ${existing.status}`);

    const upd = await pool.query(
      `UPDATE kyan_reward_codes
       SET status = 'Redeemed', redeemed_at = NOW(), redeemed_by_staff_id = $2, redeemed_branch_id = $3
       WHERE id = $1 AND status = 'Active' AND expires_at > NOW() RETURNING *`,
      [existing.id, String(req.user?._id || ""), req.body?.branchId ? String(req.body.branchId) : null],
    );
    if (!upd.rows[0]) throw new ApiError(409, "الكود تغيّرت حالته، حدّث الصفحة");
    await writeAudit(businessId, req.user?._id, "reward.redeemed", { codeId: existing.id });
    return ApiResponse(res, 200, toDto(upd.rows[0]), "تم استبدال الكود");
  }),
);

// POST /api/reward-codes/:id/cancel  (admin only, never automatic refund)
router.post(
  "/:id/cancel",
  allowRoles(...ADMIN_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const { rows } = await pool.query(`SELECT * FROM kyan_reward_codes WHERE business_id = $1 AND id = $2`, [
      businessId,
      req.params.id,
    ]);
    const existing = rows[0];
    if (!existing) throw new ApiError(404, "الكود غير موجود");
    if (!canTransition(existing.status, "Cancelled")) throw new ApiError(409, `لا يمكن إلغاء كود بحالة ${existing.status}`);
    const upd = await pool.query(
      `UPDATE kyan_reward_codes SET status = 'Cancelled' WHERE id = $1 AND status = 'Active' RETURNING *`,
      [existing.id],
    );
    if (!upd.rows[0]) throw new ApiError(409, "الكود تغيّرت حالته، حدّث الصفحة");
    await writeAudit(businessId, req.user?._id, "reward.cancelled", { codeId: existing.id, reason: req.body?.reason || "" });
    return ApiResponse(res, 200, toDto(upd.rows[0]), "تم إلغاء الكود (بدون استرجاع تلقائي للنقاط)");
  }),
);

// POST /api/reward-codes/expire-due  -> expires every elapsed Active code of this business
router.post(
  "/expire-due",
  allowRoles(...ADMIN_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const { rows } = await pool.query(
      `SELECT * FROM kyan_reward_codes WHERE business_id = $1 AND status = 'Active' AND expires_at <= NOW()`,
      [businessId],
    );
    const expired = [];
    for (const row of rows) {
      const out = await expireRow(row, req.user?._id);
      if (out) expired.push(out);
    }
    return ApiResponse(res, 200, { count: expired.length, expired }, "تمت معالجة الأكواد المنتهية");
  }),
);

module.exports = router;
