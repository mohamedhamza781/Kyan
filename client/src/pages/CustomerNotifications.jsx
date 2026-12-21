import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  Switch,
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
import { customerNotificationsApi } from "../api/customerNotifications";
import { couponsApi } from "../api/coupons";
import { useAuth } from "../auth/AuthContext";

// صفحة "إشعارات العملاء":
// - كل عميل إله موافقة منفصلة لكل منشأة: القنوات المسموحة + الاشتراك بالرسائل التسويقية.
// - الإرسال ما بيتم إلا عبر قناة وافق عليها العميل؛ الرسائل التسويقية بتحتاج اشتراك تسويقي.
// - بدون سجل موافقة ما بينبعت أي شي. كل محاولة (أُرسل / تُجوّز بدون موافقة / فشل) بتتسجل.

const CHANNEL_LABELS = { Push: "إشعار Push", WhatsApp: "واتساب", Sms: "SMS", InApp: "داخل التطبيق" };
const CATEGORY_LABELS = { Transactional: "تشغيلي (طلب/حساب)", Marketing: "تسويقي" };
const STATUS_LABELS = { Sent: "أُرسل", SkippedNoConsent: "تجاوز (بدون موافقة)", Failed: "فشل" };
const CHANNELS = Object.keys(CHANNEL_LABELS);

const cellHead = { fontFamily: '"Cairo"', fontWeight: 700 };

function fmtDateTime(d) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString("ar", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch {
    return "—";
  }
}

export default function CustomerNotifications() {
  const { establishmentId } = useParams();
  const { currentUser } = useAuth();
  const canSend = ["super_admin", "establishment_admin", "marketing_manager"].includes(currentUser?.role);

  const [customers, setCustomers] = useState([]);
  const [consents, setConsents] = useState({});
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);

  const [category, setCategory] = useState("Transactional");
  const [channels, setChannels] = useState(["Push"]);
  const [recipients, setRecipients] = useState([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const names = useMemo(() => {
    const m = new Map();
    customers.forEach((c) => m.set(String(c.customerId), c.name || c.phone || "—"));
    return m;
  }, [customers]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [custData, consentData, logData] = await Promise.all([
        couponsApi.customersOverview(establishmentId),
        customerNotificationsApi.listConsents(establishmentId),
        canSend ? customerNotificationsApi.listLogs(establishmentId) : Promise.resolve([]),
      ]);
      setCustomers(custData || []);
      setConsents(Object.fromEntries((consentData || []).map((c) => [String(c.customerId), c])));
      setLogs(logData || []);
    } catch (err) {
      setNotice({ severity: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  }, [establishmentId, canSend]);

  useEffect(() => {
    load();
  }, [load]);

  const saveConsent = async (customerId, patch) => {
    const current = consents[customerId] || { allowedChannels: [], marketingOptIn: false };
    const next = { ...current, ...patch };
    setConsents((prev) => ({ ...prev, [customerId]: next })); // تحديث فوري، ويتراجع لو فشل
    try {
      await customerNotificationsApi.saveConsent(
        customerId,
        { allowedChannels: next.allowedChannels, marketingOptIn: next.marketingOptIn },
        establishmentId,
      );
    } catch (err) {
      setConsents((prev) => ({ ...prev, [customerId]: current }));
      setNotice({ severity: "error", text: err.message });
    }
  };

  const toggleChannel = (customerId, channel) => {
    const current = consents[customerId]?.allowedChannels || [];
    const allowedChannels = current.includes(channel) ? current.filter((c) => c !== channel) : [...current, channel];
    saveConsent(customerId, { allowedChannels });
  };

  const send = async () => {
    setNotice(null);
    try {
      const res = await customerNotificationsApi.dispatch(
        { customerIds: recipients.map((r) => r.customerId), category, channels, title: title.trim(), body: body.trim() },
        establishmentId,
      );
      setNotice({
        severity: res.failed > 0 ? "warning" : "success",
        text: `أُرسل ${res.sent} · تُجوّز بدون موافقة ${res.skippedNoConsent} · فشل ${res.failed}`,
      });
      setTitle("");
      setBody("");
      await load();
    } catch (err) {
      setNotice({ severity: "error", text: err.message });
    }
  };

  const canSubmit = recipients.length > 0 && channels.length > 0 && title.trim();

  return (
    <Stack spacing={3}>
      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)} sx={{ fontFamily: '"Cairo"' }}>
          {notice.text}
        </Alert>
      )}

      {canSend && (
        <Paper variant="outlined" sx={{ p: 3 }}>
          <SectionHeader title="إرسال إشعار" />
          <Stack spacing={2}>
            <Autocomplete
              multiple
              size="small"
              options={customers}
              value={recipients}
              onChange={(_, v) => setRecipients(v.slice(0, 200))}
              getOptionLabel={(c) => `${c.name || "—"} · ${c.phone || ""}`}
              isOptionEqualToValue={(a, b) => a.customerId === b.customerId}
              renderInput={(p) => <TextField {...p} label="المستلمون (حتى 200)" />}
            />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField select size="small" label="النوع" value={category} onChange={(e) => setCategory(e.target.value)} sx={{ minWidth: 200 }}>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <MenuItem key={k} value={k}>
                    {v}
                  </MenuItem>
                ))}
              </TextField>
              <Stack direction="row" flexWrap="wrap">
                {CHANNELS.map((ch) => (
                  <FormControlLabel
                    key={ch}
                    control={
                      <Checkbox
                        size="small"
                        checked={channels.includes(ch)}
                        onChange={() => setChannels((prev) => (prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]))}
                      />
                    }
                    label={CHANNEL_LABELS[ch]}
                  />
                ))}
              </Stack>
            </Stack>
            <TextField size="small" label="العنوان" value={title} onChange={(e) => setTitle(e.target.value)} inputProps={{ maxLength: 120 }} />
            <TextField size="small" label="النص" value={body} onChange={(e) => setBody(e.target.value)} multiline minRows={2} inputProps={{ maxLength: 1000 }} />
            <Box>
              <Button
                variant="contained"
                disabled={!canSubmit}
                onClick={send}
                sx={{ backgroundColor: tokens.ink, color: tokens.paper, fontFamily: '"Cairo"', "&:hover": { backgroundColor: tokens.ink } }}
              >
                إرسال (للموافِقين فقط)
              </Button>
            </Box>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              SMS وداخل التطبيق غير مفعّلين تقنياً حالياً (لا يوجد مزوّد) — أي محاولة عليهما تُسجَّل كـ "فشل".
            </Typography>
          </Stack>
        </Paper>
      )}

      <Paper variant="outlined" sx={{ p: 3 }}>
        <SectionHeader title="موافقات العملاء" />
        {customers.length === 0 ? (
          <Typography variant="body2" sx={{ color: "text.secondary", py: 3, textAlign: "center" }}>
            {loading ? "جاري التحميل…" : "ما في عملاء مسجّلين بعد."}
          </Typography>
        ) : (
          <Box sx={{ overflowX: "auto", maxHeight: 420, overflowY: "auto" }}>
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={cellHead}>العميل</TableCell>
                  {CHANNELS.map((ch) => (
                    <TableCell key={ch} align="center" sx={cellHead}>
                      {CHANNEL_LABELS[ch]}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={cellHead}>تسويق</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {customers.map((c) => {
                  const id = String(c.customerId);
                  const consent = consents[id];
                  return (
                    <TableRow key={id} hover>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {c.name || "—"}
                        </Typography>
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>
                          {c.phone || ""}
                        </Typography>
                      </TableCell>
                      {CHANNELS.map((ch) => (
                        <TableCell key={ch} align="center">
                          <Checkbox size="small" checked={Boolean(consent?.allowedChannels?.includes(ch))} onChange={() => toggleChannel(id, ch)} />
                        </TableCell>
                      ))}
                      <TableCell align="center">
                        <Switch size="small" checked={Boolean(consent?.marketingOptIn)} onChange={(e) => saveConsent(id, { marketingOptIn: e.target.checked })} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>

      {canSend && (
        <Paper variant="outlined" sx={{ p: 3 }}>
          <SectionHeader title="سجل الإرسال" />
          {logs.length === 0 ? (
            <Typography variant="body2" sx={{ color: "text.secondary", py: 3, textAlign: "center" }}>
              {loading ? "جاري التحميل…" : "ما في عمليات إرسال بعد."}
            </Typography>
          ) : (
            <Box sx={{ overflowX: "auto", maxHeight: 400, overflowY: "auto" }}>
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={cellHead}>الوقت</TableCell>
                    <TableCell sx={cellHead}>العميل</TableCell>
                    <TableCell sx={cellHead}>القناة</TableCell>
                    <TableCell sx={cellHead}>النوع</TableCell>
                    <TableCell sx={cellHead}>الحالة</TableCell>
                    <TableCell sx={cellHead}>ملاحظة</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {logs.map((l) => (
                    <TableRow key={l.id} hover>
                      <TableCell>{fmtDateTime(l.createdAt)}</TableCell>
                      <TableCell>{names.get(String(l.customerId)) || "—"}</TableCell>
                      <TableCell>{CHANNEL_LABELS[l.channel] || l.channel}</TableCell>
                      <TableCell>{CATEGORY_LABELS[l.category] || l.category}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={STATUS_LABELS[l.status] || l.status}
                          sx={l.status === "Sent" ? { backgroundColor: tokens.ink, color: tokens.paper, fontFamily: '"Cairo"' } : { fontFamily: '"Cairo"' }}
                        />
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>{l.detail || ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </Paper>
      )}
    </Stack>
  );
}
