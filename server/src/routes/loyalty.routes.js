/**
 * Loyalty tiers and authorized manual point adjustments (ported from the Kyan domain model, Story 5).
 *
 * - Tiers are configured per business; a customer's tier is the highest tier whose thresholds are all met.
 * - Manual adjustments / return deductions require an authorized approver (business admin or super admin),
 *   a non-empty reason, a non-zero integer delta, and ALWAYS write an immutable audit log row.
 * - A deduction can never take the balance below zero.
 */
const express = require("express");
const crypto = require("crypto");
const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const { pool } = require("../config/db");
const { CustomerProfile } = require("../models");
const { protect, allowRoles } = require("../middleware/auth.middleware");
const { resolveTenant } = require("../middleware/tenant.middleware");
const tierService = require("../services/loyaltyTier.service");

const router = express.Router();
router.use(protect, resolveTenant);

const STAFF_ROLES = ["establishment_admin", "marketing_manager", "employee", "super_admin"];
const APPROVER_ROLES = ["establishment_admin", "super_admin"];
const ADJUSTMENT_KINDS = ["ManualAdjustment", "ReturnDeduction"];

function requireTenant(req) {
  if (!req.tenantId) throw new ApiError(400, "حدد المنشأة (establishmentId)");
  return String(req.tenantId);
}

// GET /api/loyalty/tiers
router.get(
  "/tiers",
  allowRoles(...STAFF_ROLES),
  asyncHandler(async (req, res) => {
    return ApiResponse(res, 200, await tierService.listTiers(requireTenant(req)));
  }),
);

// PUT /api/loyalty/tiers  { tiers: [{ name, minVisits, minTotalPoints }] }  (rank = position, lowest first)
router.put(
  "/tiers",
  allowRoles(...APPROVER_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const input = Array.isArray(req.body?.tiers) ? req.body.tiers : null;
    if (!input || input.length === 0 || input.length > 12) throw new ApiError(400, "قائمة الشرائح غير صالحة (1-12 شريحة)");

    const seen = new Set();
    const tiers = input.map((t, i) => {
      const name = String(t?.name || "").trim();
      const minVisits = Number(t?.minVisits);
      const minTotalPoints = Number(t?.minTotalPoints);
      if (!name || name.length > 40) throw new ApiError(400, `اسم الشريحة رقم ${i + 1} غير صالح`);
      if (seen.has(name.toLowerCase())) throw new ApiError(400, `اسم الشريحة "${name}" مكرر`);
      seen.add(name.toLowerCase());
      if (!Number.isInteger(minVisits) || minVisits < 0 || !Number.isInteger(minTotalPoints) || minTotalPoints < 0) {
        throw new ApiError(400, `حدود الشريحة "${name}" يجب أن تكون أعداداً صحيحة غير سالبة`);
      }
      return { name, minVisits, minTotalPoints, rankOrder: i + 1 };
    });
    // Each higher tier must demand at least as much as the one below it.
    for (let i = 1; i < tiers.length; i += 1) {
      if (tiers[i].minVisits < tiers[i - 1].minVisits || tiers[i].minTotalPoints < tiers[i - 1].minTotalPoints) {
        throw new ApiError(400, `شروط "${tiers[i].name}" يجب ألا تقل عن شروط "${tiers[i - 1].name}"`);
      }
    }

    await tierService.replaceTiers(businessId, tiers);
    await writeAudit(businessId, req.user?._id, "loyalty.tiers.updated", { tiers: tiers.map((t) => t.name) });
    const result = await tierService.evaluateAllCustomers(businessId);
    return ApiResponse(res, 200, { tiers: await tierService.listTiers(businessId), reevaluated: result }, "تم حفظ الشرائح");
  }),
);

// POST /api/loyalty/tiers/evaluate  { customerId? }  -> one customer, or everyone when omitted
router.post(
  "/tiers/evaluate",
  allowRoles(...APPROVER_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    if (req.body?.customerId) {
      const r = await tierService.evaluateCustomerTier(businessId, req.body.customerId);
      if (!r) throw new ApiError(404, "العميل غير موجود بهاي المنشأة");
      return ApiResponse(res, 200, r);
    }
    return ApiResponse(res, 200, await tierService.evaluateAllCustomers(businessId), "تمت إعادة تقييم الشرائح");
  }),
);

async function writeAudit(businessId, actorId, action, metadata = {}) {
  const id = `aud_${crypto.randomBytes(6).toString("hex")}`;
  await pool.query(
    `INSERT INTO kyan_audit_logs (id, business_id, actor_id, action, metadata) VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [id, businessId, String(actorId || "system"), action, JSON.stringify(metadata)],
  );
}

// POST /api/loyalty/adjustments  { customerId, delta, reason, kind }
router.post(
  "/adjustments",
  allowRoles(...APPROVER_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const { customerId } = req.body || {};
    const delta = Number(req.body?.delta);
    const reason = String(req.body?.reason || "").trim();
    const kind = req.body?.kind || "ManualAdjustment";

    if (!customerId) throw new ApiError(400, "customerId مطلوب");
    if (!reason) throw new ApiError(400, "سبب التعديل مطلوب");
    if (!Number.isInteger(delta) || delta === 0) throw new ApiError(400, "قيمة التعديل يجب أن تكون عدداً صحيحاً غير صفر");
    if (!ADJUSTMENT_KINDS.includes(kind)) throw new ApiError(400, "نوع التعديل غير صالح");
    if (kind === "ReturnDeduction" && delta > 0) throw new ApiError(400, "خصم المرتجع يجب أن يكون سالباً");

    let profile;
    if (delta > 0) {
      profile = await CustomerProfile.findOneAndUpdate(
        { customerId, establishmentId: businessId },
        { $inc: { pointsBalance: delta, totalPointsEarned: delta } },
        { new: true },
      );
    } else {
      profile = await CustomerProfile.findOneAndUpdate(
        { customerId, establishmentId: businessId, pointsBalance: { $gte: Math.abs(delta) } },
        { $inc: { pointsBalance: delta } },
        { new: true },
      );
    }
    if (!profile) throw new ApiError(400, delta > 0 ? "العميل غير موجود بهاي المنشأة" : "رصيد النقاط غير كافي أو العميل غير موجود");

    await writeAudit(businessId, req.user?._id, `loyalty.adjustment.${kind}`, {
      customerId: String(customerId),
      delta,
      reason,
      balanceAfter: profile.pointsBalance,
    });
    const tier = await tierService.evaluateCustomerTier(businessId, customerId);

    return ApiResponse(res, 201, { pointsBalance: profile.pointsBalance, tier: tier?.tier ?? profile.tier }, "تم تسجيل التعديل");
  }),
);

// GET /api/loyalty/adjustments  -> latest adjustments from the immutable audit log
router.get(
  "/adjustments",
  allowRoles(...APPROVER_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const { rows } = await pool.query(
      `SELECT id, actor_id, action, metadata, created_at FROM kyan_audit_logs
       WHERE business_id = $1 AND action LIKE 'loyalty.adjustment.%'
       ORDER BY created_at DESC LIMIT 100`,
      [businessId],
    );
    return ApiResponse(
      res,
      200,
      rows.map((r) => ({
        id: r.id,
        actorId: r.actor_id,
        kind: r.action.replace("loyalty.adjustment.", ""),
        customerId: r.metadata.customerId,
        delta: r.metadata.delta,
        reason: r.metadata.reason,
        balanceAfter: r.metadata.balanceAfter,
        createdAt: r.created_at,
      })),
    );
  }),
);

module.exports = router;
