import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  IconButton,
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
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { tokens } from "../theme/theme";
import { SectionHeader } from "../components/SectionHeader";
import { loyaltyApi } from "../api/loyalty";
import { couponsApi } from "../api/coupons";
import { useAuth } from "../auth/AuthContext";

// صفحة "شرائح الولاء":
// 1) شرائح قابلة للتخصيص لكل منشأة (حد أدنى للزيارات + حد أدنى لمجموع النقاط المكتسبة،
//    والشريحة هي أعلى شريحة يستوفي العميل كل شروطها).
// 2) تعديل يدوي للنقاط أو خصم مرتجع: بصلاحية معتمدة فقط، وبسبب إلزامي، وبسجل
//    تدقيق لا يتغيّر، ولا يمكن أن ينزل الرصيد تحت الصفر.

const KIND_LABELS = {
  ManualAdjustment: "تعديل يدوي",
  ReturnDeduction: "خصم مرتجع",
};

const cellHead = { fontFamily: '"Cairo"', fontWeight: 700 };

function fmtDateTime(d) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString("ar", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return "—";
  }
}

export default function LoyaltyTiers() {
  const { establishmentId } = useParams();
  const { currentUser } = useAuth();
  const canApprove = currentUser?.role === "super_admin" || currentUser?.role === "establishment_admin";

  const [tiers, setTiers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);

  const [customer, setCustomer] = useState(null);
  const [kind, setKind] = useState("ManualAdjustment");
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");

  const customerNames = useMemo(() => {
    const m = new Map();
    customers.forEach((c) => m.set(String(c.customerId), c.name || c.phone || "—"));
    return m;
  }, [customers]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tiersData, custData, adjData] = await Promise.all([
        loyaltyApi.listTiers(establishmentId),
        couponsApi.customersOverview(establishmentId),
        canApprove ? loyaltyApi.listAdjustments(establishmentId) : Promise.resolve([]),
      ]);
      setTiers((tiersData || []).map((t) => ({ name: t.name, minVisits: t.minVisits, minTotalPoints: t.minTotalPoints })));
      setCustomers(custData || []);
      setAdjustments(adjData || []);
    } catch (err) {
      setNotice({ severity: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  }, [establishmentId, canApprove]);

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

  const updateTier = (i, field, value) => setTiers((prev) => prev.map((t, idx) => (idx === i ? { ...t, [field]: value } : t)));
  const addTier = () => setTiers((prev) => [...prev, { name: "", minVisits: 0, minTotalPoints: 0 }]);
  const removeTier = (i) => setTiers((prev) => prev.filter((_, idx) => idx !== i));

  const saveTiers = () =>
    run(async () => {
      const payload = tiers.map((t) => ({
        name: t.name.trim(),
        minVisits: Number(t.minVisits),
        minTotalPoints: Number(t.minTotalPoints),
      }));
      const res = await loyaltyApi.saveTiers(payload, establishmentId);
      setNotice({ severity: "success", text: `تم حفظ الشرائح — أُعيد تقييم ${res.reevaluated.total} عميل (تغيّرت شريحة ${res.reevaluated.changed})` });
    }, "تم حفظ الشرائح");

  const submitAdjustment = () =>
    run(async () => {
      let value = Number(delta);
      if (kind === "ReturnDeduction" && value > 0) value = -value; // الخصم دائماً سالب
      const res = await loyaltyApi.adjust({ customerId: customer.customerId, delta: value, reason: reason.trim(), kind }, establishmentId);
      setNotice({ severity: "success", text: `تم التعديل — الرصيد الجديد ${res.pointsBalance}${res.tier ? ` · الشريحة ${res.tier}` : ""}` });
      setDelta("");
      setReason("");
      setCustomer(null);
    }, "تم التعديل");

  const deltaNum = Number(delta);
  const canSubmit = customer && reason.trim() && Number.isInteger(deltaNum) && deltaNum !== 0;
  const btnSx = { borderColor: tokens.ink, color: tokens.ink, fontFamily: '"Cairo"' };

  return (
    <Stack spacing={3}>
      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)} sx={{ fontFamily: '"Cairo"' }}>
          {notice.text}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: 3 }}>
        <SectionHeader
          title="شرائح الولاء"
          action={
            canApprove && (
              <Button size="small" startIcon={<AddRoundedIcon />} onClick={addTier} sx={btnSx} variant="outlined">
                شريحة
              </Button>
            )
          }
        />
        <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
          رتّب الشرائح من الأدنى إلى الأعلى. العميل يأخذ أعلى شريحة يستوفي <b>كل</b> شروطها (الزيارات والنقاط المكتسبة معاً).
        </Typography>
        {loading && tiers.length === 0 ? (
          <Typography variant="body2" sx={{ color: "text.secondary", textAlign: "center", py: 2 }}>
            جاري التحميل…
          </Typography>
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={cellHead}>#</TableCell>
                  <TableCell sx={cellHead}>اسم الشريحة</TableCell>
                  <TableCell sx={cellHead}>الحد الأدنى للزيارات</TableCell>
                  <TableCell sx={cellHead}>الحد الأدنى للنقاط المكتسبة</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {tiers.map((t, i) => (
                  <TableRow key={i}>
                    <TableCell>{(i + 1).toLocaleString("ar")}</TableCell>
                    <TableCell>
                      <TextField size="small" value={t.name} disabled={!canApprove} onChange={(e) => updateTier(i, "name", e.target.value)} />
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        type="number"
                        value={t.minVisits}
                        disabled={!canApprove}
                        onChange={(e) => updateTier(i, "minVisits", e.target.value)}
                        inputProps={{ min: 0 }}
                        sx={{ width: 120 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        type="number"
                        value={t.minTotalPoints}
                        disabled={!canApprove}
                        onChange={(e) => updateTier(i, "minTotalPoints", e.target.value)}
                        inputProps={{ min: 0 }}
                        sx={{ width: 150 }}
                      />
                    </TableCell>
                    <TableCell>
                      {canApprove && tiers.length > 1 && (
                        <IconButton size="small" onClick={() => removeTier(i)} aria-label="حذف الشريحة">
                          <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
        {canApprove && (
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            <Button variant="outlined" onClick={saveTiers} sx={btnSx}>
              حفظ الشرائح
            </Button>
            <Button
              variant="text"
              color="inherit"
              onClick={() =>
                run(async () => {
                  const r = await loyaltyApi.evaluate({}, establishmentId);
                  setNotice({ severity: "info", text: `أُعيد تقييم ${r.total} عميل — تغيّرت شريحة ${r.changed}` });
                }, "تمت إعادة التقييم")
              }
              sx={{ fontFamily: '"Cairo"' }}
            >
              إعادة تقييم كل العملاء
            </Button>
          </Stack>
        )}
      </Paper>

      {canApprove && (
        <>
          <Paper variant="outlined" sx={{ p: 3 }}>
            <SectionHeader title="تعديل نقاط يدوي (بسجل تدقيق)" />
            <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
              <Autocomplete
                sx={{ minWidth: 260, flex: 1 }}
                options={customers}
                value={customer}
                onChange={(_, v) => setCustomer(v)}
                getOptionLabel={(c) => `${c.name || "—"} · ${c.phone || ""} · ${(c.pointsBalance || 0).toLocaleString("ar")} نقطة`}
                isOptionEqualToValue={(a, b) => a.customerId === b.customerId}
                renderInput={(p) => <TextField {...p} label="العميل" size="small" />}
              />
              <TextField select size="small" label="النوع" value={kind} onChange={(e) => setKind(e.target.value)} sx={{ minWidth: 150 }}>
                {Object.entries(KIND_LABELS).map(([k, v]) => (
                  <MenuItem key={k} value={k}>
                    {v}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                type="number"
                label={kind === "ReturnDeduction" ? "النقاط المخصومة" : "النقاط (+ إضافة / − خصم)"}
                value={delta}
                onChange={(e) => setDelta(e.target.value)}
                sx={{ width: 190 }}
              />
            </Stack>
            <TextField
              size="small"
              fullWidth
              label="السبب (إلزامي)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              sx={{ mt: 2 }}
              inputProps={{ maxLength: 300 }}
            />
            <Button
              variant="contained"
              disabled={!canSubmit}
              onClick={submitAdjustment}
              sx={{ mt: 2, backgroundColor: tokens.ink, color: tokens.paper, fontFamily: '"Cairo"', "&:hover": { backgroundColor: tokens.ink } }}
            >
              تسجيل التعديل
            </Button>
          </Paper>

          <Paper variant="outlined" sx={{ p: 3 }}>
            <SectionHeader title="سجل التعديلات" />
            {adjustments.length === 0 ? (
              <Typography variant="body2" sx={{ color: "text.secondary", py: 3, textAlign: "center" }}>
                {loading ? "جاري التحميل…" : "ما في تعديلات مسجّلة."}
              </Typography>
            ) : (
              <Box sx={{ overflowX: "auto", maxHeight: 400, overflowY: "auto" }}>
                <Table stickyHeader size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={cellHead}>التاريخ</TableCell>
                      <TableCell sx={cellHead}>العميل</TableCell>
                      <TableCell sx={cellHead}>النوع</TableCell>
                      <TableCell align="center" sx={cellHead}>التغيير</TableCell>
                      <TableCell align="center" sx={cellHead}>الرصيد بعد</TableCell>
                      <TableCell sx={cellHead}>السبب</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {adjustments.map((a) => (
                      <TableRow key={a.id} hover>
                        <TableCell>{fmtDateTime(a.createdAt)}</TableCell>
                        <TableCell>{customerNames.get(String(a.customerId)) || "—"}</TableCell>
                        <TableCell>{KIND_LABELS[a.kind] || a.kind}</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700, direction: "ltr" }}>
                          {a.delta > 0 ? `+${a.delta}` : a.delta}
                        </TableCell>
                        <TableCell align="center">{(a.balanceAfter ?? 0).toLocaleString("ar")}</TableCell>
                        <TableCell>{a.reason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </Paper>
        </>
      )}
    </Stack>
  );
}
