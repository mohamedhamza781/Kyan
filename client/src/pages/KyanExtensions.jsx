import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Box,
  Button,
  Grid,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
  Chip,
} from "@mui/material";
import { SectionHeader } from "../components/SectionHeader";
import { tokens } from "../theme/theme";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export default function KyanExtensions() {
  const { establishmentId } = useParams();
  const bizId = establishmentId || "biz-a";
  const [tab, setTab] = useState(0);
  const [notice, setNotice] = useState("");

  const [invoices, setInvoices] = useState([]);
  const [invoiceAmount, setInvoiceAmount] = useState("120");
  const [fefoCustomerId, setFefoCustomerId] = useState("cust-demo");
  const [fefoConsumePts, setFefoConsumePts] = useState("10");
  const [fefoWallet, setFefoWallet] = useState(null);
  const [qrs, setQrs] = useState([]);
  const [qrLevel, setQrLevel] = useState("Branch");
  const [qrTarget, setQrTarget] = useState(`/b/${bizId}`);
  const [roles, setRoles] = useState([]);
  const [roleName, setRoleName] = useState("BranchManager");
  const [branchId, setBranchId] = useState("branch-1");
  const [kbDocs, setKbDocs] = useState([]);
  const [kbTitle, setKbTitle] = useState("Loyalty & Return Policy.pdf");
  const [kbType, setKbType] = useState("Pdf");
  const [kbContent, setKbContent] = useState("Points are redeemed via FEFO and expire after 180 days.");
  const [workflows, setWorkflows] = useState([]);
  const [wfEvent, setWfEvent] = useState("VisitRecorded");
  const [graceDays, setGraceDays] = useState(7);
  const [retentionDays, setRetentionDays] = useState(365);
  const [commType, setCommType] = useState("SponsoredOffer");
  const [commRate, setCommRate] = useState("12.5");
  const [commissions, setCommissions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [aiAnalytics, setAiAnalytics] = useState({ total: 0, handoffs: 0, refused_mutations: 0 });
  const [platformCampaigns, setPlatformCampaigns] = useState([]);
  const [healthExcluded, setHealthExcluded] = useState(false);

  async function api(path, options = {}) {
    const res = await fetch(`${API_BASE}/kyan${path}`, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    return res.json();
  }

  async function loadAll() {
    const [inv, qr, rl, kb, wf, pol, cm, aud, aia, pcamp] = await Promise.all([
      api(`/establishments/${bizId}/invoices`),
      api(`/establishments/${bizId}/qr`),
      api(`/establishments/${bizId}/roles`),
      api(`/establishments/${bizId}/kb`),
      api(`/establishments/${bizId}/workflows`),
      api("/platform/policies"),
      api("/platform/commissions"),
      api(`/establishments/${bizId}/audit-logs`),
      api(`/establishments/${bizId}/ai/analytics`),
      api(`/establishments/${bizId}/platform-campaigns`),
    ]);
    if (inv.ok) setInvoices(inv.invoices);
    if (qr.ok) setQrs(qr.qrs);
    if (rl.ok) setRoles(rl.roles);
    if (kb.ok) setKbDocs(kb.documents);
    if (wf.ok) setWorkflows(wf.workflows);
    if (pol.ok && pol.policy) {
      setGraceDays(pol.policy.grace_period_days);
      setRetentionDays(pol.policy.retention_days);
    }
    if (cm.ok) setCommissions(cm.rules);
    if (aud.ok) setAuditLogs(aud.logs);
    if (aia.ok && aia.analytics) setAiAnalytics(aia.analytics);
    if (pcamp.ok) {
      setPlatformCampaigns(pcamp.campaigns || []);
      setHealthExcluded(Boolean(pcamp.healthExcluded));
    }
  }

  useEffect(() => {
    loadAll().catch(() => {});
  }, [bizId]);

  const cardSx = {
    p: 3,
    borderRadius: "20px",
    border: `1px solid ${tokens.hairline || "rgba(0,0,0,0.08)"}`,
    backgroundColor: "#ffffff",
  };

  return (
    <Box>
      <SectionHeader
        title="توسعات كيان (Kyan Platform Extensions)"
        action={
          <Button variant="outlined" size="small" onClick={loadAll}>
            تحديث البيانات
          </Button>
        }
      />

      {notice ? (
        <Paper elevation={0} sx={{ ...cardSx, mb: 2, py: 1.5 }}>
          <Typography fontWeight={700}>{notice}</Typography>
        </Paper>
      ) : null}

      <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ mb: 2.5 }} variant="scrollable" scrollButtons="auto">
        <Tab label="الفواتير و FEFO" />
        <Tab label="رموز QR الديناميكية" />
        <Tab label="الصلاحيات RBAC" />
        <Tab label="الذكاء الاصطناعي والمهام" />
        <Tab label="سياسات المنصة والعمولات" />
        <Tab label="سجل التدقيق وتحليلات AI" />
      </Tabs>

      {tab === 0 ? (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={5}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>إرسال فاتورة للمراجعة (OCR + Anomaly)</Typography>
              <Stack spacing={2}>
                <TextField label="المبلغ (ILS)" type="number" size="small" value={invoiceAmount} onChange={(e) => setInvoiceAmount(e.target.value)} />
                <Button
                  variant="contained"
                  onClick={async () => {
                    const res = await api(`/establishments/${bizId}/invoices`, {
                      method: "POST",
                      body: JSON.stringify({ customerId: fefoCustomerId, declaredAmount: Number(invoiceAmount), currencyCode: "ILS" }),
                    });
                    if (res.ok) {
                      setNotice(`تم إرسال الفاتورة ${res.submission.id}`);
                      loadAll();
                    }
                  }}
                >
                  إرسال للمراجعة
                </Button>
                <Typography fontWeight={700} pt={1}>محفظة العميل واستهلاك FEFO</Typography>
                <TextField label="معرّف العميل" size="small" value={fefoCustomerId} onChange={(e) => setFefoCustomerId(e.target.value)} />
                <Stack direction="row" spacing={1}>
                  <TextField label="نقاط للاستهلاك" type="number" size="small" value={fefoConsumePts} onChange={(e) => setFefoConsumePts(e.target.value)} />
                  <Button
                    variant="outlined"
                    onClick={async () => {
                      const w = await api(`/establishments/${bizId}/customers/${fefoCustomerId}/wallet`);
                      if (w.ok) setFefoWallet(w.wallet);
                    }}
                  >
                    عرض الرصيد
                  </Button>
                  <Button
                    variant="contained"
                    onClick={async () => {
                      const r = await api(`/establishments/${bizId}/fefo/consume`, {
                        method: "POST",
                        body: JSON.stringify({ customerId: fefoCustomerId, points: Number(fefoConsumePts) }),
                      });
                      setNotice(r.ok ? `تم خصم ${fefoConsumePts} نقطة بنظام FEFO (المتبقي: ${r.remainingAvailable})` : r.error);
                      const w = await api(`/establishments/${bizId}/customers/${fefoCustomerId}/wallet`);
                      if (w.ok) setFefoWallet(w.wallet);
                    }}
                  >
                    خصم FEFO
                  </Button>
                </Stack>
                {fefoWallet ? (
                  <Chip label={`المتاح: ${fefoWallet.available} | المكتسب: ${fefoWallet.totalEarned} | المستوى: ${fefoWallet.currentTierName}`} />
                ) : null}
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12} md={7}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>طابور مراجعة الفواتير</Typography>
              <Stack spacing={1.5}>
                {invoices.map((inv) => (
                  <Stack key={inv.id} direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 1.5, border: `1px solid ${tokens.hairline}`, borderRadius: "12px" }}>
                    <Box>
                      <Typography fontWeight={700}>{inv.id} · {inv.declared_amount} {inv.currency_code}</Typography>
                      <Typography variant="caption" color="text.secondary">{inv.status}</Typography>
                    </Box>
                    {inv.status === "PendingReview" ? (
                      <Stack direction="row" spacing={1}>
                        <Button size="small" variant="contained" onClick={async () => { await api(`/establishments/${bizId}/invoices/${inv.id}/review`, { method: "POST", body: JSON.stringify({ decision: "Approved" }) }); loadAll(); }}>اعتماد</Button>
                        <Button size="small" variant="outlined" color="error" onClick={async () => { await api(`/establishments/${bizId}/invoices/${inv.id}/review`, { method: "POST", body: JSON.stringify({ decision: "Rejected" }) }); loadAll(); }}>رفض</Button>
                      </Stack>
                    ) : (
                      <Chip label={inv.status} size="small" />
                    )}
                  </Stack>
                ))}
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      ) : null}

      {tab === 1 ? (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={5}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>إنشاء QR ديناميكي (5 مستويات)</Typography>
              <Stack spacing={2}>
                <TextField select label="المستوى" size="small" value={qrLevel} onChange={(e) => setQrLevel(e.target.value)}>
                  {["Business", "Branch", "Table", "Product", "Campaign"].map((lvl) => (
                    <MenuItem key={lvl} value={lvl}>{lvl}</MenuItem>
                  ))}
                </TextField>
                <TextField label="الوجهة" size="small" value={qrTarget} onChange={(e) => setQrTarget(e.target.value)} />
                <Button
                  variant="contained"
                  onClick={async () => {
                    const res = await api(`/establishments/${bizId}/qr`, { method: "POST", body: JSON.stringify({ level: qrLevel, targetRoute: qrTarget }) });
                    if (res.ok) {
                      setNotice(`تم إنشاء QR: ${res.qr.id}`);
                      loadAll();
                    }
                  }}
                >
                  إنشاء QR
                </Button>
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12} md={7}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>الرموز الحالية</Typography>
              <Stack spacing={1.2}>
                {qrs.map((q) => (
                  <Stack key={q.id} direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 1.5, border: `1px solid ${tokens.hairline}`, borderRadius: "12px" }}>
                    <Typography>{q.id} ({q.level}) → {q.target_route}</Typography>
                    <Button size="small" variant="outlined" onClick={async () => { await api(`/establishments/${bizId}/qr/${q.id}`, { method: "PATCH", body: JSON.stringify({ active: !q.active }) }); loadAll(); }}>
                      {q.active ? "نشط" : "معطّل"}
                    </Button>
                  </Stack>
                ))}
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      ) : null}

      {tab === 2 ? (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={5}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>إنشاء دور RBAC مقيد بالفرع</Typography>
              <Stack spacing={2}>
                <TextField label="اسم الدور" size="small" value={roleName} onChange={(e) => setRoleName(e.target.value)} />
                <TextField label="معرّف الفرع" size="small" value={branchId} onChange={(e) => setBranchId(e.target.value)} />
                <Button variant="contained" onClick={async () => { await api(`/establishments/${bizId}/roles`, { method: "POST", body: JSON.stringify({ name: roleName, permissions: ["approve_invoices"], allowedBranchIds: [branchId] }) }); loadAll(); }}>حفظ الدور</Button>
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12} md={7}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>الأدوار المسجلة</Typography>
              {roles.map((r) => (
                <Stack key={r.id} direction="row" justifyContent="space-between" sx={{ py: 1, borderBottom: `1px solid ${tokens.hairline}` }}>
                  <Typography fontWeight={700}>{r.name}</Typography>
                  <Chip size="small" label={(r.allowed_branch_ids || []).join(", ")} />
                </Stack>
              ))}
            </Paper>
          </Grid>
        </Grid>
      ) : null}

      {tab === 3 ? (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={6}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>قاعدة معرفة الـ AI المعزولة</Typography>
              <Stack spacing={2}>
                <TextField select label="النوع" size="small" value={kbType} onChange={(e) => setKbType(e.target.value)}>
                  {["Pdf", "Word", "Image", "ManualEntry"].map((k) => <MenuItem key={k} value={k}>{k}</MenuItem>)}
                </TextField>
                <TextField label="العنوان" size="small" value={kbTitle} onChange={(e) => setKbTitle(e.target.value)} />
                <TextField label="المحتوى" size="small" multiline rows={3} value={kbContent} onChange={(e) => setKbContent(e.target.value)} />
                <Button variant="contained" onClick={async () => { await api(`/establishments/${bizId}/kb`, { method: "POST", body: JSON.stringify({ sourceType: kbType, title: kbTitle, content: kbContent }) }); loadAll(); }}>إضافة لقاعدة المعرفة</Button>
                {kbDocs.map((d) => <Chip key={d.id} label={`${d.title} (${d.source_type})`} sx={{ alignSelf: "flex-start" }} />)}
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12} md={6}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>مهام سير العمل (Event-Driven Workflows)</Typography>
              <Stack spacing={2}>
                <TextField label="الحدث المشغّل" size="small" value={wfEvent} onChange={(e) => setWfEvent(e.target.value)} />
                <Button variant="contained" onClick={async () => { await api(`/establishments/${bizId}/workflows`, { method: "POST", body: JSON.stringify({ triggerEvent: wfEvent, taskType: "RatingRequest", delayMinutes: 15 }) }); loadAll(); }}>تفعيل مهمة تلقائية</Button>
                {workflows.map((w) => <Chip key={w.id} label={`${w.trigger_event} → ${w.task_type}`} sx={{ alignSelf: "flex-start" }} />)}
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      ) : null}

      {tab === 4 ? (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={6}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>فترة السماح والاحتفاظ بالبيانات</Typography>
              <Stack spacing={2}>
                <TextField label="فترة السماح (أيام)" type="number" size="small" value={graceDays} onChange={(e) => setGraceDays(Number(e.target.value))} />
                <TextField label="الاحتفاظ بالبيانات (أيام)" type="number" size="small" value={retentionDays} onChange={(e) => setRetentionDays(Number(e.target.value))} />
                <Button variant="contained" onClick={async () => { await api("/platform/policies", { method: "POST", body: JSON.stringify({ gracePeriodDays: graceDays, retentionDays }) }); setNotice("تم حفظ سياسة المنصة في PostgreSQL"); }}>حفظ السياسة</Button>
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12} md={6}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>قواعد العمولات</Typography>
              <Stack spacing={2}>
                <TextField label="نوع العملية" size="small" value={commType} onChange={(e) => setCommType(e.target.value)} />
                <TextField label="النسبة (%)" type="number" size="small" value={commRate} onChange={(e) => setCommRate(e.target.value)} />
                <Button variant="contained" onClick={async () => { await api("/platform/commissions", { method: "POST", body: JSON.stringify({ transactionType: commType, ratePercent: Number(commRate) }) }); loadAll(); }}>حفظ العمولة</Button>
                {commissions.map((c) => <Chip key={c.id} label={`${c.transaction_type}: ${c.rate_percent}%`} sx={{ alignSelf: "flex-start" }} />)}
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={1}>الحملات التسويقية الواردة من السوبر أدمن</Typography>
              {healthExcluded ? (
                <Chip label="منشأة صحية معزولة — لا تظهر الحملات العابرة حفاظاً على خصوصية البيانات الصحية" />
              ) : platformCampaigns.length === 0 ? (
                <Typography variant="body2" color="text.secondary">لا توجد حملات مركزية نشطة حالياً.</Typography>
              ) : (
                <Stack spacing={1}>
                  {platformCampaigns.map((pc) => (
                    <Stack key={pc.id} direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 1.2, border: `1px solid ${tokens.hairline}`, borderRadius: "10px" }}>
                      <Typography fontWeight={700}>{pc.title}</Typography>
                      <Stack direction="row" spacing={1}>
                        {pc.promo_code ? <Chip size="small" label={pc.promo_code} /> : null}
                        <Chip size="small" label={pc.placement_type === "Sponsored" ? "إعلان ممول (Sponsored)" : "حملة عامة"} />
                      </Stack>
                    </Stack>
                  ))}
                </Stack>
              )}
            </Paper>
          </Grid>
        </Grid>
      ) : null}

      {tab === 5 ? (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={5}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>تحليلات الذكاء الاصطناعي وتشغيل المهام</Typography>
              <Stack spacing={1.5}>
                <Chip label={`إجمالي محادثات AI: ${aiAnalytics.total}`} />
                <Chip label={`تحويلات لموظف (Handoffs): ${aiAnalytics.handoffs}`} />
                <Chip label={`طلبات تعديل مرفوضة: ${aiAnalytics.refused_mutations}`} />
                <Button
                  variant="contained"
                  onClick={async () => {
                    const res = await api(`/establishments/${bizId}/workflows/dispatch`, {
                      method: "POST",
                      body: JSON.stringify({ triggerEvent: wfEvent }),
                    });
                    if (res.ok) {
                      setNotice(`تم تشغيل ${res.dispatchedTasks.length} مهمة للحدث ${wfEvent}`);
                      loadAll();
                    }
                  }}
                >
                  تشغيل المهام التلقائية ({wfEvent})
                </Button>
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12} md={7}>
            <Paper elevation={0} sx={cardSx}>
              <Typography fontWeight={700} mb={2}>سجل التدقيق غير القابل للتعديل (Audit Log)</Typography>
              <Stack spacing={1}>
                {auditLogs.map((log) => (
                  <Stack key={log.id} direction="row" justifyContent="space-between" sx={{ py: 1, borderBottom: `1px solid ${tokens.hairline}` }}>
                    <Typography fontWeight={600}>{log.action} · {log.actor_id}</Typography>
                    <Typography variant="caption" color="text.secondary">{new Date(log.created_at).toLocaleString()}</Typography>
                  </Stack>
                ))}
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      ) : null}
    </Box>
  );
}
