const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const { Branch, Establishment } = require("../models");
const { invalidateRoute } = require("../middleware/cache.middleware");
const subscriptionBilling = require("../services/subscriptionBilling.service");

const CACHE_PREFIX = "branches";

async function resolveMaxBranches(businessId) {
  const [sub, plans, est] = await Promise.all([
    subscriptionBilling.getSubscription(String(businessId)),
    subscriptionBilling.listPlans(),
    Establishment.findById(businessId).select("plan"),
  ]);
  const fallbackTier = est?.plan === "احترافي" ? "Pro" : "Basic";
  const tier = sub?.planTier || fallbackTier;
  const plan = plans.find((p) => p.tier === tier);
  return { tier, maxBranches: plan?.maxBranches ?? 1 };
}

// POST /api/branches
const createBranch = asyncHandler(async (req, res) => {
  const businessId = req.tenantId;
  if (!businessId) throw new ApiError(400, "establishmentId مطلوب");

  const { name, city, address, whatsappNumber, whatsappPhoneNumberId, latitude, longitude } = req.body;
  if (!name || !name.trim()) throw new ApiError(400, "اسم الفرع مطلوب");

  const [{ tier, maxBranches }, existingBranches] = await Promise.all([
    resolveMaxBranches(businessId),
    Branch.find({ businessId }),
  ]);
  if (existingBranches.length >= maxBranches) {
    throw new ApiError(
      403,
      `وصلت للحد الأقصى من الفروع (${maxBranches}) في باقة ${tier} — قم بترقية الاشتراك لإضافة فروع جديدة`
    );
  }

  const branch = await Branch.create({
    businessId,
    name: name.trim(),
    city,
    address,
    whatsappNumber: whatsappNumber || null,
    whatsappPhoneNumberId: whatsappPhoneNumberId || null,
    latitude: latitude === undefined || latitude === null || latitude === "" ? null : Number(latitude),
    longitude: longitude === undefined || longitude === null || longitude === "" ? null : Number(longitude),
  });

  await invalidateRoute(CACHE_PREFIX, businessId);
  return ApiResponse(res, 201, branch, "تم إضافة الفرع");
});

// GET /api/branches
const listBranches = asyncHandler(async (req, res) => {
  const businessId = req.tenantId;
  if (!businessId) throw new ApiError(400, "establishmentId مطلوب");

  const branches = await Branch.find({ businessId }).sort({ createdAt: -1 });
  return ApiResponse(res, 200, branches);
});

// PATCH /api/branches/:id
const updateBranch = asyncHandler(async (req, res) => {
  const businessId = req.tenantId;
  if (!businessId) throw new ApiError(400, "establishmentId مطلوب");

  const allowedFields = ["name", "city", "address", "whatsappNumber", "whatsappPhoneNumberId", "isActive", "latitude", "longitude"];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  }
  if (updates.latitude === "") updates.latitude = null;
  if (updates.longitude === "") updates.longitude = null;
  if (updates.latitude != null) updates.latitude = Number(updates.latitude);
  if (updates.longitude != null) updates.longitude = Number(updates.longitude);
  if (updates.name !== undefined && !updates.name.trim()) throw new ApiError(400, "اسم الفرع ما ينفعش يكون فاضي");

  const branch = await Branch.findOneAndUpdate({ _id: req.params.id, businessId }, updates, {
    new: true,
    runValidators: true,
  });
  if (!branch) throw new ApiError(404, "الفرع غير موجود");

  await invalidateRoute(CACHE_PREFIX, businessId);
  return ApiResponse(res, 200, branch, "تم تحديث الفرع");
});

// DELETE /api/branches/:id
const deleteBranch = asyncHandler(async (req, res) => {
  const businessId = req.tenantId;
  if (!businessId) throw new ApiError(400, "establishmentId مطلوب");

  const branch = await Branch.findOneAndDelete({ _id: req.params.id, businessId });
  if (!branch) throw new ApiError(404, "الفرع غير موجود");

  await invalidateRoute(CACHE_PREFIX, businessId);
  return ApiResponse(res, 200, null, "تم حذف الفرع");
});

module.exports = { createBranch, listBranches, updateBranch, deleteBranch };