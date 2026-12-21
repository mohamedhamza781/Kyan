import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Box,
  Stack,
  Typography,
  Paper,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TextField,
  Chip,
  IconButton,
  Button,
  Avatar,
  Switch,
  FormControlLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tooltip,
  ToggleButtonGroup,
  ToggleButton,
  Autocomplete,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import StorefrontRoundedIcon from "@mui/icons-material/StorefrontRounded";
import UploadRoundedIcon from "@mui/icons-material/UploadRounded";
import WebAssetRoundedIcon from "@mui/icons-material/WebAssetRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import MyLocationRoundedIcon from "@mui/icons-material/MyLocationRounded";
import AlarmRoundedIcon from "@mui/icons-material/AlarmRounded";
import PauseCircleOutlineRoundedIcon from "@mui/icons-material/PauseCircleOutlineRounded";
import { tokens } from "../theme/theme";
import { branchesApi } from "../api/branches";
import { establishmentsApi } from "../api/establishments";
import { uploadImage, resolveImageUrl } from "../api/uploads";
import { getCached, setCached } from "../utils/dataCache";
import { useAuth } from "../auth/AuthContext";

const EMPTY_FORM = { name: "", city: "", address: "", whatsappNumber: "", latitude: "", longitude: "" };

const cardStyle = {
  p: 3,
  borderRadius: "20px",
  border: "1px solid",
  borderColor: tokens.hairline || "rgba(0, 0, 0, 0.06)",
  background: (theme) =>
    theme.palette.mode === "dark"
      ? "linear-gradient(135deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)"
      : "linear-gradient(135deg, #ffffff 0%, #fdfdfd 100%)",
  backdropFilter: "blur(12px)",
  boxShadow: "0 10px 30px -10px rgba(0,0,0,0.05), 0 4px 12px rgba(0,0,0,0.02)",
  transition: "transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out",
  overflow: "hidden",
  "&:hover": {
    boxShadow: "0 14px 40px -12px rgba(0,0,0,0.08)",
  },
};

export default function Branches() {
  const { establishmentId } = useParams();
  const { establishments } = useAuth();
  const currentEstablishment = establishments.find((e) => e.id === establishmentId) ?? establishments[0];
  const allCustomers = currentEstablishment?.customers ?? [];

  const [branches, setBranches] = useState(() => getCached(`branches:${establishmentId}`) ?? []);
  const [loading, setLoading] = useState(() => getCached(`branches:${establishmentId}`) === undefined);
  const [error, setError] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // === شعار المنشأة ===
  const [logoUrl, setLogoUrl] = useState(() => getCached(`establishmentDetail:${establishmentId}`)?.logoUrl || null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState("");
  const logoInputRef = useRef(null);

  async function handleLogoFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // يسمح برفع نفس الملف مرة تانية لو احتاج
    if (!file) return;

    setLogoUploading(true);
    setLogoError("");
    try {
      const { url } = await uploadImage(file);
      await establishmentsApi.update(establishmentId, { logoUrl: url });
      setLogoUrl(url);
    } catch (err) {
      setLogoError(err.message || "تعذّر رفع الشعار");
    } finally {
      setLogoUploading(false);
    }
  }

  // === إعدادات الفوتر بصفحة المنيو العامة ===
  // 🩹 city/address هون مو جوا footerConfig - هدول حقلين مستقلين عالمنشأة
  // نفسها (est.city / est.address بالباك إند)، هوّني بس بنعرضهم/بنعدّلهم
  // بنفس بطاقة "إعدادات الفوتر" لأنه هذا مكان استخدامهم الوحيد فعلياً
  // (سطر "وين تلاقي {brandName}" بفوتر صفحة المنيو - شوف Footer.jsx). قبل
  // هيك ما كان فيه أي حقل بالداشبورد يتحكم فيهم، فكانوا دايماً بيرجعوا
  // للنص الافتراضي الجاهز ("الشارع الرئيسي، {city}") حتى لو صاحب المنشأة
  // بدّه يحط عنوان حقيقي.
  const EMPTY_FOOTER = { phone: "", email: "", hours: "", city: "", address: "", instagram: "", facebook: "", tiktok: "" };
  const [footerForm, setFooterForm] = useState(() => {
    const cached = getCached(`establishmentDetail:${establishmentId}`) || {};
    const fc = cached.footerConfig || {};
    return {
      phone: fc.phone || "",
      email: fc.email || "",
      hours: fc.hours || "",
      city: cached.city || "",
      address: cached.address || "",
      instagram: fc.socialLinks?.instagram || "",
      facebook: fc.socialLinks?.facebook || "",
      tiktok: fc.socialLinks?.tiktok || "",
    };
  });
  const [footerSaving, setFooterSaving] = useState(false);
  const [footerSaved, setFooterSaved] = useState(false);
  const [footerError, setFooterError] = useState("");

  async function handleSaveFooter() {
    setFooterSaving(true);
    setFooterSaved(false);
    setFooterError("");
    try {
      await establishmentsApi.update(establishmentId, {
        city: footerForm.city || null,
        address: footerForm.address || null,
        footerConfig: {
          phone: footerForm.phone || null,
          email: footerForm.email || null,
          hours: footerForm.hours || null,
          socialLinks: {
            instagram: footerForm.instagram || null,
            facebook: footerForm.facebook || null,
            tiktok: footerForm.tiktok || null,
          },
        },
      });
      setFooterSaved(true);
      setTimeout(() => setFooterSaved(false), 2500);
    } catch (err) {
      setFooterError(err.message || "تعذّر حفظ إعدادات الفوتر");
    } finally {
      setFooterSaving(false);
    }
  }

  // === تبويب "الرئيسية" عند العميل (نص العروض/الإعلانات + استهداف) ===
  const [promoText, setPromoText] = useState(() => getCached(`establishmentDetail:${establishmentId}`)?.promoText || "");
  const [promoAudience, setPromoAudience] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.promoTextAudience || "all"
  );
  const [promoCustomerIds, setPromoCustomerIds] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.promoTextCustomerIds || []
  );
  const [promoSaving, setPromoSaving] = useState(false);
  const [promoSaved, setPromoSaved] = useState(false);
  const [promoError, setPromoError] = useState("");

  // الأوتوكومبليت بده كائنات كاملة (id/name/phone) عشان يعرضها، بينما
  // المخزّن بموديل المنشأة مجرد مصفوفة IDs - هون منحول من id لكائن العميل
  // الكامل (لو موجود ضمن allCustomers)
  const promoCustomersValue = promoCustomerIds
    .map((id) => allCustomers.find((c) => c.id === id))
    .filter(Boolean);

  // === تبويب "الديلفري" عند العميل بشات الويب (كان اسمه "نبذة عنا") ===
  const [deliveryEnabled, setDeliveryEnabled] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.deliveryEnabled !== false
  );
  const [deliveryWhatsAppNumber, setDeliveryWhatsAppNumber] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.deliveryWhatsAppNumber || ""
  );
  const [aboutSaving, setAboutSaving] = useState(false);
  const [aboutSaved, setAboutSaved] = useState(false);
  const [aboutError, setAboutError] = useState("");

  async function handleSaveAbout() {
    setAboutSaving(true);
    setAboutSaved(false);
    setAboutError("");
    try {
      await establishmentsApi.update(establishmentId, {
        deliveryEnabled,
        deliveryWhatsAppNumber: deliveryWhatsAppNumber.trim(),
      });
      setAboutSaved(true);
      setTimeout(() => setAboutSaved(false), 2500);
    } catch (err) {
      setAboutError(err.message || "تعذّر حفظ رقم الديلفري");
    } finally {
      setAboutSaving(false);
    }
  }

  // === إيقاف مؤقت لسلسلة رسائل المتابعة التلقائية بس لعملاء شات الويب
  // (طلب صورة/تقييم/سؤال خلصت الزيارة...) - بيضل بس أول رسالة (تأكيد
  // التسجيل أو ترحيب الزيارة الجديدة) بتنبعت، وما بيأثر على واتساب الحقيقي ===
  const [webChatFollowUpsPaused, setWebChatFollowUpsPaused] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.webChatFollowUpsPaused ?? false
  );
  const [followUpsPauseSaving, setFollowUpsPauseSaving] = useState(false);
  const [followUpsPauseError, setFollowUpsPauseError] = useState("");

  async function handleToggleWebChatFollowUps(nextValue) {
    const previous = webChatFollowUpsPaused;
    setWebChatFollowUpsPaused(nextValue); // تحديث فوري بالواجهة (متفائل)
    setFollowUpsPauseSaving(true);
    setFollowUpsPauseError("");
    try {
      await establishmentsApi.update(establishmentId, { webChatFollowUpsPaused: nextValue });
    } catch (err) {
      setWebChatFollowUpsPaused(previous); // رجّع الوضع القديم لو فشل الحفظ
      setFollowUpsPauseError(err.message || "تعذّر حفظ الإعداد");
    } finally {
      setFollowUpsPauseSaving(false);
    }
  }

  // === مدة تذكير البوت (botTimings.stallReminderMinutes) - كم دقيقة
  // يستنى البوت (واتساب أو شات الويب، نفس المنطق لكليهما) قبل ما يعيد
  // نفس السؤال لو العميل ما رد عليه ===
  const [reminderMinutes, setReminderMinutes] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.botTimings?.stallReminderMinutes ?? 7
  );
  const [photoDelayMinutes, setPhotoDelayMinutes] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.botTimings?.photoRequestDelayMinutes ?? 15
  );
  const [ratingDelayMinutes, setRatingDelayMinutes] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.botTimings?.ratingRequestDelayMinutes ?? 15
  );
  const [visitEndDelayMinutes, setVisitEndDelayMinutes] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.botTimings?.visitEndCheckDelayMinutes ?? 5
  );
  const [mealPhotoRequestMsg, setMealPhotoRequestMsg] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.botMessages?.mealPhotoRequest || ""
  );
  const [ratingRequestMsg, setRatingRequestMsg] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.botMessages?.ratingRequest || ""
  );
  const [visitEndCheckMsg, setVisitEndCheckMsg] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.botMessages?.visitEndCheck || ""
  );
  const [qrVisitPoints, setQrVisitPoints] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.engagementPoints?.visit ?? 20
  );
  const [invoicePhotoPoints, setInvoicePhotoPoints] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.engagementPoints?.invoicePhoto ?? 0
  );
  const [invoicePointsPer10, setInvoicePointsPer10] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.engagementPoints?.invoicePointsPer10 ?? 0
  );
  // === عنوان إشعار Push التلقائي (رسالة جديدة/تذكير) - قابل للتخصيص بدل
  // النص الثابت الافتراضي لكل المنشآت ===
  const [notificationTitle, setNotificationTitle] = useState(
    () => getCached(`establishmentDetail:${establishmentId}`)?.notificationSettings?.newMessageTitle || "عندك رسالة جديدة 🔔"
  );
  const [reminderSaving, setReminderSaving] = useState(false);
  const [reminderSaved, setReminderSaved] = useState(false);
  const [reminderError, setReminderError] = useState("");

  async function handleSaveReminder() {
    const minutes = Number(reminderMinutes);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 120) {
      setReminderError("المدة لازم تكون رقم بين 1 و120 دقيقة");
      return;
    }
    const title = notificationTitle.trim();
    if (!title) {
      setReminderError("عنوان الإشعار ما يمكن يكون فاضي");
      return;
    }
    setReminderSaving(true);
    setReminderSaved(false);
    setReminderError("");
    try {
      await establishmentsApi.update(establishmentId, {
        botTimings: {
          stallReminderMinutes: minutes,
          photoRequestDelayMinutes: Math.max(0, Math.min(240, Number(photoDelayMinutes) || 0)),
          ratingRequestDelayMinutes: Math.max(0, Math.min(240, Number(ratingDelayMinutes) || 0)),
          visitEndCheckDelayMinutes: Math.max(0, Math.min(240, Number(visitEndDelayMinutes) || 0)),
        },
        botMessages: {
          mealPhotoRequest: mealPhotoRequestMsg.trim(),
          ratingRequest: ratingRequestMsg.trim(),
          visitEndCheck: visitEndCheckMsg.trim(),
        },
        engagementPoints: {
          visit: Math.max(0, Number(qrVisitPoints) || 0),
          invoicePhoto: Math.max(0, Number(invoicePhotoPoints) || 0),
          invoicePointsPer10: Math.max(0, Number(invoicePointsPer10) || 0),
        },
        notificationSettings: { newMessageTitle: title },
      });
      setReminderSaved(true);
      setTimeout(() => setReminderSaved(false), 2500);
    } catch (err) {
      setReminderError(err.message || "تعذّر حفظ الإعدادات");
    } finally {
      setReminderSaving(false);
    }
  }

  // بدل ٤ طلبات GET منفصلة لنفس المنشأة (شعار + بانر + فوتر + نافذة
  // ترحيب)، طلب واحد بس بيجيب كل شي، ومخزّن بالكاش عشان أي رجوع للصفحة
  // يعرض القيم فوراً بدون انتظار
  useEffect(() => {
    if (!establishmentId) return;
    establishmentsApi
      .get(establishmentId)
      .then((est) => {
        if (!est) return;
        setCached(`establishmentDetail:${establishmentId}`, est);
        setLogoUrl(est.logoUrl || null);
        const fc = est.footerConfig || {};
        setFooterForm({
          phone: fc.phone || "",
          email: fc.email || "",
          hours: fc.hours || "",
          city: est.city || "",
          address: est.address || "",
          instagram: fc.socialLinks?.instagram || "",
          facebook: fc.socialLinks?.facebook || "",
          tiktok: fc.socialLinks?.tiktok || "",
        });
        setPromoText(est.promoText || "");
        setPromoAudience(est.promoTextAudience || "all");
        setPromoCustomerIds((est.promoTextCustomerIds || []).map((id) => (typeof id === "string" ? id : id._id || id)));
        setDeliveryEnabled(est.deliveryEnabled !== false);
        setDeliveryWhatsAppNumber(est.deliveryWhatsAppNumber || "");
        setReminderMinutes(est.botTimings?.stallReminderMinutes ?? 7);
        setPhotoDelayMinutes(est.botTimings?.photoRequestDelayMinutes ?? 15);
        setRatingDelayMinutes(est.botTimings?.ratingRequestDelayMinutes ?? 15);
        setVisitEndDelayMinutes(est.botTimings?.visitEndCheckDelayMinutes ?? 5);
        setMealPhotoRequestMsg(est.botMessages?.mealPhotoRequest || "");
        setRatingRequestMsg(est.botMessages?.ratingRequest || "");
        setVisitEndCheckMsg(est.botMessages?.visitEndCheck || "");
        setQrVisitPoints(est.engagementPoints?.visit ?? 20);
        setInvoicePhotoPoints(est.engagementPoints?.invoicePhoto ?? 0);
        setInvoicePointsPer10(est.engagementPoints?.invoicePointsPer10 ?? 0);
        setNotificationTitle(est.notificationSettings?.newMessageTitle || "عندك رسالة جديدة 🔔");
        setWebChatFollowUpsPaused(est.webChatFollowUpsPaused ?? false);
      })
      .catch(() => {});
  }, [establishmentId]);

  async function handleSavePromo() {
    setPromoSaving(true);
    setPromoSaved(false);
    setPromoError("");
    try {
      await establishmentsApi.update(establishmentId, {
        promoText,
        promoTextAudience: promoAudience,
        promoTextCustomerIds: promoAudience === "selected" ? promoCustomerIds : [],
      });
      setPromoSaved(true);
      setTimeout(() => setPromoSaved(false), 2500);
    } catch (err) {
      setPromoError(err.message || "تعذّر حفظ إعدادات العروض والإعلانات");
    } finally {
      setPromoSaving(false);
    }
  }


  function load() {
    if (!establishmentId) return;
    branchesApi
      .list(establishmentId)
      .then((data) => {
        setBranches(data || []);
        setCached(`branches:${establishmentId}`, data || []);
        setError("");
      })
      .catch((err) => setError(err.message || "تعذّر جلب الفروع"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, [establishmentId]);

  const [locatingBranch, setLocatingBranch] = useState(false);
  const [locationError, setLocationError] = useState("");

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationError("متصفحك ما بيدعم تحديد الموقع");
      return;
    }
    setLocatingBranch(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          latitude: String(pos.coords.latitude),
          longitude: String(pos.coords.longitude),
        }));
        setLocatingBranch(false);
      },
      (err) => {
        setLocationError(err?.message || "تعذّر تحديد موقعك - تأكد من السماح بصلاحية الموقع");
        setLocatingBranch(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function openAddDialog() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setDialogOpen(true);
  }
  function openEditDialog(branch) {
    setEditingId(branch._id);
    setForm({
      name: branch.name || "",
      city: branch.city || "",
      address: branch.address || "",
      whatsappNumber: branch.whatsappNumber || "",
      latitude: branch.latitude ?? "",
      longitude: branch.longitude ?? "",
    });
    setFormError("");
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!form.name.trim()) {
      setFormError("اسم الفرع إلزامي");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const payload = {
        name: form.name.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        whatsappNumber: form.whatsappNumber.trim() || null,
        latitude: form.latitude === "" ? null : Number(form.latitude),
        longitude: form.longitude === "" ? null : Number(form.longitude),
      };
      if (editingId) {
        await branchesApi.update(editingId, payload, establishmentId);
      } else {
        await branchesApi.create(payload, establishmentId);
      }
      setDialogOpen(false);
      load();
    } catch (err) {
      setFormError(err.message || "تعذّر حفظ الفرع");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(branch) {
    try {
      await branchesApi.update(branch._id, { isActive: !branch.isActive }, establishmentId);
      load();
    } catch {
      // فشل التبديل بيضل الوضع الحالي
    }
  }

  async function handleDelete() {
    if (!confirmDeleteId) return;
    try {
      await branchesApi.remove(confirmDeleteId, establishmentId);
      setConfirmDeleteId(null);
      load();
    } catch (err) {
      setError(err.message || "تعذّر حذف الفرع");
      setConfirmDeleteId(null);
    }
  }

  return (
    <Stack spacing={3.5}>
      {/* شعار المنشأة */}
      <Paper elevation={0} sx={cardStyle}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2.5} alignItems={{ sm: "center" }}>
          <Avatar
            src={resolveImageUrl(logoUrl)}
            variant="rounded"
            sx={{
              width: 72,
              height: 72,
              borderRadius: "16px",
              backgroundColor: tokens.surfaceAlt || "rgba(0,0,0,0.04)",
              border: `1px solid ${tokens.hairline || "rgba(0,0,0,0.08)"}`,
            }}
          >
            <StorefrontRoundedIcon sx={{ color: tokens.muted }} />
          </Avatar>
          <Stack spacing={0.8} sx={{ flex: 1 }}>
            <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.95rem" }}>
              شعار المنشأة
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              بيظهر جنب اسم منشأتك بأعلى لوحة التحكم، وبصفحة المنيو العامة للعميل. الأفضل صورة مربّعة (PNG بخلفية شفافة).
            </Typography>
            {logoError && (
              <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
                {logoError}
              </Typography>
            )}
          </Stack>
          <Button
            variant="outlined"
            component="label"
            disabled={logoUploading}
            startIcon={<UploadRoundedIcon fontSize="small" />}
            sx={{
              borderColor: tokens.hairline || "rgba(0,0,0,0.15)",
              color: tokens.ink,
              borderRadius: "10px",
              fontFamily: '"Cairo"',
              fontWeight: 600,
              px: 2,
              alignSelf: { xs: "flex-start", sm: "center" },
              flexShrink: 0,
            }}
          >
            {logoUploading ? "جاري الرفع…" : logoUrl ? "تغيير الشعار" : "رفع شعار"}
            <input ref={logoInputRef} type="file" accept="image/*" hidden onChange={handleLogoFileChange} />
          </Button>
        </Stack>
      </Paper>

      {/* إعدادات الفوتر بصفحة المنيو العامة */}
      <Paper elevation={0} sx={cardStyle}>
        <Stack spacing={2.5}>
          <Stack direction="row" spacing={1.2} alignItems="center">
            <WebAssetRoundedIcon sx={{ color: tokens.muted }} />
            <Stack spacing={0.3}>
              <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.95rem" }}>
                إعدادات الفوتر
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                الأرقام والروابط يلي بتظهر بأسفل صفحة المنيو العامة للزبون (بدل القيم الافتراضية الجاهزة).
              </Typography>
            </Stack>
          </Stack>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              label="رقم الهاتف"
              size="small"
              fullWidth
              value={footerForm.phone}
              onChange={(e) => setFooterForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="+970 59 000 0000"
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="البريد الإلكتروني"
              size="small"
              fullWidth
              value={footerForm.email}
              onChange={(e) => setFooterForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="hello@example.com"
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
          </Stack>

          <TextField
            label="أوقات الدوام"
            size="small"
            fullWidth
            value={footerForm.hours}
            onChange={(e) => setFooterForm((f) => ({ ...f, hours: e.target.value }))}
            placeholder="يوميًا، من ٩:٠٠ صباحًا حتى ١١:٠٠ مساءً"
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
          />

          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              label="المدينة"
              size="small"
              fullWidth
              value={footerForm.city}
              onChange={(e) => setFooterForm((f) => ({ ...f, city: e.target.value }))}
              placeholder="غزة"
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="العنوان"
              size="small"
              fullWidth
              value={footerForm.address}
              onChange={(e) => setFooterForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="الشارع الرئيسي، غزة"
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
          </Stack>

          <Typography variant="caption" sx={{ color: tokens.muted, fontWeight: 700 }}>
            روابط التواصل الاجتماعي (اختياري - اتركها فاضية لو ما بدك الأيقونة تشتغل)
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              label="إنستغرام"
              size="small"
              fullWidth
              value={footerForm.instagram}
              onChange={(e) => setFooterForm((f) => ({ ...f, instagram: e.target.value }))}
              placeholder="https://instagram.com/..."
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="فيسبوك"
              size="small"
              fullWidth
              value={footerForm.facebook}
              onChange={(e) => setFooterForm((f) => ({ ...f, facebook: e.target.value }))}
              placeholder="https://facebook.com/..."
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="تيك توك"
              size="small"
              fullWidth
              value={footerForm.tiktok}
              onChange={(e) => setFooterForm((f) => ({ ...f, tiktok: e.target.value }))}
              placeholder="https://tiktok.com/@..."
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
          </Stack>

          {footerError && (
            <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
              {footerError}
            </Typography>
          )}

          <Stack direction="row" spacing={1.5} alignItems="center">
            <Button
              variant="contained"
              disabled={footerSaving}
              onClick={handleSaveFooter}
              sx={{
                backgroundColor: tokens.ink,
                color: tokens.paper,
                fontFamily: '"Cairo"',
                fontWeight: 600,
                borderRadius: "10px",
                px: 2.5,
                "&:hover": { backgroundColor: tokens.inkSoft || tokens.ink },
              }}
            >
              {footerSaving ? "جاري الحفظ…" : "حفظ إعدادات الفوتر"}
            </Button>
            {footerSaved && (
              <Typography variant="caption" sx={{ color: "success.main", fontWeight: 700 }}>
                تم الحفظ ✅
              </Typography>
            )}
          </Stack>
        </Stack>
      </Paper>

      {/* تبويب "الرئيسية" عند العميل - نص العروض/الإعلانات + استهداف */}
      <Paper elevation={0} sx={cardStyle}>
        <Stack spacing={2.5}>
          <Stack direction="row" spacing={1.2} alignItems="center">
            <NotificationsActiveRoundedIcon sx={{ color: tokens.muted }} />
            <Stack spacing={0.3}>
              <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.95rem" }}>
                عروض وإعلانات (الصفحة الرئيسية عند العميل)
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                النص يلي بيظهر لتبويب "الرئيسية" بشات الويب تحت شعار منشأتك مباشرة - قرارك تعرضه لكل العملاء أو لعملاء محددين بس.
              </Typography>
            </Stack>
          </Stack>

          <TextField
            label="نص العروض/الإعلانات"
            size="small"
            fullWidth
            multiline
            minRows={3}
            value={promoText}
            onChange={(e) => setPromoText(e.target.value)}
            placeholder="ترقّب عروضنا وإعلاناتنا قريباً هون"
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
          />

          <Stack spacing={1}>
            <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
              يظهر لـ
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={promoAudience}
              onChange={(_, v) => v && setPromoAudience(v)}
              sx={{
                alignSelf: "flex-start",
                "& .MuiToggleButton-root": {
                  fontFamily: '"Cairo"',
                  fontWeight: 600,
                  textTransform: "none",
                  borderRadius: "10px !important",
                  px: 2,
                },
              }}
            >
              <ToggleButton value="all">كل العملاء</ToggleButton>
              <ToggleButton value="selected">عملاء محددين</ToggleButton>
            </ToggleButtonGroup>
          </Stack>

          {promoAudience === "selected" && (
            <Autocomplete
              multiple
              options={allCustomers}
              value={promoCustomersValue}
              onChange={(_, v) => setPromoCustomerIds(v.map((c) => c.id))}
              getOptionLabel={(c) => `${c.name || "بدون اسم"} — ${c.phone || ""}`}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              renderInput={(params) => (
                <TextField
                  {...params}
                  size="small"
                  label="العملاء المستهدفين"
                  placeholder="ابحث بالاسم أو الرقم..."
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
                />
              )}
            />
          )}

          {promoError && (
            <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
              {promoError}
            </Typography>
          )}

          <Stack direction="row" spacing={1.5} alignItems="center">
            <Button
              variant="contained"
              disabled={promoSaving}
              onClick={handleSavePromo}
              sx={{
                backgroundColor: tokens.ink,
                color: tokens.paper,
                fontFamily: '"Cairo"',
                fontWeight: 600,
                borderRadius: "10px",
                px: 2.5,
                "&:hover": { backgroundColor: tokens.inkSoft || tokens.ink },
              }}
            >
              {promoSaving ? "جاري الحفظ…" : "حفظ العروض والإعلانات"}
            </Button>
            {promoSaved && (
              <Typography variant="caption" sx={{ color: "success.main", fontWeight: 700 }}>
                تم الحفظ ✅
              </Typography>
            )}
          </Stack>
        </Stack>
      </Paper>

      {/* تبويب "الديلفري" عند العميل بشات الويب (كان اسمه "نبذة عنا") */}
      <Paper elevation={0} sx={cardStyle}>
        <Stack spacing={2.5}>
          <Stack direction="row" spacing={1.2} alignItems="center">
            <InfoRoundedIcon sx={{ color: tokens.muted }} />
            <Stack spacing={0.3}>
              <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.95rem" }}>
                ديلفري
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                رقم واتساب التوصيل - بيظهر بتبويب "الديلفري" بشات الويب، وبيدوس عليه العميل ليفتحله محادثة واتساب مباشرة مع هاد الرقم لطلب توصيل.
              </Typography>
            </Stack>
          </Stack>

          <FormControlLabel
            control={
              <Switch
                checked={deliveryEnabled}
                onChange={(e) => setDeliveryEnabled(e.target.checked)}
              />
            }
            label="إظهار خانة الديلفري للعميل"
          />

          <TextField
            label="رقم واتساب التوصيل"
            size="small"
            fullWidth
            value={deliveryWhatsAppNumber}
            onChange={(e) => setDeliveryWhatsAppNumber(e.target.value)}
            placeholder="مثال: 970599123456 (بالصيغة الدولية، بدون + أو 00)"
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
          />

          {aboutError && (
            <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
              {aboutError}
            </Typography>
          )}

          <Stack direction="row" spacing={1.5} alignItems="center">
            <Button
              variant="contained"
              disabled={aboutSaving}
              onClick={handleSaveAbout}
              sx={{
                backgroundColor: tokens.ink,
                color: tokens.paper,
                fontFamily: '"Cairo"',
                fontWeight: 600,
                borderRadius: "10px",
                px: 2.5,
                "&:hover": { backgroundColor: tokens.inkSoft || tokens.ink },
              }}
            >
              {aboutSaving ? "جاري الحفظ…" : "حفظ رقم الديلفري"}
            </Button>
            {aboutSaved && (
              <Typography variant="caption" sx={{ color: "success.main", fontWeight: 700 }}>
                تم الحفظ ✅
              </Typography>
            )}
          </Stack>
        </Stack>
      </Paper>

      {/* إيقاف مؤقت لرسائل متابعة شات الويب - مفيد لفترة تجريبية قصيرة،
          بدون ما يأثر إطلاقاً على بوت الواتساب الحقيقي */}
      <Paper elevation={0} sx={cardStyle}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
          <Stack direction="row" spacing={1.2} alignItems="center">
            <PauseCircleOutlineRoundedIcon sx={{ color: tokens.muted }} />
            <Stack spacing={0.3}>
              <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.95rem" }}>
                إيقاف مؤقت لرسائل متابعة شات الويب
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                لما تفعّله، عملاء شات الويب بس بياخدوا أول رسالة (تأكيد التسجيل، أو ترحيب الزيارة الجديدة لعميل راجع) وبتوقف سلسلة المتابعة بعدها (طلب صورة الوجبة، التقييم، سؤال "خلصت زيارتك؟"...). بوت الواتساب الحقيقي ما بيتأثر إطلاقاً.
              </Typography>
            </Stack>
          </Stack>
          <FormControlLabel
            labelPlacement="start"
            control={
              <Switch
                checked={webChatFollowUpsPaused}
                disabled={followUpsPauseSaving}
                onChange={(e) => handleToggleWebChatFollowUps(e.target.checked)}
              />
            }
            label={
              <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
                {webChatFollowUpsPaused ? "موقوفة مؤقتاً" : "شغّالة عادي"}
              </Typography>
            }
            sx={{ m: 0 }}
          />
        </Stack>
        {followUpsPauseError && (
          <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600, mt: 1, display: "block" }}>
            {followUpsPauseError}
          </Typography>
        )}
      </Paper>

      {/* مدة تذكير البوت + عنوان إشعار Push - كم دقيقة يستنى قبل ما يعيد
          نفس السؤال لو العميل ما رد (نفس المنطق لبوت الواتساب وشات
          الويب)، ونص الإشعار يلي بيوصل لجواله لو التاب مسكّرة */}
      <Paper elevation={0} sx={cardStyle}>
        <Stack spacing={2.5}>
          <Stack direction="row" spacing={1.2} alignItems="center">
            <AlarmRoundedIcon sx={{ color: tokens.muted }} />
            <Stack spacing={0.3}>
              <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.95rem" }}>
                إشعارات وتذكير البوت
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                لو العميل وقف بمنتصف أي سؤال (واتساب أو شات الويب) ولا رد خلال هاي المدة، البوت بيعيد بعتله نفس السؤال تذكيراً - مع إشعار Push لتذكيره بالرد (لو التاب مسكّرة عنده).
              </Typography>
            </Stack>
          </Stack>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              label="عدد دقايق التذكير"
              type="number"
              size="small"
              value={reminderMinutes}
              onChange={(e) => setReminderMinutes(e.target.value)}
              inputProps={{ min: 1, max: 120 }}
              sx={{ maxWidth: 220, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="تأخير طلب الصورة/الفاتورة (دقيقة)"
              type="number"
              size="small"
              value={photoDelayMinutes}
              onChange={(e) => setPhotoDelayMinutes(e.target.value)}
              inputProps={{ min: 0, max: 240 }}
              sx={{ maxWidth: 240, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="تأخير طلب التقييم (دقيقة)"
              type="number"
              size="small"
              value={ratingDelayMinutes}
              onChange={(e) => setRatingDelayMinutes(e.target.value)}
              inputProps={{ min: 0, max: 240 }}
              sx={{ maxWidth: 220, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="تأخير سؤال انتهاء الزيارة (دقيقة)"
              type="number"
              size="small"
              value={visitEndDelayMinutes}
              onChange={(e) => setVisitEndDelayMinutes(e.target.value)}
              inputProps={{ min: 0, max: 240 }}
              sx={{ maxWidth: 240, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
          </Stack>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              label="نقاط مسح الـ QR (الزيارة)"
              type="number"
              size="small"
              value={qrVisitPoints}
              onChange={(e) => setQrVisitPoints(e.target.value)}
              inputProps={{ min: 0 }}
              sx={{ flex: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="نقاط صورة الفاتورة"
              type="number"
              size="small"
              value={invoicePhotoPoints}
              onChange={(e) => setInvoicePhotoPoints(e.target.value)}
              inputProps={{ min: 0 }}
              sx={{ flex: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="نقاط لكل 10 من قيمة الفاتورة"
              type="number"
              size="small"
              value={invoicePointsPer10}
              onChange={(e) => setInvoicePointsPer10(e.target.value)}
              inputProps={{ min: 0 }}
              sx={{ flex: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
          </Stack>

          <TextField
            label="نص رسالة طلب الصورة / الفاتورة (اختياري — المتاح: {customerName}، {estName})"
            size="small"
            multiline
            rows={2}
            fullWidth
            value={mealPhotoRequestMsg}
            onChange={(e) => setMealPhotoRequestMsg(e.target.value)}
            placeholder="اتركه فارغاً لاستخدام النص الافتراضي"
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
          />
          <TextField
            label="نص رسالة طلب التقييم (اختياري — المتاح: {customerName}، {estName})"
            size="small"
            multiline
            rows={2}
            fullWidth
            value={ratingRequestMsg}
            onChange={(e) => setRatingRequestMsg(e.target.value)}
            placeholder="اتركه فارغاً لاستخدام النص الافتراضي"
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
          />
          <TextField
            label="نص رسالة انتهاء الزيارة (اختياري — المتاح: {customerName}، {estName})"
            size="small"
            multiline
            rows={2}
            fullWidth
            value={visitEndCheckMsg}
            onChange={(e) => setVisitEndCheckMsg(e.target.value)}
            placeholder="اتركه فارغاً لاستخدام النص الافتراضي"
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
          />

          <TextField
            label="عنوان إشعار الرسالة الجديدة"
            size="small"
            fullWidth
            value={notificationTitle}
            onChange={(e) => setNotificationTitle(e.target.value)}
            placeholder="عندك رسالة جديدة 🔔"
            inputProps={{ maxLength: 60 }}
            helperText="بيظهر كعنوان إشعار الجوال (Push) لما يوصل رد من البوت والتاب مسكّرة"
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
          />

          {reminderError && (
            <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
              {reminderError}
            </Typography>
          )}

          <Stack direction="row" spacing={1.5} alignItems="center">
            <Button
              variant="contained"
              disabled={reminderSaving}
              onClick={handleSaveReminder}
              sx={{
                backgroundColor: tokens.ink,
                color: tokens.paper,
                fontFamily: '"Cairo"',
                fontWeight: 600,
                borderRadius: "10px",
                px: 2.5,
                "&:hover": { backgroundColor: tokens.inkSoft || tokens.ink },
              }}
            >
              {reminderSaving ? "جاري الحفظ…" : "حفظ الإعدادات"}
            </Button>
            {reminderSaved && (
              <Typography variant="caption" sx={{ color: "success.main", fontWeight: 700 }}>
                تم الحفظ ✅
              </Typography>
            )}
          </Stack>
        </Stack>
      </Paper>

      {/* الهيدر العلوي */}
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={2}>
        <Stack spacing={0.5}>
          <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 800, fontSize: "1.25rem", letterSpacing: "-0.02em" }}>
            الفروع
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.85rem" }}>
            لو المنشأة إلها أكتر من فرع، كل فرع ممكن يكون إله رقم واتساب مستقل.
          </Typography>
        </Stack>
        <Button
          onClick={openAddDialog}
          variant="contained"
          startIcon={<AddRoundedIcon />}
          sx={{
            backgroundColor: tokens.ink,
            color: tokens.paper,
            fontFamily: '"Cairo"',
            fontWeight: 600,
            borderRadius: "12px",
            px: 2.5,
            boxShadow: "0 4px 14px rgba(0,0,0,0.12)",
            transition: "all 0.2s ease",
            "&:hover": { backgroundColor: tokens.inkSoft || tokens.ink, boxShadow: "0 6px 18px rgba(0,0,0,0.18)" },
            alignSelf: { xs: "flex-start", sm: "center" },
          }}
        >
          فرع جديد
        </Button>
      </Stack>

      {error && (
        <Typography variant="body2" sx={{ color: "error.main", fontWeight: 600 }}>
          {error}
        </Typography>
      )}

      {/* جدول الفروع بتصميم Glassmorphism */}
      <Paper elevation={0} sx={cardStyle}>
        <Box sx={{ overflowX: "auto" }}>
          <Table sx={{ minWidth: 650 }}>
            <TableHead>
              <TableRow sx={{ "& th": { borderBottom: `1px solid ${tokens.hairline || "rgba(0,0,0,0.08)"}`, color: tokens.muted, fontWeight: 600, fontSize: "0.8rem" } }}>
                <TableCell>الفرع</TableCell>
                <TableCell>المدينة</TableCell>
                <TableCell>العنوان</TableCell>
                <TableCell>رقم الواتساب</TableCell>
                <TableCell>الحالة</TableCell>
                <TableCell align="left">إجراءات</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary", fontFamily: '"Cairo"' }}>
                    جاري التحميل…
                  </TableCell>
                </TableRow>
              )}
              {!loading && branches.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 5, color: "text.secondary", fontFamily: '"Cairo"' }}>
                    ما في فروع مسجّلة بعد — انقر "فرع جديد" لإضافة أول فرع
                  </TableCell>
                </TableRow>
              )}
              {branches.map((b) => (
                <TableRow
                  key={b._id}
                  sx={{
                    transition: "background-color 0.15s ease",
                    "&:hover": { backgroundColor: "rgba(0,0,0,0.02)" },
                    "&:last-child td": { borderBottom: "none" },
                  }}
                >
                  <TableCell>
                    <Stack direction="row" spacing={1.2} alignItems="center">
                      <StorefrontRoundedIcon fontSize="small" sx={{ color: tokens.muted }} />
                      <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.92rem" }}>
                        {b.name}
                      </Typography>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ color: "text.secondary", fontFamily: '"Cairo"', fontSize: "0.85rem" }}>
                    {b.city || "—"}
                  </TableCell>
                  <TableCell sx={{ color: "text.secondary", fontSize: "0.85rem", fontFamily: '"Cairo"' }}>
                    {b.address || "—"}
                  </TableCell>
                  <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 600, fontSize: "0.85rem" }}>
                    {b.whatsappNumber || "—"}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={b.isActive ? "فعّال" : "موقوف"}
                      onClick={() => handleToggleActive(b)}
                      sx={{
                        cursor: "pointer",
                        borderRadius: "8px",
                        fontWeight: 700,
                        fontSize: "0.72rem",
                        backgroundColor: b.isActive ? tokens.ink : "transparent",
                        color: b.isActive ? tokens.paper : tokens.muted,
                        border: `1px solid ${b.isActive ? tokens.ink : tokens.hairline || "rgba(0,0,0,0.1)"}`,
                      }}
                    />
                  </TableCell>
                  <TableCell align="left">
                    <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                      <Tooltip title="تعديل">
                        <IconButton
                          size="small"
                          onClick={() => openEditDialog(b)}
                          sx={{ color: tokens.muted, transition: "all 0.2s ease", "&:hover": { color: tokens.ink, backgroundColor: "rgba(0,0,0,0.04)" } }}
                        >
                          <EditRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="حذف">
                        <IconButton
                          size="small"
                          onClick={() => setConfirmDeleteId(b._id)}
                          sx={{ color: tokens.muted, transition: "all 0.2s ease", "&:hover": { color: "error.main", backgroundColor: "rgba(211,47,47,0.08)" } }}
                        >
                          <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Paper>

      {/* حوار إضافة/تعديل فرع */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        fullWidth
        maxWidth="xs"
        PaperProps={{
          sx: {
            borderRadius: "20px",
            p: 1,
            backdropFilter: "blur(16px)",
            background: (theme) =>
              theme.palette.mode === "dark" ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.95)",
            boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
          },
        }}
      >
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 700, pb: 1 }}>
          {editingId ? "تعديل فرع" : "فرع جديد"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {formError && (
              <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
                {formError}
              </Typography>
            )}
            <TextField
              label="اسم الفرع"
              size="small"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              fullWidth
              autoFocus
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="المدينة"
              size="small"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="العنوان"
              size="small"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="رقم واتساب مخصص (اختياري)"
              size="small"
              value={form.whatsappNumber}
              onChange={(e) => setForm((f) => ({ ...f, whatsappNumber: e.target.value }))}
              placeholder="لو تركته فاضي، بيستخدم رقم المنشأة العام"
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />

            <Stack spacing={1}>
              <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
                موقع الفرع (اختياري) - لمنع مسح كود الـQR من غير مكان الفرع
              </Typography>
              <Stack direction="row" spacing={1.5}>
                <TextField
                  label="خط العرض (Latitude)"
                  size="small"
                  fullWidth
                  value={form.latitude}
                  onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
                />
                <TextField
                  label="خط الطول (Longitude)"
                  size="small"
                  fullWidth
                  value={form.longitude}
                  onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
                />
              </Stack>
              <Button
                size="small"
                startIcon={<MyLocationRoundedIcon fontSize="small" />}
                onClick={handleUseCurrentLocation}
                disabled={locatingBranch}
                sx={{
                  alignSelf: "flex-start",
                  color: tokens.ink,
                  fontFamily: '"Cairo"',
                  fontWeight: 600,
                  textTransform: "none",
                }}
              >
                {locatingBranch ? "جاري تحديد موقعك…" : "استخدم موقعي الحالي (وأنت واقف بالفرع)"}
              </Button>
              {locationError && (
                <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
                  {locationError}
                </Typography>
              )}
              <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.75rem" }}>
                لو حددت الموقع، أي عميل يمسح كود الـQR بعيد كتير عن هاد الموقع (أكتر من ٣٠٠ متر تقريباً) ما رح تنحسب له زيارة/نقاط.
                اتركه فاضي لو مش بدك هاي الميزة.
              </Typography>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialogOpen(false)} sx={{ color: tokens.muted, borderRadius: "10px" }} disabled={saving}>
            إلغاء
          </Button>
          <Button
            onClick={handleSave}
            variant="contained"
            disabled={saving}
            sx={{
              backgroundColor: tokens.ink,
              color: tokens.paper,
              borderRadius: "10px",
              px: 2.5,
              fontWeight: 600,
              "&:hover": { backgroundColor: tokens.inkSoft || tokens.ink },
            }}
          >
            {saving ? "جاري الحفظ…" : "حفظ"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* تأكيد الحذف */}
      <Dialog
        open={Boolean(confirmDeleteId)}
        onClose={() => setConfirmDeleteId(null)}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: "20px",
            p: 1,
            backdropFilter: "blur(16px)",
            background: (theme) =>
              theme.palette.mode === "dark" ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.95)",
            boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
          },
        }}
      >
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>حذف الفرع؟</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: "text.secondary", fontFamily: '"Cairo"' }}>
            هذا الإجراء نهائي ومش قابل للتراجع.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmDeleteId(null)} sx={{ color: tokens.muted, borderRadius: "10px" }}>
            إلغاء
          </Button>
          <Button onClick={handleDelete} variant="contained" color="error" sx={{ borderRadius: "10px", px: 2.5, fontWeight: 600 }}>
            حذف
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}