/**
 * Business subscriptions (Story 12). Mounted at /api/subscriptions.
 * Super Admin manages plans / approves payments / runs the lifecycle; a business admin reads its own status.
 */
const express = require("express");
const crypto = require("crypto");
const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const { pool } = require("../config/db");
const { Establishment } = require("../models");
const { protect, allowRoles } = require("../middleware/auth.middleware");
const svc = require("../services/subscriptionBilling.service");

const router = express.Router();
router.use(protect);

const METHODS = ["OnlineGateway", "ManualAdminApproved"];

async function audit(actorId, action, metadata) {
  await pool.query(
    `INSERT INTO kyan_audit_logs (id, business_id, actor_id, action, metadata) VALUES ($1,'platform',$2,$3,$4::jsonb)`,
    [`aud_${crypto.randomBytes(6).toString("hex")}`, String(actorId || "system"), action, JSON.stringify(metadata)],
  );
}

// GET /api/subscriptions/plans
router.get("/plans", asyncHandler(async (_req, res) => ApiResponse(res, 200, await svc.listPlans())));

// PUT /api/subscriptions/plans/:tier  { maxBranches, maxMonthlyCampaigns, priceAmount, currencyCode }  (super admin)
router.put(
  "/plans/:tier",
  allowRoles("super_admin"),
  asyncHandler(async (req, res) => {
    const { tier } = req.params;
    if (!svc.PLAN_TIERS.includes(tier)) throw new ApiError(404, "الخطة غير موجودة");
    await svc.listPlans();
    const maxBranches = Number(req.body?.maxBranches);
    const maxCampaigns = Number(req.body?.maxMonthlyCampaigns);
    const price = Number(req.body?.priceAmount);
    const currency = String(req.body?.currencyCode || "ILS").toUpperCase();
    if (!Number.isInteger(maxBranches) || maxBranches < 1 || !Number.isInteger(maxCampaigns) || maxCampaigns < 0) {
      throw new ApiError(400, "حدود الخطة غير صالحة");
    }
    if (!Number.isFinite(price) || price < 0) throw new ApiError(400, "السعر غير صالح");
    if (!/^[A-Z]{3}$/.test(currency)) throw new ApiError(400, "رمز العملة يجب أن يكون ISO من 3 أحرف");
    await pool.query(
      `UPDATE kyan_subscription_plans SET max_branches=$2, max_monthly_campaigns=$3, price_amount=$4, currency_code=$5 WHERE tier=$1`,
      [tier, maxBranches, maxCampaigns, price, currency],
    );
    await audit(req.user?._id, "billing.plan.updated", { tier, maxBranches, maxCampaigns, price, currency });
    return ApiResponse(res, 200, await svc.listPlans(), "تم حفظ الخطة");
  }),
);

// GET /api/subscriptions            -> super admin: every subscription (with business name)
router.get(
  "/",
  allowRoles("super_admin"),
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(`SELECT business_id FROM kyan_subscriptions`);
    const out = [];
    for (const r of rows) {
      const sub = await svc.getSubscription(r.business_id);
      const est = await Establishment.findById(r.business_id).select("name");
      out.push({ ...sub, businessName: est?.name || "—" });
    }
    return ApiResponse(res, 200, out);
  }),
);

// GET /api/subscriptions/mine       -> the caller's own business subscription
router.get(
  "/mine",
  asyncHandler(async (req, res) => {
    const id = req.user.role === "super_admin" ? req.query.establishmentId : req.user.establishmentId;
    if (!id) throw new ApiError(400, "حدد المنشأة");
    return ApiResponse(res, 200, await svc.getSubscription(String(id)));
  }),
);

// POST /api/subscriptions/subscribe  { establishmentId, planTier, paymentMethod, adminApproved }  (super admin)
router.post(
  "/subscribe",
  allowRoles("super_admin"),
  asyncHandler(async (req, res) => {
    const { establishmentId, planTier, paymentMethod } = req.body || {};
    if (!establishmentId) throw new ApiError(400, "establishmentId مطلوب");
    if (!svc.PLAN_TIERS.includes(planTier)) throw new ApiError(400, "خطة غير صالحة");
    if (!METHODS.includes(paymentMethod)) throw new ApiError(400, "طريقة دفع غير صالحة");
    if (paymentMethod === "OnlineGateway") throw new ApiError(501, "بوابة الدفع الإلكتروني غير مفعّلة بعد - استخدم الدفع اليدوي المعتمد");
    if (req.body.adminApproved !== true) throw new ApiError(400, "الدفع اليدوي يتطلب اعتماداً صريحاً (adminApproved)");
    const est = await Establishment.findById(establishmentId).select("_id");
    if (!est) throw new ApiError(404, "المنشأة غير موجودة");
    const sub = await svc.activateSubscription(String(establishmentId), planTier, paymentMethod);
    await audit(req.user?._id, "billing.subscription.activated", { establishmentId: String(establishmentId), planTier, paymentMethod });
    return ApiResponse(res, 201, sub, "تم تفعيل الاشتراك");
  }),
);

// POST /api/subscriptions/evaluate  { establishmentId? }  -> run lifecycle for one business or all
router.post(
  "/evaluate",
  allowRoles("super_admin"),
  asyncHandler(async (req, res) => {
    if (req.body?.establishmentId) {
      const sub = await svc.evaluateLifecycle(String(req.body.establishmentId));
      if (!sub) throw new ApiError(404, "لا يوجد اشتراك لهذه المنشأة");
      return ApiResponse(res, 200, sub);
    }
    return ApiResponse(res, 200, await svc.evaluateAll(), "تم فحص الاشتراكات");
  }),
);

module.exports = router;
