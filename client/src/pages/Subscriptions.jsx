import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
  FormControlLabel,
  Checkbox,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { tokens } from "../theme/theme";
import { SectionHeader } from "../components/SectionHeader";
import { subscriptionsApi } from "../api/subscriptions";
import { useAuth } from "../auth/AuthContext";

// صفحة "الاشتراكات": دورة حياة الاشتراك = فعّال ← فترة سماح (بعد انتهاء المدة) ←
// موقوف (بعد انتهاء السماح). مدة السماح بتحددها سياسة المنصة. البيانات ما بتنحذف
// أبداً عند الإيقاف. التجديد/التفعيل بيتم يدوياً باعتماد السوبر أدمن (بوابة
// الدفع الإلكتروني غير مفعّلة بعد).

const STATUS_LABELS = { Active: "فعّال", GracePeriod: "فترة سماح", Suspended: "موقوف", Retained: "محتفَظ به" };
const cellHead = { fontFamily: '"Cairo"', fontWeight: 700 };

function fmtDate(d) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString("ar", { day: "2-digit", month: "2-digit", year: "numeric" });
  } catch {
    return "—";
  }
}

export default function Subscriptions() {
  const { establishmentId } = useParams();
  const { currentUser, establishments } = useAuth();
  const isSuper = currentUser?.role === "super_admin";

  const [plans, setPlans] = useState([]);
  const [mine, setMine] = useState(null);
  const [all, setAll] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);

  const [targetId, setTargetId] = useState("");
  const [planTier, setPlanTier] = useState("Basic");
  const [approved, setApproved] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [plansData, mineData, allData] = await Promise.all([
        subscriptionsApi.plans(),
        subscriptionsApi.mine(establishmentId),
        isSuper ? subscriptionsApi.listAll() : Promise.resolve([]),
      ]);
      setPlans((plansData || []).map((p) => ({ ...p })));
      setMine(mineData);
      setAll(allData || []);
    } catch (err) {
      setNotice({ severity: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  }, [establishmentId, isSuper]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn, okText) => {
    setNotice(null);
    try {
      await fn();
      setNotice({ severity: "success", text: okText });
      await load();
    } catch (err) {
      setNotice({ severity: "error", text: err.message });
    }
  };

  const updatePlan = (tier, field, value) => setPlans((prev) => prev.map((p) => (p.tier === tier ? { ...p, [field]: value } : p)));
  const btnSx = { borderColor: tokens.ink, color: tokens.ink, fontFamily: '"Cairo"' };

  return (
    <Stack spacing={3}>
      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)} sx={{ fontFamily: '"Cairo"' }}>
          {notice.text}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: 3 }}>
        <SectionHeader title="اشتراك هذه المنشأة" />
        {!mine ? (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {loading ? "جاري التحميل…" : "ما في اشتراك مفعّل بعد — بتواصل السوبر أدمن لتفعيله."}
          </Typography>
        ) : (
          <Stack direction={{ xs: "column", sm: "row" }} spacing={3} alignItems={{ sm: "center" }}>
            <Chip
              label={STATUS_LABELS[mine.status] || mine.status}
              sx={mine.status === "Active" ? { backgroundColor: tokens.ink, color: tokens.paper, fontFamily: '"Cairo"', fontWeight: 700 } : { fontFamily: '"Cairo"', fontWeight: 700 }}
            />
            <Typography variant="body2">الخطة: <b>{mine.planTier}</b></Typography>
            <Typography variant="body2">تنتهي: <b>{fmtDate(mine.currentPeriodEnd)}</b></Typography>
            {mine.graceEndsAt && <Typography variant="body2">انتهاء السماح: <b>{fmtDate(mine.graceEndsAt)}</b></Typography>}
          </Stack>
        )}
      </Paper>

      {isSuper && (
        <>
          <Paper variant="outlined" sx={{ p: 3 }}>
            <SectionHeader title="تفعيل / تجديد اشتراك" />
            <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems={{ md: "center" }}>
              <TextField
                select
                size="small"
                label="المنشأة"
                value={(establishments || []).some((e) => e.id === targetId) ? targetId : ""}
                onChange={(e) => setTargetId(e.target.value)}
                sx={{ minWidth: 240, flex: 1 }}
              >
                {(establishments || []).map((e) => (
                  <MenuItem key={e.id} value={e.id}>
                    {e.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="الخطة"
                value={plans.some((p) => p.tier === planTier) ? planTier : ""}
                onChange={(e) => setPlanTier(e.target.value)}
                sx={{ minWidth: 160 }}
              >
                {plans.map((p) => (
                  <MenuItem key={p.tier} value={p.tier}>
                    {p.tier}
                  </MenuItem>
                ))}
              </TextField>
              <FormControlLabel
                control={<Checkbox size="small" checked={approved} onChange={(e) => setApproved(e.target.checked)} />}
                label="أعتمد الدفع اليدوي"
              />
              <Button
                variant="contained"
                disabled={!targetId || !approved}
                onClick={() =>
                  run(
                    () => subscriptionsApi.subscribe({ establishmentId: targetId, planTier, paymentMethod: "ManualAdminApproved", adminApproved: true }),
                    "تم تفعيل الاشتراك لمدة 30 يوماً",
                  )
                }
                sx={{ backgroundColor: tokens.ink, color: tokens.paper, fontFamily: '"Cairo"', "&:hover": { backgroundColor: tokens.ink } }}
              >
                تفعيل
              </Button>
            </Stack>
          </Paper>

          <Paper variant="outlined" sx={{ p: 3 }}>
            <SectionHeader
              title="كل الاشتراكات"
              action={
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() =>
                    run(async () => {
                      const r = await subscriptionsApi.evaluate();
                      setNotice({ severity: "info", text: `فُحص ${r.checked} اشتراك — تغيّرت حالة ${r.changed}` });
                    }, "تم الفحص")
                  }
                  sx={btnSx}
                >
                  فحص الاشتراكات الآن
                </Button>
              }
            />
            {all.length === 0 ? (
              <Typography variant="body2" sx={{ color: "text.secondary", py: 3, textAlign: "center" }}>
                {loading ? "جاري التحميل…" : "ما في اشتراكات بعد."}
              </Typography>
            ) : (
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={cellHead}>المنشأة</TableCell>
                      <TableCell sx={cellHead}>الخطة</TableCell>
                      <TableCell sx={cellHead}>الحالة</TableCell>
                      <TableCell sx={cellHead}>تنتهي</TableCell>
                      <TableCell sx={cellHead}>انتهاء السماح</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {all.map((s) => (
                      <TableRow key={s.businessId} hover>
                        <TableCell>{s.businessName}</TableCell>
                        <TableCell>{s.planTier}</TableCell>
                        <TableCell>
                          <Chip size="small" label={STATUS_LABELS[s.status] || s.status} sx={{ fontFamily: '"Cairo"' }} />
                        </TableCell>
                        <TableCell>{fmtDate(s.currentPeriodEnd)}</TableCell>
                        <TableCell>{fmtDate(s.graceEndsAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </Paper>
        </>
      )}

      <Paper variant="outlined" sx={{ p: 3 }}>
        <SectionHeader title="الخطط" />
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={cellHead}>الخطة</TableCell>
                <TableCell sx={cellHead}>أقصى عدد فروع</TableCell>
                <TableCell sx={cellHead}>حملات شهرياً</TableCell>
                <TableCell sx={cellHead}>السعر</TableCell>
                <TableCell sx={cellHead}>العملة</TableCell>
                {isSuper && <TableCell />}
              </TableRow>
            </TableHead>
            <TableBody>
              {plans.map((p) => (
                <TableRow key={p.tier}>
                  <TableCell><b>{p.tier}</b></TableCell>
                  {[
                    ["maxBranches", 110],
                    ["maxMonthlyCampaigns", 110],
                    ["priceAmount", 110],
                    ["currencyCode", 90],
                  ].map(([field, w]) => (
                    <TableCell key={field}>
                      <TextField
                        size="small"
                        value={p[field]}
                        disabled={!isSuper}
                        type={field === "currencyCode" ? "text" : "number"}
                        onChange={(e) => updatePlan(p.tier, field, e.target.value)}
                        sx={{ width: w }}
                      />
                    </TableCell>
                  ))}
                  {isSuper && (
                    <TableCell>
                      <Button
                        size="small"
                        onClick={() =>
                          run(
                            () =>
                              subscriptionsApi.savePlan(p.tier, {
                                maxBranches: Number(p.maxBranches),
                                maxMonthlyCampaigns: Number(p.maxMonthlyCampaigns),
                                priceAmount: Number(p.priceAmount),
                                currencyCode: String(p.currencyCode).toUpperCase(),
                              }),
                            "تم حفظ الخطة",
                          )
                        }
                        sx={{ fontFamily: '"Cairo"' }}
                      >
                        حفظ
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Paper>
    </Stack>
  );
}
