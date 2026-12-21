import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import UploadRoundedIcon from "@mui/icons-material/UploadRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { SuperAdminHeader } from "../components/SuperAdminHeader";
import { StatCard, StatGrid } from "../components/StatCard";
import { tokens } from "../theme/theme";
import { useAuth } from "../auth/AuthContext";
import { uploadImage, resolveImageUrl } from "../api/uploads";
import { getToken } from "../api/client";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function authHeaders(extra = {}) {
  const token = getToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

const BEHAVIOR_INTERESTS = [
  { value: "normal", label: "نشط مؤخراً (طبيعي)" },
  { value: "at_risk", label: "معرّض للفقد (At-Risk)" },
  { value: "lost", label: "منقطع (Lost)" },
  { value: "Restaurants", label: "مطاعم" },
  { value: "أكل ومطاعم", label: "أكل ومطاعم" },
  { value: "قهوة وحلويات", label: "قهوة وحلويات" },
  { value: "Retail", label: "تجزئة وأزياء" },
  { value: "Supermarkets", label: "سوبرماركت" },
  { value: "Services", label: "خدمات" },
];

const TIER_OPTIONS = [
  { value: "new", label: "زائر جديد" },
  { value: "hesitant", label: "متردد" },
  { value: "active", label: "نشط" },
  { value: "loyal", label: "وفيّ (Loyal)" },
  { value: "ambassador", label: "سفير (Ambassador)" },
  { value: "bronze", label: "برونزي" },
  { value: "silver", label: "فضي" },
  { value: "gold", label: "ذهبي" },
  { value: "platinum", label: "بلاتيني" },
];

const RATING_OPTIONS = [5, 4, 3, 2, 1];

export default function PlatformCampaigns() {
  const { establishments } = useAuth();
  const targetableEstablishments = establishments.filter(
    (e) => !e.healthDataIsolated && e.sector !== "Clinics" && e.sector !== "Pharmacies",
  );

  const [campaigns, setCampaigns] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [productName, setProductName] = useState("");
  const [merchantName, setMerchantName] = useState("");
  const [sourceLocation, setSourceLocation] = useState("");
  const [discountLabel, setDiscountLabel] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [commissionPercent, setCommissionPercent] = useState("15");
  const [placementType, setPlacementType] = useState("Sponsored");
  const [expiresAt, setExpiresAt] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [targetEstIds, setTargetEstIds] = useState([]);
  const [targetInterests, setTargetInterests] = useState([]);
  const [targetTiers, setTargetTiers] = useState([]);
  const [targetRatings, setTargetRatings] = useState([]);
  const [targetCustomerIds, setTargetCustomerIds] = useState([]);
  const [estCustomers, setEstCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerEstFilter, setCustomerEstFilter] = useState("all");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [titleError, setTitleError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadCampaigns() {
    const res = await fetch(`${API_BASE}/kyan/platform/campaigns`, { headers: authHeaders() }).then((r) => r.json());
    if (res.ok) setCampaigns(res.campaigns || []);
  }

  useEffect(() => {
    loadCampaigns().catch(() => {});
  }, []);

  // تحميل عملاء المنشآت (المحددة أو كل المنشآت غير الصحية) عشان يقدر يختار أسماء محددة من كل منشأة
  useEffect(() => {
    const estsToLoad =
      targetEstIds.length > 0
        ? targetableEstablishments.filter((e) => targetEstIds.includes(e.id))
        : targetableEstablishments;
    if (!estsToLoad.length) {
      setEstCustomers([]);
      return;
    }
    let cancelled = false;
    setLoadingCustomers(true);
    Promise.all(
      estsToLoad.map((est) =>
        fetch(`${API_BASE}/kyan/platform/establishments/${encodeURIComponent(est.id)}/customers`, { headers: authHeaders() })
          .then((r) => r.json())
          .then((r) => ({ est, customers: r?.ok && Array.isArray(r.customers) ? r.customers : [] }))
          .catch(() => ({ est, customers: [] })),
      ),
    )
      .then((results) => {
        if (cancelled) return;
        const map = new Map();
        for (const { est, customers } of results) {
          for (const c of customers) {
            const existing = map.get(c.customerId);
            if (existing) {
              if (!existing.establishmentIds.includes(est.id)) {
                existing.establishmentIds.push(est.id);
                existing.establishmentNames.push(est.name);
              }
            } else {
              map.set(c.customerId, {
                ...c,
                establishmentIds: [est.id],
                establishmentNames: [est.name],
              });
            }
          }
        }
        setEstCustomers(Array.from(map.values()));
      })
      .finally(() => {
        if (!cancelled) setLoadingCustomers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetEstIds, establishments]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return estCustomers.filter((c) => {
      if (customerEstFilter !== "all" && !c.establishmentIds?.includes(customerEstFilter)) {
        return false;
      }
      if (targetRatings.length > 0 && (!c.rating || !targetRatings.includes(Number(c.rating)))) {
        return false;
      }
      if (targetTiers.length > 0) {
        const tiers = [c.activityTier, c.segment, c.tier].filter(Boolean).map((x) => String(x).toLowerCase());
        if (!tiers.some((t) => targetTiers.map((x) => x.toLowerCase()).includes(t))) return false;
      }
      if (targetInterests.length > 0) {
        const behaviors = [c.recencyStatus, c.activityTier, c.segment].filter(Boolean).map((x) => String(x).toLowerCase());
        const behaviorFilters = targetInterests.filter((i) => ["normal", "at_risk", "lost"].includes(i));
        if (behaviorFilters.length > 0 && !behaviors.some((b) => behaviorFilters.includes(b))) return false;
      }
      if (q) {
        return (
          (c.name || "").toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q) ||
          (c.establishmentNames || []).some((n) => n.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [estCustomers, customerEstFilter, targetRatings, targetTiers, targetInterests, customerSearch]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setProductName("");
    setMerchantName("");
    setSourceLocation("");
    setDiscountLabel("");
    setPromoCode("");
    setCommissionPercent("15");
    setPlacementType("Sponsored");
    setImageUrl("");
    setExpiresAt("");
    setTargetEstIds([]);
    setTargetInterests([]);
    setTargetTiers([]);
    setTargetRatings([]);
    setTargetCustomerIds([]);
    setCustomerSearch("");
  }

  function startEdit(c) {
    setEditingId(c.id);
    setTitle(c.title || "");
    setDescription(c.description || "");
    setProductName(c.product_name || "");
    setMerchantName(c.merchant_name || "");
    setSourceLocation(c.source_location || "");
    setDiscountLabel(c.discount_label || "");
    setPromoCode(c.promo_code || "");
    setCommissionPercent(String(c.commission_percent ?? 15));
    setPlacementType(c.placement_type === "Sponsored" ? "Sponsored" : "Organic");
    setExpiresAt(c.expires_at ? new Date(c.expires_at).toISOString().slice(0, 16) : "");
    setImageUrl(c.image_url || "");
    setTargetEstIds(Array.isArray(c.target_establishment_ids) ? c.target_establishment_ids : []);
    setTargetInterests(Array.isArray(c.target_interests) ? c.target_interests : []);
    setTargetTiers(Array.isArray(c.target_tiers) ? c.target_tiers : []);
    setTargetRatings(Array.isArray(c.target_ratings) ? c.target_ratings.map(Number) : []);
    setTargetCustomerIds(Array.isArray(c.target_customer_ids) ? c.target_customer_ids : []);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await uploadImage(file);
      setImageUrl(url);
    } catch (err) {
      setNotice(err.message || "تعذّر رفع الصورة");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit() {
    if (!title.trim()) {
      setTitleError("عنوان الحملة مطلوب");
      return;
    }
    setTitleError("");
    const payload = {
      title: title.trim(),
      description: description.trim(),
      productName: productName.trim(),
      merchantName: merchantName.trim(),
      sourceLocation: sourceLocation.trim(),
      discountLabel: discountLabel.trim(),
      promoCode: promoCode.trim() || null,
      commissionPercent: Number(commissionPercent || 0),
      placementType,
      expiresAt: expiresAt || null,
      imageUrl: imageUrl.trim() || null,
      targetEstablishmentIds: targetEstIds,
      targetInterests,
      targetTiers,
      targetRatings,
      targetCustomerIds,
    };

    if (editingId) {
      const res = await fetch(`${API_BASE}/kyan/platform/campaigns/${editingId}`, {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      }).then((r) => r.json());
      if (res.ok && res.campaign) {
        setCampaigns((prev) =>
          prev.map((x) =>
            x.id === editingId
              ? { ...res.campaign, redemptions_count: x.redemptions_count, total_commission_earned: x.total_commission_earned }
              : x,
          ),
        );
        resetForm();
        setNotice("تم تحديث الحملة بنجاح.");
      } else {
        setNotice(res.error || "تعذّر تحديث الحملة");
      }
      return;
    }

    const res = await fetch(`${API_BASE}/kyan/platform/campaigns`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then((r) => r.json());

    if (res.ok && res.campaign) {
      setCampaigns((prev) => [res.campaign, ...prev]);
      resetForm();
      const pushNote = res.pushSentCount > 0 ? ` (تم إرسال ${res.pushSentCount} إشعار Push للعملاء)` : "";
      setNotice(`تم إطلاق الحملة المركزية للمنشآت والعملاء المستهدفين.${pushNote}`);
    } else {
      setNotice(res.error || "تعذّر إنشاء الحملة");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/kyan/platform/campaigns/${deleteTarget.id}`, {
        method: "DELETE",
        headers: authHeaders(),
      }).then((r) => r.json());
      if (res.ok) {
        setCampaigns((prev) => prev.filter((x) => x.id !== deleteTarget.id));
        if (editingId === deleteTarget.id) resetForm();
        setNotice("تم حذف الحملة.");
        setDeleteTarget(null);
      } else {
        setNotice(res.error || "تعذّر حذف الحملة");
      }
    } finally {
      setDeleting(false);
    }
  }

  function toggleCustomerSelection(cid) {
    setTargetCustomerIds((prev) => (prev.includes(cid) ? prev.filter((id) => id !== cid) : [...prev, cid]));
  }

  function toggleSelectAllFiltered() {
    const filteredIds = filteredCustomers.map((c) => c.customerId);
    const allSelected = filteredIds.length > 0 && filteredIds.every((id) => targetCustomerIds.includes(id));
    if (allSelected) {
      setTargetCustomerIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setTargetCustomerIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  }

  const totalRedemptions = campaigns.reduce((s, c) => s + Number(c.redemptions_count || 0), 0);
  const totalProfit = campaigns.reduce((s, c) => s + Number(c.total_commission_earned || 0), 0);

  const cardSx = {
    p: 2.5,
    borderRadius: "16px",
    border: "1px solid #E2E8F0",
    backgroundColor: "#FFFFFF",
    boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
  };

  return (
    <Box sx={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <SuperAdminHeader subtitle="الحملات التسويقية المركزية — Super Admin" />

      <Box sx={{ maxWidth: 1440, mx: "auto", px: { xs: 2, sm: 3, md: 4 }, py: { xs: 2.5, sm: 3.5 } }}>
        <Stack spacing={3}>
          <StatGrid columns={3}>
            <StatCard index="٠١" label="الحملات المركزية" value={campaigns.length} />
            <StatCard index="٠٢" label="مرات الاستخدام" value={totalRedemptions} />
            <StatCard index="٠٣" label="إجمالي أرباح العمولات" value={totalProfit.toFixed(2)} />
          </StatGrid>

          {notice ? (
            <Paper elevation={0} sx={{ ...cardSx, py: 1.5 }}>
              <Typography fontWeight={700}>{notice}</Typography>
            </Paper>
          ) : null}

          <Paper elevation={0} sx={cardSx}>
            <Typography fontWeight={800} fontSize="1.1rem" mb={0.5}>
              {editingId ? "تعديل الحملة التسويقية المركزية" : "إنشاء حملة تسويقية مركزية (خاصة بإدارة المنصة)"}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 2 }}>
              تظهر في تبويب «العروض» لدى العملاء المستهدفين عبر إشعار Push (اسم العرض، قيمته، المكان، الصورة، وكود الخصم — دون إظهار نسبة عمولتك للعميل).
            </Typography>

            <Grid container spacing={2}>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  size="small"
                  label="اسم الحملة *"
                  value={title}
                  error={Boolean(titleError)}
                  helperText={titleError}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (titleError) setTitleError("");
                  }}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField fullWidth size="small" label="اسم المنتج المروّج" value={productName} onChange={(e) => setProductName(e.target.value)} />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField fullWidth size="small" label="صاحب المنتج / التاجر" value={merchantName} onChange={(e) => setMerchantName(e.target.value)} />
              </Grid>

              <Grid item xs={12} md={6}>
                <TextField fullWidth size="small" multiline rows={2} label="وصف العرض والحملة" value={description} onChange={(e) => setDescription(e.target.value)} />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField fullWidth size="small" label="من أين العرض / المكان" value={sourceLocation} onChange={(e) => setSourceLocation(e.target.value)} placeholder="مثال: فرع رام الله - شارع الإرسال أو التوصيل" />
                <Stack direction="row" spacing={1.5} mt={1.5}>
                  <TextField fullWidth size="small" label="قيمة العرض للعميل (مثال: خصم 20%)" value={discountLabel} onChange={(e) => setDiscountLabel(e.target.value)} />
                  <TextField size="small" label="كود الخصم" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} sx={{ minWidth: 130 }} />
                </Stack>
              </Grid>

              <Grid item xs={12} md={3}>
                <TextField fullWidth size="small" type="number" label="نسبة عمولتك (%) — خاصة بك" value={commissionPercent} onChange={(e) => setCommissionPercent(e.target.value)} />
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField select fullWidth size="small" label="نوع العرض" value={placementType} onChange={(e) => setPlacementType(e.target.value)}>
                  <MenuItem value="Sponsored">إعلان ممول (Sponsored)</MenuItem>
                  <MenuItem value="Organic">حملة عامة (Organic)</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField fullWidth size="small" type="datetime-local" label="تاريخ انتهاء العرض" InputLabelProps={{ shrink: true }} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
              </Grid>
              <Grid item xs={12} md={3}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Button component="label" variant="outlined" size="small" startIcon={<UploadRoundedIcon />} disabled={uploading} fullWidth sx={{ height: 40 }}>
                    {uploading ? "جاري الرفع…" : imageUrl ? "تم إرفاق صورة" : "إرفاق صورة"}
                    <input type="file" accept="image/*" hidden onChange={handleImageUpload} />
                  </Button>
                </Stack>
              </Grid>

              <Grid item xs={12} md={6}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="المنشآت المستهدفة (اتركه فارغاً لاستهداف الجميع عدا الصحية)"
                  SelectProps={{ multiple: true }}
                  value={targetEstIds}
                  onChange={(e) => {
                    const next = typeof e.target.value === "string" ? e.target.value.split(",") : e.target.value;
                    setTargetEstIds(next);
                  }}
                >
                  {targetableEstablishments.map((est) => (
                    <MenuItem key={est.id} value={est.id}>
                      {est.name} ({est.sector || "Restaurants"})
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>

              <Grid item xs={12} md={6}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="استهداف سلوك واهتمامات العملاء"
                  SelectProps={{ multiple: true }}
                  value={targetInterests}
                  onChange={(e) => setTargetInterests(typeof e.target.value === "string" ? e.target.value.split(",") : e.target.value)}
                >
                  {BEHAVIOR_INTERESTS.map((tag) => (
                    <MenuItem key={tag.value} value={tag.value}>{tag.label}</MenuItem>
                  ))}
                </TextField>
              </Grid>

              <Grid item xs={12} md={6}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="استهداف حسب تصنيف العملاء"
                  SelectProps={{ multiple: true }}
                  value={targetTiers}
                  onChange={(e) => setTargetTiers(typeof e.target.value === "string" ? e.target.value.split(",") : e.target.value)}
                >
                  {TIER_OPTIONS.map((t) => (
                    <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>
                  ))}
                </TextField>
              </Grid>

              <Grid item xs={12} md={6}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="استهداف حسب تقييمات العملاء"
                  SelectProps={{ multiple: true }}
                  value={targetRatings}
                  onChange={(e) => setTargetRatings(typeof e.target.value === "string" ? e.target.value.split(",").map(Number) : e.target.value.map(Number))}
                >
                  {RATING_OPTIONS.map((r) => (
                    <MenuItem key={r} value={r}>{"★".repeat(r)} ({r} نجوم)</MenuItem>
                  ))}
                </TextField>
              </Grid>

              {targetableEstablishments.length > 0 && (
                <Grid item xs={12}>
                  <Box sx={{ p: 2, borderRadius: "14px", border: `1px solid ${tokens.hairline}`, bgcolor: tokens.paper }}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={1} mb={1.5}>
                      <Box>
                        <Typography fontWeight={700} fontSize="0.92rem">
                          اختيار أسماء العملاء مباشرةً ({targetCustomerIds.length > 0 ? `تم تحديد ${targetCustomerIds.length}` : "الكل حسب الفلاتر"})
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          يمكنك اختيار أسماء محددة من كل منشأة أو تحديد الكل، أو ترك القائمة فارغة للاستهداف التلقائي حسب التقييم والتصنيف والسلوك.
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                        <TextField
                          select
                          size="small"
                          value={customerEstFilter}
                          onChange={(e) => setCustomerEstFilter(e.target.value)}
                          sx={{ minWidth: 160 }}
                        >
                          <MenuItem value="all">كل المنشآت</MenuItem>
                          {(targetEstIds.length > 0
                            ? targetableEstablishments.filter((e) => targetEstIds.includes(e.id))
                            : targetableEstablishments
                          ).map((est) => (
                            <MenuItem key={est.id} value={est.id}>{est.name}</MenuItem>
                          ))}
                        </TextField>
                        <TextField
                          size="small"
                          placeholder="بحث بالاسم أو الرقم..."
                          value={customerSearch}
                          onChange={(e) => setCustomerSearch(e.target.value)}
                          sx={{ minWidth: 180 }}
                        />
                        <Button size="small" variant="outlined" onClick={toggleSelectAllFiltered} disabled={filteredCustomers.length === 0}>
                          {filteredCustomers.length > 0 && filteredCustomers.every((c) => targetCustomerIds.includes(c.customerId))
                            ? "إلغاء تحديد الكل"
                            : "تحديد الكل"}
                        </Button>
                      </Stack>
                    </Stack>

                    {loadingCustomers ? (
                      <Typography variant="caption" color="text.secondary">جاري تحميل العملاء...</Typography>
                    ) : filteredCustomers.length === 0 ? (
                      <Typography variant="caption" color="text.secondary">لا يوجد عملاء مطابقون للفلاتر الحالية.</Typography>
                    ) : (
                      <Box sx={{ maxHeight: 220, overflowY: "auto", display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "1fr 1fr 1fr" }, gap: 0.5 }}>
                        {filteredCustomers.map((c) => (
                          <FormControlLabel
                            key={c.customerId}
                            control={
                              <Checkbox
                                size="small"
                                checked={targetCustomerIds.includes(c.customerId)}
                                onChange={() => toggleCustomerSelection(c.customerId)}
                              />
                            }
                            label={
                              <Typography variant="body2" fontSize="0.82rem">
                                {c.name} {c.phone ? `(${c.phone})` : ""}
                                {c.establishmentNames?.length ? ` — ${c.establishmentNames.join("، ")}` : ""}
                                {c.rating ? ` · ★${c.rating}` : ""}
                              </Typography>
                            }
                          />
                        ))}
                      </Box>
                    )}
                  </Box>
                </Grid>
              )}

              <Grid item xs={12}>
                <Stack direction="row" spacing={1.5}>
                  <Button variant="contained" onClick={handleSubmit} sx={{ bgcolor: tokens.ink, color: tokens.paper, px: 3 }}>
                    {editingId ? "حفظ التعديلات" : "نشر الحملة المركزية وإرسال Push"}
                  </Button>
                  {editingId && (
                    <Button variant="outlined" onClick={resetForm}>
                      إلغاء التعديل
                    </Button>
                  )}
                </Stack>
              </Grid>
            </Grid>
          </Paper>

          <Paper elevation={0} sx={cardSx}>
            <Typography fontWeight={800} fontSize="1.05rem" mb={2}>الحملات ({campaigns.length})</Typography>
            <Stack spacing={1.5}>
              {campaigns.map((c) => (
                <Stack key={c.id} direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={2} sx={{ p: 2, border: "1px solid #E2E8F0", borderRadius: "14px", backgroundColor: "#F8FAFC" }}>
                  <Stack direction="row" spacing={2} alignItems="center">
                    {c.image_url ? (
                      <Box component="img" src={resolveImageUrl(c.image_url)} alt={c.title} sx={{ width: 64, height: 64, borderRadius: "12px", objectFit: "cover" }} />
                    ) : null}
                    <Box>
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                        <Typography fontWeight={800}>{c.title}</Typography>
                        <Chip size="small" label={c.placement_type === "Sponsored" ? "Sponsored" : "Organic"} sx={c.placement_type === "Sponsored" ? { bgcolor: "#0F172A", color: "#FFFFFF" } : undefined} variant={c.placement_type === "Sponsored" ? "filled" : "outlined"} />
                        {c.discount_label ? <Chip size="small" label={c.discount_label} color="success" variant="outlined" /> : null}
                        {c.promo_code ? <Chip size="small" label={`كود: ${c.promo_code}`} /> : null}
                        <Chip size="small" label={`عمولة: ${c.commission_percent ?? 10}%`} variant="outlined" />
                        <Chip size="small" label={c.active ? "مفعّلة" : "ملغاة"} color={c.active ? "success" : "default"} variant="outlined" />
                      </Stack>
                      {c.description ? <Typography variant="body2" color="text.secondary">{c.description}</Typography> : null}
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                        {c.source_location ? `المكان: ${c.source_location} · ` : ""}
                        {c.expires_at ? `ينتهي: ${new Date(c.expires_at).toLocaleString("ar")} · ` : ""}
                        {`الاستخدامات: ${c.redemptions_count ?? 0} · أرباحك: ${Number(c.total_commission_earned ?? 0).toFixed(2)}`}
                      </Typography>
                    </Box>
                  </Stack>
                  <Stack direction="row" spacing={1} alignItems="center" flexShrink={0}>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<EditRoundedIcon />}
                      onClick={() => startEdit(c)}
                    >
                      تعديل
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color={c.active ? "warning" : "success"}
                      onClick={async () => {
                        const res = await fetch(`${API_BASE}/kyan/platform/campaigns/${c.id}`, {
                          method: "PATCH",
                          headers: authHeaders({ "Content-Type": "application/json" }),
                          body: JSON.stringify({ active: !c.active }),
                        }).then((r) => r.json());
                        if (res.ok && res.campaign) {
                          setCampaigns((prev) => prev.map((x) => (x.id === c.id ? { ...x, active: res.campaign.active } : x)));
                        }
                      }}
                    >
                      {c.active ? "إلغاء التفعيل" : "تفعيل"}
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      startIcon={<DeleteOutlineRoundedIcon />}
                      onClick={() => setDeleteTarget(c)}
                    >
                      حذف
                    </Button>
                  </Stack>
                </Stack>
              ))}
            </Stack>
          </Paper>
        </Stack>
      </Box>

      <Dialog open={Boolean(deleteTarget)} onClose={() => !deleting && setDeleteTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>تأكيد حذف الحملة</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            هل أنت متأكد من حذف الحملة «{deleteTarget?.title}»؟ لا يمكن التراجع عن هذا الإجراء.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting} variant="outlined">
            إلغاء
          </Button>
          <Button onClick={confirmDelete} disabled={deleting} variant="contained" color="error">
            {deleting ? "جاري الحذف..." : "حذف"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
