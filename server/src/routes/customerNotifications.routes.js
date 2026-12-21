/**
 * Customer notification consent + consent-aware dispatch (Story 13).
 * Mounted at /api/customer-notifications. Staff record consent on the customer's behalf
 * (the customer's stated preference) and every consent change is audited.
 */
const express = require("express");
const crypto = require("crypto");
const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const { pool } = require("../config/db");
const { Customer, CustomerProfile } = require("../models");
const { protect, allowRoles } = require("../middleware/auth.middleware");
const { resolveTenant } = require("../middleware/tenant.middleware");
const svc = require("../services/notificationDispatch.service");

const router = express.Router();
router.use(protect, resolveTenant);

const STAFF_ROLES = ["establishment_admin", "marketing_manager", "employee", "super_admin"];
const SENDER_ROLES = ["establishment_admin", "marketing_manager", "super_admin"];
const MAX_RECIPIENTS = 200;

function requireTenant(req) {
  if (!req.tenantId) throw new ApiError(400, "حدد المنشأة (establishmentId)");
  return String(req.tenantId);
}

async function writeAudit(businessId, actorId, action, metadata = {}) {
  await pool.query(
    `INSERT INTO kyan_audit_logs (id, business_id, actor_id, action, metadata) VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [`aud_${crypto.randomBytes(6).toString("hex")}`, businessId, String(actorId || "system"), action, JSON.stringify(metadata)],
  );
}

async function assertCustomerInBusiness(businessId, customerId) {
  const profile = await CustomerProfile.findOne({ customerId, establishmentId: businessId });
  if (!profile) throw new ApiError(404, "العميل غير موجود بهاي المنشأة");
}

// GET /api/customer-notifications/consents  -> all consents of this business (customerId -> consent)
router.get(
  "/consents",
  allowRoles(...STAFF_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const { rows } = await pool.query(`SELECT * FROM kyan_notification_consents WHERE business_id = $1`, [businessId]);
    return ApiResponse(
      res,
      200,
      rows.map((r) => ({
        customerId: r.customer_id,
        allowedChannels: r.allowed_channels,
        marketingOptIn: r.marketing_opt_in,
        updatedAt: r.updated_at,
      })),
    );
  }),
);

// PUT /api/customer-notifications/consents/:customerId  { allowedChannels, marketingOptIn }
router.put(
  "/consents/:customerId",
  allowRoles(...STAFF_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const { customerId } = req.params;
    await assertCustomerInBusiness(businessId, customerId);

    const channels = req.body?.allowedChannels;
    if (!Array.isArray(channels) || channels.some((c) => !svc.CHANNELS.includes(c))) {
      throw new ApiError(400, "قنوات غير صالحة");
    }
    const allowedChannels = [...new Set(channels)];
    const marketingOptIn = Boolean(req.body?.marketingOptIn);

    await svc.saveConsent(businessId, String(customerId), { allowedChannels, marketingOptIn });
    await writeAudit(businessId, req.user?._id, "notification.consent.updated", {
      customerId: String(customerId),
      allowedChannels,
      marketingOptIn,
    });
    return ApiResponse(res, 200, { customerId: String(customerId), allowedChannels, marketingOptIn }, "تم حفظ موافقة العميل");
  }),
);

// POST /api/customer-notifications/dispatch
// { customerIds: [..] | customerId, category, channels, title, body, idempotencyKey? }
router.post(
  "/dispatch",
  allowRoles(...SENDER_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const { category, channels } = req.body || {};
    const title = String(req.body?.title || "").trim();
    const body = String(req.body?.body || "").trim();
    const ids = Array.isArray(req.body?.customerIds) ? req.body.customerIds : req.body?.customerId ? [req.body.customerId] : [];

    if (!svc.CATEGORIES.includes(category)) throw new ApiError(400, "نوع الإشعار غير صالح");
    if (!Array.isArray(channels) || channels.length === 0 || channels.some((c) => !svc.CHANNELS.includes(c))) {
      throw new ApiError(400, "قنوات غير صالحة");
    }
    if (!title || title.length > 120 || body.length > 1000) throw new ApiError(400, "العنوان مطلوب (حتى 120 حرف) والنص حتى 1000 حرف");
    if (ids.length === 0 || ids.length > MAX_RECIPIENTS) throw new ApiError(400, `حدد من 1 إلى ${MAX_RECIPIENTS} عميل`);
    const idempotencyKey = req.body?.idempotencyKey ? String(req.body.idempotencyKey).slice(0, 80) : null;

    // Only customers that have a profile in THIS business are reachable (tenant isolation).
    const profiles = await CustomerProfile.find({ establishmentId: businessId, customerId: { $in: ids } });
    const allowedIds = new Set(profiles.map((p) => String(p.customerId)));
    const results = [];
    for (const id of ids) {
      if (!allowedIds.has(String(id))) {
        results.push({ customerId: String(id), error: "NotInBusiness" });
        continue;
      }
      const customer = await Customer.findById(id);
      if (!customer) {
        results.push({ customerId: String(id), error: "CustomerNotFound" });
        continue;
      }
      results.push(await svc.dispatchWithConsent({ businessId, customer, category, channels, title, body, idempotencyKey }));
    }

    const sum = (k) => results.reduce((n, r) => n + (r[k]?.length || 0), 0);
    return ApiResponse(
      res,
      200,
      { sent: sum("dispatched"), skippedNoConsent: sum("skipped"), failed: sum("failed"), duplicates: sum("duplicates"), results },
      "تمت معالجة الإشعارات",
    );
  }),
);

// GET /api/customer-notifications/logs?status=
router.get(
  "/logs",
  allowRoles(...SENDER_ROLES),
  asyncHandler(async (req, res) => {
    const businessId = requireTenant(req);
    const params = [businessId];
    let where = "business_id = $1";
    if (req.query.status) {
      params.push(String(req.query.status));
      where += ` AND status = $${params.length}`;
    }
    const { rows } = await pool.query(
      `SELECT * FROM kyan_notification_logs WHERE ${where} ORDER BY created_at DESC LIMIT 200`,
      params,
    );
    return ApiResponse(
      res,
      200,
      rows.map((r) => ({
        id: r.id,
        customerId: r.customer_id,
        channel: r.channel,
        category: r.category,
        status: r.status,
        title: r.title,
        detail: r.detail,
        createdAt: r.created_at,
      })),
    );
  }),
);

module.exports = router;
