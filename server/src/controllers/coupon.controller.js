const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const { Coupon, Customer, CustomerProfile, Establishment } = require("../models");
const pushService = require("../services/push.service");

// POST /api/coupons
const createCoupon = asyncHandler(async (req, res) => {
  const establishmentId = req.tenantId;
  if (!establishmentId) throw new ApiError(400, "establishmentId مطلوب");

  const {
    code,
    description,
    discountType,
    discountValue,
    minPurchase,
    maxUses,
    expiresAt,
    customerId,
    partnerName,
    partnerAddress,
    minPointsRequired,
  } = req.body;

  if (!code || !code.trim()) throw new ApiError(400, "كود الكوبون مطلوب");
  if (!["percentage", "fixed"].includes(discountType)) throw new ApiError(400, "نوع الخصم لازم يكون percentage أو fixed");
  if (discountValue === undefined || discountValue === null || discountValue < 0) {
    throw new ApiError(400, "قيمة الخصم مطلوبة ولازم تكون رقم موجب");
  }
  if (discountType === "percentage" && discountValue > 100) {
    throw new ApiError(400, "نسبة الخصم ما ينفعش تتجاوز ١٠٠٪");
  }

  const parsedMinPoints = customerId ? 0 : Math.max(0, Number(minPointsRequired || 0));
  if (Number.isNaN(parsedMinPoints) || parsedMinPoints < 0) {
    throw new ApiError(400, "الحد الأدنى من النقاط لازم يكون صفر أو رقم موجب");
  }

  const existing = await Coupon.findOne({
    establishmentId,
    code: code.trim().toUpperCase(),
    customerId: customerId || null,
  });
  if (existing) throw new ApiError(409, "في كوبون بنفس الكود موجود أصلاً بهاي المنشأة");

  // لو كوبون شخصي (customerId محدّد) - نتأكد إنه العميل هاد فعلاً عميل بهاي المنشأة
  if (customerId) {
    const profile = await CustomerProfile.findOne({ customerId, establishmentId });
    if (!profile) throw new ApiError(404, "العميل غير موجود بهاي المنشأة");
  }

  const coupon = await Coupon.create({
    establishmentId,
    customerId: customerId || null,
    code: code.trim(),
    description,
    discountType,
    discountValue,
    minPurchase: minPurchase || 0,
    maxUses: maxUses || null,
    expiresAt: expiresAt || null,
    partnerName: partnerName ? partnerName.trim() : "",
    partnerAddress: partnerAddress ? partnerAddress.trim() : "",
    minPointsRequired: parsedMinPoints,
  });

  // إشعار Push فوري بالهدية الجديدة - شخصية بتوصل بس للعميل المحدد، والمربوطة
  // بنقاط بتوصل فقط للعملاء المؤهلين حالياً، والعامة (0 نقطة) بتوصل لكل المشتركين.
  try {
    const establishment = await Establishment.findById(establishmentId).select("name");
    const title = `🎁 هدية جديدة من ${establishment?.name || ""}`;
    const body = description && description.trim() ? description.trim() : `استخدم الكود ${coupon.code} واستفد من الخصم`;

    if (customerId) {
      const targetCustomer = await Customer.findById(customerId).select("waId");
      if (targetCustomer?.waId) await pushService.sendPush(targetCustomer.waId, { title, body });
    } else if (parsedMinPoints > 0) {
      const eligibleProfiles = await CustomerProfile.find({
        establishmentId,
        pointsBalance: { $gte: parsedMinPoints },
      }).populate("customerId", "waId");
      for (const p of eligibleProfiles) {
        if (p.customerId?.waId) {
          await pushService.sendPush(p.customerId.waId, { title, body }).catch(() => {});
        }
      }
    } else {
      await pushService.sendPushToEstablishment(establishmentId, { title, body });
    }
  } catch (err) {
    console.error("coupon.controller: فشل إرسال إشعار الهدية:", err.message);
  }

  return ApiResponse(res, 201, coupon, "تم إضافة الكوبون");
});

// GET /api/coupons?customerId=   (لو customerId محدّد، بيرجع كوبونات هاد العميل بس)
const listCoupons = asyncHandler(async (req, res) => {
  const establishmentId = req.tenantId;
  if (!establishmentId) throw new ApiError(400, "establishmentId مطلوب");

  const match = { establishmentId };
  if (req.query.customerId) match.customerId = req.query.customerId;

  const coupons = await Coupon.find(match).sort({ createdAt: -1 }).populate("customerId", "name phone");
  return ApiResponse(res, 200, coupons);
});

// PATCH /api/coupons/:id
const updateCoupon = asyncHandler(async (req, res) => {
  const establishmentId = req.tenantId;
  if (!establishmentId) throw new ApiError(400, "establishmentId مطلوب");

  const allowedFields = [
    "code",
    "description",
    "discountType",
    "discountValue",
    "minPurchase",
    "maxUses",
    "expiresAt",
    "isActive",
    "customerId",
    "partnerName",
    "partnerAddress",
    "minPointsRequired",
  ];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  }

  if (updates.discountType && !["percentage", "fixed"].includes(updates.discountType)) {
    throw new ApiError(400, "نوع الخصم لازم يكون percentage أو fixed");
  }
  if (updates.discountValue !== undefined && updates.discountValue < 0) {
    throw new ApiError(400, "قيمة الخصم لازم تكون رقم موجب");
  }
  if (updates.minPointsRequired !== undefined) {
    const parsedMin = Number(updates.minPointsRequired);
    if (Number.isNaN(parsedMin) || parsedMin < 0) {
      throw new ApiError(400, "الحد الأدنى من النقاط لازم يكون صفر أو رقم موجب");
    }
    updates.minPointsRequired = parsedMin;
  }
  if (updates.customerId) {
    const profile = await CustomerProfile.findOne({ customerId: updates.customerId, establishmentId });
    if (!profile) throw new ApiError(404, "العميل غير موجود بهاي المنشأة");
    updates.minPointsRequired = 0;
  }
  if (updates.code) {
    updates.code = updates.code.trim();
    const targetCustomerId = updates.customerId !== undefined ? updates.customerId || null : undefined;
    const currentCoupon = targetCustomerId === undefined ? await Coupon.findById(req.params.id).select("customerId") : null;
    const effectiveCustomerId = targetCustomerId !== undefined ? targetCustomerId : currentCoupon?.customerId || null;
    const existing = await Coupon.findOne({
      establishmentId,
      code: updates.code.toUpperCase(),
      customerId: effectiveCustomerId,
      _id: { $ne: req.params.id },
    });
    if (existing) throw new ApiError(409, "في كوبون بنفس الكود موجود أصلاً بهاي المنشأة");
  }

  const coupon = await Coupon.findOneAndUpdate({ _id: req.params.id, establishmentId }, updates, {
    new: true,
    runValidators: true,
  }).populate("customerId", "name phone");
  if (!coupon) throw new ApiError(404, "الكوبون غير موجود");

  return ApiResponse(res, 200, coupon, "تم تحديث الكوبون");
});

// DELETE /api/coupons/:id
const deleteCoupon = asyncHandler(async (req, res) => {
  const establishmentId = req.tenantId;
  if (!establishmentId) throw new ApiError(400, "establishmentId مطلوب");

  const coupon = await Coupon.findOneAndDelete({ _id: req.params.id, establishmentId });
  if (!coupon) throw new ApiError(404, "الكوبون غير موجود");

  return ApiResponse(res, 200, null, "تم حذف الكوبون");
});

// GET /api/coupons/customers-overview   (لمحة لكل عملاء المنشأة: نقاطهم +
// كوبوناتهم الشخصية الحالية - عشان صاحب المطعم يقرر مين يستاهل كوبون جديد
// بدون ما يحتاج يفتح صفحة العميل لحاله كل مرة)
const getCustomersOverview = asyncHandler(async (req, res) => {
  const establishmentId = req.tenantId;
  if (!establishmentId) throw new ApiError(400, "establishmentId مطلوب");

  const [profiles, coupons] = await Promise.all([
    CustomerProfile.find({ establishmentId }).populate("customerId", "name phone").sort({ pointsBalance: -1 }),
    Coupon.find({ establishmentId, customerId: { $ne: null } }),
  ]);

  const couponsByCustomer = new Map();
  for (const c of coupons) {
    const key = String(c.customerId);
    if (!couponsByCustomer.has(key)) couponsByCustomer.set(key, []);
    couponsByCustomer.get(key).push({
      id: c._id,
      code: c.code,
      discountType: c.discountType,
      discountValue: c.discountValue,
      isActive: c.isActive,
      usedCount: c.usedCount,
    });
  }

  const rows = profiles
    .filter((p) => p.customerId)
    .map((p) => ({
      customerId: p.customerId._id,
      name: p.customerId.name || null,
      phone: p.customerId.phone || null,
      pointsBalance: p.pointsBalance || 0,
      coupons: couponsByCustomer.get(String(p.customerId._id)) || [],
    }));

  return ApiResponse(res, 200, rows);
});

module.exports = { createCoupon, listCoupons, updateCoupon, deleteCoupon, getCustomersOverview };