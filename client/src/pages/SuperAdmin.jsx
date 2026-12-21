import { useEffect, useState } from "react";
import { superAdminApi } from "../api/superAdmin";
import { getCached, setCached } from "../utils/dataCache";
import { Link as RouterLink } from "react-router-dom";
import {
  Box,
  Grid,
  Paper,
  Stack,
  Typography,
  Chip,
  Button,
  Avatar,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  IconButton,
  Tooltip,
} from "@mui/material";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import StorefrontRoundedIcon from "@mui/icons-material/StorefrontRounded";
import UploadRoundedIcon from "@mui/icons-material/UploadRounded";
import { StatCard, StatGrid } from "../components/StatCard";
import { SuperAdminHeader } from "../components/SuperAdminHeader";
import { TrendChart } from "../components/TrendChart";
import { tokens } from "../theme/theme";
import { useAuth } from "../auth/AuthContext";
import { uploadImage, resolveImageUrl } from "../api/uploads";

const CITIES = ["نابلس", "رام الله", "الخليل", "بيت لحم", "غزة", "القدس", "جنين", "طولكرم"];
const PLANS = ["تجريبي", "أساسي", "احترافي"];

const PLAN_STYLES = {
  "تجريبي": { fill: false, dashed: true },
  "أساسي": { fill: false, dashed: false },
  "احترافي": { fill: true, dashed: false },
};

const glassCardStyle = {
  p: 2.5,
  borderRadius: "16px",
  border: "1px solid #E2E8F0",
  backgroundColor: "#FFFFFF",
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
  transition: "box-shadow 0.2s ease-in-out",
  "&:hover": {
    boxShadow: "0 4px 12px rgba(15, 23, 42, 0.06)",
  },
};

function EstablishmentMark({ initial, plan }) {
  const s = PLAN_STYLES[plan] ?? PLAN_STYLES["أساسي"];
  return (
    <Box
      sx={{
        width: 42,
        height: 42,
        borderRadius: "12px",
        border: "1.5px solid #0F172A",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        flexShrink: 0,
        backgroundColor: s.fill ? "#0F172A" : "#F8FAFC",
        "&::before": s.dashed
          ? {
              content: '""',
              position: "absolute",
              inset: 3,
              borderRadius: "9px",
              border: "1px dashed #0F172A",
            }
          : undefined,
      }}
    >
      <Typography
        sx={{
          fontFamily: '"Cairo"',
          fontWeight: 700,
          fontSize: "1rem",
          color: s.fill ? "#FFFFFF" : "#0F172A",
        }}
      >
        {initial}
      </Typography>
    </Box>
  );
}

const SECTORS = ["Restaurants", "Retail", "Pharmacies", "Supermarkets", "Clinics", "Services"];
const CURRENCIES = ["ILS", "USD", "JOD", "SAR", "AED", "EUR"];
const EMPTY_EST_FORM = { name: "", city: CITIES[0], plan: "تجريبي", sector: "Restaurants", currencyCode: "ILS", logoUrl: null };

export default function SuperAdmin() {
  const { establishments, addEstablishment, deleteEstablishment, updateEstablishment } = useAuth();

  const totals = establishments.reduce(
    (acc, e) => ({
      totalEstablishments: acc.totalEstablishments + 1,
      totalCustomers: acc.totalCustomers + e.kpis.totalCustomers,
      pointsIssued: acc.pointsIssued + e.kpis.pointsIssued,
      atRiskCount: acc.atRiskCount + e.kpis.atRiskCount,
    }),
    { totalEstablishments: 0, totalCustomers: 0, pointsIssued: 0, atRiskCount: 0 }
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_EST_FORM);
  const [formError, setFormError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState("");

  const [platform, setPlatform] = useState(() => getCached("platformAnalytics") ?? null);
  useEffect(() => {
    superAdminApi
      .platformAnalytics()
      .then((data) => {
        setPlatform(data);
        setCached("platformAnalytics", data);
      })
      .catch(() => setPlatform(null));
  }, []);

  const [platformTrend, setPlatformTrend] = useState(() => getCached("platformTrend") ?? null);
  useEffect(() => {
    superAdminApi
      .platformTrend(14)
      .then((data) => {
        const trend = data?.trend ?? null;
        setPlatformTrend(trend);
        setCached("platformTrend", trend);
      })
      .catch(() => setPlatformTrend(null));
  }, []);

  function openAddDialog() {
    setEditingId(null);
    setForm(EMPTY_EST_FORM);
    setFormError("");
    setLogoError("");
    setDialogOpen(true);
  }

  function openEditDialog(e) {
    setEditingId(e.id);
    setForm({
      name: e.name || "",
      city: e.city || CITIES[0],
      plan: e.plan || "تجريبي",
      sector: e.sector || "Restaurants",
      currencyCode: e.currencyCode || "ILS",
      logoUrl: e.logoUrl || null,
    });
    setFormError("");
    setLogoError("");
    setDialogOpen(true);
  }

  async function handleLogoFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setLogoUploading(true);
    setLogoError("");
    try {
      const { url } = await uploadImage(file);
      setForm((f) => ({ ...f, logoUrl: url }));
    } catch (err) {
      setLogoError(err.message || "تعذّر رفع الشعار");
    } finally {
      setLogoUploading(false);
    }
  }

  function handleSave() {
    if (!form.name.trim()) {
      setFormError("اسم المنشأة إلزامي");
      return;
    }
    const payload = {
      name: form.name.trim(),
      city: form.city,
      plan: form.plan,
      sector: form.sector || "Restaurants",
      currencyCode: form.currencyCode || "ILS",
      logoUrl: form.logoUrl,
    };
    if (editingId) {
      updateEstablishment(editingId, payload);
    } else {
      addEstablishment(payload);
    }
    setDialogOpen(false);
  }

  return (
    <Box sx={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <SuperAdminHeader />

      <Box sx={{ maxWidth: 1440, mx: "auto", px: { xs: 2, sm: 3, md: 4 }, py: { xs: 2.5, sm: 3.5 } }}>
        <Stack spacing={3}>
          {/* Chart تحليلات أول شي بالصفحة */}
          <Paper elevation={0} sx={glassCardStyle}>
            <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "1.1rem", mb: 2 }}>
              الزيارات والعملاء الجدد (كل المنشآت) — آخر ١٤ يوم
            </Typography>
            <TrendChart
              data={(platformTrend || []).map((t) => ({ date: t.date, primary: t.visits, secondary: t.newCustomers }))}
              primaryLabel="زيارات"
              secondaryLabel="عملاء جدد"
            />
          </Paper>

          {/* الكروت الإحصائية الرئيسية */}
          <StatGrid columns={4}>
            <StatCard index="٠١" label="عدد المنشآت" value={totals.totalEstablishments.toLocaleString("ar")} />
            <StatCard
              index="٠٢"
              label="إجمالي العملاء (كل المنشآت)"
              value={totals.totalCustomers.toLocaleString("ar")}
            />
            <StatCard
              index="٠٣"
              label="نقاط صادرة إجمالية"
              value={totals.pointsIssued.toLocaleString("ar")}
              unit="نقطة"
            />
            <StatCard
              index="٠٤"
              label="معرّضون للفقد (الكل)"
              value={totals.atRiskCount.toLocaleString("ar")}
              delta="بحاجة لمتابعة"
              urgent
            />
          </StatGrid>

          {/* تحليلات سلوكية */}
          {platform && (
            <Box>
              <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 800, fontSize: "1.15rem", mb: 2 }}>
                تحليلات سلوكية (كل المنشآت)
              </Typography>
              <StatGrid columns={4}>
                <StatCard
                  label="عملاء (أول دخول عبر QR)"
                  value={platform.totalCustomers.toLocaleString("ar")}
                />
                <StatCard
                  label="زيارات هذا الشهر"
                  value={platform.visitsThisMonth.total.toLocaleString("ar")}
                  delta={`${platform.visitsThisMonth.first.toLocaleString("ar")} أولى / ${platform.visitsThisMonth.repeat.toLocaleString("ar")} مكررة`}
                />
                <StatCard
                  label="معدل النمو"
                  value={platform.growthRate.toLocaleString("ar")}
                  unit="٪"
                  delta="مقارنة بالشهر الماضي"
                />
                <StatCard
                  label="معدل التفاعل"
                  value={platform.engagementRate.toLocaleString("ar")}
                  unit="نقطة/زيارة"
                />
              </StatGrid>

              <Grid container spacing={2.5} sx={{ mt: 0.5 }}>
                {(platform.bestVisitTime || platform.worstVisitTime) && (
                  <Grid item xs={12} md={4}>
                    <Paper elevation={0} sx={{ ...glassCardStyle, height: "100%" }}>
                      <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, mb: 1.5 }}>
                        أوقات الزيارة
                      </Typography>
                      <Stack spacing={1}>
                        {platform.bestVisitTime && (
                          <Typography variant="body2" sx={{ fontFamily: '"Cairo"', fontWeight: 600 }}>
                            أفضل وقت: الساعة {platform.bestVisitTime.hour}:00 ({platform.bestVisitTime.count.toLocaleString("ar")} زيارة)
                          </Typography>
                        )}
                        {platform.worstVisitTime && (
                          <Typography variant="body2" sx={{ color: "text.secondary", fontFamily: '"Cairo"' }}>
                            أضعف وقت: الساعة {platform.worstVisitTime.hour}:00 ({platform.worstVisitTime.count.toLocaleString("ar")} زيارة)
                          </Typography>
                        )}
                      </Stack>
                    </Paper>
                  </Grid>
                )}

                {platform.mostActiveCustomers?.length > 0 && (
                  <Grid item xs={12} md={4}>
                    <Paper elevation={0} sx={{ ...glassCardStyle, height: "100%" }}>
                      <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, mb: 1.5 }}>
                        أكثر العملاء نشاطاً
                      </Typography>
                      <Stack spacing={1}>
                        {platform.mostActiveCustomers.slice(0, 5).map((c, idx) => (
                          <Stack key={`${c.customerId}-${c.establishment}-${idx}`} direction="row" justifyContent="space-between">
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{c.name || c.phone}</Typography>
                            <Typography variant="body2" sx={{ color: "text.secondary", fontFamily: '"Cairo"' }}>
                              {c.visitsCount.toLocaleString("ar")} — {c.establishment}
                            </Typography>
                          </Stack>
                        ))}
                      </Stack>
                    </Paper>
                  </Grid>
                )}

                {platform.atRiskCustomers?.length > 0 && (
                  <Grid item xs={12} md={4}>
                    <Paper elevation={0} sx={{ ...glassCardStyle, height: "100%" }}>
                      <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, mb: 1.5 }}>
                        عملاء مهددون بالفقد
                      </Typography>
                      <Stack spacing={1}>
                        {platform.atRiskCustomers.slice(0, 5).map((c, idx) => (
                          <Stack key={`${c.customerId}-${c.establishment}-${idx}`} direction="row" justifyContent="space-between">
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{c.name || c.phone}</Typography>
                            <Typography variant="body2" sx={{ color: "text.secondary", fontFamily: '"Cairo"' }}>
                              {c.daysSinceLastVisit != null ? `${c.daysSinceLastVisit.toLocaleString("ar")} يوم` : "—"} — {c.establishment}
                            </Typography>
                          </Stack>
                        ))}
                      </Stack>
                    </Paper>
                  </Grid>
                )}
              </Grid>
            </Box>
          )}

          {/* قائمة المنشآت */}
          <Box>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
              <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 800, fontSize: "1.15rem" }}>
                المنشآت
              </Typography>
              <Button
                onClick={openAddDialog}
                variant="contained"
                size="small"
                startIcon={<AddRoundedIcon fontSize="small" />}
                sx={{
                  backgroundColor: "#0F172A",
                  color: "#FFFFFF",
                  fontFamily: '"Cairo"',
                  fontWeight: 600,
                  borderRadius: "12px",
                  px: 2.25,
                  py: 0.8,
                  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.14)",
                  "&:hover": { backgroundColor: "#1E293B" },
                }}
              >
                منشأة جديدة
              </Button>
            </Stack>

            <Box sx={{ overflow: "hidden" }}>
              <Grid container spacing={2.5}>
                {establishments.map((e) => (
                  <Grid item xs={12} sm={6} md={4} key={e.id}>
                    <Paper elevation={0} sx={glassCardStyle}>
                      <Stack spacing={2} sx={{ height: "100%" }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                          <Stack direction="row" spacing={1.5} alignItems="center">
                            <EstablishmentMark initial={e.initial} plan={e.plan} />
                            <Stack>
                              <Typography sx={{ fontWeight: 700, fontFamily: '"Cairo"', fontSize: "1rem" }}>
                                {e.name}
                              </Typography>
                              <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.78rem" }}>
                                {e.city}
                              </Typography>
                            </Stack>
                          </Stack>
                          <Stack direction="row" spacing={0.5} alignItems="center">
                            <Chip
                              size="small"
                              label={e.plan}
                              variant="outlined"
                              sx={{
                                borderColor: "#E2E8F0",
                                backgroundColor: "#F8FAFC",
                                color: "text.secondary",
                                borderRadius: "8px",
                                fontWeight: 600,
                                fontSize: "0.72rem",
                              }}
                            />
                            <Tooltip title="تعديل بيانات المنشأة">
                              <IconButton
                                size="small"
                                onClick={() => openEditDialog(e)}
                                sx={{ color: tokens.muted, transition: "all 0.2s ease", "&:hover": { color: tokens.ink, backgroundColor: "rgba(0,0,0,0.04)" } }}
                              >
                                <EditRoundedIcon sx={{ fontSize: 18 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={e.status === "suspended" ? "تفعيل المنشأة" : "إيقاف المنشأة"}>
                              <IconButton
                                size="small"
                                onClick={() =>
                                  updateEstablishment(e.id, {
                                    status: e.status === "suspended" ? "active" : "suspended",
                                  })
                                }
                                sx={{ color: tokens.muted, transition: "all 0.2s ease", "&:hover": { color: tokens.ink, backgroundColor: "rgba(0,0,0,0.04)" } }}
                              >
                                {e.status === "suspended" ? (
                                  <CheckCircleOutlineRoundedIcon sx={{ fontSize: 18 }} />
                                ) : (
                                  <BlockRoundedIcon sx={{ fontSize: 18 }} />
                                )}
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="حذف المنشأة">
                              <IconButton
                                size="small"
                                onClick={() => setConfirmDeleteId(e.id)}
                                sx={{ color: tokens.muted, transition: "all 0.2s ease", "&:hover": { color: "error.main", backgroundColor: "rgba(211,47,47,0.08)" } }}
                              >
                                <DeleteOutlineRoundedIcon sx={{ fontSize: 18 }} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </Stack>

                        <Stack direction="row" spacing={1} flexWrap="wrap">
                          <Chip size="small" label={`${e.sector || "Restaurants"} · ${e.currencyCode || "ILS"}`} variant="outlined" sx={{ borderRadius: "6px", fontSize: "0.7rem", height: 22 }} />
                          {(e.healthDataIsolated || e.sector === "Clinics" || e.sector === "Pharmacies") && (
                            <Chip size="small" label="HealthDataScope معزول" sx={{ borderRadius: "6px", fontSize: "0.7rem", height: 22, bgcolor: "#0F172A", color: "#FFFFFF" }} />
                          )}
                          {e.status === "suspended" && (
                            <Chip
                              size="small"
                              label="موقوفة"
                              sx={{
                                backgroundColor: "#0F172A",
                                color: "#FFFFFF",
                                borderRadius: "6px",
                                fontWeight: 700,
                                fontSize: "0.7rem",
                                height: 22,
                              }}
                            />
                          )}
                        </Stack>

                        <Stack direction="row" spacing={3} sx={{ py: 1 }}>
                          <Stack>
                            <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 800, fontSize: "1.1rem" }}>
                              {e.kpis.totalCustomers.toLocaleString("ar")}
                            </Typography>
                            <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.78rem" }}>
                              عميل
                            </Typography>
                          </Stack>
                          <Stack>
                            <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 800, fontSize: "1.1rem" }}>
                              {e.kpis.atRiskCount.toLocaleString("ar")}
                            </Typography>
                            <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.78rem" }}>
                              معرّض للفقد
                            </Typography>
                          </Stack>
                        </Stack>

                        <Stack direction="row" spacing={2.5} sx={{ mt: "auto" }} alignItems="center">
                          <Button
                            component={RouterLink}
                            to={`/admin/${e.id}`}
                            endIcon={<ArrowBackRoundedIcon sx={{ fontSize: 16 }} />}
                            sx={{
                              alignSelf: "flex-start",
                              color: "#0F172A",
                              fontWeight: 700,
                              fontFamily: '"Cairo"',
                              px: 0,
                              "&:hover": { backgroundColor: "transparent", color: "#475569" },
                            }}
                          >
                            فتح اللوحة
                          </Button>
                          <Button
                            component="a"
                            href={`/${e.slug}`}
                            target="_blank"
                            rel="noopener"
                            sx={{
                              alignSelf: "flex-start",
                              color: tokens.muted,
                              fontWeight: 600,
                              fontSize: "0.82rem",
                              fontFamily: '"Cairo"',
                              px: 0,
                              "&:hover": { backgroundColor: "transparent", color: tokens.ink },
                            }}
                          >
                            المنيو
                          </Button>
                          <Button
                            component="a"
                            href={`/portal/${e.slug}`}
                            target="_blank"
                            rel="noopener"
                            sx={{
                              alignSelf: "flex-start",
                              color: tokens.muted,
                              fontWeight: 600,
                              fontSize: "0.82rem",
                              fontFamily: '"Cairo"',
                              px: 0,
                              "&:hover": { backgroundColor: "transparent", color: tokens.ink },
                            }}
                          >
                            بوابة العميل
                          </Button>
                        </Stack>
                      </Stack>
                    </Paper>
                  </Grid>
                ))}
              </Grid>
            </Box>
          </Box>
        </Stack>
      </Box>

      {/* حوار إضافة منشأة جديدة */}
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
          {editingId ? "تعديل بيانات المنشأة" : "منشأة جديدة"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {formError && (
              <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
                {formError}
              </Typography>
            )}

            {/* شعار المنشأة (اختياري) */}
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Avatar
                src={resolveImageUrl(form.logoUrl)}
                variant="rounded"
                sx={{
                  width: 48,
                  height: 48,
                  borderRadius: "12px",
                  backgroundColor: tokens.surfaceAlt || "rgba(0,0,0,0.04)",
                  border: `1px solid ${tokens.hairline || "rgba(0,0,0,0.08)"}`,
                }}
              >
                <StorefrontRoundedIcon sx={{ color: tokens.muted, fontSize: "1.3rem" }} />
              </Avatar>
              <Button
                size="small"
                variant="outlined"
                component="label"
                disabled={logoUploading}
                startIcon={<UploadRoundedIcon fontSize="small" />}
                sx={{ borderColor: tokens.hairline || "rgba(0,0,0,0.15)", color: tokens.ink, borderRadius: "10px", fontWeight: 600 }}
              >
                {logoUploading ? "جاري الرفع…" : "شعار المنشأة"}
                <input type="file" accept="image/*" hidden onChange={handleLogoFileChange} />
              </Button>
            </Stack>
            {logoError && (
              <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
                {logoError}
              </Typography>
            )}
            <TextField
              label="اسم المنشأة"
              size="small"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              select
              label="المدينة"
              size="small"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            >
              {CITIES.map((c) => (
                <MenuItem key={c} value={c}>
                  {c}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="الباقة"
              size="small"
              value={form.plan}
              onChange={(e) => setForm((f) => ({ ...f, plan: e.target.value }))}
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            >
              {PLANS.map((p) => (
                <MenuItem key={p} value={p}>
                  {p}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="القطاع"
              size="small"
              value={form.sector || "Restaurants"}
              onChange={(e) => setForm((f) => ({ ...f, sector: e.target.value }))}
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            >
              {SECTORS.map((s) => (
                <MenuItem key={s} value={s}>
                  {s}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="العملة"
              size="small"
              value={form.currencyCode || "ILS"}
              onChange={(e) => setForm((f) => ({ ...f, currencyCode: e.target.value }))}
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            >
              {CURRENCIES.map((c) => (
                <MenuItem key={c} value={c}>
                  {c}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialogOpen(false)} sx={{ color: "text.secondary", borderRadius: "10px" }}>
            إلغاء
          </Button>
          <Button
            onClick={handleSave}
            variant="contained"
            sx={{
              backgroundColor: "#0F172A",
              color: "#FFFFFF",
              borderRadius: "10px",
              px: 2.5,
              fontWeight: 600,
              "&:hover": { backgroundColor: "#1E293B" },
            }}
          >
            {editingId ? "حفظ التعديلات" : "إنشاء"}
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
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>حذف المنشأة؟</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: "text.secondary", fontFamily: '"Cairo"' }}>
            رح ينحذف معها كل حسابات الأدمن المرتبطة فيها. هذا الإجراء نهائي.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmDeleteId(null)} sx={{ color: tokens.muted, borderRadius: "10px" }}>
            إلغاء
          </Button>
          <Button
            onClick={() => {
              deleteEstablishment(confirmDeleteId);
              setConfirmDeleteId(null);
            }}
            variant="contained"
            color="error"
            sx={{ borderRadius: "10px", px: 2.5, fontWeight: 600 }}
          >
            حذف
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}