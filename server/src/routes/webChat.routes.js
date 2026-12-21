const express = require("express");
const {
  submitMealPhoto,
  getAccount,
  getInfo,
  uploadAvatar,
  getVapidPublicKey,
  subscribePush,
  unsubscribePush,
  getManifest,
  exchangeHandoff,
  getFallbackIcon,
  getQrCode,
  recoverAccount,
  checkPhone,
  loginWithPassword,
  setPassword,
  changePassword,
  updateAccount,
  requestOtp,
  verifyOtp,
  resetPasswordWithOtp,
} = require("../controllers/webChat.controller");
const uploadMealPhoto = require("../middleware/webChatUpload.middleware");
const optimizeUploadedImage = require("../middleware/imageOptimize.middleware.js");
const { publicLeadLimiter, mealPhotoLimiter } = require("../middleware/rateLimit.middleware");

const router = express.Router();

// ما في auth هون خالص - نفس منطق راوتات المنيو العامة (public.routes.js)،
// شات الويب بيتفتح مباشرة من زبون خارجي بدون تسجيل دخول. apiLimiter العام
// مطبّق أصلاً على /api كامل بـ app.js، فما في داعي نكرره هون
router.get("/push/vapid-public-key", getVapidPublicKey);

router.get("/:slug/manifest.json", getManifest);
router.post("/:slug/handoff", publicLeadLimiter, exchangeHandoff);
router.get("/:slug/fallback-icon.svg", getFallbackIcon);
router.get("/:slug/info", getInfo);
router.get("/:slug/qr-code", getQrCode);
router.get("/:slug/account", getAccount);
router.patch("/:slug/account", publicLeadLimiter, updateAccount);
// publicLeadLimiter هون مهم بشكل خاص (على عكس باقي راوتات الـGET فوق):
// هاد endpoint بيبحث برقم هاتف، فبدون حد لعدد المحاولات ممكن حدا يستخدمه
// لـ"تخمين" أرقام هواتف عملاء موجودين فعلاً (enumeration attack)
router.get("/:slug/recover", publicLeadLimiter, recoverAccount);
router.post("/:slug/check-phone", publicLeadLimiter, checkPhone);
router.post("/:slug/login", publicLeadLimiter, loginWithPassword);
router.post("/:slug/set-password", publicLeadLimiter, setPassword);
router.post("/:slug/change-password", publicLeadLimiter, changePassword);
router.post("/:slug/otp/request", publicLeadLimiter, requestOtp);
router.post("/:slug/otp/verify", publicLeadLimiter, verifyOtp);
router.post("/:slug/reset-password", publicLeadLimiter, resetPasswordWithOtp);
router.post("/:slug/push-subscribe", subscribePush);
router.post("/:slug/push-unsubscribe", unsubscribePush);

router.post(
  "/:slug/avatar",
  publicLeadLimiter,
  (req, res, next) => {
    uploadMealPhoto.single("image")(req, res, (err) => {
      if (err) return next(err);
      next();
    });
  },
  optimizeUploadedImage,
  uploadAvatar
);

router.post(
  "/:slug/photo",
  mealPhotoLimiter,
  (req, res, next) => {
    uploadMealPhoto.single("image")(req, res, (err) => {
      if (err) return next(err);
      next();
    });
  },
  optimizeUploadedImage,
  submitMealPhoto
);

module.exports = router;