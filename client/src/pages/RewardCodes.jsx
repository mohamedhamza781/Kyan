import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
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
import ConfirmationNumberRoundedIcon from "@mui/icons-material/ConfirmationNumberRounded";
import { tokens } from "../theme/theme";
import { SectionHeader } from "../components/SectionHeader";
import { StatCard, StatGrid } from "../components/StatCard";
import { rewardCodesApi } from "../api/rewardCodes";
import { rewardsApi } from "../api/rewards";
import { couponsApi } from "../api/coupons";
import { useAuth } from "../auth/AuthContext";

// صفحة "أكواد الجوائز": دورة حياة كود الجائزة بعد استبدال النقاط.
// القواعد: خصم كامل النقاط (لا دفع جزئي نقاط + نقد)، العميل ما بيقدر يلغي كوده
// بنفسه، والإلغاء من الإدارة ما بيرجّع النقاط تلقائياً، ومصير النقاط عند
// الانتهاء بتحدده سياسة المنشأة (إبقاء الخصم أو إرجاعها للعميل).

const STATUS_LABELS = {
  Active: "فعّال",
  Redeemed: "مستبدَل",
  Expired: "منتهي",
  Cancelled: "ملغى",
  Pending: "قيد الانتظار",
};

const POLICY_LABELS = {
  KeepDeducted: "إبقاء النقاط مخصومة",
  RefundToCustomer: "إرجاع النقاط للعميل",
};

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

const cellHead = { fontFamily: '"Cairo"', fontWeight: 700 };

export default function RewardCodes() {
  const { establishmentId } = useParams();
  const { currentUser } = useAuth();
  const canAdmin = currentUser?.role === "super_admin" || currentUser?.role === "establishment_admin";

  const [codes, setCodes] = useState([]);
  const [rewards, setRewards] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [policy, setPolicy] = useState({ expiredPolicy: "KeepDeducted", defaultTtlMinutes: 1440 });
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null); // { severity, text }

  const [customer, setCustomer] = useState(null);
  const [rewardId, setRewardId] = useState("");
  const [redeemInput, setRedeemInput] = useState("");

  const customerNames = useMemo(() => {
    const m = new Map();
    customers.forEach((c) => m.set(String(c.customerId), c.name || c.phone || "—"));
    return m;
  }, [customers]);
  const rewardNames = useMemo(() => {
    const m = new Map();
    rewards.forEach((r) => m.set(String(r.id || r._id), r.name));
    return m;
  }, [rewards]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [codesData, rewardsData, custData, policyData] = await Promise.all([
        rewardCodesApi.list(establishmentId, statusFilter || undefined),
        rewardsApi.list(establishmentId),
        couponsApi.customersOverview(establishmentId),
        rewardCodesApi.getPolicy(establishmentId),
      ]);
      setCodes(codesData || []);
      setRewards((rewardsData || []).filter((r) => r.isActive !== false));
      setCustomers(custData || []);
      if (policyData) setPolicy(policyData);
    } catch (err) {
      setNotice({ severity: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  }, [establishmentId, statusFilter]);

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

  const issue = () =>
    run(async () => {
      const res = await rewardCodesApi.issue({ customerId: customer.customerId, rewardId }, establishmentId);
      setNotice({ severity: "success", text: `تم إصدار الكود ${res.rewardCode.code} — الرصيد المتبقي ${res.pointsBalance}` });
      setCustomer(null);
      setRewardId("");
    }, "تم إصدار الكود");

  const stats = useMemo(() => {
    const by = (s) => codes.filter((c) => c.status === s).length;
    return { active: by("Active"), redeemed: by("Redeemed"), expired: by("Expired"), cancelled: by("Cancelled") };
  }, [codes]);

  const selectedReward = rewards.find((r) => String(r.id || r._id) === rewardId);

  return (
    <Stack spacing={3}>
      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)} sx={{ fontFamily: '"Cairo"' }}>
          {notice.text}
        </Alert>
      )}

      <StatGrid>
        <StatCard label="أكواد فعّالة" value={stats.active} icon={<ConfirmationNumberRoundedIcon />} />
        <StatCard label="مستبدَلة" value={stats.redeemed} />
        <StatCard label="منتهية" value={stats.expired} />
        <StatCard label="ملغاة" value={stats.cancelled} />
      </StatGrid>

      <Paper variant="outlined" sx={{ p: 3 }}>
        <SectionHeader title="إصدار كود جائزة" />
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems={{ md: "flex-start" }}>
          <Autocomplete
            sx={{ minWidth: 260, flex: 1 }}
            options={customers}
            value={customer}
            onChange={(_, v) => setCustomer(v)}
            getOptionLabel={(c) => `${c.name || "—"} · ${c.phone || ""} · ${(c.pointsBalance || 0).toLocaleString("ar")} نقطة`}
            isOptionEqualToValue={(a, b) => a.customerId === b.customerId}
            renderInput={(p) => <TextField {...p} label="العميل" size="small" />}
          />
          <TextField
            select
            size="small"
            label="الجائزة"
            value={rewardId}
            onChange={(e) => setRewardId(e.target.value)}
            sx={{ minWidth: 240, flex: 1 }}
          >
            {rewards.map((r) => (
              <MenuItem key={r.id || r._id} value={String(r.id || r._id)}>
                {r.name} — {r.pointsCost} نقطة
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="contained"
            disabled={!customer || !rewardId}
            onClick={issue}
            sx={{ backgroundColor: tokens.ink, color: tokens.paper, fontFamily: '"Cairo"', "&:hover": { backgroundColor: tokens.ink } }}
          >
            إصدار الكود
          </Button>
        </Stack>
        {customer && selectedReward && (customer.pointsBalance || 0) < selectedReward.pointsCost && (
          <Typography variant="caption" sx={{ color: "error.main", display: "block", mt: 1 }}>
            رصيد العميل لا يكفي — الجائزة تُخصم نقاطها كاملة ولا يوجد دفع جزئي بالنقد.
          </Typography>
        )}
      </Paper>

      <Paper variant="outlined" sx={{ p: 3 }}>
        <SectionHeader title="استبدال كود عند الكاشير" />
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <TextField
            size="small"
            label="كود الجائزة"
            placeholder="KYAN-XXXXXXXX"
            value={redeemInput}
            onChange={(e) => setRedeemInput(e.target.value)}
            sx={{ flex: 1 }}
            inputProps={{ dir: "ltr" }}
          />
          <Button
            variant="outlined"
            disabled={!redeemInput.trim()}
            onClick={() =>
              run(async () => {
                await rewardCodesApi.redeem({ code: redeemInput.trim() }, establishmentId);
                setRedeemInput("");
              }, "تم استبدال الكود")
            }
            sx={{ borderColor: tokens.ink, color: tokens.ink, fontFamily: '"Cairo"' }}
          >
            استبدال
          </Button>
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 3 }}>
        <SectionHeader
          title="الأكواد المُصدرة"
          action={
            <Stack direction="row" spacing={1}>
              <TextField
                select
                size="small"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                sx={{ minWidth: 140 }}
                SelectProps={{ displayEmpty: true }}
              >
                <MenuItem value="">كل الحالات</MenuItem>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <MenuItem key={k} value={k}>
                    {v}
                  </MenuItem>
                ))}
              </TextField>
              {canAdmin && (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() =>
                    run(async () => {
                      const r = await rewardCodesApi.expireDue(establishmentId);
                      setNotice({ severity: "info", text: `تمت معالجة ${r.count} كود منتهي` });
                    }, "تمت المعالجة")
                  }
                  sx={{ borderColor: tokens.ink, color: tokens.ink, fontFamily: '"Cairo"' }}
                >
                  معالجة المنتهية
                </Button>
              )}
            </Stack>
          }
        />
        {codes.length === 0 ? (
          <Typography variant="body2" sx={{ color: "text.secondary", py: 3, textAlign: "center" }}>
            {loading ? "جاري التحميل…" : "ما في أكواد بعد."}
          </Typography>
        ) : (
          <Box sx={{ overflowX: "auto", maxHeight: 460, overflowY: "auto" }}>
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={cellHead}>الكود</TableCell>
                  <TableCell sx={cellHead}>العميل</TableCell>
                  <TableCell sx={cellHead}>الجائزة</TableCell>
                  <TableCell align="center" sx={cellHead}>النقاط</TableCell>
                  <TableCell sx={cellHead}>الحالة</TableCell>
                  <TableCell sx={cellHead}>ينتهي</TableCell>
                  {canAdmin && <TableCell sx={cellHead} />}
                </TableRow>
              </TableHead>
              <TableBody>
                {codes.map((c) => (
                  <TableRow key={c.id} hover>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace', direction: "ltr" }}>{c.code}</TableCell>
                    <TableCell>{customerNames.get(String(c.customerId)) || "—"}</TableCell>
                    <TableCell>{rewardNames.get(String(c.rewardId)) || "—"}</TableCell>
                    <TableCell align="center">{c.pointsDeducted.toLocaleString("ar")}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={STATUS_LABELS[c.status] || c.status}
                        sx={
                          c.status === "Active"
                            ? { backgroundColor: tokens.ink, color: tokens.paper, fontFamily: '"Cairo"', fontWeight: 600 }
                            : { fontFamily: '"Cairo"' }
                        }
                      />
                      {c.refunded && (
                        <Chip size="small" variant="outlined" label="أُعيدت النقاط" sx={{ ms: 0.5, mr: 0.5, fontFamily: '"Cairo"' }} />
                      )}
                    </TableCell>
                    <TableCell>{fmtDateTime(c.expiresAt)}</TableCell>
                    {canAdmin && (
                      <TableCell>
                        {c.status === "Active" && (
                          <Button
                            size="small"
                            color="inherit"
                            onClick={() => run(() => rewardCodesApi.cancel(c.id, {}, establishmentId), "تم إلغاء الكود (بدون استرجاع نقاط)")}
                            sx={{ fontFamily: '"Cairo"' }}
                          >
                            إلغاء
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>

      {canAdmin && (
        <Paper variant="outlined" sx={{ p: 3 }}>
          <SectionHeader title="سياسة الأكواد المنتهية" />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }}>
            <TextField
              select
              size="small"
              label="عند انتهاء الكود"
              value={policy.expiredPolicy}
              onChange={(e) => setPolicy((p) => ({ ...p, expiredPolicy: e.target.value }))}
              sx={{ minWidth: 240 }}
            >
              {Object.entries(POLICY_LABELS).map(([k, v]) => (
                <MenuItem key={k} value={k}>
                  {v}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              type="number"
              label="مدة الصلاحية (دقيقة)"
              value={policy.defaultTtlMinutes}
              onChange={(e) => setPolicy((p) => ({ ...p, defaultTtlMinutes: e.target.value }))}
              sx={{ width: 190 }}
              inputProps={{ min: 1 }}
            />
            <Button
              variant="outlined"
              onClick={() =>
                run(
                  () =>
                    rewardCodesApi.savePolicy(
                      { expiredPolicy: policy.expiredPolicy, defaultTtlMinutes: Number(policy.defaultTtlMinutes) },
                      establishmentId,
                    ),
                  "تم حفظ السياسة",
                )
              }
              sx={{ borderColor: tokens.ink, color: tokens.ink, fontFamily: '"Cairo"' }}
            >
              حفظ
            </Button>
          </Stack>
        </Paper>
      )}
    </Stack>
  );
}
