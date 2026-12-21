import { useEffect, useState, useCallback } from "react";
import { useParams } from "react-router-dom";
import {
  Box,
  Paper,
  Stack,
  Tabs,
  Tab,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Typography,
  Chip,
  IconButton,
  Tooltip,
  Dialog,
  DialogContent,
  TextField,
  Button,
  Grid,
  MenuItem,
} from "@mui/material";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import { SectionHeader } from "../components/SectionHeader";
import { tokens } from "../theme/theme";
import { mealPhotosApi } from "../api/mealPhotos";
import { getCached, setCached } from "../utils/dataCache";
import { feedbackApi } from "../api/feedback";
import { establishmentsApi } from "../api/establishments";
import { resolveImageUrl } from "../api/uploads";

function fmtDateTime(d) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString("ar-EG", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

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
  "&:hover": {
    boxShadow: "0 14px 40px -12px rgba(0,0,0,0.08)",
  },
};

export default function CustomerFollowUps() {
  const { establishmentId } = useParams();
  const [tab, setTab] = useState("photos");

  const [photos, setPhotos] = useState(() => getCached(`mealPhotos:${establishmentId}`) ?? []);
  const [feedbackList, setFeedbackList] = useState(() => getCached(`followUpFeedback:${establishmentId}`) ?? []);
  const [loading, setLoading] = useState(() => getCached(`mealPhotos:${establishmentId}`) === undefined);
  const [previewImage, setPreviewImage] = useState(null);
  const [error, setError] = useState("");

  const [points, setPoints] = useState(
    () =>
      getCached(`engagementPoints:${establishmentId}`) ?? {
        signup: 50,
        visit: 20,
        mealPhoto: 10,
        invoicePhoto: 0,
        invoicePointsPer10: 0,
        rating: 5,
        complaint: 5,
        visitEnd: 0,
      }
  );
  const [pointsSaving, setPointsSaving] = useState(false);
  const [pointsSaved, setPointsSaved] = useState(false);

  const [timings, setTimings] = useState({
    photoRequestDelayMinutes: 15,
    ratingRequestDelayMinutes: 15,
    visitEndCheckDelayMinutes: 5,
    stallReminderMinutes: 7,
  });
  const [botMessages, setBotMessages] = useState({
    mealPhotoRequest: "",
    mealPhotoExpectedReply: "",
    mealPhotoReplyAfter: "",
    ratingRequest: "",
    ratingExpectedReply: "",
    ratingReplyAfter: "",
    visitEndCheck: "",
    visitEndExpectedReply: "",
    visitEndReplyAfter: "",
  });
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleSaved, setScheduleSaved] = useState(false);

  const [supportSettings, setSupportSettings] = useState({
    mode: "support",
    knowledgeFileName: "",
    knowledgeText: "",
  });
  const [supportSaving, setSupportSaving] = useState(false);
  const [supportSaved, setSupportSaved] = useState(false);

  const load = useCallback(() => {
    if (!establishmentId) return;
    setError("");
    Promise.all([
      mealPhotosApi.list(establishmentId).catch(() => []),
      feedbackApi.list(establishmentId).catch(() => []),
      establishmentsApi.get(establishmentId).catch(() => null),
    ])
      .then(([mp, fb, est]) => {
        setPhotos(mp || []);
        setFeedbackList(fb || []);
        setCached(`mealPhotos:${establishmentId}`, mp || []);
        setCached(`followUpFeedback:${establishmentId}`, fb || []);
        if (est?.engagementPoints) {
          const pts = {
            signup: est.engagementPoints.signup ?? 50,
            visit: est.engagementPoints.visit ?? 20,
            mealPhoto: est.engagementPoints.mealPhoto ?? 10,
            invoicePhoto: est.engagementPoints.invoicePhoto ?? 0,
            invoicePointsPer10: est.engagementPoints.invoicePointsPer10 ?? 0,
            rating: est.engagementPoints.rating ?? 5,
            complaint: est.engagementPoints.complaint ?? 5,
            visitEnd: est.engagementPoints.visitEnd ?? 0,
          };
          setPoints(pts);
          setCached(`engagementPoints:${establishmentId}`, pts);
        }
        if (est?.botTimings) {
          setTimings({
            photoRequestDelayMinutes: est.botTimings.photoRequestDelayMinutes ?? 15,
            ratingRequestDelayMinutes: est.botTimings.ratingRequestDelayMinutes ?? 15,
            visitEndCheckDelayMinutes: est.botTimings.visitEndCheckDelayMinutes ?? 5,
            stallReminderMinutes: est.botTimings.stallReminderMinutes ?? 7,
          });
        }
        if (est?.botMessages) {
          setBotMessages({
            mealPhotoRequest: est.botMessages.mealPhotoRequest || "",
            mealPhotoExpectedReply: est.botMessages.mealPhotoExpectedReply || "",
            mealPhotoReplyAfter: est.botMessages.mealPhotoReplyAfter || "",
            ratingRequest: est.botMessages.ratingRequest || "",
            ratingExpectedReply: est.botMessages.ratingExpectedReply || "",
            ratingReplyAfter: est.botMessages.ratingReplyAfter || "",
            visitEndCheck: est.botMessages.visitEndCheck || "",
            visitEndExpectedReply: est.botMessages.visitEndExpectedReply || "",
            visitEndReplyAfter: est.botMessages.visitEndReplyAfter || "",
          });
        }
        if (est?.supportSettings) {
          setSupportSettings({
            mode: est.supportSettings.mode === "ai" ? "ai" : "support",
            knowledgeFileName: est.supportSettings.knowledgeFileName || "",
            knowledgeText: est.supportSettings.knowledgeText || "",
          });
        }
      })
      .catch((err) => setError(err.message || "تعذّر جلب البيانات"))
      .finally(() => setLoading(false));
  }, [establishmentId]);

  useEffect(() => {
    load();
  }, [load]);

  async function savePoints() {
    setPointsSaving(true);
    setPointsSaved(false);
    try {
      await establishmentsApi.update(establishmentId, {
        engagementPoints: {
          signup: Number(points.signup) || 0,
          visit: Number(points.visit) || 0,
          mealPhoto: Number(points.mealPhoto) || 0,
          invoicePhoto: Number(points.invoicePhoto) || 0,
          invoicePointsPer10: Number(points.invoicePointsPer10) || 0,
          rating: Number(points.rating) || 0,
          complaint: Number(points.complaint) || 0,
          visitEnd: Number(points.visitEnd) || 0,
        },
      });
      setPointsSaved(true);
      setTimeout(() => setPointsSaved(false), 2500);
    } catch (err) {
      setError(err.message || "تعذّر حفظ إعدادات النقاط");
    } finally {
      setPointsSaving(false);
    }
  }

  async function saveScheduleAndMessages() {
    setScheduleSaving(true);
    setScheduleSaved(false);
    setError("");
    try {
      await establishmentsApi.update(establishmentId, {
        botTimings: {
          photoRequestDelayMinutes: Math.max(0, Math.min(240, Number(timings.photoRequestDelayMinutes) || 0)),
          ratingRequestDelayMinutes: Math.max(0, Math.min(240, Number(timings.ratingRequestDelayMinutes) || 0)),
          visitEndCheckDelayMinutes: Math.max(0, Math.min(240, Number(timings.visitEndCheckDelayMinutes) || 0)),
          stallReminderMinutes: Math.max(1, Math.min(120, Number(timings.stallReminderMinutes) || 7)),
        },
        botMessages: {
          mealPhotoRequest: botMessages.mealPhotoRequest.trim(),
          mealPhotoExpectedReply: botMessages.mealPhotoExpectedReply.trim(),
          mealPhotoReplyAfter: botMessages.mealPhotoReplyAfter.trim(),
          ratingRequest: botMessages.ratingRequest.trim(),
          ratingExpectedReply: botMessages.ratingExpectedReply.trim(),
          ratingReplyAfter: botMessages.ratingReplyAfter.trim(),
          visitEndCheck: botMessages.visitEndCheck.trim(),
          visitEndExpectedReply: botMessages.visitEndExpectedReply.trim(),
          visitEndReplyAfter: botMessages.visitEndReplyAfter.trim(),
        },
        engagementPoints: {
          mealPhoto: Math.max(0, Number(points.mealPhoto) || 0),
          rating: Math.max(0, Number(points.rating) || 0),
          visitEnd: Math.max(0, Number(points.visitEnd) || 0),
        },
      });
      setScheduleSaved(true);
      setTimeout(() => setScheduleSaved(false), 2500);
    } catch (err) {
      setError(err.message || "تعذّر حفظ الرسائل المجدولة");
    } finally {
      setScheduleSaving(false);
    }
  }

  async function handleKnowledgeFileUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      setSupportSettings((s) => ({
        ...s,
        knowledgeFileName: file.name,
        knowledgeText: text.slice(0, 50000),
      }));
    } catch {
      setError("تعذّر قراءة الملف المرفق");
    }
  }

  async function saveSupportSettings() {
    setSupportSaving(true);
    setSupportSaved(false);
    setError("");
    try {
      await establishmentsApi.update(establishmentId, { supportSettings });
      setSupportSaved(true);
      setTimeout(() => setSupportSaved(false), 2500);
    } catch (err) {
      setError(err.message || "تعذّر حفظ إعدادات الدعم والـ AI");
    } finally {
      setSupportSaving(false);
    }
  }

  return (
    <Stack spacing={3.5}>
      {/* الهيدر العلوي */}
      <Stack spacing={0.5}>
        <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 800, fontSize: "1.25rem", letterSpacing: "-0.02em" }}>
          متابعة تفاعلات العملاء
        </Typography>
        <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.85rem" }}>
          سجل الصور، التقييمات، وإعدادات مكافآت النقاط والرسائل المجدولة للمنشأة.
        </Typography>
      </Stack>

      {/* إعدادات نقاط التفاعل عبر البوت */}
      <Paper elevation={0} sx={cardStyle}>
        <SectionHeader title="إعدادات مكافآت النقاط التلقائية" />
        <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.8rem", mt: 0.5, mb: 2, display: "block" }}>
          نقاط التسجيل والزيارة والفاتورة والشكوى. نقاط صورة الوجبة والتقييم وإنهاء الزيارة تُحدد مع كل رسالة مجدولة بالأسفل.
        </Typography>

        <Box sx={{ overflow: "hidden" }}>
          <Grid container spacing={2}>
            {/* نقاط إنشاء حساب */}
            <Grid item xs={12} sm={6} md={2.4}>
              <Stack spacing={0.8}>
                <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.82rem", color: "text.primary" }}>
                  نقاط التسجيل
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  value={points.signup}
                  onChange={(e) => setPoints((p) => ({ ...p, signup: e.target.value }))}
                  helperText="عند التسجيل لأول مرة"
                  FormHelperTextProps={{ sx: { textAlign: "right", mx: 0 } }}
                  inputProps={{ style: { textAlign: "right" } }}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
                />
              </Stack>
            </Grid>

            {/* نقاط تسجيل الزيارة */}
            <Grid item xs={12} sm={6} md={2.4}>
              <Stack spacing={0.8}>
                <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.82rem", color: "text.primary" }}>
                  نقاط الزيارة
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  value={points.visit}
                  onChange={(e) => setPoints((p) => ({ ...p, visit: e.target.value }))}
                  helperText="عند كل زيارة جديدة"
                  FormHelperTextProps={{ sx: { textAlign: "right", mx: 0 } }}
                  inputProps={{ style: { textAlign: "right" } }}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
                />
              </Stack>
            </Grid>

            {/* نقاط إرسال ملاحظة/شكوى */}
            <Grid item xs={12} sm={6} md={2.4}>
              <Stack spacing={0.8}>
                <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.82rem", color: "text.primary" }}>
                  نقاط الشكوى
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  value={points.complaint}
                  onChange={(e) => setPoints((p) => ({ ...p, complaint: e.target.value }))}
                  helperText="عند التقييم المنخفض (1-2)"
                  FormHelperTextProps={{ sx: { textAlign: "right", mx: 0 } }}
                  inputProps={{ style: { textAlign: "right" } }}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
                />
              </Stack>
            </Grid>

            <Grid item xs={12} sm={6} md={2.4}>
              <Stack spacing={0.8}>
                <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.82rem", color: "text.primary" }}>
                  نقاط صورة الفاتورة
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  value={points.invoicePhoto}
                  onChange={(e) => setPoints((p) => ({ ...p, invoicePhoto: e.target.value }))}
                  helperText="نقاط إضافية لصورة الفاتورة"
                  FormHelperTextProps={{ sx: { textAlign: "right", mx: 0 } }}
                  inputProps={{ style: { textAlign: "right" } }}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
                />
              </Stack>
            </Grid>

            <Grid item xs={12} sm={6} md={2.4}>
              <Stack spacing={0.8}>
                <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.82rem", color: "text.primary" }}>
                  نقاط لكل 10 من الفاتورة
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  value={points.invoicePointsPer10}
                  onChange={(e) => setPoints((p) => ({ ...p, invoicePointsPer10: e.target.value }))}
                  helperText="حسب قيمة الفاتورة المرفقة"
                  FormHelperTextProps={{ sx: { textAlign: "right", mx: 0 } }}
                  inputProps={{ style: { textAlign: "right" } }}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
                />
              </Stack>
            </Grid>
          </Grid>
        </Box>

        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 3 }}>
          <Button
            variant="contained"
            startIcon={<SaveRoundedIcon fontSize="small" />}
            disabled={pointsSaving}
            onClick={savePoints}
            sx={{
              borderRadius: "10px",
              px: 2.5,
              py: 0.8,
            }}
          >
            {pointsSaving ? "جاري الحفظ..." : "حفظ إعدادات النقاط"}
          </Button>
          {pointsSaved && (
            <Typography variant="caption" sx={{ color: "success.main", fontWeight: 700 }}>
              تم حفظ التعديلات بنجاح ✅
            </Typography>
          )}
        </Stack>
      </Paper>

      {/* الرسائل المجدولة، أوقات خروجها، والرد المنتظر من العميل */}
      <Paper elevation={0} sx={cardStyle}>
        <SectionHeader title="الرسائل المجدولة وأوقات الإرسال والردود المنتظرة" />
        <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.8rem", mt: 0.5, mb: 2.5, display: "block" }}>
          لكل رسالة: النص، وقت الظهور، الرد المنتظر، الرد الذي نرسله بعد رد العميل، ونقاط المكافأة. اترك النص فارغاً ليبقى الافتراضي. المتغيرات: {"{customerName}"} {"{estName}"} {"{points}"} {"{balance}"} وفي إنهاء الزيارة أيضاً {"{total}"}.
        </Typography>

        <Stack spacing={2.5}>
          {[
            {
              step: "المرحلة ١: طلب صورة الوجبة / الفاتورة",
              hint: "إذا رد العميل بدون صورة نرسل له نص «الرد المنتظر». النقاط تُمنح عند استلام الصورة.",
              delayLabel: "تخرج بعد مسح QR بـ (دقيقة)",
              delayKey: "photoRequestDelayMinutes",
              msgKey: "mealPhotoRequest",
              expectedKey: "mealPhotoExpectedReply",
              replyAfterKey: "mealPhotoReplyAfter",
              pointsKey: "mealPhoto",
            },
            {
              step: "المرحلة ٢: طلب التقييم والملاحظات",
              hint: "أي نص من العميل يُقبل كملاحظة أو تقييم. النقاط تُمنح عند الرد (التقييم المنخفض 1–2 يأخذ نقاط الشكوى بالأعلى).",
              delayLabel: "تخرج بعد المرحلة السابقة بـ (دقيقة)",
              delayKey: "ratingRequestDelayMinutes",
              msgKey: "ratingRequest",
              expectedKey: "ratingExpectedReply",
              replyAfterKey: "ratingReplyAfter",
              pointsKey: "rating",
            },
            {
              step: "المرحلة ٣: سؤال انتهاء الزيارة",
              hint: "كلمة «نعم» مقبولة دائماً. أضف كلمات قصيرة أخرى مفصولة بفاصلة (مثل: خلصت، تمام). إذا الرد غير مناسب نرسل نص الرد المنتظر.",
              delayLabel: "تخرج بعد التقييم بـ (دقيقة)",
              delayKey: "visitEndCheckDelayMinutes",
              msgKey: "visitEndCheck",
              expectedKey: "visitEndExpectedReply",
              replyAfterKey: "visitEndReplyAfter",
              pointsKey: "visitEnd",
            },
          ].map((item) => (
            <Box
              key={item.delayKey}
              sx={{
                p: 2,
                borderRadius: "14px",
                border: "1px solid #E2E8F0",
                bgcolor: "#F8FAFC",
              }}
            >
              <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "flex-start" }} spacing={1.5} mb={1.5}>
                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: "0.9rem", color: "text.primary" }}>{item.step}</Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.4 }}>
                    {item.hint}
                  </Typography>
                </Box>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                  <TextField
                    size="small"
                    type="number"
                    label={item.delayLabel}
                    value={timings[item.delayKey]}
                    onChange={(e) => setTimings((t) => ({ ...t, [item.delayKey]: e.target.value }))}
                    inputProps={{ min: 0, max: 240 }}
                    sx={{ minWidth: 220, bgcolor: "#fff" }}
                  />
                  <TextField
                    size="small"
                    type="number"
                    label="نقاط المكافأة"
                    value={points[item.pointsKey]}
                    onChange={(e) => setPoints((p) => ({ ...p, [item.pointsKey]: e.target.value }))}
                    inputProps={{ min: 0 }}
                    sx={{ minWidth: 140, bgcolor: "#fff" }}
                  />
                </Stack>
              </Stack>
              <Stack spacing={1.5}>
                <TextField
                  fullWidth
                  size="small"
                  multiline
                  rows={2}
                  label="نص الرسالة (اتركه فارغاً للنص الافتراضي)"
                  value={botMessages[item.msgKey]}
                  onChange={(e) => setBotMessages((m) => ({ ...m, [item.msgKey]: e.target.value }))}
                  sx={{ bgcolor: "#fff" }}
                />
                <TextField
                  fullWidth
                  size="small"
                  multiline
                  rows={2}
                  label="الرد المنتظر من العميل"
                  value={botMessages[item.expectedKey]}
                  onChange={(e) => setBotMessages((m) => ({ ...m, [item.expectedKey]: e.target.value }))}
                  sx={{ bgcolor: "#fff" }}
                />
                <TextField
                  fullWidth
                  size="small"
                  multiline
                  rows={2}
                  label="الرد بعد رد العميل (اتركه فارغاً للنص الافتراضي)"
                  value={botMessages[item.replyAfterKey]}
                  onChange={(e) => setBotMessages((m) => ({ ...m, [item.replyAfterKey]: e.target.value }))}
                  sx={{ bgcolor: "#fff" }}
                />
              </Stack>
            </Box>
          ))}

          <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} spacing={2}>
            <TextField
              size="small"
              type="number"
              label="تذكير عدم الرد بعد (دقيقة)"
              value={timings.stallReminderMinutes}
              onChange={(e) => setTimings((t) => ({ ...t, stallReminderMinutes: e.target.value }))}
              inputProps={{ min: 1, max: 120 }}
              helperText="يعيد إرسال الرسالة تلقائياً إذا لم يرد العميل خلال هذه المدة"
              sx={{ minWidth: 260 }}
            />
          </Stack>
        </Stack>

        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 2.5 }}>
          <Button
            variant="contained"
            startIcon={<SaveRoundedIcon fontSize="small" />}
            disabled={scheduleSaving}
            onClick={saveScheduleAndMessages}
            sx={{ borderRadius: "10px", px: 2.5, py: 0.8 }}
          >
            {scheduleSaving ? "جاري الحفظ..." : "حفظ الرسائل والأزمنة"}
          </Button>
          {scheduleSaved && (
            <Typography variant="caption" sx={{ color: "success.main", fontWeight: 700 }}>
              تم حفظ الرسائل والأزمنة بنجاح ✅
            </Typography>
          )}
        </Stack>
      </Paper>

      {/* الرد على أسئلة واستفسارات المنشأة: دعم فني بشري أو AI بملف المعرفة */}
      <Paper elevation={0} sx={cardStyle}>
        <SectionHeader title="الرد على استفسارات المنشأة (دعم فني / AI)" />
        <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.8rem", mt: 0.5, mb: 2, display: "block" }}>
          حدّد كيف يتم الرد على أسئلة العملاء العامة حول المنشأة: عبر فريق الدعم الفني أو عبر الذكاء الاصطناعي باستخدام ملف معلومات تزوّده به.
        </Typography>

        <Stack spacing={2}>
          <TextField
            select
            size="small"
            label="طريقة الرد على استفسارات العملاء"
            value={supportSettings.mode}
            onChange={(e) => setSupportSettings((s) => ({ ...s, mode: e.target.value }))}
            sx={{ maxWidth: 360 }}
          >
            <MenuItem value="support">دعم فني بشري (يتولى فريق المنشأة الرد)</MenuItem>
            <MenuItem value="ai">ذكاء اصطناعي (AI يرد من ملف معلومات المنشأة)</MenuItem>
          </TextField>

          {supportSettings.mode === "ai" && (
            <Stack spacing={1.5} sx={{ p: 2, borderRadius: "14px", border: "1px solid #E2E8F0", bgcolor: "#F8FAFC" }}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
                <Button component="label" variant="outlined" size="small" startIcon={<UploadFileRoundedIcon />}>
                  {supportSettings.knowledgeFileName ? `تغيير الملف (${supportSettings.knowledgeFileName})` : "رفع ملف معلومات المنشأة (.txt / .md / .csv / .json)"}
                  <input type="file" accept=".txt,.md,.csv,.json" hidden onChange={handleKnowledgeFileUpload} />
                </Button>
                {supportSettings.knowledgeFileName && (
                  <Chip size="small" label={supportSettings.knowledgeFileName} color="primary" variant="outlined" />
                )}
              </Stack>

              <TextField
                fullWidth
                size="small"
                multiline
                rows={4}
                label="محتوى ملف المعرفة الذي سيجيب منه الـ AI"
                placeholder="أدخل أو ارفع معلومات المنشأة (ساعات العمل، الفروع، الأسعار، الأسئلة الشائعة، سياسة التوصيل...)"
                value={supportSettings.knowledgeText}
                onChange={(e) => setSupportSettings((s) => ({ ...s, knowledgeText: e.target.value }))}
                sx={{ bgcolor: "#fff" }}
              />
            </Stack>
          )}

          <Stack direction="row" spacing={1.5} alignItems="center">
            <Button
              variant="contained"
              startIcon={<SaveRoundedIcon fontSize="small" />}
              disabled={supportSaving}
              onClick={saveSupportSettings}
              sx={{ borderRadius: "10px", px: 2.5, py: 0.8 }}
            >
              {supportSaving ? "جاري الحفظ..." : "حفظ إعدادات الدعم والـ AI"}
            </Button>
            {supportSaved && (
              <Typography variant="caption" sx={{ color: "success.main", fontWeight: 700 }}>
                تم حفظ إعدادات الرد بنجاح ✅
              </Typography>
            )}
          </Stack>
        </Stack>
      </Paper>

      {/* التبويبات */}
      <Tabs
        value={tab}
        onChange={(e, v) => setTab(v)}
        sx={{
          minHeight: 0,
          backgroundColor: (theme) =>
            theme.palette.mode === "dark" ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.03)",
          p: "4px",
          borderRadius: "14px",
          width: "fit-content",
          "& .MuiTabs-indicator": { display: "none" },
          "& .MuiTab-root": {
            fontFamily: '"Cairo"',
            fontWeight: 700,
            fontSize: "0.85rem",
            minHeight: 0,
            py: 0.8,
            px: 2.5,
            borderRadius: "10px",
            color: tokens.muted,
            transition: "all 0.25s ease",
            "&.Mui-selected": {
              backgroundColor: "primary.main",
              color: "primary.contrastText",
              boxShadow: "0 2px 10px rgba(0,0,0,0.15)",
            },
          },
        }}
      >
        <Tab value="photos" label="صور الوجبات المرسلة" />
        <Tab value="feedback" label="آراء وتقييمات العملاء" />
      </Tabs>

      {error && (
        <Typography variant="body2" sx={{ color: "error.main", fontWeight: 600 }}>
          {error}
        </Typography>
      )}

      {/* جدول صور الوجبات */}
      {tab === "photos" && (
        <Paper elevation={0} sx={cardStyle}>
          <SectionHeader title="سجل صور الوجبات" />
          <Box sx={{ overflowX: "auto", mt: 2 }}>
            <Table sx={{ minWidth: 650 }}>
              <TableHead>
                <TableRow sx={{ "& th": { borderBottom: `1px solid ${tokens.hairline || "rgba(0,0,0,0.08)"}`, color: tokens.muted, fontWeight: 600, fontSize: "0.8rem" } }}>
                  <TableCell>اسم العميل</TableCell>
                  <TableCell>رقم الواتساب</TableCell>
                  <TableCell>الصورة</TableCell>
                  <TableCell>رقم الطاولة</TableCell>
                  <TableCell align="center">النقاط المكتسبة</TableCell>
                  <TableCell>تاريخ الإرسال</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <Typography variant="body2" sx={{ color: "text.secondary", textAlign: "center", py: 3, fontFamily: '"Cairo"' }}>
                        جاري تحميل الصور…
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : photos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <Typography variant="body2" sx={{ color: "text.secondary", textAlign: "center", py: 4, fontFamily: '"Cairo"' }}>
                        لا توجد صور وجبات مشاركة حتى الآن
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  photos.map((p) => (
                    <TableRow
                      key={p._id}
                      sx={{
                        transition: "background-color 0.15s ease",
                        "&:hover": { backgroundColor: "rgba(0,0,0,0.02)" },
                        "&:last-child td": { borderBottom: "none" },
                      }}
                    >
                      <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>
                        {p.customerId?.name || "عميل غير مسجل"}
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.8} alignItems="center">
                          <WhatsAppIcon fontSize="small" sx={{ color: "#25D366" }} />
                          <Typography variant="body2" sx={{ fontFamily: '"Cairo"', fontWeight: 600 }}>
                            {p.customerId?.phone || "—"}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Tooltip title="معاينة صورة الوجبة">
                          <IconButton
                            size="small"
                            onClick={() => setPreviewImage(resolveImageUrl(p.imageUrl))}
                            sx={{ color: tokens.ink, transition: "all 0.2s ease", "&:hover": { backgroundColor: "rgba(0,0,0,0.05)" } }}
                          >
                            <ImageRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600, fontFamily: '"Cairo"' }}>
                          {p.tableNumber ? `طاولة #${p.tableNumber}` : "—"}
                        </Typography>
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          size="small"
                          label={`+${p.pointsAwarded ?? 0} نقطة`}
                          sx={{
                            borderRadius: "8px",
                            backgroundColor: tokens.surfaceAlt || "rgba(0,0,0,0.04)",
                            fontFamily: '"Cairo"',
                            fontWeight: 700,
                            fontSize: "0.78rem",
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ color: "text.secondary", fontSize: "0.8rem" }}>
                          {fmtDateTime(p.createdAt)}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Box>
        </Paper>
      )}

      {/* جدول التقييمات */}
      {tab === "feedback" && (
        <Paper elevation={0} sx={cardStyle}>
          <SectionHeader title="سجل تقييمات وآراء العملاء" />
          <Box sx={{ overflowX: "auto", mt: 2 }}>
            <Table sx={{ minWidth: 650 }}>
              <TableHead>
                <TableRow sx={{ "& th": { borderBottom: `1px solid ${tokens.hairline || "rgba(0,0,0,0.08)"}`, color: tokens.muted, fontWeight: 600, fontSize: "0.8rem" } }}>
                  <TableCell>اسم العميل</TableCell>
                  <TableCell>رقم الواتساب</TableCell>
                  <TableCell align="center">درجة التقييم</TableCell>
                  <TableCell>الملاحظات / الرأي</TableCell>
                  <TableCell>تاريخ التقييم</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Typography variant="body2" sx={{ color: "text.secondary", textAlign: "center", py: 3, fontFamily: '"Cairo"' }}>
                        جاري تحميل التقييمات…
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : feedbackList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Typography variant="body2" sx={{ color: "text.secondary", textAlign: "center", py: 4, fontFamily: '"Cairo"' }}>
                        لا توجد تقييمات مسجلة حتى الآن
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  feedbackList.map((f) => (
                    <TableRow
                      key={f._id}
                      sx={{
                        transition: "background-color 0.15s ease",
                        "&:hover": { backgroundColor: "rgba(0,0,0,0.02)" },
                        "&:last-child td": { borderBottom: "none" },
                      }}
                    >
                      <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>
                        {f.customerId?.name || "عميل غير مسجل"}
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.8} alignItems="center">
                          <WhatsAppIcon fontSize="small" sx={{ color: "#25D366" }} />
                          <Typography variant="body2" sx={{ fontFamily: '"Cairo"', fontWeight: 600 }}>
                            {f.customerId?.phone || "—"}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell align="center">
                        {f.ratingValue ? (
                          <Chip
                            size="small"
                            label={`${f.ratingValue} / 5`}
                            sx={{
                              borderRadius: "8px",
                              backgroundColor: f.ratingValue >= 3 ? "rgba(46, 125, 50, 0.08)" : "rgba(211, 47, 47, 0.08)",
                              color: f.ratingValue >= 3 ? "success.main" : "error.main",
                              fontWeight: 700,
                              fontFamily: '"Cairo"',
                              fontSize: "0.78rem",
                            }}
                          />
                        ) : (
                          <Typography variant="caption" sx={{ color: "text.secondary" }}>
                            —
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 300 }}>
                        <Typography variant="body2" sx={{ fontFamily: '"Cairo"', fontSize: "0.85rem" }}>
                          {f.message ? `«${f.message}»` : "—"}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ color: "text.secondary", fontSize: "0.8rem" }}>
                          {fmtDateTime(f.createdAt)}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Box>
        </Paper>
      )}

      {/* نافذة معاينة الصورة */}
      <Dialog
        open={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: "20px",
            p: 1.5,
            backdropFilter: "blur(16px)",
            background: (theme) =>
              theme.palette.mode === "dark" ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.95)",
            boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
          },
        }}
      >
        <DialogContent sx={{ p: 0.5 }}>
          {previewImage && (
            <Box
              component="img"
              src={previewImage}
              alt="معاينة صورة الوجبة"
              sx={{ width: "100%", borderRadius: "14px", display: "block", maxHeight: "75vh", objectFit: "contain" }}
            />
          )}
        </DialogContent>
      </Dialog>
    </Stack>
  );
}