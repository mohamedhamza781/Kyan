import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Box,
  Button,
  Paper,
  Stack,
  TextField,
  Typography,
  Chip,
  BottomNavigation,
  BottomNavigationAction,
} from "@mui/material";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import ConfirmationNumberOutlinedIcon from "@mui/icons-material/ConfirmationNumberOutlined";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import { resolveImageUrl } from "../api/uploads";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export default function KyanCustomerPortal() {
  const { slug } = useParams();
  const businessId = slug || "biz-a";
  const [tab, setTab] = useState(0);
  const [lang, setLang] = useState("ar");
  const [phone, setPhone] = useState("+970599123456");
  const [otpCode, setOtpCode] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [wallet, setWallet] = useState({ available: 0, totalEarned: 0, redeemed: 0, expired: 0, currentTierName: "Bronze" });
  const [qrId, setQrId] = useState("qr-branch-1");
  const [invoiceAmount, setInvoiceAmount] = useState("100");
  const [aiInput, setAiInput] = useState("");
  const [chatLines, setChatLines] = useState([]);
  const [platformCampaigns, setPlatformCampaigns] = useState([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetch(`${API_BASE}/kyan/establishments/${businessId}/platform-campaigns`)
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) setPlatformCampaigns(d.campaigns || []);
      })
      .catch(() => {});
  }, [businessId]);

  async function api(path, options = {}) {
    const res = await fetch(`${API_BASE}/kyan${path}`, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    return res.json();
  }

  function toggleLang() {
    const next = lang === "ar" ? "en" : "ar";
    setLang(next);
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = next;
  }

  return (
    <Box sx={{ maxWidth: 480, mx: "auto", minHeight: "100vh", pb: 10, bgcolor: "#FAFAF7", px: 2, pt: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography fontWeight={800} fontSize="1.15rem">{businessId}</Typography>
        <Button size="small" variant="outlined" onClick={toggleLang}>
          {lang === "ar" ? "English" : "العربية"}
        </Button>
      </Stack>

      {notice ? (
        <Paper elevation={0} sx={{ p: 1.5, mb: 2, borderRadius: "14px", border: "1px solid #E2E0DA" }}>
          <Typography fontWeight={700} fontSize="0.88rem">{notice}</Typography>
        </Paper>
      ) : null}

      {tab === 0 ? (
        <Stack spacing={2}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: "24px", border: "1px solid #E2E0DA", textAlign: "center" }}>
            <Typography variant="caption" color="text.secondary">FEFO Loyalty Wallet</Typography>
            <Typography fontSize="2.2rem" fontWeight={800}>{wallet.available}</Typography>
            <Chip label={wallet.currentTierName} sx={{ mt: 1, bgcolor: "#0A0A09", color: "#FAFAF7", fontWeight: 700 }} />
            <Button
              fullWidth
              variant="outlined"
              sx={{ mt: 2, borderRadius: "12px" }}
              onClick={async () => {
                const res = await api(`/establishments/${businessId}/customers/${customerId || "guest"}/wallet`);
                if (res.ok) setWallet(res.wallet);
              }}
            >
              {lang === "ar" ? "تحديث الرصيد" : "Refresh Wallet"}
            </Button>
          </Paper>

          <Paper elevation={0} sx={{ p: 2.5, borderRadius: "20px", border: "1px solid #E2E0DA" }}>
            <Typography fontWeight={700} mb={1.5}>{lang === "ar" ? "مسح رمز QR للفرع" : "Branch QR Check-In"}</Typography>
            <Stack direction="row" spacing={1}>
              <TextField size="small" fullWidth value={qrId} onChange={(e) => setQrId(e.target.value)} />
              <Button
                variant="contained"
                sx={{ bgcolor: "#0A0A09" }}
                onClick={async () => {
                  const res = await api(`/establishments/${businessId}/qr/${qrId}/scan`, {
                    method: "POST",
                    body: JSON.stringify({ customerId: customerId || "guest" }),
                  });
                  setNotice(res.ok ? `Visit recorded: ${res.visitRecorded} (+${res.pointsAwarded} pts)` : res.error);
                }}
              >
                {lang === "ar" ? "مسح" : "Scan"}
              </Button>
            </Stack>
          </Paper>
        </Stack>
      ) : null}

      {tab === 1 ? (
        <Paper elevation={0} sx={{ p: 2.5, borderRadius: "20px", border: "1px solid #E2E0DA" }}>
          <Typography fontWeight={700} mb={1}>{lang === "ar" ? "المساعد الذكي المعزول" : "Isolated AI Assistant"}</Typography>
          <Stack spacing={1} sx={{ maxHeight: 260, overflowY: "auto", mb: 2 }}>
            {chatLines.map((l, idx) => (
              <Paper key={idx} elevation={0} sx={{ p: 1.2, bgcolor: l.sender === "customer" ? "#0A0A09" : "#F0EFEB", color: l.sender === "customer" ? "#fff" : "#0A0A09", borderRadius: "12px" }}>
                <Typography fontSize="0.88rem">{l.text}</Typography>
              </Paper>
            ))}
          </Stack>
          <Stack spacing={1}>
            <TextField size="small" placeholder={lang === "ar" ? "اكتب سؤالك..." : "Ask a question..."} value={aiInput} onChange={(e) => setAiInput(e.target.value)} />
            <Stack direction="row" spacing={1}>
              <Button
                variant="contained"
                fullWidth
                sx={{ bgcolor: "#0A0A09" }}
                onClick={async () => {
                  const q = aiInput.trim();
                  if (!q) return;
                  setChatLines((p) => [...p, { sender: "customer", text: q }]);
                  setAiInput("");
                  const res = await api(`/establishments/${businessId}/ai/chat`, { method: "POST", body: JSON.stringify({ messageText: q }) });
                  if (res.ok) setChatLines((p) => [...p, { sender: "ai", text: res.replyText }]);
                }}
              >
                {lang === "ar" ? "إرسال" : "Send"}
              </Button>
              <Button
                variant="outlined"
                onClick={async () => {
                  const res = await api(`/establishments/${businessId}/ai/chat`, { method: "POST", body: JSON.stringify({ messageText: "Need human staff", requestHuman: true }) });
                  if (res.ok) setChatLines((p) => [...p, { sender: "ai", text: res.replyText }]);
                }}
              >
                {lang === "ar" ? "موظف" : "Human"}
              </Button>
            </Stack>
          </Stack>
        </Paper>
      ) : null}

      {tab === 2 ? (
        <Paper elevation={0} sx={{ p: 2.5, borderRadius: "20px", border: "1px solid #E2E0DA" }}>
          <Typography fontWeight={700} mb={1.5}>{lang === "ar" ? "رفع فاتورة شراء (OCR)" : "Submit Invoice (OCR)"}</Typography>
          <Stack spacing={1.5}>
            <TextField size="small" type="number" label={lang === "ar" ? "المبلغ" : "Amount"} value={invoiceAmount} onChange={(e) => setInvoiceAmount(e.target.value)} />
            <Button
              variant="contained"
              sx={{ bgcolor: "#0A0A09" }}
              onClick={async () => {
                const res = await api(`/establishments/${businessId}/invoices`, {
                  method: "POST",
                  body: JSON.stringify({ customerId: customerId || "guest", declaredAmount: Number(invoiceAmount), currencyCode: "ILS" }),
                });
                if (res.ok) setNotice(`Invoice ${res.submission.id} -> ${res.submission.status}`);
              }}
            >
              {lang === "ar" ? "إرسال للمراجعة" : "Submit Invoice"}
            </Button>
          </Stack>
        </Paper>
      ) : null}

      {tab === 3 ? (
        <Paper elevation={0} sx={{ p: 2.5, borderRadius: "20px", border: "1px solid #E2E0DA", textAlign: "center" }}>
          <Typography fontWeight={700}>{lang === "ar" ? "بطاقة المكافآت (FEFO)" : "FEFO Rewards"}</Typography>
          <Typography variant="body2" color="text.secondary" mt={1}>
            {lang === "ar" ? "استبدال النقاط يتم تلقائياً من الدفعات الأقرب انتهاءً." : "Points are redeemed strictly from earliest-expiring batches."}
          </Typography>
        </Paper>
      ) : null}

      {tab === 4 ? (
        <Stack spacing={2}>
          <Typography fontWeight={800} fontSize="1.05rem">
            {lang === "ar" ? "عروض وإعلانات المنصة المخصصة لك" : "Platform Offers & Sponsored Ads"}
          </Typography>
          {platformCampaigns.length === 0 ? (
            <Paper elevation={0} sx={{ p: 2.5, borderRadius: "20px", border: "1px solid #E2E0DA", textAlign: "center" }}>
              <Typography variant="body2" color="text.secondary">
                {lang === "ar" ? "لا توجد عروض منصة متاحة حالياً." : "No platform offers available right now."}
              </Typography>
            </Paper>
          ) : (
            platformCampaigns.map((pc) => (
              <Paper key={pc.id} elevation={0} sx={{ overflow: "hidden", borderRadius: "20px", border: "1px solid #E2E0DA", bgcolor: "#ffffff" }}>
                {pc.image_url ? (
                  <Box component="img" src={resolveImageUrl(pc.image_url)} alt={pc.title} sx={{ width: "100%", height: 160, objectFit: "cover" }} />
                ) : null}
                <Box sx={{ p: 2 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.5}>
                    <Typography fontWeight={800} fontSize="1rem">{pc.title}</Typography>
                    {pc.placement_type === "Sponsored" ? (
                      <Chip size="small" label={lang === "ar" ? "إعلان ممول (Sponsored)" : "Sponsored"} sx={{ bgcolor: "#0A0A09", color: "#fff" }} />
                    ) : (
                      <Chip size="small" label={lang === "ar" ? "عرض عام" : "Offer"} variant="outlined" />
                    )}
                  </Stack>
                  {pc.description ? (
                    <Typography variant="body2" color="text.secondary" mb={1}>{pc.description}</Typography>
                  ) : null}
                  <Stack spacing={0.4} mb={1.5}>
                    {pc.product_name ? (
                      <Typography variant="caption" color="text.secondary">
                        {lang === "ar" ? "المنتج:" : "Product:"} <strong>{pc.product_name}</strong> {pc.discount_label ? `· ${pc.discount_label}` : ""}
                      </Typography>
                    ) : null}
                    {pc.source_location ? (
                      <Typography variant="caption" color="text.secondary">
                        {lang === "ar" ? "المكان / المصدر:" : "Location:"} {pc.source_location}
                      </Typography>
                    ) : null}
                    {pc.expires_at ? (
                      <Typography variant="caption" color="text.secondary">
                        {lang === "ar" ? "ينتهي في:" : "Expires:"} {new Date(pc.expires_at).toLocaleString(lang === "ar" ? "ar" : "en")}
                      </Typography>
                    ) : null}
                    {pc.promo_code ? (
                      <Typography variant="caption" fontWeight={700}>
                        {lang === "ar" ? "كود الخصم:" : "Promo Code:"} {pc.promo_code}
                      </Typography>
                    ) : null}
                  </Stack>
                  <Button
                    fullWidth
                    size="small"
                    variant="contained"
                    sx={{ bgcolor: "#0A0A09", borderRadius: "10px" }}
                    onClick={async () => {
                      const res = await api(`/platform/campaigns/${pc.id}/claim`, {
                        method: "POST",
                        body: JSON.stringify({ businessId, customerId: customerId || "guest", orderAmount: 100 }),
                      });
                      if (res.ok) {
                        setNotice(
                          lang === "ar"
                            ? `تم تفعيل العرض (${res.promoCode || pc.title}) بنجاح`
                            : `Offer claimed (${res.promoCode || pc.title})`,
                        );
                      }
                    }}
                  >
                    {lang === "ar" ? "استفد من العرض" : "Claim Offer"}
                  </Button>
                </Box>
              </Paper>
            ))
          )}
        </Stack>
      ) : null}

      {tab === 5 ? (
        <Paper elevation={0} sx={{ p: 2.5, borderRadius: "20px", border: "1px solid #E2E0DA" }}>
          <Typography fontWeight={700} mb={1.5}>{lang === "ar" ? "دخول العميل الموحد (OTP)" : "Unified Phone-OTP Sign-In"}</Typography>
          <Stack spacing={1.5}>
            <TextField size="small" label={lang === "ar" ? "رقم الهاتف" : "Phone"} value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Button variant="outlined" onClick={async () => { const r = await api("/otp/request", { method: "POST", body: JSON.stringify({ phoneE164: phone }) }); if (r.ok) setNotice(`OTP challenge: ${r.challengeId}`); }}>
              {lang === "ar" ? "إرسال الرمز" : "Send OTP"}
            </Button>
            <TextField size="small" label="OTP" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} />
            <Button variant="contained" sx={{ bgcolor: "#0A0A09" }} onClick={async () => { const r = await api("/otp/verify", { method: "POST", body: JSON.stringify({ phoneE164: phone, code: otpCode }) }); if (r.ok) { setCustomerId(r.customerId); setNotice(`Signed in: ${r.customerId}`); } else setNotice(r.error); }}>
              {lang === "ar" ? "تأكيد الدخول" : "Verify OTP"}
            </Button>
          </Stack>
        </Paper>
      ) : null}

      <Paper elevation={3} sx={{ position: "fixed", bottom: 0, left: 0, right: 0, maxWidth: 480, mx: "auto" }}>
        <BottomNavigation value={tab} onChange={(_e, v) => setTab(v)} showLabels>
          <BottomNavigationAction label={lang === "ar" ? "الرئيسية" : "Home"} icon={<HomeRoundedIcon />} />
          <BottomNavigationAction label={lang === "ar" ? "الرسائل" : "Messages"} icon={<ChatBubbleOutlineRoundedIcon />} />
          <BottomNavigationAction label={lang === "ar" ? "الفواتير" : "Invoices"} icon={<ReceiptLongRoundedIcon />} />
          <BottomNavigationAction label={lang === "ar" ? "الهدايا" : "Gifts"} icon={<ConfirmationNumberOutlinedIcon />} />
          <BottomNavigationAction label={lang === "ar" ? "عروض المنصة" : "Offers"} icon={<LocalOfferOutlinedIcon />} />
          <BottomNavigationAction label={lang === "ar" ? "حسابي" : "Account"} icon={<PersonOutlineRoundedIcon />} />
        </BottomNavigation>
      </Paper>
    </Box>
  );
}
