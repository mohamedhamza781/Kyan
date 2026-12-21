import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import * as XLSX from "xlsx";
import {
  Box,
  Grid,
  Stack,
  Typography,
  Paper,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TextField,
  MenuItem,
  Autocomplete,
  Button,
  IconButton,
  Tooltip,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Switch,
  FormControlLabel,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import RedeemRoundedIcon from "@mui/icons-material/RedeemRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { tokens } from "../theme/theme";
import { StatCard, StatGrid } from "../components/StatCard";
import { SectionHeader } from "../components/SectionHeader";
import { couponsApi } from "../api/coupons";
import { pointsRuleApi } from "../api/pointsRule";
import { transactionsApi } from "../api/transactions";
import { getCached, setCached } from "../utils/dataCache";
import { useAuth } from "../auth/AuthContext";

// صفحة "النقاط والهدايا" الموحّدة:
// منطق واحد يربط رصيد نقاط العميل بالهدايا/الكوبونات المؤهل لها تلقائياً
// (كل هدية إلها حد أدنى من النقاط minPointsRequired، والعميل يفتحها تلقائياً
// بمجرد وصول رصيده للحد المطلوب، أو تكون 0 نقطة = متاحة فوراً).

const EMPTY_FORM = {
  code: "",
  description: "",
  discountType: "percentage",
  discountValue: "",
  minPointsRequired: "0",
  minPurchase: "0",
  maxUses: "",
  expiresAt: "",
  isActive: true,
  customer: null, // null = هدية عامة تفتح حسب النقاط
  partnerName: "",
  partnerAddress: "",
};

function fmtDate(d) {
  if (!d) return null;
  try {
    return new Date(d).toLocaleDateString("ar", { day: "2-digit", month: "2-digit", year: "numeric" });
  } catch {
    return null;
  }
}

function fmtDateTime(d) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString("ar", {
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

function couponStatus(c) {
  if (!c.isActive) return { label: "موقوف", tone: "muted" };
  if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) return { label: "منتهي", tone: "muted" };
  if (c.maxUses != null && (c.usedCount || 0) >= c.maxUses) return { label: "استُنفد", tone: "muted" };
  return { label: "فعّال", tone: "ink" };
}

function discountLabel(c) {
  return c.discountType === "percentage" ? `${c.discountValue}%` : `${c.discountValue} ₪`;
}

export default function Coupons() {
  const { establishmentId } = useParams();
  const location = useLocation();
  const { establishments, ensureEstablishmentDetail } = useAuth();
  const establishment = establishments.find((e) => e.id === establishmentId) ?? establishments[0];
  const establishmentCustomers = establishment?.customers ?? [];

  useEffect(() => {
    if (establishmentId) ensureEstablishmentDetail(establishmentId);
  }, [establishmentId, ensureEstablishmentDetail]);

  const [coupons, setCoupons] = useState(() => getCached(`coupons:${establishmentId}`) ?? []);
  const [pointsCustomers, setPointsCustomers] = useState(() => getCached(`pointsCustomers:${establishmentId}`) ?? []);
  const [transactions, setTransactions] = useState(() => getCached(`transactions:${establishmentId}`) ?? []);
  const [loading, setLoading] = useState(() => getCached(`coupons:${establishmentId}`) === undefined);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  function load() {
    if (!establishmentId) return;
    Promise.all([
      couponsApi.list(establishmentId),
      pointsRuleApi.customers(establishmentId).catch(() => []),
      transactionsApi.list(establishmentId).catch(() => []),
    ])
      .then(([couponsData, custsData, txnsData]) => {
        setCoupons(couponsData || []);
        setPointsCustomers(custsData || []);
        setTransactions(txnsData || []);
        setCached(`coupons:${establishmentId}`, couponsData || []);
        setCached(`pointsCustomers:${establishmentId}`, custsData || []);
        setCached(`transactions:${establishmentId}`, txnsData || []);
        setError("");
      })
      .catch((err) => setError(err.message || "تعذّر جلب بيانات النقاط والهدايا"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [establishmentId]);

  // فتح نافذة إضافة هدية مباشرة لو جاي من صفحة ملف العميل مع presetCustomerId
  useEffect(() => {
    const presetId = location.state?.presetCustomerId;
    if (!presetId || establishmentCustomers.length === 0) return;
    const found = establishmentCustomers.find((c) => c.id === presetId);
    if (found) {
      setEditingId(null);
      setForm({ ...EMPTY_FORM, customer: found, minPointsRequired: "0" });
      setFormError("");
      setDialogOpen(true);
    }
  }, [location.state, establishmentCustomers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return coupons;
    return coupons.filter((c) => {
      const customerName = c.customerId?.name || "";
      return (
        c.code?.toLowerCase().includes(q) ||
        c.description?.toLowerCase().includes(q) ||
        customerName.toLowerCase().includes(q)
      );
    });
  }, [coupons, query]);

  const summary = useMemo(() => {
    const issued = transactions.reduce((sum, t) => sum + (t.pointsEarned || 0), 0);
    const redeemed = transactions.reduce((sum, t) => sum + (t.pointsSpent || 0), 0);
    const activeRewards = coupons.filter((c) => couponStatus(c).tone === "ink").length;
    const eligibleCustomersCount = pointsCustomers.filter((c) => (c.eligibleGifts?.length || 0) > 0).length;
    return { issued, redeemed, activeRewards, eligibleCustomersCount };
  }, [transactions, coupons, pointsCustomers]);

  function eligibleCountForCoupon(c) {
    if (c.customerId) return 1;
    const minPts = c.minPointsRequired || 0;
    return pointsCustomers.filter((cust) => (cust.pointsBalance || 0) >= minPts).length;
  }

  function handleExportExcel() {
    const rows = [];

    filtered.forEach((c) => {
      const status = couponStatus(c);
      const baseRow = {
        "كود الكوبون": c.code || "",
        "نوع الخصم": c.discountType === "percentage" ? "نسبة مئوية" : "مبلغ ثابت",
        "نسبة الخصم / الهدية": discountLabel(c),
        "النقاط المطلوبة": c.customerId ? 0 : c.minPointsRequired || 0,
        "الوصف": c.description || "",
        "من تاريخ": fmtDate(c.createdAt) || "",
        "إلى تاريخ": c.expiresAt ? fmtDate(c.expiresAt) : "بلا تاريخ انتهاء",
        "الحالة": status.label,
        "عدد مرات الاستخدام": c.usedCount ?? 0,
        "الحد الأقصى للاستخدام": c.maxUses != null ? c.maxUses : "بلا حد",
      };

      if (c.customerId) {
        rows.push({
          "اسم العميل": c.customerId.name || "",
          "رقم الهاتف": c.customerId.phone || "",
          "نوع الكوبون": "شخصي",
          ...baseRow,
        });
        return;
      }

      const minPoints = c.minPointsRequired || 0;
      const sourceCustomers =
        pointsCustomers.length > 0
          ? pointsCustomers.map((p) => ({ name: p.name, phone: p.phone, points: p.pointsBalance || 0 }))
          : establishmentCustomers;

      const eligibleCustomers =
        minPoints > 0 ? sourceCustomers.filter((cust) => (cust.points ?? 0) >= minPoints) : sourceCustomers;

      if (eligibleCustomers.length === 0) {
        rows.push({
          "اسم العميل": "عام (كل العملاء)",
          "رقم الهاتف": "",
          "نوع الكوبون": minPoints > 0 ? `عام (لازم ${minPoints}+ نقطة)` : "عام",
          ...baseRow,
        });
        return;
      }

      eligibleCustomers.forEach((cust) => {
        rows.push({
          "اسم العميل": cust.name || "",
          "رقم الهاتف": cust.phone || "",
          "نوع الكوبون": minPoints > 0 ? `عام (لازم ${minPoints}+ نقطة)` : "عام",
          ...baseRow,
        });
      });
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet["!cols"] = [
      { wch: 22 },
      { wch: 14 },
      { wch: 20 },
      { wch: 16 },
      { wch: 14 },
      { wch: 18 },
      { wch: 16 },
      { wch: 26 },
      { wch: 14 },
      { wch: 18 },
      { wch: 10 },
      { wch: 16 },
      { wch: 18 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "النقاط والهدايا");

    const todayStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `النقاط-والهدايا-${establishment?.name || establishmentId}-${todayStr}.xlsx`);
  }

  function openAddDialog() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setDialogOpen(true);
  }

  function openEditDialog(c) {
    setEditingId(c._id);
    setForm({
      code: c.code || "",
      description: c.description || "",
      discountType: c.discountType || "percentage",
      discountValue: String(c.discountValue ?? ""),
      minPointsRequired: String(c.minPointsRequired ?? 0),
      minPurchase: String(c.minPurchase ?? 0),
      maxUses: c.maxUses != null ? String(c.maxUses) : "",
      expiresAt: c.expiresAt ? new Date(c.expiresAt).toISOString().slice(0, 10) : "",
      isActive: c.isActive !== false,
      customer: c.customerId ? { id: c.customerId._id, name: c.customerId.name, phone: c.customerId.phone } : null,
      partnerName: c.partnerName || "",
      partnerAddress: c.partnerAddress || "",
    });
    setFormError("");
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!form.code.trim()) {
      setFormError("كود الهدية إلزامي");
      return;
    }
    const discountValue = Number(form.discountValue);
    if (!form.discountValue || Number.isNaN(discountValue) || discountValue < 0) {
      setFormError("قيمة الخصم لازم تكون رقم موجب");
      return;
    }
    if (form.discountType === "percentage" && discountValue > 100) {
      setFormError("نسبة الخصم ما ينفعش تتجاوز ١٠٠٪");
      return;
    }
    const minPointsRequired = form.customer ? 0 : Number(form.minPointsRequired || 0);
    if (Number.isNaN(minPointsRequired) || minPointsRequired < 0) {
      setFormError("النقاط المطلوبة لازم تكون صفر أو رقم موجب");
      return;
    }
    const minPurchase = Number(form.minPurchase || 0);
    if (Number.isNaN(minPurchase) || minPurchase < 0) {
      setFormError("الحد الأدنى للشراء لازم يكون رقم موجب");
      return;
    }
    let maxUses = null;
    if (form.maxUses.trim()) {
      maxUses = Number(form.maxUses);
      if (Number.isNaN(maxUses) || maxUses < 1) {
        setFormError("الحد الأقصى للاستخدام لازم يكون رقم أكبر من صفر (أو اتركه فاضي = بلا حد)");
        return;
      }
    }

    setSaving(true);
    setFormError("");
    try {
      const payload = {
        code: form.code.trim(),
        description: form.description.trim(),
        discountType: form.discountType,
        discountValue,
        minPointsRequired,
        minPurchase,
        maxUses,
        expiresAt: form.expiresAt || null,
        isActive: form.isActive,
        customerId: form.customer?.id || null,
        partnerName: form.partnerName.trim(),
        partnerAddress: form.partnerAddress.trim(),
      };
      if (editingId) {
        await couponsApi.update(editingId, payload, establishmentId);
      } else {
        await couponsApi.create(payload, establishmentId);
      }
      setDialogOpen(false);
      load();
    } catch (err) {
      setFormError(err.message || "تعذّر حفظ الهدية");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(c) {
    try {
      await couponsApi.update(c._id, { isActive: !c.isActive }, establishmentId);
      load();
    } catch {
      // فشل التبديل - بنسيبه بحالته الحالية
    }
  }

  async function handleDelete() {
    if (!confirmDeleteId) return;
    try {
      await couponsApi.remove(confirmDeleteId, establishmentId);
      setConfirmDeleteId(null);
      load();
    } catch (err) {
      setError(err.message || "تعذّر حذف الهدية");
      setConfirmDeleteId(null);
    }
  }

  if (!establishment) return null;

  return (
    <Stack spacing={3}>
      {/* الهيدر العلوي */}
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={2}>
        <Stack spacing={0.5}>
          <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 800, fontSize: "1.25rem", letterSpacing: "-0.02em" }}>
            النقاط والهدايا
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.85rem" }}>
            منطق موحّد: حدّد النقاط المطلوبة لكل هدية، وأي عميل يوصل رصيده للحد المطلوب تتفتحله الهدية تلقائياً
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1.5} sx={{ alignSelf: { xs: "flex-start", sm: "center" } }}>
          <Button
            onClick={handleExportExcel}
            variant="outlined"
            startIcon={<FileDownloadRoundedIcon />}
            disabled={filtered.length === 0}
            sx={{
              borderColor: tokens.hairline || "rgba(0,0,0,0.12)",
              color: tokens.ink,
              fontFamily: '"Cairo"',
              fontWeight: 600,
              borderRadius: "12px",
              px: 2.5,
              "&:hover": { borderColor: tokens.ink, backgroundColor: "rgba(0,0,0,0.03)" },
            }}
          >
            تصدير إكسل للكاشير
          </Button>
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
              "&:hover": { backgroundColor: tokens.inkSoft || tokens.ink, boxShadow: "0 6px 18px rgba(0,0,0,0.18)" },
            }}
          >
            هدية جديدة
          </Button>
        </Stack>
      </Stack>

      {/* ملخص النقاط والهدايا */}
      <StatGrid columns={4}>
        <StatCard index="٠١" delay={0} label="نقاط صادرة" value={summary.issued.toLocaleString("ar")} unit="نقطة" />
        <StatCard index="٠٢" delay={1} label="نقاط مستبدلة" value={summary.redeemed.toLocaleString("ar")} unit="نقطة" />
        <StatCard index="٠٣" delay={2} label="هدايا فعّالة" value={summary.activeRewards.toLocaleString("ar")} />
        <StatCard index="٠٤" delay={3} label="عملاء مؤهلون لهدايا" value={summary.eligibleCustomersCount.toLocaleString("ar")} />
      </StatGrid>

      {/* البحث */}
      <TextField
        size="small"
        placeholder="بحث بالكود، الوصف، أو اسم العميل"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        sx={{ maxWidth: 380, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
        InputProps={{
          startAdornment: <SearchRoundedIcon fontSize="small" sx={{ color: tokens.muted, mr: 1 }} />,
        }}
      />

      {error && (
        <Typography variant="body2" sx={{ color: "error.main", fontFamily: '"Cairo"' }}>
          {error}
        </Typography>
      )}

      {/* جدول الهدايا المرتبطة بالنقاط */}
      <Paper
        elevation={0}
        sx={{
          borderRadius: "18px",
          border: "1px solid",
          borderColor: tokens.hairline || "rgba(0,0,0,0.06)",
          overflow: "hidden",
        }}
      >
        {loading ? (
          <Box sx={{ p: 5, textAlign: "center" }}>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              جاري التحميل...
            </Typography>
          </Box>
        ) : filtered.length === 0 ? (
          <Stack alignItems="center" spacing={1.5} sx={{ p: 5 }}>
            <RedeemRoundedIcon sx={{ fontSize: 34, color: tokens.mutedLight }} />
            <Typography variant="body2" sx={{ color: "text.secondary", fontFamily: '"Cairo"' }}>
              {coupons.length === 0 ? "ما في هدايا لسا — أضف أول هدية وحدد النقاط المطلوبة لها" : "ما في نتائج مطابقة"}
            </Typography>
          </Stack>
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>الكود</TableCell>
                  <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>الهدية / الخصم</TableCell>
                  <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>النقاط المطلوبة</TableCell>
                  <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>المؤهلون الآن</TableCell>
                  <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>الاستخدام</TableCell>
                  <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>الانتهاء</TableCell>
                  <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>الحالة</TableCell>
                  <TableCell align="left" sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>
                    إجراءات
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((c) => {
                  const status = couponStatus(c);
                  const minPts = c.minPointsRequired || 0;
                  const eligibleCount = eligibleCountForCoupon(c);
                  return (
                    <TableRow key={c._id} hover>
                      <TableCell>
                        <Stack spacing={0.2}>
                          <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.85rem" }}>
                            {c.code}
                          </Typography>
                          {c.description && (
                            <Typography variant="caption" sx={{ color: "text.secondary" }}>
                              {c.description}
                            </Typography>
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 600 }}>
                        {discountLabel(c)}
                        {c.minPurchase > 0 && (
                          <Typography variant="caption" sx={{ display: "block", color: "text.secondary" }}>
                            بحد أدنى {c.minPurchase} ₪
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ fontFamily: '"Cairo"' }}>
                        {c.customerId ? (
                          <Chip
                            size="small"
                            label={`شخصي — ${c.customerId.name || "عميل"}`}
                            sx={{ fontSize: "0.72rem", fontFamily: '"Cairo"' }}
                          />
                        ) : minPts > 0 ? (
                          <Chip
                            size="small"
                            label={`${minPts.toLocaleString("ar")} نقطة`}
                            sx={{
                              fontSize: "0.72rem",
                              fontFamily: '"Cairo"',
                              fontWeight: 700,
                              backgroundColor: tokens.ink,
                              color: tokens.paper,
                            }}
                          />
                        ) : (
                          <Chip
                            size="small"
                            label="فوري (0 نقطة)"
                            sx={{ fontSize: "0.72rem", fontFamily: '"Cairo"', backgroundColor: "rgba(0,0,0,0.06)" }}
                          />
                        )}
                      </TableCell>
                      <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 600 }}>
                        {eligibleCount.toLocaleString("ar")} عميل
                      </TableCell>
                      <TableCell sx={{ fontFamily: '"Cairo"' }}>
                        {c.usedCount || 0}
                        {c.maxUses != null ? ` / ${c.maxUses}` : " / ∞"}
                      </TableCell>
                      <TableCell sx={{ fontFamily: '"Cairo"' }}>{fmtDate(c.expiresAt) || "بلا انتهاء"}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={status.label}
                          onClick={() => handleToggleActive(c)}
                          sx={{
                            fontFamily: '"Cairo"',
                            fontWeight: 600,
                            fontSize: "0.72rem",
                            cursor: "pointer",
                            backgroundColor: status.tone === "ink" ? tokens.ink : "rgba(0,0,0,0.06)",
                            color: status.tone === "ink" ? tokens.paper : "text.secondary",
                          }}
                        />
                      </TableCell>
                      <TableCell align="left">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Tooltip title="تعديل">
                            <IconButton size="small" onClick={() => openEditDialog(c)}>
                              <EditRoundedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="حذف">
                            <IconButton size="small" color="error" onClick={() => setConfirmDeleteId(c._id)}>
                              <DeleteOutlineRoundedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>

      {/* نقاط العملاء + آخر عمليات النقاط */}
      <Box sx={{ overflow: "hidden" }}>
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={7}>
            <Paper
              elevation={0}
              sx={{
                p: 2.5,
                height: "100%",
                borderRadius: "18px",
                border: "1px solid",
                borderColor: tokens.hairline || "rgba(0,0,0,0.06)",
              }}
            >
              <SectionHeader title="نقاط العملاء والهدايا المستحقة" />
              {pointsCustomers.length === 0 ? (
                <Typography variant="body2" sx={{ color: "text.secondary", py: 3, textAlign: "center" }}>
                  {loading ? "جاري التحميل…" : "ما في عملاء مسجّلين بعد."}
                </Typography>
              ) : (
                <Box sx={{ overflowX: "auto", maxHeight: 400, overflowY: "auto" }}>
                  <Table stickyHeader size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>العميل</TableCell>
                        <TableCell align="center" sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>
                          النقاط
                        </TableCell>
                        <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>الهدايا المؤهل لها</TableCell>
                        <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>الهدية القادمة</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {pointsCustomers.map((c) => (
                        <TableRow key={c.customerId} hover>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {c.name || "—"}
                            </Typography>
                            <Typography variant="caption" sx={{ color: "text.secondary" }}>
                              {c.phone || ""}
                            </Typography>
                          </TableCell>
                          <TableCell align="center">
                            <Box component="span" sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>
                              {(c.pointsBalance || 0).toLocaleString("ar")}
                            </Box>
                          </TableCell>
                          <TableCell>
                            {c.eligibleGifts && c.eligibleGifts.length > 0 ? (
                              <Stack direction="row" flexWrap="wrap" gap={0.5}>
                                {c.eligibleGifts.map((g) => (
                                  <Chip
                                    key={g.id}
                                    size="small"
                                    label={`${g.code} (${g.discountType === "percentage" ? `${g.discountValue}%` : `${g.discountValue} ₪`})`}
                                    sx={{
                                      fontSize: "0.7rem",
                                      fontFamily: '"Cairo"',
                                      fontWeight: 600,
                                      backgroundColor: tokens.ink,
                                      color: tokens.paper,
                                    }}
                                  />
                                ))}
                              </Stack>
                            ) : (
                              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                                —
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            {c.nextGift ? (
                              <Typography variant="caption" sx={{ color: "text.secondary", fontFamily: '"Cairo"' }}>
                                باقي {c.nextGift.pointsNeeded.toLocaleString("ar")} نقطة لـ {c.nextGift.code}
                              </Typography>
                            ) : (
                              <Typography variant="caption" sx={{ color: "text.secondary", fontFamily: '"Cairo"' }}>
                                —
                              </Typography>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
            </Paper>
          </Grid>

          <Grid item xs={12} md={5}>
            <Paper
              elevation={0}
              sx={{
                p: 2.5,
                height: "100%",
                borderRadius: "18px",
                border: "1px solid",
                borderColor: tokens.hairline || "rgba(0,0,0,0.06)",
              }}
            >
              <SectionHeader title="آخر عمليات النقاط" />
              {transactions.length === 0 ? (
                <Typography variant="body2" sx={{ color: "text.secondary", py: 3, textAlign: "center" }}>
                  {loading ? "جاري التحميل…" : "ما في عمليات مسجّلة بعد."}
                </Typography>
              ) : (
                <Box sx={{ overflowX: "auto", maxHeight: 400, overflowY: "auto" }}>
                  <Table stickyHeader size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>التاريخ</TableCell>
                        <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>العميل</TableCell>
                        <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>العملية</TableCell>
                        <TableCell align="center" sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>
                          النقاط
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {transactions.slice(0, 12).map((t) => (
                        <TableRow key={t._id} hover>
                          <TableCell sx={{ color: "text.secondary", fontFamily: '"Cairo"', fontSize: "0.75rem" }}>
                            {fmtDateTime(t.createdAt)}
                          </TableCell>
                          <TableCell>{t.customerId?.name || "—"}</TableCell>
                          <TableCell sx={{ fontSize: "0.8rem" }}>
                            {t.type === "purchase"
                              ? `شراء — ${t.amount}`
                              : t.rewardId?.name
                              ? `استبدال — ${t.rewardId.name}`
                              : `استبدال — خصم نقدي ${t.amount ? `${t.amount} ₪` : ""}`}
                          </TableCell>
                          <TableCell align="center">
                            <Box
                              component="span"
                              sx={{ fontFamily: '"Cairo"', fontWeight: 700, color: t.type === "redeem" ? tokens.muted : tokens.ink }}
                            >
                              {t.type === "redeem" ? `-${t.pointsSpent}` : `+${t.pointsEarned}`}
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
            </Paper>
          </Grid>
        </Grid>
      </Box>

      {/* حوار إضافة/تعديل هدية */}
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
            background: (theme) => (theme.palette.mode === "dark" ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.95)"),
            boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
          },
        }}
      >
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 700, pb: 1 }}>
          {editingId ? "تعديل هدية" : "هدية جديدة"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {formError && (
              <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
                {formError}
              </Typography>
            )}

            <TextField
              label="كود الهدية"
              size="small"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              placeholder="مثلاً: GIFT100"
              fullWidth
              autoFocus
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="وصف مختصر (اختياري)"
              size="small"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              fullWidth
              multiline
              minRows={2}
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />

            <Stack direction="row" spacing={1.5}>
              <TextField
                select
                label="نوع الخصم"
                size="small"
                value={form.discountType}
                onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value }))}
                sx={{ flex: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
              >
                <MenuItem value="percentage">نسبة مئوية %</MenuItem>
                <MenuItem value="fixed">مبلغ ثابت ₪</MenuItem>
              </TextField>
              <TextField
                label="قيمة الخصم"
                size="small"
                type="number"
                value={form.discountValue}
                onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))}
                sx={{ flex: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
              />
            </Stack>

            <TextField
              label="النقاط المطلوبة لفتح الهدية"
              size="small"
              type="number"
              value={form.customer ? "0" : form.minPointsRequired}
              disabled={Boolean(form.customer)}
              onChange={(e) => setForm((f) => ({ ...f, minPointsRequired: e.target.value }))}
              helperText={
                form.customer
                  ? "الهدية الشخصية متاحة للعميل المحدد فوراً بدون شرط نقاط"
                  : "0 = متاحة فوراً للجميع | مثال: 100 = تفتح تلقائياً عند 100 نقطة"
              }
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />

            <Stack direction="row" spacing={1.5}>
              <TextField
                label="حد أدنى للشراء (اختياري)"
                size="small"
                type="number"
                value={form.minPurchase}
                onChange={(e) => setForm((f) => ({ ...f, minPurchase: e.target.value }))}
                sx={{ flex: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
              />
              <TextField
                label="حد أقصى للاستخدام (اختياري)"
                size="small"
                type="number"
                value={form.maxUses}
                onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
                helperText="اتركه فاضي = بلا حد"
                sx={{ flex: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
              />
            </Stack>

            <TextField
              label="تاريخ الانتهاء (اختياري)"
              size="small"
              type="date"
              value={form.expiresAt}
              onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
              InputLabelProps={{ shrink: true }}
              fullWidth
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />

            <Autocomplete
              options={establishmentCustomers}
              getOptionLabel={(c) => `${c.name} — ${c.phone}`}
              value={form.customer}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              onChange={(e, value) => setForm((f) => ({ ...f, customer: value }))}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="عميل مستهدف (اختياري)"
                  size="small"
                  helperText="اتركه فاضي = هدية عامة تفتح تلقائياً حسب النقاط"
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
                />
              )}
            />

            <Stack direction="row" spacing={1.5}>
              <TextField
                label="اسم الشريك الخارجي (اختياري)"
                size="small"
                value={form.partnerName}
                onChange={(e) => setForm((f) => ({ ...f, partnerName: e.target.value }))}
                helperText="اتركه فاضي لو الهدية للاستخدام عندك بس"
                sx={{ flex: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
              />
              <TextField
                label="عنوان الشريك (اختياري)"
                size="small"
                value={form.partnerAddress}
                onChange={(e) => setForm((f) => ({ ...f, partnerAddress: e.target.value }))}
                sx={{ flex: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
              />
            </Stack>

            <FormControlLabel
              control={
                <Switch
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                />
              }
              label="مفعّل"
              sx={{ fontFamily: '"Cairo"' }}
            />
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
            background: (theme) => (theme.palette.mode === "dark" ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.95)"),
            boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
          },
        }}
      >
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>حذف الهدية؟</DialogTitle>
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
