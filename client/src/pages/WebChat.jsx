import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import ListOutlinedIcon from "@mui/icons-material/ListOutlined";
import DirectionsBikeOutlinedIcon from "@mui/icons-material/DirectionsBikeOutlined";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import NotificationsNoneRoundedIcon from "@mui/icons-material/NotificationsNoneRounded";
import WavingHandRoundedIcon from "@mui/icons-material/WavingHandRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import CardGiftcardRoundedIcon from "@mui/icons-material/CardGiftcardRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useParams } from "react-router-dom";
import { io } from "socket.io-client";
import { API_ORIGIN } from "../api/client";
import ConversationRatingCard from "../components/ConversationRatingCard";
import { resolveImageUrl } from "../api/uploads";
import {
  uploadWebChatMealPhoto,
  fetchWebChatAccount,
  fetchWebChatInfo,
  uploadWebChatAvatar,
  fetchVapidPublicKey,
  subscribeToPush,
  unsubscribeFromPush,
  recoverWebChatAccount,
  checkWebChatPhone,
  loginWebChatWithPassword,
  setWebChatPassword,
  updateWebChatAccount,
  exchangeWebChatHandoff,
  requestWebChatOtp,
  verifyWebChatOtp,
  resetWebChatPassword,
} from "../api/webChat";
import { queuePhotoForBackgroundSync } from "../utils/offlineUploadQueue";
import PublicMenu from "./PublicMenu";

function useAutoRefresh(refreshFn, intervalMs = 30000) {
  const fnRef = useRef(refreshFn);
  fnRef.current = refreshFn;
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === "visible") {
        Promise.resolve(fnRef.current?.()).catch(() => { });
      }
    };
    const onFocus = () => run();
    const onVis = () => run();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    const timer = setInterval(run, intervalMs);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(timer);
    };
  }, [intervalMs]);
}

// لوحة الألوان الافتراضية - بتُستخدم بس لو المنشأة لسا ما حدّدت لون خاص
// فيها (menuPrimaryColor فاضي)، أو لحد ما يوصل لون المنشأة الفعلي من
// الباك إند. أي منشأة حدّدت لونها الخاص (من نفس منتقي اللون الموجود
// بصفحة "المنيو" بالداشبورد) بتاخذ هوية بصرية كاملة مبنية على هاد اللون
// تلقائياً - شوف buildTheme تحت.
//
// ⚠️ مهم: هاد اللون الافتراضي (قبل ما يوصل لون المنشأة الحقيقي) لازم
// يكون محايد (رمادي) لا أخضر ولا أي لون تاني مميّز - عشان لو صار "ومضة"
// بسيطة قبل ما تتحمّل بيانات المنشأة (طبيعي بأي تطبيق بيجيب بياناته من
// السيرفر)، تبين "شاشة تحميل عامة" مش "لون براند غلط" (كان قبل أخضر
// غامق، وكان بيبين واضح وغلط لأي منشأة بلونها الخاص، خصوصاً الأحمر).
const DEFAULT_THEME = {
  headerBg: "#64748B",
  headerBgGrad: "linear-gradient(135deg, #64748B 0%, #475569 100%)",
  accent: "#64748B",
  accentHover: "#475569",
  bgChat: "#F0F2F5",
  bubbleIn: "#FFFFFF",
  bubbleOut: "#E7F8EE",
  textPrimary: "#111827",
  textSecondary: "#6B7280",
  danger: "#EF4444",
  border: "rgba(0,0,0,0.06)",
};

/* ------------ أدوات تلوين بسيطة (تفتيح/تغميق لون hex) ------------ */
function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}
function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return "#" + [r, g, b].map((v) => clamp(v).toString(16).padStart(2, "0")).join("");
}
function mixColor(hex, target, amount) {
  const a = hexToRgb(hex);
  const b = hexToRgb(target);
  return rgbToHex(a.r + (b.r - a.r) * amount, a.g + (b.g - a.g) * amount, a.b + (b.b - a.b) * amount);
}
const darkenColor = (hex, amount = 0.3) => mixColor(hex, "#000000", amount);
const lightenColor = (hex, amount = 0.3) => mixColor(hex, "#ffffff", amount);

// بتبني هوية بصرية كاملة (هيدر، تدرّج، لون أزرار/تفاعل، خلفية فقاعة
// الرسائل الصادرة...) من لون واحد بس - نفس menuPrimaryColor يلي صاحب
// المنشأة بيختاره من صفحة "المنيو" بالداشبورد (مشترك بين صفحة المنيو
// العامة وشات الويب - نفس اللون بالمكانين تلقائياً)
function buildTheme(primaryColor) {
  const isValidHex = primaryColor && /^#([0-9a-fA-F]{3}){1,2}$/.test(primaryColor);
  const base = isValidHex ? primaryColor : DEFAULT_THEME.headerBg;

  return {
    ...DEFAULT_THEME,
    headerBg: base,
    headerBgGrad: `linear-gradient(135deg, ${base} 0%, ${darkenColor(base, 0.35)} 100%)`,
    accent: base,
    accentHover: darkenColor(base, 0.15),
    bubbleOut: lightenColor(base, 0.88),
  };
}

// بيان الهوية البصرية الحالية - متاح لكل الكومبوننتات الفرعية بدون تمرير
// props يدوياً بكل مستوى (شوف useContext(ThemeContext) بكل كومبوننت تحت)
const ThemeContext = createContext(DEFAULT_THEME);

const CHAT_ID_STORAGE_PREFIX = "kyan_webchat_id:";
// علامة دائمة (مش مرتبطة بمنشأة معيّنة) بتتخزن أول ما العميل يثبّت
// الاختصار مرة وحدة - عشان بزيارات لاحقة عبر المتصفح (مسح QR جديد) نعرف
// إنه أصلاً عنده اختصار مثبّت (مستخدمة بمنطق alreadyInstalled تحت)
const INSTALLED_FLAG_KEY = "kyan_pwa_installed";
// علامة بالـsessionStorage (خاصة بهاد التبويب بس) - بنتأكد منها قبل
// محاولة تسليم الرابط لنظام أندرويد (شوف intent:// تحت) عشان ما نعيد
// نفس المحاولة أكتر من مرة بنفس التبويب لو رجعت نفس الصفحة (fallback)
const PWA_HANDOFF_ATTEMPTED_KEY = "kyan_pwa_handoff_attempted";


// شعار المنشأة (وأي صورة تانية بتاخد وقت تتحمّل) - بيبين بتلاشي ناعم
// (fade) لما فعلياً يخلص تحميله، بدل ما "يظهر فجأة" فوق حركة الدائرة
// المحيطة فيه يلي بتخلص حركتها قبله بكتير (هيك كانت البادئة "بايخة" -
// حركتين مش متزامنتين، دائرة بتتحرك بس الصورة نفسها تطلع فجأة بعدها)
function FadeInImage({ src, alt, style, circular = true }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      loading="lazy"
      src={src}
      alt={alt || ""}
      onLoad={() => setLoaded(true)}
      style={{
        ...style,
        // clip-path مضاف كطبقة قص إضافية أقوى - مش بس معتمدين على
        // overflow:hidden للحاوية الأب (يلي طلع غير مضمون ١٠٠٪ ببعض
        // حالات Safari). هيك الصورة نفسها مفروضة تكون دائرية دايماً،
        // بغض النظر عن أي مشكلة بالحاوية المحيطة فيها.
        ...(circular ? { clipPath: "circle(50%)", WebkitClipPath: "circle(50%)", borderRadius: "50%" } : {}),
        opacity: loaded ? 1 : 0,
        transition: "opacity 0.35s ease",
      }}
    />
  );
}

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

// رسائل البوت (نفس القوالب المستخدمة لواتساب الحقيقي) بتستخدم *نجمة* حوالين
// الكلمات عشان تبين Bold - واتساب بيفهمها لحاله تلقائياً، بس شات الويب
// (React عادي) لأ. هاي الدالة بتفكك النص على *...* وبترجع مصفوفة عناصر
// React، الأجزاء المحاطة بنجمتين بتصير <b> عشان يبين نفس شكل واتساب بالضبط
function renderWhatsAppText(text) {
  if (!text) return text;
  const parts = text.split(/(\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.length > 1 && part.startsWith("*") && part.endsWith("*")) {
      return <b key={i}>{part.slice(1, -1)}</b>;
    }
    return part;
  });
}

/* ------------ أيقونات SVG أنيقة وعصرية ------------ */
function SendIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13"></line>
      <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

// شارة صغيرة (قلم) بتظهر بس لما يكون في صورة بروفايل مرفوعة أصلاً - بديل
// عن شريط أيقونة الكاميرا يلي كان يغطي أسفل الصورة دايماً بغض النظر لو
// في صورة أو لأ. الفكرة: لو ما في صورة، الكاميرا بنفسها (بنص الدائرة) هي
// الدعوة لرفع أول صورة. لو في صورة، ما عاد داعي نغطيها - بس شارة صغيرة
// على طرفها تقول "غيّرها"
function EditPencilIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function CheckDoubleIcon({ color }) {
  return (
    <svg width="16" height="11" viewBox="0 0 16 11" fill="none">
      <path d="M1 5.5L4.5 9L11 1.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.5 5.5L9 9L15.5 1.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// أيقونة ساعة صغيرة - بتبين على فقاعة رسالة العميل لسا ما توصلت السيرفر
// فعلياً (بعتها بس النت مقطوع/عم يحاول)، بدل علامة الصح المزدوجة العادية
function PendingClockIcon({ color }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15.5 14" />
    </svg>
  );
}

function ArrowDownIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
  );
}

function ChatIcon({ size = 21, strokeWidth = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

function PersonIcon({ size = 21, strokeWidth = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function WhatsAppInputIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.46 1.32 4.96L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 18.15h-.01a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.11.82.83-3.03-.19-.31a8.22 8.22 0 0 1-1.26-4.4c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.83 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.55-3.7 8.24-8.27 8.24zm4.52-6.17c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.13-.17.24-.64.81-.78.97-.14.17-.29.19-.53.06-.25-.12-1.04-.38-1.99-1.22-.73-.66-1.23-1.46-1.37-1.71-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.15.16-.25.25-.42.08-.17.04-.31-.02-.44-.06-.12-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.43-.14-.01-.31-.01-.48-.01a.92.92 0 0 0-.67.31c-.23.25-.87.85-.87 2.08s.89 2.42 1.02 2.58c.12.17 1.75 2.68 4.25 3.75.59.26 1.06.41 1.42.53.6.19 1.14.16 1.57.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.11-.23-.17-.48-.29z" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function TicketIcon({ size = 18, strokeWidth = 1.8 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 9a3 3 0 0 1 0 6v3a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-3a3 3 0 0 1 0-6V6a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1z" />
      <line x1="13" y1="5" x2="13" y2="19" strokeDasharray="3 3" />
    </svg>
  );
}

function GiftIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13" />
      <path d="M19 12v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </svg>
  );
}

function PlaceIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function BoltIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="11" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

function MenuIcon({ size = 21, strokeWidth = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h6v6h-6z" />
    </svg>
  );
}

function HomeIcon({ size = 21, strokeWidth = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11.5L12 4l9 7.5" />
      <path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9" />
    </svg>
  );
}

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("ar", { day: "2-digit", month: "2-digit", year: "numeric" });
  } catch {
    return "";
  }
}

// تبويب "حسابي" - بيانات العميل، نقاطه، صور الوجبات يلي رفعها، وهداياه
// شريط صغير بيظهر فوق أي تبويب عم يعرض نسخة محفوظة محلياً (مش بيانات
// طازة من السيرفر) - عشان العميل يعرف إنه اللي قدامه ممكن يكون قديم شوي
function StaleDataNotice() {
  // 🩹 [إزالة] الشريط بطلب صريح - ما عاد يظهر إطلاقاً، بس خلّينا المكوّن
  // وكل أماكن استخدامه (isStale && <StaleDataNotice />) زي ما هي عشان ما
  // نضطر نلمس منطق الكاش نفسه، هون بس رجعنا null فما في أي واجهة تظهر
  return null;
}

function AccountView({ slug, chatId, onLogout, onEnablePush, onDisablePush }) {
  const THEME = useContext(ThemeContext);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [data, setData] = useState(null);
  const [isStale, setIsStale] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState({ type: "", text: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [pushBusy, setPushBusy] = useState(false);
  const [pushHint, setPushHint] = useState("");
  const [pushEnabled, setPushEnabled] = useState(() => {
    if (typeof Notification === "undefined") return false;
    const optedOut = chatId && localStorage.getItem(`kyan_push_opted_out:${chatId}`) === "1";
    return Notification.permission === "granted" && !optedOut;
  });

  const accountCacheKey = `webchat_account_cache:${chatId}`;

  const loadAccount = useCallback(() => {
    if (!chatId) return;
    setLoading(true);
    fetchWebChatAccount({ slug, chatId })
      .then((res) => {
        setData(res);
        setIsStale(false);
        setErrorMsg("");
        try {
          localStorage.setItem(accountCacheKey, JSON.stringify(res));
        } catch {
          // ignore
        }
      })
      .catch((err) => {
        try {
          const cached = localStorage.getItem(accountCacheKey);
          if (cached) {
            setData(JSON.parse(cached));
            setIsStale(true);
            return;
          }
        } catch {
          // ignore
        }
        setErrorMsg(err.message || "تعذّر تحميل بيانات الحساب");
      })
      .finally(() => setLoading(false));
  }, [slug, chatId, accountCacheKey]);

  const refreshAccountData = useCallback(async () => {
    if (!chatId) return;
    const res = await fetchWebChatAccount({ slug, chatId });
    setData(res);
    setIsStale(false);
    setErrorMsg("");
    try {
      localStorage.setItem(accountCacheKey, JSON.stringify(res));
    } catch {
      // ignore
    }
  }, [slug, chatId, accountCacheKey]);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  useAutoRefresh(refreshAccountData, 30000);

  async function handleAvatarSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !chatId) return;

    setUploadingAvatar(true);
    try {
      const res = await uploadWebChatAvatar({ slug, file, chatId });
      setData((prev) => (prev ? { ...prev, customer: { ...prev.customer, avatarUrl: res.avatarUrl } } : prev));
    } catch (err) {
      setErrorMsg(err.message || "تعذّر رفع الصورة");
    } finally {
      setUploadingAvatar(false);
    }
  }

  if (loading) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: THEME.textSecondary, fontSize: 13.5 }}>
        جاري تحميل بياناتك...
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, color: THEME.danger, fontSize: 13.5, textAlign: "center" }}>
        {errorMsg}
      </div>
    );
  }

  if (!data?.registered) {
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32, gap: 10, color: THEME.textSecondary }}>
        <PersonIcon />
        <div style={{ fontSize: 14, fontWeight: 600, color: THEME.textPrimary }}>لسا ما سجّلنا بياناتك</div>
        <div style={{ fontSize: 12.5, textAlign: "center", lineHeight: 1.6 }}>كمّل المحادثة بتبويب "الرسائل" وزوّدنا باسمك ورقمك عشان يظهر حسابك هون</div>
      </div>
    );
  }

  const { customer, profile, photos } = data;

  // [وجباتي المفضلة] كانت الشاشة قبل هيك بتعرض صف مستقل لكل صورة وجبة
  // مرفوعة (فبنفس الوجبة كانت بتتكرر أكتر من مرة، كل مرة بنجمة النقاط
  // المكتسبة منها). هلق منجمّع حسب اسم الوجبة، وبدل النجمة/النقاط
  // منعرض عدد مرات طلب/رفع نفس الوجبة (كاونتر بيزيد كل ما تتكرر)
  const favoriteMeals = (() => {
    const map = new Map();
    (photos || []).forEach((p) => {
      const name = p.mealName || "وجبة غير مسمّاة";
      const existing = map.get(name);
      if (existing) {
        existing.count += 1;
        if (new Date(p.createdAt) > new Date(existing.lastCreatedAt)) existing.lastCreatedAt = p.createdAt;
      } else {
        map.set(name, { mealName: name, count: 1, lastCreatedAt: p.createdAt });
      }
    });
    // الأحدث تكراراً/طلباً أول
    return Array.from(map.values()).sort((a, b) => b.count - a.count || new Date(b.lastCreatedAt) - new Date(a.lastCreatedAt));
  })();

  function openEditProfile() {
    setEditName(customer?.name || "");
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPwMsg({ type: "", text: "" });
    setFieldErrors({});
    setIsEditing(true);
  }

  async function handleProfileSave(e) {
    e.preventDefault();
    setPwMsg({ type: "", text: "" });
    const nextErrors = {};
    const trimmedName = editName.trim();
    if (!trimmedName) {
      nextErrors.name = "يرجى إدخال الاسم";
    }
    if (newPassword || oldPassword || confirmPassword) {
      if (customer?.hasPassword !== false && !oldPassword) {
        nextErrors.oldPassword = "يرجى إدخال كلمة المرور الحالية";
      }
      if (newPassword.length < 6) {
        nextErrors.newPassword = "كلمة المرور الجديدة يجب أن تكون 6 أحرف أو أرقام على الأقل";
      }
      if (newPassword !== confirmPassword) {
        nextErrors.confirmPassword = "كلمتا المرور غير متطابقتين";
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    setPwBusy(true);
    try {
      const updated = await updateWebChatAccount({
        slug,
        chatId,
        name: trimmedName,
        oldPassword: newPassword ? oldPassword : "",
        newPassword: newPassword || "",
      });
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setData((prev) =>
        prev
          ? {
            ...prev,
            customer: {
              ...prev.customer,
              name: updated?.name || trimmedName,
              hasPassword: updated?.hasPassword ?? prev.customer?.hasPassword,
            },
          }
          : prev
      );
      setIsEditing(false);
      setPwMsg({ type: "success", text: "تم حفظ بيانات الحساب بنجاح" });
    } catch (err) {
      const msg = err.message || "تعذّر تحديث بيانات الحساب";
      if (msg.includes("الحالية")) {
        setFieldErrors({ oldPassword: msg });
      } else {
        setPwMsg({ type: "error", text: msg });
      }
    } finally {
      setPwBusy(false);
    }
  }

  async function handleTogglePush() {
    if (pushBusy) return;
    setPushHint("");
    setPushBusy(true);
    try {
      if (pushEnabled) {
        if (onDisablePush) await onDisablePush();
        setPushEnabled(false);
      } else {
        const ok = onEnablePush ? await onEnablePush() : false;
        if (ok) {
          setPushEnabled(true);
        } else if (typeof Notification !== "undefined" && Notification.permission === "denied") {
          setPushEnabled(false);
          setPushHint("المتصفح يمنع الإشعارات حالياً — فعّل الإذن من إعدادات المتصفح أو التطبيق (أيقونة القفل) ثم أعد المحاولة.");
        } else {
          setPushEnabled(false);
        }
      }
    } finally {
      setPushBusy(false);
    }
  }

  return (
    <div className="wc-scroll" style={{ flex: 1, overflowY: "auto", padding: "18px 16px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
      {isStale && <StaleDataNotice />}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, color: THEME.textPrimary, fontWeight: 700, fontSize: 16 }}>
          <PersonIcon />
          حسابي
        </div>
      </div>
      {/* بطاقة العميل */}
      <div style={{ background: "#fff", borderRadius: 18, padding: 18, border: `1px solid ${THEME.border}`, display: "flex", alignItems: "center", gap: 14 }}>
        <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarSelected} style={{ display: "none" }} />
        <button
          onClick={() => avatarInputRef.current?.click()}
          disabled={uploadingAvatar}
          aria-label="غيّر صورة البروفايل"
          style={{
            position: "relative",
            width: 56,
            height: 56,
            borderRadius: "50%",
            background: THEME.headerBg,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 700,
            fontSize: 22,
            flexShrink: 0,
            border: "none",
            padding: 0,
            cursor: "pointer",
            opacity: uploadingAvatar ? 0.6 : 1,
          }}
        >
          {/* غلاف داخلي بنفس أبعاد الزر - هو يلي بيقص الصورة دايرة (overflow hidden)،
              مش الزر نفسه، عشان شارة القلم/الكاميرا تقدر تطلع برا حدوده شوي بدون ما تنقص */}
          <span style={{ width: "100%", height: "100%", borderRadius: "50%", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {customer?.avatarUrl ? (
              <img loading="lazy" src={resolveImageUrl(customer.avatarUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <span style={{ fontSize: 22 }}>{(customer?.name || "؟").trim().charAt(0)}</span>
            )}
          </span>
          {customer?.avatarUrl ? (
            <>
              {/* في صورة أصلاً - ما منغطيها، بس شارة قلم صغيرة على طرفها تدل إنه ممكن تتغيّر */}
              <span
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  background: THEME.headerBg,
                  color: "#fff",
                  border: "2px solid #fff",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <EditPencilIcon />
              </span>
            </>
          ) : (
            <>
              {/* ما في صورة لسا - شارة الكاميرا الصغيرة عالطرف هي دعوة الرفع (بدل الشريط اللي كان يغطي نص الدائرة) */}
              <span
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  background: THEME.headerBg,
                  color: "#fff",
                  border: "2px solid #fff",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span style={{ transform: "scale(0.72)", display: "flex" }}>
                  <CameraIcon />
                </span>
              </span>
            </>
          )}
        </button>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div style={{ fontWeight: 700, fontSize: 16, color: THEME.textPrimary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {customer?.name || "عميل"}
            </div>
            <button
              type="button"
              onClick={openEditProfile}
              aria-label="تعديل البيانات"
              title="تعديل البيانات"
              style={{
                width: 32,
                height: 32,
                border: `1px solid ${THEME.border}`,
                background: THEME.bgChat,
                color: THEME.accent,
                borderRadius: 10,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <EditPencilIcon />
            </button>
          </div>
          <div style={{ fontSize: 13, color: THEME.textSecondary, marginTop: 2, direction: "ltr", textAlign: "right" }}>{customer?.phone || "—"}</div>
          {(profile?.membershipCode || profile?.lastVisitAt) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {profile?.membershipCode && (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    color: THEME.accent,
                    background: `${THEME.accent}14`,
                    borderRadius: 8,
                    padding: "2px 8px",
                    whiteSpace: "nowrap",
                  }}
                >
                  رقم العضوية: {profile.membershipCode}
                </span>
              )}
              {profile?.lastVisitAt && (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 600,
                    color: THEME.textSecondary,
                    background: "#F1F5F9",
                    borderRadius: 8,
                    padding: "2px 8px",
                    whiteSpace: "nowrap",
                  }}
                >
                  آخر زيارة: {formatDate(profile.lastVisitAt)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* بطاقة النقاط */}
      <div style={{ background: THEME.headerBg, borderRadius: 18, padding: 18, color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
          <span style={{ fontSize: 30, fontWeight: 700 }}>{(profile?.pointsBalance ?? 0).toLocaleString("ar")}</span>
          <span style={{ fontSize: 13, opacity: 0.85 }}>نقطة</span>
        </div>
        <div style={{ fontSize: 12.5, opacity: 0.8, marginTop: 2 }}>رصيدك الحالي</div>
        <div style={{ display: "flex", gap: 18, marginTop: 14, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,0.15)" }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{(profile?.lastVisitPoints ?? 0).toLocaleString("ar")}</div>
            <div style={{ fontSize: 11.5, opacity: 0.8 }}>نقاط آخر زيارة</div>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{(profile?.totalPointsEarned ?? 0).toLocaleString("ar")}</div>
            <div style={{ fontSize: 11.5, opacity: 0.8 }}>مجموع النقاط المكتسبة</div>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{(profile?.visitsCount ?? 0).toLocaleString("ar")}</div>
            <div style={{ fontSize: 11.5, opacity: 0.8 }}>عدد الزيارات</div>
          </div>
        </div>
      </div>

      {/* صور الوجبات */}
      <div>
        <div style={{ fontWeight: 700, fontSize: 14.5, color: THEME.textPrimary, marginBottom: 10 }}>وجباتي المفضلة</div>
        {(!photos || photos.length === 0) && (
          <div style={{ fontSize: 13, color: THEME.textSecondary, background: "#fff", borderRadius: 14, padding: 16, border: `1px solid ${THEME.border}`, textAlign: "center" }}>
            لا يوجد إسم أي وجبة حالياً
          </div>
        )}
        {/* كل وجبة مرة وحدة، وجنبها عدد مرات طلبها/رفعها (كاونتر) بدل نجمة النقاط */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {favoriteMeals.map((m) => (
            <div
              key={m.mealName}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "10px 14px",
                background: "#fff",
                borderRadius: 12,
                border: `1px solid ${THEME.border}`,
              }}
            >
              <span style={{ fontSize: 13.5, color: THEME.textPrimary, fontWeight: 600 }}>
                {m.mealName}
              </span>
              <span
                style={{
                  fontSize: 11.5,
                  color: THEME.accent,
                  fontWeight: 700,
                  background: `${THEME.accent}14`,
                  borderRadius: 8,
                  padding: "2px 9px",
                  whiteSpace: "nowrap",
                }}
              >
                طُلبت {m.count.toLocaleString("ar")} {m.count === 1 ? "مرة" : "مرات"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* زر تشغيل وإطفاء الإشعارات (Push Notification) */}
      <div style={{ background: "#fff", borderRadius: 16, padding: 16, border: `1px solid ${THEME.border}`, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: `${THEME.accent}14`,
                color: THEME.accent,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <NotificationsNoneRoundedIcon style={{ fontSize: 20 }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: THEME.textPrimary }}>الإشعارات</div>
              <div style={{ fontSize: 12, color: THEME.textSecondary, marginTop: 1 }}>
                {pushEnabled ? "مفعّلة — تصلك جميع الإشعارات" : "متوقفة — شغّلها لاستلام الإشعارات"}
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={pushEnabled}
            aria-label="الإشعارات"
            disabled={pushBusy}
            onClick={handleTogglePush}
            style={{
              width: 48,
              height: 28,
              borderRadius: 999,
              border: "none",
              padding: 3,
              background: pushEnabled ? THEME.accent : "#CBD5E1",
              display: "flex",
              alignItems: "center",
              justifyContent: pushEnabled ? "flex-start" : "flex-end",
              cursor: pushBusy ? "wait" : "pointer",
              transition: "background 0.2s ease",
              flexShrink: 0,
            }}
          >
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: "50%",
                background: "#fff",
                boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
              }}
            />
          </button>
        </div>
        {pushHint && (
          <div style={{ fontSize: 11.5, color: THEME.danger || "#EF4444", lineHeight: 1.5 }}>{pushHint}</div>
        )}
      </div>

      {pwMsg.text && !isEditing && (
        <div style={{ fontSize: 12.5, fontWeight: 700, color: pwMsg.type === "error" ? (THEME.danger || "#EF4444") : (THEME.accent || "#0F5C47"), background: "#fff", borderRadius: 12, padding: "10px 14px", border: `1px solid ${THEME.border}` }}>
          {pwMsg.text}
        </div>
      )}

      {/* نافذة منبثقة (Dialog) لتعديل البيانات (الاسم وكلمة المرور فقط — الرقم غير قابل للتعديل) */}
      {isEditing && (
        <div
          onClick={() => setIsEditing(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(15, 23, 42, 0.55)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleProfileSave}
            style={{
              width: "100%",
              maxWidth: 380,
              background: "#fff",
              borderRadius: 20,
              padding: 18,
              border: `1px solid ${THEME.border}`,
              boxShadow: "0 20px 50px rgba(0,0,0,0.25)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 2 }}>
              <div style={{ fontWeight: 800, fontSize: 15, color: THEME.textPrimary }}>تعديل بيانات الحساب</div>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label="إغلاق"
                style={{
                  border: "none",
                  background: "transparent",
                  color: THEME.textSecondary,
                  fontSize: 18,
                  lineHeight: 1,
                  cursor: "pointer",
                  padding: 4,
                }}
              >
                ×
              </button>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: THEME.textSecondary, marginBottom: 4 }}>الاسم</div>
              <input
                type="text"
                value={editName}
                onChange={(e) => {
                  setEditName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: "" }));
                }}
                placeholder="الاسم"
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: `1.5px solid ${fieldErrors.name ? (THEME.danger || "#EF4444") : THEME.border}`,
                  fontSize: 13.5,
                  fontFamily: "inherit",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              {fieldErrors.name && (
                <div style={{ fontSize: 11.5, color: THEME.danger || "#EF4444", marginTop: 4, fontWeight: 600 }}>{fieldErrors.name}</div>
              )}
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: THEME.textSecondary, marginBottom: 4 }}>رقم الجوال (غير قابل للتعديل)</div>
              <input
                type="text"
                value={customer?.phone || ""}
                disabled
                readOnly
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: `1px solid ${THEME.border}`,
                  background: "#F1F5F9",
                  color: THEME.textSecondary,
                  fontSize: 13.5,
                  fontFamily: "inherit",
                  direction: "ltr",
                  textAlign: "right",
                  boxSizing: "border-box",
                }}
              />
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: THEME.textPrimary, marginTop: 4 }}>
              {customer?.hasPassword === false ? "تعيين كلمة مرور (اختياري)" : "تغيير كلمة المرور (اختياري)"}
            </div>
            {customer?.hasPassword !== false && (
              <div>
                <input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => {
                    setOldPassword(e.target.value);
                    if (fieldErrors.oldPassword) setFieldErrors((p) => ({ ...p, oldPassword: "" }));
                  }}
                  placeholder="كلمة المرور الحالية"
                  autoComplete="current-password"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: `1.5px solid ${fieldErrors.oldPassword ? (THEME.danger || "#EF4444") : THEME.border}`,
                    fontSize: 13.5,
                    fontFamily: "inherit",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
                {fieldErrors.oldPassword && (
                  <div style={{ fontSize: 11.5, color: THEME.danger || "#EF4444", marginTop: 4, fontWeight: 600 }}>{fieldErrors.oldPassword}</div>
                )}
              </div>
            )}
            <div>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (fieldErrors.newPassword) setFieldErrors((p) => ({ ...p, newPassword: "" }));
                }}
                placeholder="كلمة المرور الجديدة (6 أحرف على الأقل)"
                autoComplete="new-password"
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: `1.5px solid ${fieldErrors.newPassword ? (THEME.danger || "#EF4444") : THEME.border}`,
                  fontSize: 13.5,
                  fontFamily: "inherit",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              {fieldErrors.newPassword && (
                <div style={{ fontSize: 11.5, color: THEME.danger || "#EF4444", marginTop: 4, fontWeight: 600 }}>{fieldErrors.newPassword}</div>
              )}
            </div>
            <div>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: "" }));
                }}
                placeholder="تأكيد كلمة المرور الجديدة"
                autoComplete="new-password"
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: `1.5px solid ${fieldErrors.confirmPassword ? (THEME.danger || "#EF4444") : THEME.border}`,
                  fontSize: 13.5,
                  fontFamily: "inherit",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              {fieldErrors.confirmPassword && (
                <div style={{ fontSize: 11.5, color: THEME.danger || "#EF4444", marginTop: 4, fontWeight: 600 }}>{fieldErrors.confirmPassword}</div>
              )}
            </div>
            {pwMsg.text && (
              <div style={{ fontSize: 12, fontWeight: 600, color: THEME.danger || "#EF4444" }}>
                {pwMsg.text}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <button
                type="submit"
                disabled={pwBusy}
                style={{
                  flex: 1,
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: "none",
                  background: THEME.headerBg,
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: 13.5,
                  fontFamily: "inherit",
                  cursor: pwBusy ? "wait" : "pointer",
                  opacity: pwBusy ? 0.7 : 1,
                }}
              >
                {pwBusy ? "جاري الحفظ..." : "حفظ التعديلات"}
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                style={{
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: `1px solid ${THEME.border}`,
                  background: "#fff",
                  color: THEME.textSecondary,
                  fontWeight: 700,
                  fontSize: 13.5,
                  fontFamily: "inherit",
                  cursor: "pointer",
                }}
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      <ConversationRatingCard slug={slug} chatId={chatId} theme={THEME} />

      {onLogout && (
        <button
          type="button"
          onClick={onLogout}
          style={{
            marginTop: 8,
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: "12px 16px",
            borderRadius: 14,
            border: "1px solid rgba(239, 68, 68, 0.28)",
            background: "rgba(239, 68, 68, 0.08)",
            color: THEME.danger || "#EF4444",
            fontSize: 13.5,
            fontWeight: 700,
            fontFamily: "inherit",
            cursor: "pointer",
            transition: "background 0.15s ease",
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span>تسجيل خروج</span>
        </button>
      )}
    </div>
  );
}


// تبويب "الهدايا" - صفحة مستقلة (جنب الشات وحسابي) بتعرض هدايا
// العميل (الشخصية يلي صرفها إله صاحب المنشأة تحديداً + العامة النشطة)
// كل وحدة ككارد لحالها. بتجيب نفس بيانات /account بس بتعرض قسم
// الهدايا بس، بشكل صفحة كاملة بدل ما تكون مدفونة جوا تبويب "حسابي"
const CURRENCY_SYMBOLS = { ILS: "₪", SAR: "ر.س", AED: "د.إ", JOD: "د.أ", USD: "$", EUR: "€", EGP: "ج.م" };
function currencySymbol(code) {
  return CURRENCY_SYMBOLS[(code || "ILS").toUpperCase()] || code || "₪";
}

function CouponsView({ slug, chatId, currencyCode = "ILS" }) {
  const THEME = useContext(ThemeContext);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [coupons, setCoupons] = useState(null);
  const [rewardCodes, setRewardCodes] = useState([]);
  const [registered, setRegistered] = useState(true);
  const [isStale, setIsStale] = useState(false);

  const accountCacheKey = `webchat_account_cache:${chatId}`;

  const loadCoupons = useCallback(() => {
    if (!chatId) return;
    setLoading(true);
    fetchWebChatAccount({ slug, chatId })
      .then((res) => {
        setRegistered(Boolean(res?.registered));
        setCoupons(res?.coupons || []);
        setRewardCodes(res?.rewardCodes || []);
        setIsStale(false);
        setErrorMsg("");
        try {
          localStorage.setItem(accountCacheKey, JSON.stringify(res));
        } catch {
          // تجاهل
        }
      })
      .catch((err) => {
        try {
          const cached = localStorage.getItem(accountCacheKey);
          if (cached) {
            const res = JSON.parse(cached);
            setRegistered(Boolean(res?.registered));
            setCoupons(res?.coupons || []);
            setRewardCodes(res?.rewardCodes || []);
            setIsStale(true);
            return;
          }
        } catch {
          // تجاهل
        }
        setErrorMsg(err.message || "تعذّر تحميل هداياك");
      })
      .finally(() => setLoading(false));
  }, [slug, chatId, accountCacheKey]);

  const refreshCouponsData = useCallback(async () => {
    if (!chatId) return;
    const res = await fetchWebChatAccount({ slug, chatId });
    setRegistered(Boolean(res?.registered));
    setCoupons(res?.coupons || []);
    setRewardCodes(res?.rewardCodes || []);
    setIsStale(false);
    setErrorMsg("");
    try {
      localStorage.setItem(accountCacheKey, JSON.stringify(res));
    } catch {
      // ignore
    }
  }, [slug, chatId, accountCacheKey]);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  useAutoRefresh(refreshCouponsData, 30000);

  if (loading) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: THEME.textSecondary, fontSize: 13.5 }}>
        جاري تحميل الهدايا...
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, color: THEME.danger, fontSize: 13.5, textAlign: "center" }}>
        {errorMsg}
      </div>
    );
  }

  if (!registered) {
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32, gap: 10, color: THEME.textSecondary }}>
        <TicketIcon />
        <div style={{ fontSize: 14, fontWeight: 600, color: THEME.textPrimary }}>لسا ما سجّلنا بياناتك</div>
        <div style={{ fontSize: 12.5, textAlign: "center", lineHeight: 1.6 }}>كمّل المحادثة بتبويب "الرسائل" وزوّدنا باسمك ورقمك عشان تشوف هداياك هون</div>
      </div>
    );
  }

  return (
    <div className="wc-scroll" style={{ flex: 1, overflowY: "auto", padding: "18px 16px 24px", display: "flex", flexDirection: "column", gap: 10 }}>
      {isStale && <StaleDataNotice />}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, color: THEME.textPrimary, fontWeight: 700, fontSize: 16 }}>
          <TicketIcon />
          الهدايا
        </div>
      </div>

      {(!coupons || coupons.length === 0) && rewardCodes.length === 0 && (
        <div style={{ fontSize: 13, color: THEME.textSecondary, background: "#fff", borderRadius: 14, padding: 20, border: `1px solid ${THEME.border}`, textAlign: "center" }}>
          لا يوجد رصيد هدايا حالياً        </div>
      )}

      {rewardCodes.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 6 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textPrimary }}>أكواد الجوائز الفعّالة</div>
          {rewardCodes.map((rc) => (
            <div
              key={rc.id}
              style={{
                background: "#fff",
                borderRadius: 16,
                padding: "12px 14px",
                border: `1px solid ${THEME.border}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 15, color: THEME.headerBg }}>{rc.code}</div>
                <div style={{ fontSize: 11.5, color: THEME.textSecondary, marginTop: 2 }}>
                  {rc.pointsDeducted} نقطة • ينتهي {rc.expiresAt ? new Date(rc.expiresAt).toLocaleDateString("ar") : "—"}
                </div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: "#ECFDF5", color: "#065F46" }}>
                فعّال
              </span>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {(coupons || []).map((c) => (
          <div
            key={c.id}
            style={{
              position: "relative",
              borderRadius: 22,
              overflow: "hidden",
              opacity: c.isValidNow ? 1 : 0.55,
              boxShadow: c.isValidNow ? "0 10px 28px -8px rgba(0,0,0,0.22)" : "0 2px 8px rgba(0,0,0,0.06)",
              transition: "transform 0.15s ease",
            }}
          >
            {/* رأس البطاقة - لون هوية المنشأة (صلب، بدون تدرّج)، فيه قيمة الخصم بارزة */}
            <div style={{ background: THEME.headerBg, padding: "16px 18px 22px", color: "#fff", position: "relative" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.18)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <GiftIcon />
                  </div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, opacity: 0.9 }}>{c.isPersonal ? "هدية خاصة فيك" : "هدية عامة"}</span>
                </div>
                {!c.isValidNow && (
                  <span style={{ fontSize: 10, fontWeight: 700, background: "rgba(0,0,0,0.28)", padding: "3px 9px", borderRadius: 20 }}>
                    منتهي/غير فعّال
                  </span>
                )}
              </div>

              <div style={{ marginTop: 14, display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 34, fontWeight: 800, lineHeight: 1 }}>
                  {c.discountType === "percentage" ? `${c.discountValue}٪` : `${c.discountValue} ${currencySymbol(currencyCode)}`}
                </span>
                <span style={{ fontSize: 13.5, fontWeight: 600, opacity: 0.9 }}>خصم</span>
              </div>

              {c.description && <div style={{ fontSize: 12.5, opacity: 0.9, marginTop: 6, lineHeight: 1.6 }}>{c.description}</div>}

              {c.partnerName && (
                <div style={{ fontSize: 11.5, marginTop: 8, fontWeight: 600, display: "flex", alignItems: "center", gap: 4, opacity: 0.95 }}>
                  <PlaceIcon />
                  {c.partnerName}
                  {c.partnerAddress ? ` — ${c.partnerAddress}` : ""}
                </div>
              )}
            </div>

            {/* خط تقطيع "تذكرة" - فاصل متقطّع مع فتحتين دائريتين بالجانبين */}
            <div style={{ position: "relative", height: 0 }}>
              <div style={{ position: "absolute", top: -10, right: -10, width: 20, height: 20, borderRadius: "50%", background: THEME.bgChat }} />
              <div style={{ position: "absolute", top: -10, left: -10, width: 20, height: 20, borderRadius: "50%", background: THEME.bgChat }} />
            </div>

            {/* جسم البطاقة - كود الهدية وتفاصيلها */}
            <div style={{ background: "#fff", padding: "14px 18px 16px", borderTop: `2px dashed ${THEME.border}` }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 10.5, color: THEME.textSecondary, fontWeight: 600 }}>كود الهدية</span>
                <span style={{ fontWeight: 800, fontSize: 16, color: THEME.accent, direction: "ltr", letterSpacing: 1.5 }}>{c.code}</span>
              </div>
              <div style={{ fontSize: 11.5, color: THEME.textSecondary, marginTop: 8, textAlign: "left" }}>
                {c.expiresAt ? `صالح لغاية ${formatDate(c.expiresAt)}` : "بدون تاريخ انتهاء"}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Platform Offers & Sponsored Ads tab rendered inside WebChat using the
 * establishment's active THEME and brand colors.
 */
function PlatformOffersView({ slug, chatId, establishmentId, embedded = false }) {
  const THEME = useContext(ThemeContext);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [campaigns, setCampaigns] = useState([]);
  const [claimedMap, setClaimedMap] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [claimingId, setClaimingId] = useState(null);

  const fetchOffers = useCallback(async () => {
    if (!slug) return;
    let customerIdParam = "";
    if (chatId) {
      try {
        const acc = await fetchWebChatAccount({ slug, chatId });
        if (acc?.customer?.id) customerIdParam = `?customerId=${encodeURIComponent(acc.customer.id)}`;
      } catch {
        // ignore
      }
    }
    const r = await fetch(`${API_ORIGIN}/api/kyan/establishments/${encodeURIComponent(slug)}/platform-campaigns${customerIdParam}`);
    const res = await r.json();
    if (!r.ok || !res?.ok) {
      throw new Error(res?.error || "تعذّر تحميل عروض المنصة");
    }
    setCampaigns(res.healthExcluded ? [] : (res.campaigns || []));
    setErrorMsg("");
  }, [slug, chatId]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setErrorMsg("");
    fetchOffers()
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err?.message || "تعذّر الاتصال بالخادم");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, fetchOffers]);

  useAutoRefresh(fetchOffers, 30000);

  const handleCopyCode = (id, code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code).catch(() => { });
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleClaim = async (campaign) => {
    setClaimingId(campaign.id);
    try {
      const res = await fetch(`${API_ORIGIN}/api/kyan/platform/campaigns/${encodeURIComponent(campaign.id)}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: establishmentId || slug,
          customerId: chatId || "guest",
          orderAmount: 100,
        }),
      }).then((r) => r.json());
      if (res?.ok) {
        setClaimedMap((prev) => ({ ...prev, [campaign.id]: res.promoCode || campaign.promo_code || "تم التفعيل" }));
      }
    } catch {
      // Ignore network errors cleanly
    } finally {
      setClaimingId(null);
    }
  };

  if (loading) {
    return (
      <div
        style={
          embedded
            ? { width: "100%", maxWidth: 380, padding: "12px 0", textAlign: "center", color: THEME.textSecondary, fontSize: 13 }
            : { flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: THEME.textSecondary, fontSize: 13.5 }
        }
      >
        جاري تحميل عروض المنصة...
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div
        style={
          embedded
            ? { width: "100%", maxWidth: 380, padding: 14, color: THEME.danger, fontSize: 13, textAlign: "center" }
            : { flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, color: THEME.danger, fontSize: 13.5, textAlign: "center" }
        }
      >
        {errorMsg}
      </div>
    );
  }

  const offers = campaigns.filter((pc) => pc.placement_type !== "Sponsored");
  const ads = campaigns.filter((pc) => pc.placement_type === "Sponsored");
  const orderedCampaigns = [...offers, ...ads];

  return (
    <div
      className={embedded ? undefined : "wc-scroll"}
      style={
        embedded
          ? { width: "100%", maxWidth: 380, display: "flex", flexDirection: "column", gap: 14 }
          : { flex: 1, overflowY: "auto", padding: "18px 16px 24px", display: "flex", flexDirection: "column", gap: 14 }
      }
    >
      {/* عنوان الصفحة ووصف مختصر بدون أي فلاتر أو تبويبات */}
      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, color: THEME.textPrimary, fontWeight: 800, fontSize: 16.5 }}>
          <LocalOfferOutlinedIcon style={{ fontSize: 20, color: THEME.accent }} />
          العروض والإعلانات
        </div>
        <div style={{ fontSize: 12.5, color: THEME.textSecondary }}>
          أحدث العروض والخصومات المتاحة لك مباشرة
        </div>
      </div>

      {orderedCampaigns.length === 0 ? (
        <div style={{ fontSize: 13, color: THEME.textSecondary, background: "#fff", borderRadius: 16, padding: 20, border: `1px solid ${THEME.border}`, textAlign: "center" }}>
          لا توجد عروض أو إعلانات متاحة لك حالياً
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {orderedCampaigns.map((pc) => {
            const isAd = pc.placement_type === "Sponsored";
            const claimedCode = claimedMap[pc.id];
            const storeLabel = pc.source_location || pc.product_name || "";

            return (
              <div
                key={pc.id}
                style={{
                  borderRadius: 16,
                  padding: 10,
                  background: "#FFFFFF",
                  border: isAd ? `1.5px solid ${THEME.accent}45` : "1px solid rgba(15, 23, 42, 0.06)",
                  boxShadow: "0 10px 28px -6px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.05)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                {/* الصف العلوي: التفاصيل يمين + الصورة يسار */}
                <div style={{ display: "flex", alignItems: "stretch", gap: 10 }}>
                  {/* عمود التفاصيل (يمين في RTL) */}
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: 6,
                    }}
                  >
                    {/* هيدر المتجر */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                        <div
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: "50%",
                            background: THEME.headerBgGrad,
                            color: "#FFFFFF",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 10.5,
                            fontWeight: 800,
                            flexShrink: 0,
                          }}
                        >
                          {(storeLabel || pc.title || "ك").trim().charAt(0)}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 11.5,
                              fontWeight: 800,
                              color: THEME.textPrimary,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {storeLabel || "عرض المنصة"}
                          </div>
                          {pc.product_name && pc.source_location && (
                            <div
                              style={{
                                fontSize: 10,
                                color: THEME.textSecondary,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {pc.product_name}
                            </div>
                          )}
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: "50%",
                          background: THEME.bgChat,
                          color: THEME.textSecondary,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <ChevronLeftRoundedIcon style={{ fontSize: 15 }} />
                      </span>
                    </div>

                    {/* العنوان والوصف */}
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: THEME.textPrimary, lineHeight: 1.3 }}>
                        {pc.title}
                      </div>
                      {pc.description && (
                        <div
                          style={{
                            fontSize: 11,
                            color: THEME.textSecondary,
                            lineHeight: 1.4,
                            marginTop: 2,
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}
                        >
                          {pc.description}
                        </div>
                      )}
                    </div>

                    {/* شريط كود الخصم المتقطع */}
                    {pc.promo_code && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                          background: THEME.bubbleOut,
                          border: `1px dashed ${THEME.accent}80`,
                          borderRadius: 999,
                          padding: "4px 9px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            color: THEME.textPrimary,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          كود: <strong style={{ color: THEME.accent }}>{pc.promo_code}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(pc.id, pc.promo_code)}
                          style={{
                            border: "none",
                            background: "transparent",
                            color: THEME.accent,
                            fontSize: 10.5,
                            fontWeight: 800,
                            cursor: "pointer",
                            padding: 0,
                            whiteSpace: "nowrap",
                            flexShrink: 0,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <ContentCopyRoundedIcon style={{ fontSize: 12 }} />
                          <span>{copiedId === pc.id ? "تم النسخ" : "نسخ الكود"}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* صورة العرض (يسار في RTL) */}
                  <div
                    style={{
                      position: "relative",
                      width: "36%",
                      minWidth: 100,
                      maxWidth: 122,
                      minHeight: 100,
                      borderRadius: 12,
                      overflow: "hidden",
                      flexShrink: 0,
                      background: THEME.headerBgGrad,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {pc.image_url ? (
                      <img
                        src={resolveImageUrl(pc.image_url)}
                        alt={pc.title}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                    ) : (
                      <div style={{ color: "#FFFFFF", fontSize: 18, fontWeight: 900, textAlign: "center", padding: 6 }}>
                        {pc.discount_label || "عرض"}
                      </div>
                    )}

                    {/* شارة عرض مميز / إعلان ممول / نسبة الخصم */}
                    <span
                      style={{
                        position: "absolute",
                        top: 6,
                        insetInlineEnd: 6,
                        background: isAd ? "rgba(15, 23, 42, 0.82)" : THEME.headerBg,
                        color: "#FFFFFF",
                        fontSize: 9.5,
                        fontWeight: 700,
                        padding: "2px 7px",
                        borderRadius: 999,
                        boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
                        whiteSpace: "nowrap",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 3,
                      }}
                    >
                      {isAd ? (
                        "إعلان ممول"
                      ) : (
                        <>
                          <StarRoundedIcon style={{ fontSize: 11 }} />
                          <span>{pc.discount_label || "عرض مميز"}</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* الصف السفلي: تاريخ الانتهاء + زر استفد من العرض */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <div style={{ fontSize: 10.5, color: THEME.textSecondary, display: "flex", alignItems: "center", gap: 4 }}>
                    {pc.expires_at ? (
                      <>
                        <AccessTimeRoundedIcon style={{ fontSize: 13.5, color: THEME.textSecondary }} />
                        <span>ينتهي في {new Date(pc.expires_at).toLocaleDateString("ar")}</span>
                      </>
                    ) : (
                      <span>متاح الآن</span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={claimingId === pc.id}
                    onClick={() => handleClaim(pc)}
                    style={{
                      flex: 1,
                      maxWidth: "54%",
                      border: "none",
                      borderRadius: 10,
                      padding: "6px 12px",
                      background: claimedCode ? "#16A34A" : THEME.headerBgGrad,
                      color: "#FFFFFF",
                      fontSize: 11.5,
                      fontWeight: 700,
                      cursor: claimingId === pc.id ? "wait" : "pointer",
                      transition: "opacity 0.15s ease",
                      opacity: claimingId === pc.id ? 0.7 : 1,
                      whiteSpace: "nowrap",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                    }}
                  >
                    {claimedCode ? (
                      <span>{`تم التفعيل (${claimedCode})`}</span>
                    ) : claimingId === pc.id ? (
                      <span>جاري التفعيل...</span>
                    ) : (
                      <>
                        <CardGiftcardRoundedIcon style={{ fontSize: 14 }} />
                        <span>استفد من العرض</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


// بانر تثبيت PWA - "ملازم" للمستخدم بكل الصفحات (شاشة الترحيب، الإنترو،
// وكل تبويبات الشات) لحد ما يثبّت فعلياً - وقتها بس بيختفي. مش بانر خاص
// بصفحة "الرئيسية" بس، هيك طلب صريح: يضل ظاهر لحد ما يستجيب.
// تذكير "ثبّت التطبيق" - بدل ما يكون شريط ثابت دايماً آخذ مساحة من
// الشاشة، صار إشعار عائم (toast) بيظهر بس كل فترة وفترة (مرة كل ٢٤
// ساعة كحد أقصى، محفوظ بالـlocalStorage)، وبيختفي لحاله بعد شوي أو
// بمجرد ما تسكّره يدوياً - ما بياخذ مساحة دايمة من الشاشة إطلاقاً.
const INSTALL_PROMPT_COOLDOWN_MS = 24 * 60 * 60 * 1000; // ٢٤ ساعة - رجّعناها من قيمة التجربة المؤقتة (٢٠ ثانية) يلي كانت سبب ظهور الإشعار "ثابت" بشكل متكرر
const INSTALL_PROMPT_STORAGE_KEY = "kyan_install_prompt_last_shown";
const INSTALL_PROMPT_AUTO_HIDE_MS = 9000; // بيختفي لحاله بعد ٩ ثواني لو محدا سكّره يدوياً

function InstallBanner({ canInstall, isIOS, isAndroid, isAppInstalled, onInstallClick, establishmentName }) {
  const THEME = useContext(ThemeContext);
  const [showIOSInstructions, setShowIOSInstructions] = useState(false);
  // تعليمات يدوية لأندرويد - بتظهر بس لو حدث "beforeinstallprompt" ما
  // انطلق (متصفح غير كروم متل Samsung Internet/Firefox، أو متصفح داخلي
  // بتطبيق متل انستغرام/فيسبوك ما بيدعم الحدث إطلاقاً)، فبنعرض خطوات
  // يدوية بدل ما يضل الزر معطّل بلا أي بديل
  const [showAndroidInstructions, setShowAndroidInstructions] = useState(false);
  const [visible, setVisible] = useState(false);
  const eligible = !isAppInstalled && (canInstall || isIOS || isAndroid);

  useEffect(() => {
    if (!eligible) return;
    let lastShown = 0;
    try {
      lastShown = Number(localStorage.getItem(INSTALL_PROMPT_STORAGE_KEY)) || 0;
    } catch {
      // تجاهل - لو localStorage مش متاح، منعتبرها أول مرة ونعرضها عادي
    }
    if (Date.now() - lastShown < INSTALL_PROMPT_COOLDOWN_MS) return;

    // تأخير بسيط قبل ما تظهر - عشان ما تقاطع أول لحظة تحميل الصفحة
    const showTimer = setTimeout(() => setVisible(true), 1800);
    return () => clearTimeout(showTimer);
  }, [eligible]);

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(INSTALL_PROMPT_STORAGE_KEY, String(Date.now()));
    } catch {
      // تجاهل
    }
  }

  // 🩹 [تعديل] شيلنا الاختفاء التلقائي بعد ٩ ثواني - المطلوب هلق إنه
  // الإشعار يضل ظاهر باستمرار لحد ما المستخدم يتفاعل معه فعلياً (يدوس
  // "ثبّت" أو يسكّره يدوياً بزر الـX - شوف dismiss() فوق).

  if (!visible) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: "max(12px, env(safe-area-inset-top, 12px))",
        left: 12,
        right: 12,
        zIndex: 50,
        background: "#fff",
        borderRadius: 16,
        border: `1px solid ${THEME.border}`,
        boxShadow: "0 10px 28px -6px rgba(0,0,0,0.18)",
        padding: "10px 12px",
        animation: "fadeScaleIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: THEME.bubbleOut,
            color: THEME.headerBg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <HomeIcon />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: THEME.textPrimary }}>
            ثبّت {establishmentName || "التطبيق"} على شاشتك الرئيسية
          </div>
        </div>
        <button
          onClick={() => {
            if (isIOS) return setShowIOSInstructions((v) => !v);
            if (canInstall) {
              onInstallClick();
              return dismiss();
            }
            // أندرويد بس بلا حدث beforeinstallprompt (متصفح ما بيدعمه) -
            // منعرضله تعليمات يدوية بدل ما الزر ما يعمل شي إطلاقاً
            if (isAndroid) return setShowAndroidInstructions((v) => !v);
            dismiss();
          }}
          style={{
            border: "none",
            borderRadius: 9,
            padding: "6px 12px",
            fontSize: 11.5,
            fontWeight: 700,
            color: "#fff",
            background: THEME.accent,
            cursor: "pointer",
            flexShrink: 0,
            whiteSpace: "nowrap",
          }}
        >
          ثبّت
        </button>
        <button
          onClick={dismiss}
          aria-label="إغلاق"
          style={{
            border: "none",
            background: "transparent",
            color: THEME.textSecondary,
            cursor: "pointer",
            padding: 4,
            flexShrink: 0,
            fontSize: 16,
            lineHeight: 1,
          }}
        >
          ×
        </button>
      </div>
      {isIOS && showIOSInstructions && (
        <div style={{ marginTop: 8, fontSize: 11.5, color: THEME.textSecondary, lineHeight: 1.8 }}>
          ١. دوس زر "المشاركة" ⬆️ تحت بمتصفح سفاري
          <br />
          ٢. مرّر واختار "إضافة إلى الشاشة الرئيسية"
          <br />
          ٣. دوس "إضافة" فوق يمين
        </div>
      )}
      {isAndroid && !canInstall && showAndroidInstructions && (
        <div style={{ marginTop: 8, fontSize: 11.5, color: THEME.textSecondary, lineHeight: 1.8 }}>
          ١. دوس زر القائمة ⋮ فوق يمين المتصفح
          <br />
          ٢. اختار "إضافة إلى الشاشة الرئيسية" أو "تثبيت التطبيق"
          <br />
          ٣. أكّد الإضافة
        </div>
      )}
      <style>{`
        @keyframes fadeScaleIn {
          from { opacity: 0; transform: scale(0.96) translateY(-6px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}


// تبويب "الرئيسية" - الصفحة الرئيسية الجديدة، شعار المنشأة كبير فوق،
// وتحته نص العروض/الإعلانات يلي صاحب المنشأة بده يعلن عنه (منفصل عن
// "نبذة عنا")
function HomeView({ logoUrl, establishmentName, promoText, promotions = [], slug, chatId, establishmentId }) {
  const THEME = useContext(ThemeContext);
  return (
    <div className="wc-scroll" style={{ flex: 1, overflowY: "auto", padding: "28px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      <div
        style={{
          width: 92,
          height: 92,
          borderRadius: "50%",
          background: THEME.headerBg,
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 700,
          fontSize: 36,
          overflow: "hidden",
          // boxShadow: "0 10px 28px rgba(15,92,71,0.22)",
          flexShrink: 0,
        }}
      >
        {logoUrl ? (
          <FadeInImage src={resolveImageUrl(logoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          (establishmentName || "؟").trim().charAt(0)
        )}
      </div>
      <div style={{ fontSize: 19, fontWeight: 700, color: THEME.textPrimary, textAlign: "center" }}>{establishmentName || ""}</div>

      {promotions.length > 0 && (
        <div style={{ width: "100%", maxWidth: 380, display: "flex", flexDirection: "column", gap: 12 }}>
          {promotions.map((promo) => (
            <PromoCard key={promo.id} promo={promo} THEME={THEME} />
          ))}
        </div>
      )}

      {promoText && (
        <div style={{ width: "100%", maxWidth: 380, background: "#fff", borderRadius: 18, padding: 20, border: `1px solid ${THEME.border}` }}>
          <p style={{ fontSize: 14, lineHeight: 1.9, color: THEME.textPrimary, whiteSpace: "pre-wrap", margin: 0, textAlign: "center" }}>{promoText}</p>
        </div>
      )}

      {slug && <PlatformOffersView slug={slug} chatId={chatId} establishmentId={establishmentId} embedded />}
    </div>
  );
}


// بطاقة إعلان/عرض واحدة (بانر مصوّر) - نفس الإعلانات يلي صاحب المنشأة
// برفعها من صفحة "الإعلانات والعروض" بالداشبورد وبتظهر بالمنيو العام،
// هون بس بتصميم مطابق لتبويب "الرئيسية" بشات الويب (بطاقات فوق بعض بدل
// تمرير أفقي، لأنه المساحة أصلاً ضيّقة بشكل تطبيق موبايل)
function PromoCard({ promo, THEME }) {
  const image = resolveImageUrl(promo.imageUrl);
  const Wrapper = promo.linkUrl ? "a" : "div";
  const linkProps = promo.linkUrl ? { href: promo.linkUrl, target: "_blank", rel: "noopener noreferrer" } : {};

  return (
    <Wrapper
      {...linkProps}
      style={{
        display: "flex",
        alignItems: "stretch",
        textDecoration: "none",
        color: "inherit",
        borderRadius: 18,
        overflow: "hidden",
        background: "#fff",
        border: `1px solid ${THEME.border}`,
        boxShadow: "0 6px 20px rgba(0,0,0,0.06)",
      }}
    >
      {/* الصورة على اليمين (أول عنصر بترتيب DOM ضمن حاوية RTL) */}
      {image && (
        <div style={{ position: "relative", width: 112, minHeight: 112, flexShrink: 0, background: "rgba(0,0,0,0.05)" }}>
          <img loading="lazy" src={image} alt={promo.title || ""} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          {promo.badgeText && (
            <span
              style={{
                position: "absolute",
                top: 6,
                insetInlineStart: 6,
                background: THEME.accent,
                color: "#fff",
                fontSize: 9.5,
                fontWeight: 700,
                padding: "3px 7px",
                borderRadius: 20,
                whiteSpace: "nowrap",
              }}
            >
              {promo.badgeText}
            </span>
          )}
        </div>
      )}

      {/* التفاصيل على اليسار */}
      <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 14.5, color: THEME.textPrimary }}>{promo.title}</div>
        {promo.description && (
          <div style={{ fontSize: 12.5, color: THEME.textSecondary, marginTop: 4, lineHeight: 1.6 }}>{promo.description}</div>
        )}
      </div>
    </Wrapper>
  );
}

// حركة "فتح الستارة" لما العميل يدوس على تبويب "المنيو" - عشان لحظة
// الانتظار (لحد ما بيانات المنيو توصل من السيرفر) تحس إنها لحظة "افتتاح
// المنيو" مقصودة بدل انتظار فاضي/قفزة مفاجئة للمحتوى. لوحين بلون هوية
// المنشأة بيتفرّقوا لليمين واليسار (زي ستارة مسرح) وبيوريوا المنيو تحتهم،
// مع أيقونة منيو بتتلاشى بالنص لحظة قبل ما يبلشوا يتفرّقوا.
function MenuCurtainReveal({ trigger, THEME, logoUrl, establishmentName, children }) {
  const [revealing, setRevealing] = useState(true);

  useEffect(() => {
    setRevealing(true);
    const timer = setTimeout(() => setRevealing(false), 2200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);

  return (
    <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {children}
      {revealing && (
        <>
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              right: 0,
              width: "50%",
              background: THEME.headerBg,
              zIndex: 5,
              animation: "curtainOpenRight 1.8s cubic-bezier(0.65,0,0.35,1) forwards",
              animationDelay: "0.4s",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width: "50%",
              background: THEME.headerBg,
              zIndex: 5,
              animation: "curtainOpenLeft 1.8s cubic-bezier(0.65,0,0.35,1) forwards",
              animationDelay: "0.4s",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 6,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              opacity: 0.95,
              animation: "curtainIconFade 0.7s ease forwards",
              animationDelay: "1.5s",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                width: 148,
                height: 148,
                borderRadius: "50%",
                background: "rgba(255,255,255,0.14)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                flexShrink: 0,
              }}
            >
              {logoUrl ? (
                <FadeInImage
                  src={resolveImageUrl(logoUrl)}
                  alt={establishmentName || ""}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <div style={{ transform: "scale(3)" }}>
                  <MenuIcon />
                </div>
              )}
            </div>
          </div>
          <style>{`
            @keyframes curtainOpenRight { from { transform: translateX(0); } to { transform: translateX(100%); } }
            @keyframes curtainOpenLeft { from { transform: translateX(0); } to { transform: translateX(-100%); } }
            @keyframes curtainIconFade { from { opacity: 0.95; } to { opacity: 0; } }
          `}</style>
        </>
      )}
    </div>
  );
}


// أيقونة دراجة/سكوتر توصيل - بدل شاحنة التوصيل القديمة
function DeliveryIcon({ size = 26, strokeWidth = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="5" cy="18" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M5 18h5.5l1.5-4h4" />
      <path d="M12 14l-1-3h-3" />
      <path d="M15.5 14V9.5a1 1 0 0 1 1-1H18" />
      <path d="M18 8.5V14" />
      <rect x="15" y="5.3" width="4" height="3" rx="0.6" />
    </svg>
  );
}

function WhatsAppButtonIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.6 6.32A7.85 7.85 0 0 0 12.01 4C7.58 4 4 7.58 4 12c0 1.4.37 2.75 1.06 3.94L4 20l4.16-1.03A7.94 7.94 0 0 0 12 20c4.42 0 8-3.58 8-8 0-2.13-.83-4.13-2.4-5.68zM12 18.5c-1.24 0-2.45-.33-3.5-.96l-.25-.15-2.47.61.63-2.41-.16-.25A6.47 6.47 0 0 1 5.5 12c0-3.58 2.92-6.5 6.5-6.5 1.74 0 3.37.68 4.6 1.9a6.45 6.45 0 0 1 1.9 4.6c0 3.58-2.92 6.5-6.5 6.5zm3.55-4.86c-.2-.1-1.16-.57-1.34-.64-.18-.07-.31-.1-.44.1-.13.2-.5.63-.62.77-.11.13-.23.15-.42.05-.2-.1-.83-.31-1.58-.99-.58-.52-.98-1.16-1.09-1.36-.11-.2-.01-.3.09-.4.09-.09.2-.24.3-.36.1-.12.13-.2.2-.33.07-.13.03-.25-.02-.36-.05-.1-.44-1.07-.6-1.46-.16-.38-.32-.33-.44-.34-.11 0-.24-.01-.37-.01-.13 0-.34.05-.52.25-.18.2-.68.66-.68 1.62s.7 1.88.8 2.01c.1.13 1.37 2.1 3.33 2.94.47.2.83.32 1.11.42.47.15.89.13 1.23.08.37-.06 1.16-.47 1.32-.93.16-.46.16-.85.11-.93-.05-.08-.18-.13-.38-.23z" />
    </svg>
  );
}

// تبويب "الديلفري" (كان اسمه "نبذة عنا") - رقم واتساب توصيل بيحدده صاحب
// المنشأة من الداشبورد، والعميل بيدوس عليه ويفتح محادثة واتساب مباشرة
// معه لطلب توصيل
function DeliveryView({ deliveryWhatsAppNumber, establishmentName, logoUrl }) {
  const THEME = useContext(ThemeContext);
  const cleanNumber = (deliveryWhatsAppNumber || "").replace(/[^\d]/g, "");

  return (
    <div className="wc-scroll" style={{ flex: 1, overflowY: "auto", padding: "20px 18px 28px", display: "flex", flexDirection: "column", gap: 16 }}>
      {/* رأس ملوّن - شعار المنشأة + العنوان (لون صلب بدون تدرّج) */}
      <div
        style={{
          background: THEME.headerBg,
          borderRadius: 20,
          padding: "24px 20px",
          color: "#fff",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 10,
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: "50%",
            background: "rgba(255,255,255,0.16)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            flexShrink: 0,
          }}
        >
          {logoUrl ? (
            <FadeInImage src={resolveImageUrl(logoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <DeliveryIcon />
          )}
        </div>
        <div style={{ fontWeight: 700, fontSize: 17 }}>ديلفري {establishmentName || "المنشأة"}</div>
      </div>

      {/* المحتوى */}
      {cleanNumber ? (
        <div
          style={{
            background: "#fff",
            borderRadius: 18,
            padding: "26px 22px",
            border: `1px solid ${THEME.border}`,
            boxShadow: "0 6px 20px rgba(0,0,0,0.05)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 16,
            textAlign: "center",
          }}
        >
          {/* <DeliveryIcon /> */}
          <DirectionsBikeOutlinedIcon />

          <p style={{ fontSize: 14, lineHeight: 1.9, color: THEME.textPrimary, margin: 0 }}>
            تواصل مباشرة على الواتساب لتجهيز طلبك
          </p>
          <a
            href={`https://wa.me/${cleanNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              textDecoration: "none",
              background: "#25D366",
              color: "#fff",
              fontWeight: 700,
              fontSize: 14,
              borderRadius: 12,
              padding: "12px 24px",
            }}
          >
            <WhatsAppButtonIcon />
            تواصل عبر واتساب
          </a>
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: "44px 20px",
            color: THEME.textSecondary,
          }}
        >
          <DeliveryIcon />
          <div style={{ fontSize: 13.5, textAlign: "center" }}>خدمة الديلفري مش متاحة حالياً</div>
        </div>
      )}
    </div>
  );
}


// تبويب "المنيو" - بيستخدم نفس بيانات صفحة المنيو العامة (/m/:slug)، بس
// بدون نافذة "ادخل السحب واربح" إطلاقاً - العميل هون أصلاً عنده حساب
const CURRENT_YEAR = new Date().getFullYear();

// CSS مشترك لإخفاء شكل سكرول بار المتصفح الافتراضي (بيضل السكرول شغال
// طبيعي، بس بدون الخط الرمادي السميك يلي كان بيبين جانب المحتوى) - نفس
// القاعدة مستخدمة بكل الشاشات (شات، منيو، حسابي، نبذة عنا، ترحيب، إنترو)
const SCROLLBAR_HIDE_CSS = `
  .wc-scroll { scrollbar-width: none; -ms-overflow-style: none; }
  .wc-scroll::-webkit-scrollbar { display: none; width: 0; height: 0; }
`;

// Web Push API بتحتاج المفتاح العام بصيغة Uint8Array، مش نص - هاي تحويل
// قياسي لصيغة base64url (يلي بيرجعها VAPID) لمصفوفة بايتات
function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}


// شاشة الترحيب - بتظهر مرة وحدة بس (أول ما العميل يفوت على الرابط، قبل ما
// تفتح المحادثة). بتاخذ الاسم ورقم الجوال بمقدمة دولية (زي بوت الواتساب
// الأصلي بالضبط) وبتمررهم لأعلى (onSubmit) عشان يصير التسجيل تلقائياً
// بمجرد ما نفتح اتصال الشات - بدون ما العميل يحتاج يكتبهم يدوياً بالمحادثة
/* ------------ أيقونة QR بسيطة (مربعات متقطعة) لشاشة "لازم تمسح QR") ------------ */
function QrIcon({ color = "currentColor" }) {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <line x1="14" y1="14" x2="14" y2="14.01" />
      <line x1="17.5" y1="14" x2="17.5" y2="17.5" />
      <line x1="21" y1="14" x2="21" y2="14.01" />
      <line x1="14" y1="17.5" x2="17.5" y2="17.5" />
      <line x1="14" y1="21" x2="14" y2="21.01" />
      <line x1="17.5" y1="21" x2="21" y2="21" />
      <line x1="21" y1="17.5" x2="21" y2="21.01" />
    </svg>
  );
}

// شاشة تحميل أولية - بتظهر بس لأجزاء من الثانية عادة، قبل ما توصل بيانات
// المنشأة (وفيها لونها الخاص) من السيرفر لأول مرة. عن قصد ما بتستخدم
// ThemeContext إطلاقاً (بيضة بيضاء + سبينر محايد) - لأنه أصلاً هدفها
// نستنى لحد ما نعرف لون المنشأة الحقيقي، فما في معنى نلوّنها بلون افتراضي
// مؤقت (كان قبل هيك في "ومضة" رمادي قبل ما ينقلب للون الحقيقي - شوف
// DEFAULT_THEME فوق لتفاصيل أكتر). لزوار عندهم هوية المنشأة محفوظة محلياً
// من زيارة سابقة (brandCacheKey بـWebChat الرئيسي)، هاي الشاشة عملياً ما
// بتنعرض أبداً (البيانات جاهزة فوراً من الكاش).
function InitialLoadingScreen() {
  return (
    <div
      style={{
        height: "100dvh",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        background: "#FFFFFF",
      }}
    >
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: "50%",
          border: "3px solid #E5E7EB",
          borderTopColor: "#9CA3AF",
          animation: "initialLoadingSpin 0.8s linear infinite",
        }}
      />
      <style>{`@keyframes initialLoadingSpin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}


// شاشة "لازم تمسح QR" - بتظهر بس لما ما في chatId محفوظ محلياً (يعني ما
// عندوش حساب أصلاً بهاد الجهاز/المتصفح) وبنفس الوقت الرابط الحالي ما جاي
// من مسح QR فعلي (بدون ?src=qr - شوف viaQr بـWebChat الرئيسي). هاي أول
// حماية (على مستوى الواجهة، قبل ما نتعب العميل بتعبئة فورم اسمه ورقمه)
// من فتح رابط الشات من مكان تاني (مشاركة، فحص فضولي...) بدون ما يكون
// فعلياً واقف بالمطعم قدام الـQR المطبوع.
function NeedQrScreen({ slug }) {
  const THEME = useContext(ThemeContext);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchWebChatInfo(slug)
      .then((data) => {
        if (!cancelled) setInfo(data);
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const darkGreen = THEME.headerBg || "#64748B";

  return (
    <div
      dir="rtl"
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: `radial-gradient(120% 80% at 50% 0%, ${THEME.accent ? THEME.accent + "0D" : "#64748B0D"} 0%, ${THEME.bgChat || "#F1F5F9"} 100%)`,
        fontFamily: "'IBM Plex Sans Arabic', sans-serif",
        padding: 24,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 360,
          background: "rgba(255, 255, 255, 0.92)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderRadius: 28,
          padding: "36px 28px",
          boxShadow: "0 20px 40px -15px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(255, 255, 255, 0.8) inset",
          border: `1px solid ${THEME.border || "rgba(226, 232, 240, 0.8)"}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            width: 76,
            height: 76,
            borderRadius: "50%",
            background: THEME.headerBgGrad || `linear-gradient(135deg, ${darkGreen} 0%, #064E3B 100%)`,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 20,
            boxShadow: `0 12px 28px ${darkGreen}40`,
          }}
        >
          <QrIcon color="#fff" />
        </div>

        {info?.logoUrl && (
          <img loading="lazy"
            src={resolveImageUrl(info.logoUrl)}
            alt=""
            style={{ width: 40, height: 40, borderRadius: 10, objectFit: "cover", marginBottom: 10 }}
          />
        )}

        <div style={{ fontSize: 17, fontWeight: 800, color: THEME.textPrimary || "#0F172A" }}>
          امسح رمز QR أول شي 📲
        </div>
        <div style={{ fontSize: 13, color: THEME.textSecondary || "#64748B", marginTop: 10, lineHeight: 1.7 }}>
          {info?.name
            ? `للانضمام لبرنامج ولاء ${info.name} أو تسجيل زيارتك، لازم تمسح رمز QR الموجود داخل المطعم مباشرة.`
            : "للانضمام أو تسجيل زيارتك، لازم تمسح رمز QR الموجود داخل المطعم مباشرة."}
        </div>
        <div style={{ fontSize: 12, color: THEME.textSecondary || "#94A3B8", marginTop: 14, background: THEME.bgChat, borderRadius: 12, padding: "10px 14px" }}>
          فتح هاد الرابط من غير مسح الـQR (زي مشاركة الرابط أو فتح التطبيق من بعيد) ما بيسجّل زيارة أو نقاط جديدة.
        </div>
      </div>
    </div>
  );
}


function WelcomeScreen({ slug, onSubmit, onAuthSuccess, installBannerProps, logoUrl: earlyLogoUrl, establishmentName: earlyEstablishmentName, externalError }) {
  const THEME = useContext(ThemeContext);
  const [info, setInfo] = useState(() => ({
    name: earlyEstablishmentName || "",
    logoUrl: earlyLogoUrl || null,
    aboutText: "",
  }));
  const [loadingInfo, setLoadingInfo] = useState(true);
  // Auth flow: "phone" -> ("otp" -> ("register" | "reset_password")) | "login_password" | "set_password"
  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState("");
  const [normalizedPhone, setNormalizedPhone] = useState("");
  const [customerHintName, setCustomerHintName] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpPurpose, setOtpPurpose] = useState("register");
  const [otpToken, setOtpToken] = useState("");
  const [devOtpHint, setDevOtpHint] = useState("");
  const [resendTimer, setResendTimer] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(externalError || "");

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  useEffect(() => {
    if (externalError) setFormError(externalError);
  }, [externalError]);
  const [focusedInput, setFocusedInput] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchWebChatInfo(slug)
      .then((data) => {
        if (!cancelled) setInfo(data);
      })
      .catch(() => {
        if (!cancelled) {
          setInfo({
            name: earlyEstablishmentName || "",
            logoUrl: earlyLogoUrl || null,
            aboutText: "",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInfo(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, earlyLogoUrl, earlyEstablishmentName]);

  function normalizePhoneInput(raw) {
    let digits = String(raw || "").replace(/[^\d]/g, "");
    if (digits.startsWith("05") && digits.length === 10) {
      digits = `970${digits.slice(1)}`;
    } else if (digits.startsWith("5") && digits.length === 9) {
      digits = `970${digits}`;
    }
    return digits;
  }

  async function sendOtpAndOpenStep(targetPhone, purpose) {
    const otpRes = await requestWebChatOtp({ slug, phone: targetPhone, purpose });
    setOtpPurpose(purpose);
    setOtpCode("");
    setOtpToken("");
    setDevOtpHint(otpRes?.devCode ? String(otpRes.devCode) : "");
    setResendTimer(60);
    setStep("otp");
  }

  async function handlePhoneStep(e) {
    e.preventDefault();
    const digits = normalizePhoneInput(phone);
    if (digits.length !== 12 || digits.startsWith("0")) {
      setFormError("أدخل رقم الجوال الصحيح للمتابعة مبدوءاً بـ 05 أو 5 (مثال: 0599123456)");
      return;
    }
    setFormError("");
    setSubmitting(true);
    try {
      const res = await checkWebChatPhone({ slug, phone: digits });
      setNormalizedPhone(digits);
      setCustomerHintName(res?.name || "");
      setPassword("");
      setConfirmPassword("");
      if (res?.exists && res?.hasPassword) {
        setStep("login_password");
      } else if (res?.exists) {
        setStep("set_password");
      } else {
        await sendOtpAndOpenStep(digits, "register");
      }
    } catch (err) {
      setFormError(err?.message || "تعذّر التحقق من رقم الجوال");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword() {
    if (!normalizedPhone) return;
    setFormError("");
    setSubmitting(true);
    try {
      await sendOtpAndOpenStep(normalizedPhone, "reset");
    } catch (err) {
      setFormError(err?.message || "تعذّر إرسال رمز التحقق");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendOtp() {
    if (resendTimer > 0 || !normalizedPhone) return;
    setFormError("");
    setSubmitting(true);
    try {
      await sendOtpAndOpenStep(normalizedPhone, otpPurpose);
    } catch (err) {
      setFormError(err?.message || "تعذّر إعادة إرسال الرمز");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtpStep(e) {
    e.preventDefault();
    const cleanCode = otpCode.replace(/[^\d]/g, "");
    if (cleanCode.length !== 6) {
      setFormError("يرجى إدخال رمز التحقق المكوّن من 6 أرقام");
      return;
    }
    setFormError("");
    setSubmitting(true);
    try {
      const res = await verifyWebChatOtp({ slug, phone: normalizedPhone, code: cleanCode });
      setOtpToken(res?.otpToken || "");
      setPassword("");
      setConfirmPassword("");
      setDevOtpHint("");
      setStep(otpPurpose === "reset" ? "reset_password" : "register");
    } catch (err) {
      setFormError(err?.message || "رمز التحقق غير صحيح");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPasswordStep(e) {
    e.preventDefault();
    if (password.length < 6) {
      setFormError("كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل");
      return;
    }
    if (password !== confirmPassword) {
      setFormError("كلمتا المرور غير متطابقتين");
      return;
    }
    setFormError("");
    setSubmitting(true);
    try {
      const res = await resetWebChatPassword({ slug, phone: normalizedPhone, otpToken, password });
      onAuthSuccess?.({ chatId: res.chatId, name: res.name, phone: normalizedPhone });
    } catch (err) {
      setFormError(err?.message || "تعذّر إعادة تعيين كلمة المرور");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLoginStep(e) {
    e.preventDefault();
    if (!password) {
      setFormError("يرجى إدخال كلمة المرور");
      return;
    }
    setFormError("");
    setSubmitting(true);
    try {
      const res = await loginWebChatWithPassword({ slug, phone: normalizedPhone, password });
      onAuthSuccess?.({ chatId: res.chatId, name: res.name, phone: normalizedPhone });
    } catch (err) {
      setFormError(err?.message || "كلمة المرور غير صحيحة");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetPasswordStep(e) {
    e.preventDefault();
    if (password.length < 6) {
      setFormError("كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل");
      return;
    }
    if (password !== confirmPassword) {
      setFormError("كلمتا المرور غير متطابقتين");
      return;
    }
    setFormError("");
    setSubmitting(true);
    try {
      const res = await setWebChatPassword({ slug, phone: normalizedPhone, password });
      onAuthSuccess?.({ chatId: res.chatId, name: res.name, phone: normalizedPhone });
    } catch (err) {
      setFormError(err?.message || "تعذّر تعيين كلمة المرور");
    } finally {
      setSubmitting(false);
    }
  }

  function handleRegisterStep(e) {
    e.preventDefault();
    const trimmedName = name.trim();
    const nameParts = trimmedName.split(/\s+/).filter(Boolean);
    if (!trimmedName) {
      setFormError("الرجاء إدخال الاسم");
      return;
    }
    if (nameParts.length < 3) {
      setFormError("يرجى كتابة الاسم ثلاثياً (مثال: أحمد محمد الأحمد)");
      return;
    }
    if (password.length < 6) {
      setFormError("كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل");
      return;
    }
    if (password !== confirmPassword) {
      setFormError("كلمتا المرور غير متطابقتين");
      return;
    }
    setFormError("");
    onSubmit({ name: trimmedName, phone: normalizedPhone, password });
  }

  function handleResetToPhone() {
    setStep("phone");
    setPassword("");
    setConfirmPassword("");
    setOtpCode("");
    setOtpToken("");
    setDevOtpHint("");
    setFormError("");
  }

  const brandColor = THEME.accent || THEME.headerBg || "#64748B";
  const softTint = lightenColor(brandColor, 0.86);
  const verySoftTint = lightenColor(brandColor, 0.94);
  const midTint = lightenColor(brandColor, 0.72);

  const isStepReady =
    step === "phone"
      ? normalizePhoneInput(phone).length === 12
      : step === "otp"
        ? otpCode.replace(/[^\d]/g, "").length === 6
        : step === "login_password"
          ? password.length > 0
          : step === "set_password" || step === "reset_password"
            ? password.length >= 6 && password === confirmPassword
            : name.trim().split(/\s+/).filter(Boolean).length >= 3 &&
            password.length >= 6 &&
            password === confirmPassword;

  // Prefer early cached info so logo/name appear immediately without flicker
  const resolvedLogoUrl = earlyLogoUrl || info?.logoUrl;
  const resolvedName = earlyEstablishmentName || info?.name;

  return (
    <div
      dir="rtl"
      style={{
        minHeight: "100dvh",
        height: "100dvh",
        maxHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        position: "relative",
        background: loadingInfo
          ? THEME.headerBgGrad || `linear-gradient(135deg, ${brandColor} 0%, ${brandColor} 100%)`
          : `linear-gradient(180deg, #FFFFFF 0%, ${verySoftTint} 100%)`,
        transition: "background 0.4s ease",
        fontFamily: "'IBM Plex Sans Arabic', sans-serif",
        overflow: "hidden",
        boxSizing: "border-box",
      }}
    >
      {installBannerProps && <InstallBanner {...installBannerProps} />}

      {/* Decorative bottom cityscape & loyalty wave in establishment's brand tint */}
      {!loadingInfo && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            insetInline: 0,
            bottom: 0,
            height: 155,
            pointerEvents: "none",
            zIndex: 0,
            overflow: "hidden",
          }}
        >
          <svg
            viewBox="0 0 420 155"
            preserveAspectRatio="none"
            style={{ width: "100%", height: "100%", display: "block" }}
          >
            {/* Soft background skyline silhouettes */}
            <g fill={softTint} opacity="0.7">
              <rect x="18" y="48" width="26" height="80" rx="4" />
              <rect x="50" y="34" width="32" height="94" rx="4" />
              <rect x="88" y="56" width="24" height="72" rx="4" />
              <rect x="122" y="42" width="28" height="86" rx="4" />
              <rect x="274" y="44" width="28" height="84" rx="4" />
              <rect x="308" y="30" width="34" height="98" rx="4" />
              <rect x="348" y="52" width="26" height="76" rx="4" />
              <rect x="380" y="40" width="26" height="88" rx="4" />
            </g>
            {/* Smooth rolling hill */}
            <path
              d="M0,104 Q110,72 215,96 T420,92 L420,155 L0,155 Z"
              fill={softTint}
              opacity="0.9"
            />
            <path
              d="M0,124 Q140,104 260,122 T420,116 L420,155 L0,155 Z"
              fill={midTint}
              opacity="0.35"
            />
            {/* Dashed journey curve */}
            <path
              d="M78,96 Q150,70 210,102 T346,96"
              fill="none"
              stroke={brandColor}
              strokeWidth="2"
              strokeDasharray="5 5"
              opacity="0.45"
            />
            {/* Location pin */}
            <g transform="translate(88, 60)">
              <path
                d="M14 0C6.27 0 0 6.27 0 14c0 9.8 14 22 14 22s14-12.2 14-22c0-7.73-6.27-14-14-14z"
                fill={brandColor}
              />
              <circle cx="14" cy="14" r="5.5" fill="#FFFFFF" />
            </g>
            {/* Center loyalty gift emblem */}
            <g transform="translate(184, 72)">
              <rect x="0" y="14" width="52" height="40" rx="10" fill={brandColor} opacity="0.92" />
              <rect x="-3" y="8" width="58" height="11" rx="5" fill={darkenColor(brandColor, 0.15)} />
              <rect x="22" y="8" width="8" height="46" fill="#FFFFFF" opacity="0.88" />
              <circle cx="20" cy="6" r="5" fill="none" stroke={brandColor} strokeWidth="2.5" />
              <circle cx="32" cy="6" r="5" fill="none" stroke={brandColor} strokeWidth="2.5" />
            </g>
          </svg>
        </div>
      )}

      <div
        style={{
          flex: 1,
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          maxWidth: 400,
          margin: "0 auto",
          padding: "20px 22px 110px",
          boxSizing: "border-box",
        }}
      >
        {loadingInfo ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 22,
              animation: "fadeScaleIn 0.4s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          >
            {(resolvedLogoUrl || resolvedName) && (
              <div style={{ animation: "fadeScaleIn 0.35s cubic-bezier(0.16, 1, 0.3, 1)" }}>
                <div
                  style={{
                    width: 108,
                    height: 108,
                    borderRadius: "50%",
                    background: "rgba(255,255,255,0.16)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    flexShrink: 0,
                  }}
                >
                  {resolvedLogoUrl ? (
                    <FadeInImage
                      src={resolveImageUrl(resolvedLogoUrl)}
                      alt={resolvedName || "Logo"}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <span style={{ fontSize: 40, fontWeight: 800, color: "#fff" }}>{resolvedName.trim().charAt(0)}</span>
                  )}
                </div>
              </div>
            )}

            <div
              style={{
                width: 40,
                height: 40,
                border: "3px solid rgba(255,255,255,0.28)",
                borderTopColor: "#fff",
                borderRadius: "50%",
                animation: "spin 0.8s cubic-bezier(0.68, -0.3, 0.32, 1.3) infinite",
              }}
            />

            <span style={{ color: "#fff", fontSize: 14.5, fontWeight: 700, textAlign: "center", opacity: 0.95 }}>
              جاري تجهيز التجربة...
            </span>
          </div>
        ) : (
          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              animation: "fadeScaleIn 0.35s ease",
            }}
          >
            {/* Establishment Logo */}
            <div
              style={{
                width: 84,
                height: 84,
                borderRadius: "50%",
                background: info?.logoUrl ? "#FFFFFF" : THEME.headerBgGrad || brandColor,
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 32,
                overflow: "hidden",
                flexShrink: 0,
                marginBottom: 16,
                boxShadow: `0 10px 26px -8px ${brandColor}45`,
                border: info?.logoUrl ? `2px solid ${softTint}` : "none",
              }}
            >
              {info?.logoUrl ? (
                <FadeInImage
                  src={resolveImageUrl(info.logoUrl)}
                  alt={info?.name || "Logo"}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                (info?.name || "؟").trim().charAt(0)
              )}
            </div>

            {/* Greeting Title & Subtitle */}
            <h1
              style={{
                fontSize: 23,
                fontWeight: 800,
                color: THEME.textPrimary || "#0F172A",
                textAlign: "center",
                margin: 0,
                letterSpacing: "-0.02em",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <span>
                {step === "login_password" && customerHintName
                  ? `أهلاً بعودتك ${customerHintName.split(" ")[0]}`
                  : `أهلاً بك في ${info?.name || "كيان"}`}
              </span>
              <WavingHandRoundedIcon
                aria-hidden="true"
                sx={{ fontSize: 23, color: THEME.accent || THEME.headerBg || "#0F172A" }}
              />
            </h1>

            <p
              style={{
                fontSize: 13.5,
                color: THEME.textSecondary || "#64748B",
                marginTop: 6,
                marginBottom: 22,
                textAlign: "center",
                lineHeight: 1.5,
              }}
            >
              {step === "phone"
                ? "أدخل رقم هاتفك للمتابعة"
                : step === "otp"
                  ? `أدخل رمز التحقق المكوّن من 6 أرقام المرسل للرقم +${normalizedPhone}`
                  : step === "login_password"
                    ? "أدخل كلمة المرور لتسجيل الدخول إلى حسابك"
                    : step === "set_password" || step === "reset_password"
                      ? "قم بتعيين كلمة مرور جديدة لحسابك للمتابعة"
                      : "أكمل بياناتك وعيّن كلمة مرور لإنشاء حسابك"}
            </p>

            {/* Step 1: Phone Input */}
            {step === "phone" && (
              <form onSubmit={handlePhoneStep} style={{ width: "100%", display: "flex", flexDirection: "column", gap: 12 }}>
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      width: "100%",
                      background: "#FFFFFF",
                      border: `1.5px solid ${formError ? (THEME.danger || "#EF4444") : focusedInput === "phone" ? brandColor : "#E2E8F0"}`,
                      borderRadius: 999,
                      padding: "4px 16px",
                      boxSizing: "border-box",
                      transition: "border-color 0.2s ease, box-shadow 0.2s ease",
                      boxShadow: focusedInput === "phone" ? `0 0 0 3px ${brandColor}1A` : "0 2px 8px rgba(15, 23, 42, 0.03)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        paddingInlineEnd: 12,
                        borderInlineEnd: "1px solid #E2E8F0",
                        marginInlineEnd: 12,
                        flexShrink: 0,
                      }}
                    >
                      <span style={{ color: brandColor, display: "flex", alignItems: "center" }}>
                        <WhatsAppInputIcon />
                      </span>
                      <span dir="ltr" style={{ fontSize: 14, fontWeight: 700, color: THEME.textPrimary || "#0F172A" }}>
                        +970
                      </span>
                    </div>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      onFocus={() => setFocusedInput("phone")}
                      onBlur={() => setFocusedInput(null)}
                      placeholder="05XXXXXXXX"
                      dir="ltr"
                      inputMode="tel"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        border: "none",
                        outline: "none",
                        background: "transparent",
                        padding: "11px 0",
                        fontSize: 14.5,
                        fontFamily: "inherit",
                        color: THEME.textPrimary || "#0F172A",
                        textAlign: "left",
                        letterSpacing: "0.04em",
                      }}
                    />
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: THEME.textSecondary || "#64748B",
                      marginTop: 6,
                      paddingInlineStart: 12,
                      fontWeight: 500,
                    }}
                  >
                    أدخل رقم الجوال الصحيح للمتابعة مبدوءاً بـ 05 أو 5
                  </div>
                </div>

                {formError && (
                  <div
                    style={{
                      fontSize: 12,
                      color: THEME.danger || "#EF4444",
                      paddingInlineStart: 12,
                      marginTop: -6,
                      fontWeight: 600,
                    }}
                  >
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    border: "none",
                    borderRadius: 999,
                    padding: "14px 20px",
                    fontSize: 15,
                    fontWeight: 700,
                    color: isStepReady ? "#FFFFFF" : brandColor,
                    background: isStepReady ? brandColor : softTint,
                    cursor: submitting ? "wait" : "pointer",
                    marginTop: 6,
                    boxShadow: isStepReady ? `0 10px 24px -8px ${brandColor}70` : "none",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                    opacity: submitting ? 0.75 : 1,
                  }}
                >
                  {submitting ? "جاري التحقق..." : "المتابعة"}
                </button>
              </form>
            )}

            {/* Step OTP: Verify 6-digit OTP for new registration or password reset */}
            {step === "otp" && (
              <form onSubmit={handleVerifyOtpStep} style={{ width: "100%", display: "flex", flexDirection: "column", gap: 12 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    background: "#FFFFFF",
                    border: `1.5px solid ${formError ? (THEME.danger || "#EF4444") : focusedInput === "otp" ? brandColor : "#E2E8F0"}`,
                    borderRadius: 999,
                    padding: "4px 16px",
                    boxSizing: "border-box",
                    boxShadow: focusedInput === "otp" ? `0 0 0 3px ${brandColor}1A` : "0 2px 8px rgba(15, 23, 42, 0.03)",
                  }}
                >
                  <input
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                    onFocus={() => setFocusedInput("otp")}
                    onBlur={() => setFocusedInput(null)}
                    placeholder="000000"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={6}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      padding: "11px 0",
                      fontSize: 18,
                      fontWeight: 800,
                      fontFamily: "inherit",
                      color: THEME.textPrimary || "#0F172A",
                      textAlign: "center",
                      letterSpacing: "0.35em",
                    }}
                  />
                </div>

                {devOtpHint && (
                  <div
                    style={{
                      fontSize: 12,
                      color: brandColor,
                      background: softTint,
                      padding: "7px 12px",
                      borderRadius: 999,
                      textAlign: "center",
                      fontWeight: 700,
                    }}
                  >
                    رمز التحقق التجريبي: <span dir="ltr">{devOtpHint}</span>
                  </div>
                )}

                {formError && (
                  <div
                    style={{
                      fontSize: 12,
                      color: THEME.danger || "#EF4444",
                      paddingInlineStart: 12,
                      marginTop: -6,
                      fontWeight: 600,
                    }}
                  >
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    border: "none",
                    borderRadius: 999,
                    padding: "14px 20px",
                    fontSize: 15,
                    fontWeight: 700,
                    color: isStepReady ? "#FFFFFF" : brandColor,
                    background: isStepReady ? brandColor : softTint,
                    cursor: submitting ? "wait" : "pointer",
                    marginTop: 4,
                    boxShadow: isStepReady ? `0 10px 24px -8px ${brandColor}70` : "none",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                >
                  {submitting ? "جاري التحقق..." : "تأكيد الرمز"}
                </button>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 8px" }}>
                  <button
                    type="button"
                    disabled={resendTimer > 0 || submitting}
                    onClick={handleResendOtp}
                    style={{
                      border: "none",
                      background: "transparent",
                      color: resendTimer > 0 ? THEME.textSecondary || "#94A3B8" : brandColor,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: resendTimer > 0 ? "default" : "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    {resendTimer > 0 ? `إعادة الإرسال (${resendTimer}ث)` : "إعادة إرسال الرمز"}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToPhone}
                    style={{
                      border: "none",
                      background: "transparent",
                      color: brandColor,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    تغيير رقم الجوال
                  </button>
                </div>
              </form>
            )}

            {/* Step 2A: Existing Customer Login Password */}
            {step === "login_password" && (
              <form onSubmit={handleLoginStep} style={{ width: "100%", display: "flex", flexDirection: "column", gap: 12 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    background: "#FFFFFF",
                    border: `1.5px solid ${formError ? (THEME.danger || "#EF4444") : focusedInput === "password" ? brandColor : "#E2E8F0"}`,
                    borderRadius: 999,
                    padding: "4px 16px",
                    boxSizing: "border-box",
                    transition: "border-color 0.2s ease, box-shadow 0.2s ease",
                    boxShadow: focusedInput === "password" ? `0 0 0 3px ${brandColor}1A` : "0 2px 8px rgba(15, 23, 42, 0.03)",
                  }}
                >
                  <span style={{ color: brandColor, display: "flex", alignItems: "center", marginInlineEnd: 10, flexShrink: 0 }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setFocusedInput("password")}
                    onBlur={() => setFocusedInput(null)}
                    placeholder="كلمة المرور"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      padding: "11px 0",
                      fontSize: 14.5,
                      fontFamily: "inherit",
                      color: THEME.textPrimary || "#0F172A",
                    }}
                  />
                </div>

                {formError && (
                  <div
                    style={{
                      fontSize: 12,
                      color: THEME.danger || "#EF4444",
                      paddingInlineStart: 12,
                      marginTop: -6,
                      fontWeight: 600,
                    }}
                  >
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    border: "none",
                    borderRadius: 999,
                    padding: "14px 20px",
                    fontSize: 15,
                    fontWeight: 700,
                    color: isStepReady ? "#FFFFFF" : brandColor,
                    background: isStepReady ? brandColor : softTint,
                    cursor: submitting ? "wait" : "pointer",
                    marginTop: 4,
                    boxShadow: isStepReady ? `0 10px 24px -8px ${brandColor}70` : "none",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                    opacity: submitting ? 0.75 : 1,
                  }}
                >
                  {submitting ? "جاري تسجيل الدخول..." : "تسجيل الدخول"}
                </button>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 8px" }}>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleForgotPassword}
                    style={{
                      border: "none",
                      background: "transparent",
                      color: brandColor,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: "pointer",
                      padding: "4px 4px",
                      fontFamily: "inherit",
                    }}
                  >
                    نسيت كلمة المرور؟
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToPhone}
                    style={{
                      border: "none",
                      background: "transparent",
                      color: brandColor,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: "pointer",
                      padding: "4px 4px",
                      fontFamily: "inherit",
                    }}
                  >
                    تغيير رقم الجوال
                  </button>
                </div>
              </form>
            )}

            {/* Step 2B: Existing Customer Without Password OR Reset Password via OTP */}
            {(step === "set_password" || step === "reset_password") && (
              <form
                onSubmit={step === "reset_password" ? handleResetPasswordStep : handleSetPasswordStep}
                style={{ width: "100%", display: "flex", flexDirection: "column", gap: 11 }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    background: "#FFFFFF",
                    border: `1.5px solid ${formError ? (THEME.danger || "#EF4444") : focusedInput === "password" ? brandColor : "#E2E8F0"}`,
                    borderRadius: 999,
                    padding: "4px 16px",
                    boxSizing: "border-box",
                  }}
                >
                  <span style={{ color: brandColor, display: "flex", alignItems: "center", marginInlineEnd: 10, flexShrink: 0 }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setFocusedInput("password")}
                    onBlur={() => setFocusedInput(null)}
                    placeholder="كلمة المرور الجديدة (6 أحرف فأكثر)"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      padding: "11px 0",
                      fontSize: 14,
                      fontFamily: "inherit",
                      color: THEME.textPrimary || "#0F172A",
                    }}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    background: "#FFFFFF",
                    border: `1.5px solid ${formError ? (THEME.danger || "#EF4444") : focusedInput === "confirmPassword" ? brandColor : "#E2E8F0"}`,
                    borderRadius: 999,
                    padding: "4px 16px",
                    boxSizing: "border-box",
                  }}
                >
                  <span style={{ color: brandColor, display: "flex", alignItems: "center", marginInlineEnd: 10, flexShrink: 0 }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </span>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onFocus={() => setFocusedInput("confirmPassword")}
                    onBlur={() => setFocusedInput(null)}
                    placeholder="تأكيد كلمة المرور"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      padding: "11px 0",
                      fontSize: 14,
                      fontFamily: "inherit",
                      color: THEME.textPrimary || "#0F172A",
                    }}
                  />
                </div>

                {formError && (
                  <div
                    style={{
                      fontSize: 12,
                      color: THEME.danger || "#EF4444",
                      paddingInlineStart: 12,
                      marginTop: -6,
                      fontWeight: 600,
                    }}
                  >
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    border: "none",
                    borderRadius: 999,
                    padding: "14px 20px",
                    fontSize: 15,
                    fontWeight: 700,
                    color: isStepReady ? "#FFFFFF" : brandColor,
                    background: isStepReady ? brandColor : softTint,
                    cursor: submitting ? "wait" : "pointer",
                    marginTop: 4,
                    boxShadow: isStepReady ? `0 10px 24px -8px ${brandColor}70` : "none",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                >
                  {submitting ? "جاري الحفظ..." : "تعيين كلمة المرور والدخول"}
                </button>

                <button
                  type="button"
                  onClick={handleResetToPhone}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: brandColor,
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                    padding: "4px 8px",
                    fontFamily: "inherit",
                  }}
                >
                  تغيير رقم الجوال
                </button>
              </form>
            )}

            {/* Step 2C: New Customer Registration (Name + Password) */}
            {step === "register" && (
              <form onSubmit={handleRegisterStep} style={{ width: "100%", display: "flex", flexDirection: "column", gap: 11 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    background: "#FFFFFF",
                    border: `1.5px solid ${formError ? (THEME.danger || "#EF4444") : focusedInput === "name" ? brandColor : "#E2E8F0"}`,
                    borderRadius: 999,
                    padding: "4px 16px",
                    boxSizing: "border-box",
                  }}
                >
                  <span style={{ color: brandColor, display: "flex", alignItems: "center", marginInlineEnd: 10, flexShrink: 0 }}>
                    <PersonIcon />
                  </span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onFocus={() => setFocusedInput("name")}
                    onBlur={() => setFocusedInput(null)}
                    placeholder="الاسم الثلاثي الكريم (مثال: أحمد محمد الأحمد)"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      padding: "11px 0",
                      fontSize: 14,
                      fontFamily: "inherit",
                      color: THEME.textPrimary || "#0F172A",
                    }}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    background: "#FFFFFF",
                    border: `1.5px solid ${formError ? (THEME.danger || "#EF4444") : focusedInput === "password" ? brandColor : "#E2E8F0"}`,
                    borderRadius: 999,
                    padding: "4px 16px",
                    boxSizing: "border-box",
                  }}
                >
                  <span style={{ color: brandColor, display: "flex", alignItems: "center", marginInlineEnd: 10, flexShrink: 0 }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setFocusedInput("password")}
                    onBlur={() => setFocusedInput(null)}
                    placeholder="تعيين كلمة المرور (6 أحرف فأكثر)"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      padding: "11px 0",
                      fontSize: 14,
                      fontFamily: "inherit",
                      color: THEME.textPrimary || "#0F172A",
                    }}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    background: "#FFFFFF",
                    border: `1.5px solid ${formError ? (THEME.danger || "#EF4444") : focusedInput === "confirmPassword" ? brandColor : "#E2E8F0"}`,
                    borderRadius: 999,
                    padding: "4px 16px",
                    boxSizing: "border-box",
                  }}
                >
                  <span style={{ color: brandColor, display: "flex", alignItems: "center", marginInlineEnd: 10, flexShrink: 0 }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </span>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onFocus={() => setFocusedInput("confirmPassword")}
                    onBlur={() => setFocusedInput(null)}
                    placeholder="تأكيد كلمة المرور"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      padding: "11px 0",
                      fontSize: 14,
                      fontFamily: "inherit",
                      color: THEME.textPrimary || "#0F172A",
                    }}
                  />
                </div>

                {formError && (
                  <div
                    style={{
                      fontSize: 12,
                      color: THEME.danger || "#EF4444",
                      paddingInlineStart: 12,
                      marginTop: -6,
                      fontWeight: 600,
                    }}
                  >
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  style={{
                    width: "100%",
                    border: "none",
                    borderRadius: 999,
                    padding: "14px 20px",
                    fontSize: 15,
                    fontWeight: 700,
                    color: isStepReady ? "#FFFFFF" : brandColor,
                    background: isStepReady ? brandColor : softTint,
                    cursor: "pointer",
                    marginTop: 4,
                    boxShadow: isStepReady ? `0 10px 24px -8px ${brandColor}70` : "none",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                >
                  إنشاء الحساب وبدء الرحلة
                </button>

                <button
                  type="button"
                  onClick={handleResetToPhone}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: brandColor,
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                    padding: "4px 8px",
                    fontFamily: "inherit",
                  }}
                >
                  تغيير رقم الجوال
                </button>
              </form>
            )}

            {/* Trust Badge */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                marginTop: 16,
                fontSize: 12,
                color: THEME.textSecondary || "#64748B",
                fontWeight: 500,
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={brandColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <span>بياناتك آمنة ومحمية</span>
            </div>

            <div style={{ textAlign: "center", fontSize: 10.5, color: THEME.textSecondary || "#94A3B8", opacity: 0.7, marginTop: 14 }}>
              تطوير Kyan © {CURRENT_YEAR}
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-4px); }
          75% { transform: translateX(4px); }
        }
        @keyframes fadeScaleIn {
          from { opacity: 0; transform: scale(0.96) translateY(6px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}


// شاشة تحميل بسيطة - بتظهر بينما التسجيل عم يصير فعلياً بالخلفية (الاسم
// والرقم عم يترسلوا تلقائياً عبر نفس منطق البوت المُختبر، بدون ما نوري
// المستخدم تفاصيل هاي الخطوة)
function RegisteringScreen({ name, logoUrl, establishmentName, verifying = false }) {
  const THEME = useContext(ThemeContext);
  const firstName = (name || "").trim().split(/\s+/)[0] || "";
  const darkGreen = THEME.headerBg || "#64748B";

  // 🩹 [إصلاح] لعميل راجع (chatId محفوظ) عم منتحقق بس من حسابه - مش
  // بنسجّله من جديد، فنص الخطوات والعنوان لازم يعكسوا هيك (مش "جاري
  // إنشاء حسابك")
  const steps = useMemo(
    () =>
      verifying
        ? ["جاري التحقق من حسابك", "لحظات ونكون جاهزين"]
        : [
          "جاري التحقق من بياناتك",
          "جاري تجهيز عضويتك  ",
          "بقيت ثوانٍ قليلة لتصبح عضواً في مجتمع إيوان وتبدأ رحلتك معنا",
          "يرجى عدم إغلاق الصفحة",
        ],
    [verifying]
  );
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setStepIndex((i) => (i + 1 < steps.length ? i + 1 : i));
    }, 1500);
    return () => clearInterval(interval);
  }, [steps.length]);

  return (
    <div
      dir="rtl"
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: `radial-gradient(120% 80% at 50% 0%, ${THEME.accent ? THEME.accent + "0D" : "#64748B0D"} 0%, ${THEME.bgChat || "#F1F5F9"} 100%)`,
        fontFamily: "'IBM Plex Sans Arabic', sans-serif",
        padding: 24,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 340,
          background: "rgba(255, 255, 255, 0.92)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderRadius: 28,
          padding: "36px 28px",
          boxShadow: "0 20px 40px -15px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(255, 255, 255, 0.8) inset",
          border: `1px solid ${THEME.border || "rgba(226, 232, 240, 0.8)"}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          boxSizing: "border-box",
          animation: "fadeScaleIn 0.4s cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        {/* 🩹 [إصلاح] الـmarginBottom (22) كانت مخصصة للمسافة بين اللوجو
            ونص الخطوات تحته - بس بحالة verifying (عميل راجع) هداك النص
            كله مخفي (شوف !verifying تحت)، فكانت هاي المسافة تضل فاضية
            وتخلي اللوجو يبين مرفوع عن نص الكرت بدل ما يكون بالنص تماماً */}
        <div style={{ position: "relative", width: 84, height: 84, marginBottom: verifying ? 0 : 22 }}>
          <div
            style={{
              width: "100%",
              height: "100%",
              borderRadius: "50%",
              background: THEME.headerBgGrad || `linear-gradient(135deg, ${darkGreen} 0%, #064E3B 100%)`,
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 32,
              overflow: "hidden",
              // border: "4px solid #FFFFFF",
              // boxShadow: `0 12px 28px ${darkGreen}40`,
            }}
          >
            {logoUrl ? (
              <FadeInImage src={resolveImageUrl(logoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              (establishmentName || "؟").trim().charAt(0)
            )}
          </div>
          <div
            style={{
              position: "absolute",
              inset: -4,
              borderRadius: "50%",
              border: `3px solid ${THEME.border || "#E2E8F0"}`,
              borderTopColor: darkGreen,
              animation: "spin 0.9s cubic-bezier(0.68, -0.3, 0.32, 1.3) infinite",
            }}
          />
        </div>

        {!verifying && (
          <div style={{ fontSize: 16.5, fontWeight: 800, color: THEME.textPrimary || "#0F172A", textAlign: "center", letterSpacing: "-0.01em" }}>
            {firstName ? `جاري إنشاء حسابك يا ${firstName}` : "جاري إنشاء حسابك"}
          </div>
        )}

        {!verifying && (
          <div
            key={stepIndex}
            style={{
              fontSize: 12.5,
              color: darkGreen,
              marginTop: 10,
              fontWeight: 700,
              textAlign: "center",
              animation: "fadeIn 0.35s ease",
              minHeight: 18,
            }}
          >
            {steps[stepIndex]}
          </div>
        )}

        {!verifying && (
          <div style={{ fontSize: 11, color: THEME.textSecondary || "#94A3B8", marginTop: 16, textAlign: "center" }}>
            ثواني           </div>
        )}
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeScaleIn {
          from { opacity: 0; transform: scale(0.96) translateY(6px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(3px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}


// بانر "فعّل الإشعارات" الخاص بآيفون تحديداً - سفاري بيفرض إنه طلب إذن
// الإشعارات لازم ينطلق من ضغطة مستخدم مباشرة (مش تلقائياً من كود)، فهون
// منستنى ضغطة حقيقية بدل ما نحاول نطلب الإذن تلقائياً (شوف تعليق useEffect
// الاشتراك بـPush فوق لتفاصيل أكتر)
function IOSNotificationPrompt({ show, busy, onEnableClick }) {
  const THEME = useContext(ThemeContext);
  const [dismissed, setDismissed] = useState(false);

  if (!show || dismissed) return null;

  return (
    <div
      style={{
        margin: "8px 12px 0",
        padding: "9px 12px",
        borderRadius: 12,
        background: `${THEME.accent}14`,
        border: `1px solid ${THEME.accent}30`,
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexShrink: 0,
      }}
    >
      <span style={{ fontSize: 12, color: THEME.textPrimary, flex: 1, lineHeight: 1.6 }}>
        فعّل الإشعارات عشان توصلك رسائلنا حتى وأنت مسكّر التطبيق 🔔
      </span>
      <button
        onClick={onEnableClick}
        disabled={busy}
        style={{
          border: "none",
          borderRadius: 8,
          background: THEME.accent,
          color: "#fff",
          cursor: busy ? "default" : "pointer",
          padding: "6px 12px",
          fontSize: 12,
          fontWeight: 600,
          flexShrink: 0,
          opacity: busy ? 0.7 : 1,
        }}
      >
        {busy ? "..." : "تفعيل"}
      </button>
      <button
        onClick={() => setDismissed(true)}
        aria-label="إغلاق"
        style={{ border: "none", background: "transparent", color: THEME.textSecondary, cursor: "pointer", padding: 2, fontSize: 15, lineHeight: 1, flexShrink: 0 }}
      >
        ×
      </button>
    </div>
  );
}


// شريط "لا يوجد اتصال بالإنترنت" - بيظهر لما فعلياً ينقطع النت، وبيختفي
// لحاله لما يرجع. ما بيمنع أي تنقّل بين التبويبات - البيانات يلي كانت
// محمّلة قبل انقطاع النت بتضل ظاهرة زي ما هي (React state محفوظة
// بالذاكرة)، بس أي طلب جديد (تحميل بيانات جديدة، إرسال رسالة...) رح
// يفشل لحد ما يرجع النت
//
// 🩹 قبل هيك كنا معتمدين بس على navigator.onLine/أحداث "online"/"offline" -
// وهاي بترصد بس إذا كارت الشبكة بالجهاز شغال أصلاً (متصل بشبكة wifi/بيانات
// أياً كانت)، مش إذا في إنترنت فعلي عالشبكة هاي. يعني بالضبط سيناريو
// "متصل بشبكة وايفاي بس بدون إنترنت فعلي" (راوتر عم يشتغل بس النت
// مقطوع عند مزود الخدمة، أو شبكة captive portal...) - navigator.onLine
// بيضل true وما بينطلق حدث "offline" إطلاقاً، فالشريط ما كان يظهر أبداً
// بالضبط بالحالة يلي وصفها المستخدم (بيفتح الاختصار ويشوف الواجهة القديمة
// المخزّنة عادي وكأنه في نت). هلق منضيف كمان حالة اتصال الـsocket
// الحقيقية (connectionState من نفس الصفحة) كإشارة إضافية وأدق - لو
// الـsocket نفسه فشل يتصل/انقطع (reconnecting/error) لمدة معقولة، هاد
// دليل فعلي إنه ما في نت شغال حتى لو navigator.onLine قال العكس.
const OFFLINE_SOCKET_GRACE_MS = 4000; // ما منستعجل نطلع الشريط لأول محاولة اتصال عادية أو انقطاع لحظي جداً

function OfflineBanner({ connectionState, hasChatFooter }) {
  const [networkOffline, setNetworkOffline] = useState(() => !navigator.onLine);
  const [socketOffline, setSocketOffline] = useState(false);

  useEffect(() => {
    const goOffline = () => setNetworkOffline(true);
    const goOnline = () => setNetworkOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  useEffect(() => {
    if (connectionState !== "reconnecting" && connectionState !== "error") {
      setSocketOffline(false);
      return;
    }
    // مهلة صغيرة قبل ما نعتبرها فعلياً "قطع نت" - عشان ما نفلش الشريط على
    // انقطاع لحظي عادي بيصلح لحاله بثانية أو اتنين
    const timer = setTimeout(() => setSocketOffline(true), OFFLINE_SOCKET_GRACE_MS);
    return () => clearTimeout(timer);
  }, [connectionState]);

  const isOffline = networkOffline || socketOffline;

  if (!isOffline) return null;

  return (
    <div
      style={{
        position: "fixed",
        // 🩹 [Change] لما تبويب الشات مفتوح، فيه شريط إدخال (footer) تحت
        // منطقة المحادثة قبل شريط التبويبات السفلي (الأيقونات) - لو خلينا
        // الرفع الثابت 100px بس، البانر كان عم يطلع فوق شريط الإدخال (يعني
        // فوق أيقونة الكاميرا/الإرسال) بدل ما يكون فوق شريط التبويبات
        // بالكامل زي باقي التبويبات. هلق منرفعه شوي أكتر لما يكون تبويب
        // الشات هو المفتوح عشان يضل فوق كل شي بالأسفل (الإدخال + الأيقونات)
        // 🩹 [تعديل] رفعنا المسافة (كانت 100px) عشان الشريط ما يعود يغطّي
        // على أيقونات شريط التبويبات السفلي + سطر "تطوير Kyan" تحتها
        bottom: hasChatFooter
          ? "calc(170px + env(safe-area-inset-bottom, 0px))"
          : "calc(140px + env(safe-area-inset-bottom, 0px))",
        left: 12,
        right: 12,
        zIndex: 60,
        background: "#1F2937",
        color: "#fff",
        borderRadius: 14,
        padding: "10px 14px",
        display: "flex",
        alignItems: "center",
        gap: 8,
        boxShadow: "0 10px 24px -6px rgba(0,0,0,0.3)",
        fontSize: 12.5,
        fontWeight: 600,
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#F59E0B", flexShrink: 0 }} />
      لا يوجد اتصال بالانترنت حاليا
    </div>
  );
}


// وقت نافذة التذكير (١٢ ساعة، نفس VISIT_WINDOW_HOURS المستخدمة بالباك
// إند) - بنستخدمها بس هلق لزر "امسح QR الآن" بشاشة انتهاء المحادثة
// (شوف showQrRescanIcon تحت). 🩹 [إصلاح] أيقونة الهيدر (QrRescanIcon)
// اتشالت كلياً بطلب صريح - كانت مكررة مع نفس الزر بالضبط
const QR_REMINDER_WINDOW_MS = 12 * 60 * 60 * 1000;

// ماسح QR جوا نفس صفحة الشات (بدل ما نطلع عالكاميرا الافتراضية تبع
// الجوال، يلي كان بيرجع يفتح رابط جديد بريفرش كامل للصفحة - وهاد بالظبط
// كان مصدر مشاكل "رجعني عالتسجيل" يلي حكينا عنها). بيتحقق إنه الكود
// الممسوح هو فعلاً رابط شات الويب تبع نفس هاد المحل بعلامة ?src=qr (نفس
// الرابط يلي getQrCode بـwebChat.controller.js بيولّده) قبل ما يعتبره
// مسح صحيح - مش أي كود QR عشوائي حاطينه قدام الكاميرا. الاعتماد على
// html5-qrcode (مكتبة خفيفة شغالة بمتصفح، بدون أي حاجة لتطبيق كاميرا خارجي)
function InChatQrScanner({ slug, onSuccess, onClose }) {
  const THEME = useContext(ThemeContext);
  const [status, setStatus] = useState("starting"); // starting | scanning | error
  const [errorText, setErrorText] = useState("");
  const scannerRef = useRef(null);
  const containerId = "wc-inchat-qr-reader";
  // 🩹 [Fix] كنا عم نستدعي stop() مرتين على نفس الـ instance: مرة جوا
  // onScanSuccess ومرة تانية بالـ cleanup لما onSuccess() يشيل الكومبوننت
  // من الشجرة (setShowQrScanner(false) بالأب) - النداء التاني كان بيصير
  // قبل ما الأول يخلص فعلياً، وده كان بيسيب الكاميرا "محجوزة" (busy) عند
  // المتصفح، فبالمسحة الجاية start() كانت تعلق من غير resolve/reject →
  // شاشة بيضاء دايمة بدون أي رسالة خطأ. هالـ ref بيضمن نداء وحيد فقط.
  const stoppedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let html5QrCode = null;
    let startTimeoutId = null;

    const safeStop = async () => {
      if (stoppedRef.current || !scannerRef.current) return;
      stoppedRef.current = true;
      try {
        await scannerRef.current.stop();
      } catch {
        // كانت أصلاً مو شغالة (مثلاً start() لسا ما خلصت) - تجاهل
      }
      try {
        scannerRef.current.clear();
      } catch {
        // تجاهل
      }
    };

    import("html5-qrcode")
      .then(({ Html5Qrcode }) => {
        if (cancelled) return undefined;
        html5QrCode = new Html5Qrcode(containerId);
        scannerRef.current = html5QrCode;

        // 🩹 [Fix] لو start() علقت (كاميرا محجوزة من جلسة سابقة، أو مشكلة
        // بالجهاز) من غير ما ترجع resolve ولا reject، من غير هالـ timeout
        // كانت الشاشة تضل عالقة على "starting" (يعني بيضاء تقريباً) للأبد
        startTimeoutId = setTimeout(() => {
          if (!cancelled) {
            setStatus("error");
            setErrorText("الكاميرا ما استجابت - سكّر وحاول تفتح الماسح من جديد");
          }
        }, 8000);

        return html5QrCode.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => {
            if (cancelled) return;

            let isValid = false;
            try {
              const url = new URL(decodedText);
              isValid = url.pathname.includes("/chat/") && url.searchParams.get("src") === "qr";
            } catch {
              isValid = false;
            }

            if (!isValid) {
              setErrorText("هاد مش كود QR الخاص فينا - جرب تمسح الكود الموجود بالمحل مباشرة");
              return;
            }

            cancelled = true;
            clearTimeout(startTimeoutId);
            safeStop().finally(() => onSuccess());
          },
          () => {
            // فريم ما لقى فيه كود - عادي جداً وبيصير كل فريم، مش خطأ
            // حقيقي نعرضه للعميل
          }
        );
      })
      .then(() => {
        clearTimeout(startTimeoutId);
        if (!cancelled) setStatus("scanning");
      })
      .catch((err) => {
        clearTimeout(startTimeoutId);
        if (cancelled) return;
        setStatus("error");
        setErrorText(
          err?.name === "NotAllowedError"
            ? "لازم تسمح بصلاحية الكاميرا من إعدادات المتصفح عشان تقدر تمسح الكود"
            : "تعذّر تشغيل الكاميرا - جرب تاني"
        );
      });

    return () => {
      cancelled = true;
      clearTimeout(startTimeoutId);
      safeStop();
    };
  }, [slug, onSuccess]);

  return (
    <div
      dir="rtl"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.92)",
        zIndex: 200,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div style={{ color: "#fff", fontWeight: 700, fontSize: 16, marginBottom: 14, textAlign: "center" }}>
        وجّه الكاميرا على كود QR الموجود بالمحل
      </div>
      <div
        id={containerId}
        style={{
          width: "min(320px, 88vw)",
          aspectRatio: "1 / 1",
          borderRadius: 20,
          overflow: "hidden",
          border: `2px solid ${THEME.accent || "#25D366"}`,
        }}
      />
      {status === "starting" && (
        <div style={{ color: "#fff", opacity: 0.75, fontSize: 13, marginTop: 14 }}>جاري تشغيل الكاميرا...</div>
      )}
      {errorText && (
        <div style={{ color: "#FCA5A5", fontSize: 13, marginTop: 14, textAlign: "center", maxWidth: 320 }}>
          {errorText}
        </div>
      )}
      <button
        onClick={onClose}
        style={{
          marginTop: 22,
          border: "1.5px solid rgba(255,255,255,0.35)",
          background: "transparent",
          color: "#fff",
          borderRadius: 999,
          padding: "10px 26px",
          fontSize: 14,
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        إلغاء
      </button>
    </div>
  );
}


function IntroScreen({ name, establishmentName, logoUrl, onContinue, installBannerProps }) {
  const THEME = useContext(ThemeContext);
  const firstName = (name || "").trim().split(/\s+/)[0] || "";
  const darkGreen = THEME.headerBg || "#64748B";
  const benefits = [
    { icon: <StarIcon />, title: "اجمع نقاط مع كل زيارة", text: "كل ما تزورنا وتتفاعل معنا، بتزيد نقاطك تلقائياً" },
    { icon: <CameraIcon />, title: "شارك صور وجباتك", text: "صور وجبتك وشاركنا فيها - نقاط إضافية بكل صورة" },
    { icon: <TicketIcon />, title: "هدايا وخصومات حصرية", text: "مفاجآت وعروض خاصة بأعضاء المجتمع بس" },
  ];

  return (
    <div
      dir="rtl"
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        background: `radial-gradient(120% 80% at 50% 0%, ${THEME.accent ? THEME.accent + "0D" : "#64748B0D"} 0%, ${THEME.bgChat || "#F1F5F9"} 100%)`,
        fontFamily: "'IBM Plex Sans Arabic', sans-serif",
      }}
    >
      <InstallBanner {...installBannerProps} />
      <div
        className="wc-scroll"
        style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "20px 18px 12px" }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 380,
            background: "rgba(255, 255, 255, 0.92)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            borderRadius: 28,
            padding: "28px 22px 24px",
            boxShadow: "0 20px 40px -15px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(255, 255, 255, 0.8) inset",
            border: `1px solid ${THEME.border || "rgba(226, 232, 240, 0.8)"}`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            boxSizing: "border-box",
            animation: "fadeScaleIn 0.4s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: "50%",
              background: THEME.headerBgGrad || `linear-gradient(135deg, ${darkGreen} 0%, #064E3B 100%)`,
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 28,
              overflow: "hidden",
              marginBottom: 16,
              // border: "4px solid #FFFFFF",
              // boxShadow: `0 12px 28px ${darkGreen}40`,
            }}
          >
            {logoUrl ? (
              <FadeInImage src={resolveImageUrl(logoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              (establishmentName || "؟").trim().charAt(0)
            )}
          </div>
          <div style={{ fontSize: 21, fontWeight: 800, color: THEME.textPrimary || "#0F172A", textAlign: "center", letterSpacing: "-0.02em" }}>
            أهلاً بكم ي  {firstName || "صديقنا"}!
          </div>
          <div style={{ fontSize: 13, color: THEME.textSecondary || "#64748B", marginTop: 6, marginBottom: 22, textAlign: "center", maxWidth: 300, lineHeight: 1.6 }}>
            أنت الآن جزء أصيل من مجتمع {establishmentName || "المطعم"} يمكنك الإستفادة بــ
          </div>

          <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
            {benefits.map((b, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 13,
                  background: "rgba(255, 255, 255, 0.85)",
                  backdropFilter: "blur(12px)",
                  borderRadius: 16,
                  padding: "13px 14px",
                  border: `1px solid ${THEME.border || "rgba(226, 232, 240, 0.8)"}`,
                  boxShadow: "0 4px 12px rgba(0, 0, 0, 0.02)",
                }}
              >
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    background: `${darkGreen}14`,
                    color: darkGreen,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {b.icon}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: THEME.textPrimary || "#0F172A" }}>{b.title}</div>
                  <div style={{ fontSize: 11.5, color: THEME.textSecondary || "#64748B", marginTop: 2, lineHeight: 1.5 }}>{b.text}</div>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={onContinue}
            style={{
              width: "100%",
              border: "none",
              borderRadius: 16,
              padding: "14.5px 0",
              fontSize: 15,
              fontWeight: 700,
              color: "#ffffff",
              background: THEME.headerBg || "#64748B",
              cursor: "pointer",
              marginTop: 20,
              // boxShadow: `0 8px 20px ${darkGreen}45`,
              transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
              letterSpacing: "-0.01em",
            }}
            onMouseDown={(e) => (e.currentTarget.style.transform = "scale(0.98)")}
            onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
          >
            إنطلق الآن
          </button>
        </div>

        <div style={{ textAlign: "center", fontSize: 10, color: THEME.textSecondary || "#94A3B8", opacity: 0.6, padding: "10px 0 2px", width: "100%", maxWidth: 380 }}>
          تطوير Kyan © {CURRENT_YEAR}
        </div>
      </div>

      <style>{`
        ${SCROLLBAR_HIDE_CSS}
        @keyframes fadeScaleIn {
          from { opacity: 0; transform: scale(0.96) translateY(6px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}


export default function WebChat() {
  const { slug } = useParams();
  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const chatContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  // لحظة تحميل الصفحة - أقرب توقيت متوفر عنّا لحظة "قراءة QR" الفعلية
  // (العميل بيوصل هون مباشرة بعد المسح، قبل حتى ما يعبّي فورم التسجيل).
  // 🩹 مخزّنة كرقم (epoch ms من ساعة الجهاز نفسه) - وقت "join" منحسب منها
  // "قد إيش مرّ" (فرق زمني، مش توقيت مطلق) ومنبعت الفرق بس للباك إند.
  // مهم نبعت فرق وقت مش توقيت مطلق: لو ساعة جهاز العميل مش مضبوطة صح
  // (فرق توقيت، ساعة غلط...) وبعتنا توقيت مطلق، السيرفر ممكن يفهم إنه
  // الـQR انمسح من زمان أكتر مما هو حقيقي فعلاً، فتوصل رسالة طلب صورة
  // الوجبة بسرعة (أو حتى فوراً) بدل ما تستنى الـ15 دقيقة كاملة. الفرق
  // الزمني (الآن - وقت التحميل) دقيق دايماً لأنه محسوب بالكامل من نفس
  // ساعة الجهاز - شوف resolveQrScannedAt بـwhatsapp.service.js
  const pageLoadAtRef = useRef(Date.now());

  const [establishment, setEstablishment] = useState(null);
  const [connectionState, setConnectionState] = useState("connecting"); // connecting | connected | error | reconnecting
  // هل زيارة العميل الحالية خلصت (وصل لملخص نهاية الزيارة)؟ لو true،
  // بنقفل صندوق كتابة الرسائل (بس نص توضيحي بدل الحقل) - العميل لسا
  // يقدر يتصفح كل التبويبات التانية عادي (منيو/حسابي/هدايا...)، وردود
  // صاحب المنشأة اليدوية (sendAdminMessage) لسا توصله عادي كمان. بيرجع
  // ينفتح تلقائياً أول ما يمسح QR من جديد ويبلّش زيارة جديدة.
  const [chatLocked, setChatLocked] = useState(false);
  // 🆕 [فتح المحادثة يدوياً] صاحب المنشأة فاتح صندوق الكتابة يدوياً حالياً
  // (زر بصفحة "المحادثات" بالداشبورد) رغم إنه chatLocked=true (الزيارة
  // خلصت) - عشان يسمح للعميل يرد على سؤال يدوي بعته. شوف "joined" و
  // "admin_chat_override" تحت
  const [adminChatOpen, setAdminChatOpen] = useState(false);
  // 🆕 [فتح المحادثة يدوياً] "القفل الفعلي" لصندوق الكتابة - نفس chatLocked
  // بس بيتجاوزه لو صاحب المنشأة فتح المحادثة يدوياً (adminChatOpen). منخلي
  // chatLocked نفسها زي ما هي بباقي الاستخدامات (بانر "خلصت زيارتك"، أيقونة
  // امسح QR...) - هاد المتغير بس للتحكم بصندوق الكتابة/زر الإرسال.
  const inputLocked = chatLocked && !adminChatOpen;
  const [errorMessage, setErrorMessage] = useState("");
  const [messages, setMessages] = useState([]);
  // true لما نكون عم نعرض نسخة محفوظة محلياً من المحادثة (شوف
  // HISTORY_CACHE_PREFIX تحت) لأنه ما قدرنا نتصل بالسيرفر إطلاقاً - عشان
  // نفرقها عن محادثة حقيقية متصلة، ونعطّل صندوق الكتابة (لا معنى لإرسال
  // رسالة والسيرفر أصلاً مش قادرين نوصله ولا حتى نعرف احنا مين بعد -
  // بعكس outbox العادي يلي بيصير بعد ما نتعرف عالعميل وبس النت ينقطع
  // بمنتصف محادثة شغالة أصلاً)
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  // true لو localStorage مش متوفر فعلياً (أشهر سبب: وضع تصفح خاص Private/
  // Incognito بمتصفح بيمنعه أو بيمسحه أول ما تسكر التاب) - بهاي الحالة كل
  // ضمانات "عدم فقدان البيانات" (outbox، كاش المحادثة...) مش فعّالة، فمهم
  // نعلم العميل صراحة بدل ما يظن إنه محمي وهو مش محمي فعلياً
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [botTyping, setBotTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const chatIdRef = useRef(null);
  const [chatId, setChatId] = useState(null);
  const [activeTab, setActiveTab] = useState("chat"); // "home" | "chat" | "menu" | "account" | "about"
  // بيزيد بكل مرة يدوس فيها المستخدم على تبويب "المنيو" تحديداً - نستخدمه
  // كـtrigger لإعادة تشغيل حركة "الستارة" (شوف MenuCurtainReveal) كل مرة
  // يفتح فيها المنيو من جديد، مش بس أول مرة
  const [menuOpenCount, setMenuOpenCount] = useState(0);

  const storageKey = `${CHAT_ID_STORAGE_PREFIX}${slug}`;

  // هل الرابط الحالي جاي فعلياً من مسح QR (?src=qr - شوف getQrCode
  // بـwebChat.controller.js)؟ منقرأها مرة وحدة بس (lazy init) من رابط
  // الصفحة الأول ما تفتح. هاي العلامة هي أساس التفريق بين "زيارة فعلية
  // بالمطعم" و"فتح التطبيق المثبّت / رابط قديم / رابط متشارك" - شوف
  // isValidQrVisit بـwhatsapp.service.js بالباك إند لتفاصيل أكتر.
  //
  // بنحفظها كمان بـsessionStorage (خاصة بهاد التاب بس): لأنه تحت فيه
  // useEffect بيمسح ?src=qr من شريط العنوان فوراً بعد أول قراءة (عشان
  // مشاركة/حفظ الرابط بالمفضلة ما يفضل يعتبر "زيارة QR" بالمرات الجاية).
  // لو اعتمدنا على الـquery string وبس، أي ريفرش قبل ما ينحفظ chatId
  // (يعني قبل ما العميل يخلّص شاشة welcome) كان رح يخسر إشارة viaQr
  // ويطلعله "لازم تمسح QR" بدل شاشة الشات الفعلية - رغم إنه نفس الجلسة
  // نفسها جاية أصلاً من مسح QR حقيقي. sessionStorage بتضل موجودة عبر
  // الريفرش بس بتنمسح لو سكّر التاب/فتح من جديد - فالحماية الأصلية (منع
  // رابط متشارك من احتساب زيارة) ضلّت شغالة زي ما هي.
  const viaQrSessionKey = `webchat_via_qr_${slug}`;
  // وقت آخر مسح QR فعلي (مش مسح وهمي/رابط قديم) - بنستخدمه لاحقاً لتحديد
  // إظهار زر "امسح QR الآن" بعد ١٢ ساعة (شوف showQrRescanIcon تحت)
  const lastQrScanKey = `kyan_last_qr_scan:${slug}`;
  // 🩹 [إصلاح] الاسم/الرقم يلي بيتبعتوا للباك إند وقت التسجيل التلقائي
  // (هاندشيك الاسم/الرقم) بينخزنوا هناك كرسائل حقيقية بسجل المحادثة -
  // فلما يوصل حدث "joined" (أول اتصال أو أي إعادة اتصال/ريفرش بعد هيك)
  // وبيرجع data.history من السيرفر، هاي الرسائل بترجع تظهر كفقاعات حتى
  // لو إحنا بطّلنا نعرضها محلياً وقت إرسالها (شوف أسفل). فبنحفظ الاسم
  // والرقم المسجّلين هون محلياً، وبنستخدمهم تحت لفلترتهم من history قبل
  // ما نعرضها - لأنه مفيش أي داعي يشوف الزبون اسمه/رقمه معروضين كأنه هو
  // كتبهم كرسالة (هاي البيانات لأجل الداشبورد وقاعدة البيانات بس).
  const regInfoKey = `kyan_reg_info:${slug}`;
  // نافذة زمنية معقولة (ساعة) نعتبر خلالها "آخر مسح QR" لسا حديث بما
  // فيه الكفاية - عشان لو مسح QR بالمتصفح، وقبل ما يخلّص التسجيل ثبّت
  // الاختصار وفتحه، الاختصار (سياق منفصل عن التاب الأصلي، بس بيتشارك
  // نفس localStorage تبع نفس الأصل) يقدر "يفهم" إنه أصلاً مسح QR قبل
  // شوي، ويوريه خطوات التسجيل بدل ما يطلب منه يمسح من جديد
  const QR_SCAN_RECENCY_MS = 60 * 60 * 1000; // ساعة وحدة
  const [viaQr] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("src") === "qr";
    if (fromUrl) {
      try {
        sessionStorage.setItem(viaQrSessionKey, "1");
        localStorage.setItem(lastQrScanKey, String(Date.now()));
      } catch {
        // تجاهل - لو sessionStorage مش متاح، بنكمل بس بدون استمرارية عبر الريفرش
      }
      return true;
    }
    try {
      if (sessionStorage.getItem(viaQrSessionKey) === "1") return true;
      const lastScan = Number(localStorage.getItem(lastQrScanKey)) || 0;
      return Date.now() - lastScan < QR_SCAN_RECENCY_MS;
    } catch {
      return false;
    }
  });

  // موقع جغرافي (اختياري) - منطلبه بأبكر وقت ممكن (فور ما نعرف إنه هاد
  // الاتصال جاي من مسح QR) عشان يكون جاهز لحظة ما نبعت "join"/رسائل
  // التسجيل. best-effort بحت: لو العميل رفض الصلاحية أو المتصفح ما بيدعمها
  // أو صار timeout، بنكمل عادي بدون موقع (شوف isValidQrVisit بالباك إند -
  // بيرجع للسلوك القديم لو ما فيه فروع محدّدة إحداثيات أصلاً، وإلا الزيارة
  // بس ما بتنحسب لحد ما يوصل موقع صحيح قريب من الفرع)
  const geoRef = useRef(null);
  useEffect(() => {
    if (!viaQr || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        geoRef.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      },
      () => {
        // رفض الصلاحية / timeout / خطأ - بنكمل بدون موقع، مافي داعي نعطّل
        // المستخدم أو نظهرله أي خطأ لهيك
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  }, [viaQr]);

  // كود إحالة اختياري (?ref=CODE بالرابط - شوف buildWebChatLink
  // بـreferral.controller.js بالباك إند، خاص بروابط/QR الإحالة زي "QR
  // مشاهير"). نفس منطق viaQr فوق بالضبط: منقرأها من الرابط أول مرة
  // ومنحفظها بـsessionStorage عشان تنجو من الريفرش بعد ما ينمسح ?ref من
  // شريط العنوان (شوف الـuseEffect تحت يلي بيمسح src/ref مع بعض).
  const referralSessionKey = `webchat_ref_${slug}`;
  const [referralCode] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("ref");
    if (fromUrl) {
      try {
        sessionStorage.setItem(referralSessionKey, fromUrl);
      } catch {
        // تجاهل
      }
      return fromUrl;
    }
    try {
      return sessionStorage.getItem(referralSessionKey) || null;
    } catch {
      return null;
    }
  });

  // "welcome" = شاشة الترحيب (فورم الاسم/الرقم)، "registering" = شاشة تحميل
  // بسيطة أثناء ما التسجيل بيصير بالخلفية (بدون ما نوري المحادثة الفعلية)،
  // "intro" = شاشة ترحيبية بعد التسجيل (فكرة المجتمع وفوائده، بدون تفاصيل
  // أرقام)، "chat" = المحادثة الفعلية.
  //
  // 🩹 [إصلاح] "verifying" = شاشة تحميل بسيطة (زي "registering") بتظهر
  // لو عنده chatId محفوظ من زيارة سابقة، لحد ما يتأكد فعلياً من السيرفر
  // إنه حسابه لسا موجود قبل ما يفتح واجهة المحادثة الكاملة. قبل هالإصلاح
  // كنا منروح مباشرة لشاشة "chat" بمجرد وجود chatId محلي بدون أي تأكد
  // مسبق - فلو صاحب المنشأة حذف العميل من الداشبورد ورجع العميل يفتح
  // اختصاره المحفوظ، كان يشوف واجهة المحادثة الكاملة تظهر لثوانٍ (بواسطة
  // البيانات القديمة المحفوظة محلياً) قبل ما يرجع فجأة لشاشة التسجيل بعد
  // ما يوصل رد السيرفر ويكتشف إنه الحساب محذوف - فلاش مربك وغير مرغوب.
  // هلق منستنى تأكيد السيرفر الصريح (customerExists) قبل ما نعرض أي شي
  // من واجهة المحادثة نفسها.
  //
  // ⚠️ ملاحظة مهمة: قبل هيك كان في شاشة رابعة ("needQr") بتظهر لو ما
  // عنده chatId ولا وصل من رابط فيه علامة مسح QR فعلي - بس الاعتماد على
  // "تذكّر" إنه مسح QR (عبر sessionStorage/localStorage) طلع هش وغير
  // موثوق عبر سياقات مختلفة (متصفح عادي مقابل تطبيق مثبّت "مستقل" على
  // نفس الجهاز، خصوصاً على آيفون). فبسّطنا الموضوع: هلق دايماً منعرض
  // فورم التسجيل مباشرة (بدون ما نحاول نخمّن هل مسح QR فعلاً ولا لأ)،
  // والتحقق الحقيقي (هل مسح QR صحيح فعلاً + قريب من موقع الفرع لو
  // محدّد) صاير بالباك إند (isValidQrVisit بـwhatsapp.service.js) -
  // لو مش صحيح، البوت برد جوا نفس المحادثة "لازم تمسح QR..." بدل ما
  // نمنعه من الوصول لفورم التسجيل من الأساس.
  const [screen, setScreen] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const cidFromUrl = params.get("cid");
      const handoffFromUrl = params.get("handoff");
      if (cidFromUrl && !localStorage.getItem(storageKey)) {
        localStorage.setItem(storageKey, cidFromUrl);
      }
      if (handoffFromUrl && !localStorage.getItem(storageKey)) {
        return "verifying";
      }
    } catch {
      // تجاهل - localStorage مش متاح (وضع خاص)
    }
    if (localStorage.getItem(storageKey)) return "verifying";
    return "welcome";
  });

  useEffect(() => {
    let handoffToken = null;
    try {
      const url = new URL(window.location.href);
      handoffToken = url.searchParams.get("handoff");
      const hadCid = url.searchParams.has("cid");
      if (handoffToken || hadCid) {
        url.searchParams.delete("handoff");
        url.searchParams.delete("cid");
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      // ignore
    }
    if (!handoffToken) return;
    if (localStorage.getItem(storageKey)) return;

    let cancelled = false;
    exchangeWebChatHandoff({ slug, token: handoffToken })
      .then((res) => {
        if (cancelled || !res?.chatId) return;
        try {
          localStorage.setItem(storageKey, res.chatId);
        } catch {
          // ignore
        }
        chatIdRef.current = res.chatId;
        setChatId(res.chatId);
        setScreen("verifying");
      })
      .catch(() => {
        if (!cancelled) setScreen("welcome");
      });
    return () => {
      cancelled = true;
    };
  }, [slug, storageKey]);
  const [deliveryEnabled, setDeliveryEnabled] = useState(true);
  const [deliveryWhatsAppNumber, setDeliveryWhatsAppNumber] = useState("");
  useEffect(() => {
    if (!deliveryEnabled && activeTab === "about") setActiveTab("home");
  }, [deliveryEnabled, activeTab]);

  useAutoRefresh(async () => {
    if (!slug) return;
    const data = await fetchWebChatInfo(slug, chatIdRef.current || chatId);
    if (data) {
      setDeliveryEnabled(data?.deliveryEnabled !== false);
      setDeliveryWhatsAppNumber(data?.deliveryWhatsAppNumber || "");
      setPromoText(data?.promoText || "");
      setPromotions(data?.promotions || []);
      setEarlyInfo(data);
    }
    if (socketRef.current && !socketRef.current.connected) {
      socketRef.current.connect();
    }
  }, 30000);
  const [promoText, setPromoText] = useState("");
  const [promotions, setPromotions] = useState([]);
  // true لما تبويبات "الرئيسية"/"الديلفري" تكون عم تعرض نسخة محفوظة
  // محلياً (فشل جلب البيانات الطازة، غالباً بسبب انقطاع نت) بدل بيانات
  // حقيقية من السيرفر - عشان نعلم العميل بدل ما نعرضها وكأنها محدّثة
  const [usingCachedInfo, setUsingCachedInfo] = useState(false);
  const [welcomeName, setWelcomeName] = useState("");

  // بيانات الاسم/الرقم يلي جايين من شاشة الترحيب - بعد أول اتصال منبعتهم
  // تلقائياً كأنه العميل كتبهم بنفسه بالمحادثة (نفس منطق التسجيل الموجود
  // أصلاً - بدون ما يحتاج يكتب شي يدوي، وبدون ما نوريه شاشة المحادثة لحد
  // ما يخلص التسجيل فعلياً)
  const pendingRegistrationRef = useRef(null);
  // idle -> بعتنا الاسم ومستنيين رسالة طلب الرقم -> بعتنا الرقم -> done
  const registrationStepRef = useRef("idle");
  const [registrationError, setRegistrationError] = useState("");
  // هل بعتنا "رسالة تفعيل الزيارة" (زي مسح QR) لهاد الجلسة قبل هيك؟ -
  // بنستخدمها لعميل راجع (chatId موجود مسبقاً) عشان نحسب زيارة جديدة بس
  // مرة وحدة لكل اتصال، مش في كل مرة السوكيت يعيد الاتصال تلقائياً
  const visitTriggerSentRef = useRef(false);
  // 🩹 [إصلاح] حماية إضافية ضد ظهور فقاعة الاسم/الرقم مكررة: لو صار
  // انقطاع نت/إعادة اتصال بمنتصف هاندشيك التسجيل بالظبط باللحظة يلي
  // وصل فيها رد البوت "أهلاً بكـ...ابعت اسمك" أو "ابعت رقمك"، ممكن نفس
  // الرد يوصل تاني (من السيرفر، أو من إعادة معالجة الحدث)، فمنضل نطبع
  // نفس الفقاعة كل مرة. هالـref بيضمن كل فقاعة (اسم/رقم) تتعرض وتتبعت
  // مرة وحدة بالظبط طول عمر محاولة التسجيل هاي، بغض النظر عن كم مرة
  // وصل رد البوت المطابق فعلياً.
  const nameBubbleSentRef = useRef(false);
  const phoneBubbleSentRef = useRef(false);
  // 🩹 [إصلاح] معرّفات ثابتة (clientMsgId) لكل رسالة من رسائل هاندشيك
  // التسجيل الثلاث (تفعيل صامت بالاسم، الاسم الحقيقي، الرقم الحقيقي) -
  // نفس آلية idempotency الموجودة أصلاً بالباك إند لرسائل outbox
  // العادية (شوف client_message بـwebChat.service.js) بس هون كانت
  // ناقصة تحديداً لرسائل الهاندشيك، فلو انبعتت أكتر من مرة (انقطاع نت/
  // إعادة اتصال بمنتصف التسجيل) كان الباك إند يعالجها وكأنها رسالتين
  // منفصلتين - فتطلع فقاعة الاسم (أو الرقم) مكررة بالمحادثة.
  const handshakeMsgIdsRef = useRef({ activation: null, name: null, phone: null });

  // ماسح QR داخل الشات (شوف InChatQrScanner فوق) - showQrScanner
  // بيتحكم بظهور الكاميرا، وqrIconTick بس عداد بسيط بنزيده كل دقيقة (ومباشرة
  // بعد مسح ناجح) عشان useMemo تبع showQrRescanIcon تحته يعيد يتحقق من
  // الوقت المنقضي بدون ما نحتاج ريفرش كامل للصفحة
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [qrIconTick, setQrIconTick] = useState(0);
  // 🩹 [إصلاح جذري] القرار الجاهز الجاي من السيرفر مباشرة (data.showQrRescanIcon
  // بحدث "joined" - شوف webChat.service.js) - مصدر الحقيقة الأساسي، بيتحدّث
  // في كل مرة نتصل/نعيد الاتصال (شوف visibilitychange تحت). منسيب حساب
  // localStorage المحلي (showQrRescanIcon الأصلي تحت) كطبقة احتياطية إضافية
  // بس (مثلاً لو التاب ضل مفتوح فترة طويلة بدون reconnect جديد وعدّت الـ١٢
  // ساعة بنفس الجلسة) - القيمة النهائية المعروضة هي "أو" بين الاثنين.
  const [serverShowQrRescanIcon, setServerShowQrRescanIcon] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setQrIconTick((t) => t + 1), 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // تثبيت PWA - installPromptEvent موجود بس على كروم/أندرويد (بعد ما
  // المتصفح يتأكد إنه الموقع مؤهّل: manifest + service worker + HTTPS).
  // isIOS لأنه آيفون سفاري ما بيدعم هاد الحدث إطلاقاً - بنعرضله تعليمات
  // يدوية بدل زر مباشر
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [isAppInstalled, setIsAppInstalled] = useState(false);
  // آيباد بـiPadOS 13+ بيبعت افتراضياً User-Agent متل ماك (Macintosh) مش
  // "iPad" صراحة - فالفحص العادي (iphone|ipad|ipod) لوحده كان رح يفوّته
  // ويعتبره جهاز مكتبي عادي، فما رح تبين إله تعليمات التثبيت إطلاقاً. هون
  // منضيف فحص إضافي: ماك + شاشة لمس (macOS الحقيقي ما عنده touch) = آيباد فعلياً
  const isIOS = useMemo(() => {
    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua)) return true;
    const isMacUA = /macintosh|mac os x/i.test(ua);
    const hasTouch = navigator.maxTouchPoints > 1;
    return isMacUA && hasTouch;
  }, []);
  // أندرويد - بنستخدمها كبديل احتياطي لما حدث "beforeinstallprompt" ما
  // ينطلق (متصفح غير كروم، أو متصفح داخلي بتطبيق) عشان لسا نقدر نعرض
  // تعليمات تثبيت يدوية بدل ما زر التثبيت يضل بلا أي فائدة على أندرويد
  const isAndroid = useMemo(() => /android/i.test(navigator.userAgent), []);
  const brandCacheKey = `webchat_brand:${slug}`;
  // أول مرة تفتح الصفحة (بعد أول تحميل ناجح)، منخزّن هوية المنشأة (شعار،
  // اسم، لون) محلياً - عشان لما العميل يرجع يفتح نفس الرابط مرة تانية
  // (نفس المتصفح)، أول فريم يبين بيكون فيه الشعار واللون الصحيحين مباشرة
  // بدل ما يبين اللون/الشكل الافتراضي العام لحد ما الطلب من السيرفر يوصل.
  // أول زيارة إطلاقاً لهاد المتصفح (ما في كاش بعد) هي الحالة الوحيدة يلي
  // لسا رح تشوف التحميل الافتراضي لحظة قبل ما البيانات الحقيقية توصل -
  // هاد أمر طبيعي (محتاجين نجيب البيانات من السيرفر أول مرة قبل ما نعرفها).
  const [earlyInfo, setEarlyInfo] = useState(() => {
    try {
      const cached = localStorage.getItem(brandCacheKey);
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });

  // الهوية البصرية الديناميكية - مبنية على menuPrimaryColor تبع هاي
  // المنشأة تحديداً (establishment من socket.io لو وصل، وإلا earlyInfo
  // من endpoint المعلومات الخفيف كبديل مؤقت لحد ما يوصل). كل مكوّن فرعي
  // بياخذها عن طريق useContext(ThemeContext) - مش import مباشر
  const THEME = useMemo(
    () => buildTheme(establishment?.menuPrimaryColor || earlyInfo?.menuPrimaryColor),
    [establishment?.menuPrimaryColor, earlyInfo?.menuPrimaryColor]
  );

  useEffect(() => {
    let savedChatId = null;
    try {
      savedChatId = localStorage.getItem(storageKey);
    } catch {
      // تجاهل - لو localStorage مش متاح، بنكمل بدون chatId (بيترتب عليه
      // إنه promoText المستهدف لعملاء معيّنين ما رح يظهر، بس ما بيوقف الصفحة)
    }
    fetchWebChatInfo(slug, savedChatId)
      .then((data) => {
        setDeliveryEnabled(data?.deliveryEnabled !== false);
        setDeliveryWhatsAppNumber(data?.deliveryWhatsAppNumber || "");
        setPromoText(data?.promoText || "");
        setPromotions(data?.promotions || []);
        setEarlyInfo(data);
        setUsingCachedInfo(false);
        try {
          localStorage.setItem(
            brandCacheKey,
            JSON.stringify({
              logoUrl: data?.logoUrl,
              name: data?.name,
              menuPrimaryColor: data?.menuPrimaryColor,
              deliveryEnabled: data?.deliveryEnabled !== false,
              deliveryWhatsAppNumber: data?.deliveryWhatsAppNumber,
              promoText: data?.promoText,
              promotions: data?.promotions,
            })
          );
        } catch {
          // تجاهل - الكاش تحسين إضافي بس، مش أساسي لعمل الصفحة
        }
      })
      .catch(() => {
        // فشل الطلب (غالباً انقطاع نت) - منرجع لآخر نسخة محفوظة محلياً
        // بدل ما تضل تبويبات "الرئيسية"/"الديلفري" فاضية تماماً
        let brand = null;
        try {
          const cached = localStorage.getItem(brandCacheKey);
          if (cached) {
            brand = JSON.parse(cached);
            setDeliveryEnabled(brand.deliveryEnabled !== false);
            setDeliveryWhatsAppNumber(brand.deliveryWhatsAppNumber || "");
            setPromoText(brand.promoText || "");
            setPromotions(brand.promotions || []);
            setUsingCachedInfo(true);
          }
        } catch {
          // تجاهل
        }
        // 🩹 مهم نحط earlyInfo (ولو {} فاضي لو ما في ولا كاش) حتى لو فشل
        // الطلب - وإلا شاشة التحميل الأولية (InitialLoadingScreen) بتضل
        // عالقة للأبد بانتظار بيانات ما رح توصل أبداً (شوف الشرط تحت قبل
        // "if (screen === 'welcome')")
        setEarlyInfo(brand || {});
      });
  }, [slug]);

  // منمسح ?src=qr من شريط العنوان - عشان لو العميل ثبّت الصفحة بالمفضلة أو
  // عمل مشاركة للرابط من هون بعدين، ما ينحفظش فيها العلامة (فتبقى خاصة
  // فعلياً بلحظة مسح الـQR الأصلية بس). قيمة viaQr نفسها محفوظة بالـstate
  // فوق، فهاد التنظيف ما بيأثر على قرارات هاي الجلسة الحالية إطلاقاً.
  //
  // 🩹 [إصلاح] لازم نستنى لحد ما يعدّي العميل شاشة "welcome" (يعني بلّش
  // فعلياً يسجّل/يتصل - screen !== "welcome") قبل ما نمسح العلامة من شريط
  // العنوان. قبل هاد الإصلاح كنا نمسحها فوراً لحظة فتح الصفحة (قبل حتى ما
  // يشوف العميل شاشة welcome) - وهاي بالضبط كانت سبب مشكلة حقيقية: سفاري
  // بالآيفون، وقت "إضافة إلى الشاشة الرئيسية"، أحياناً بياخذ الرابط
  // الظاهر بشريط العنوان بتلك اللحظة (مش start_url تبع الـmanifest يلي
  // فيه qr=1 المُضمّن - شوف الـuseEffect تبع link[rel=manifest] تحت،
  // والتعليق المطوّل هناك عن نفس المشكلة). فلو العميل مسح QR، وقبل ما
  // يدخل بياناته ثبّت الاختصار من سفاري، شريط العنوان كان أصلاً نظّف من
  // ?src=qr (لأنه هاد الـuseEffect بيشتغل فوراً بمجرد ما تفتح الصفحة، مش
  // مرتبط بأي خطوة تسجيل) - فالاختصار كان بينحفظ برابط بلا أي إشارة QR
  // إطلاقاً، ولما يفتحه بعدين وقت التسجيل، ما كان في أي طريقة يعرف إنه
  // فعلاً جاي من مسح حقيقي (isValidQrVisit بالباك إند بيرفض ويطلب مسح QR
  // من جديد رغم إنه مسحه فعلاً قبل ثواني). بتأخير المسح لحد ما تبلش خطوة
  // التسجيل الفعلية، شريط العنوان بيضل يحمل الإشارة الصحيحة طول الوقت
  // يلي العميل ممكن يقرر فيه يثبّت الاختصار وهو لسا بشاشة welcome.
  // 🩹 [إصلاح 2] التعليق فوق بيوثّق إنه سفاري بالآيفون "أحياناً بياخذ
  // الرابط الظاهر بشريط العنوان" وقت "إضافة للشاشة الرئيسية" - بس هاد
  // الـeffect (بالنسخة القديمة) كان **يمسح** cid من شريط العنوان فور ما
  // التسجيل يبلّش، ومستحيل يرجع يحطه لأنه chatId أصلاً لسا مش معروف
  // بهاي اللحظة (بيتعرف بس بعد ما التسجيل يخلص فعلياً، وبهيك الوقت هاد
  // الـeffect أصلاً خلص شغله وما بيعاود يشتغل تاني لأنه chatId ما كان
  // بالـdependency array). يعني: حتى بعد إصلاح رابط الـmanifest المخفي
  // (شوف الـeffect تبعه تحت)، شريط العنوان الظاهر كان يضل خالي من cid
  // للأبد بعد التسجيل - فلو آيفون اعتمد عليه (السيناريو الموثّق فوق)،
  // المشكلة تضل موجودة بالظبط زي ما كانت. الحل: نحط cid بشريط العنوان
  // فور ما يصير معروف (بعد التسجيل) بدل ما نمسحه بس - هيك أي تثبيت
  // اختصار بعد هيك بياخذ الرابط الصحيح بغض النظر شو بالضبط سفاري بياخذ
  // (شريط العنوان أو start_url الـmanifest، الاثنين هلق متطابقين).
  //
  // ⚠️ ملاحظة أمان مهمة: cid هون بيصير ظاهر ومنسوخ بسهولة من شريط العنوان
  // (لقطة شاشة، مشاركة الرابط لصديق...) - أي حد يفتحه بياخذ وصول لنفس
  // حساب العميل (نفس المخاطرة المقبولة أصلاً برابط الـmanifest المخفي، بس
  // هون أوضح للعميل نفسه). لو هاد غير مقبول من ناحية خصوصية، الحل البديل
  // الوحيد هو الاعتماد الكامل على رابط الـmanifest فقط وقبول إنه بعض نسخ
  // آيفون ممكن تفشل بالتعرف على العميل بعد التثبيت المباشر.
  useEffect(() => {
    if (screen === "welcome") return; // لسا ما بلّش تسجيل - لا تلمس شريط العنوان لسا

    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("src");
      url.searchParams.delete("ref");
      if (chatId) {
        url.searchParams.set("cid", chatId);
      } else {
        url.searchParams.delete("cid");
      }
      if (url.toString() !== window.location.href) {
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      // تجاهل - ما بيأثر على شي جوهري
    }
  }, [viaQr, referralCode, screen, chatId]);

  const pushMessage = useCallback((msg) => {
    setMessages((prev) => [...prev, { id: `${Date.now()}-${Math.random()}`, ...msg }]);
  }, []);

  // ============ Outbox محلي لرسائل النص ============
  // نفس فكرة offlineUploadQueue.js بس لرسائل النص بدل صور الوجبات: أي
  // رسالة عم نبعتها منخزّنها فوراً بـlocalStorage (مفتاح خاص بكل chatId)
  // *قبل* حتى ما نحاول نبعتها، ومنشيلها من هناك بس لما نتأكد فعلياً إنها
  // وصلت السيرفر وانحفظت (ack حقيقي من الباك إند، مش مجرد "استلمها
  // Socket.io"). هيك لو انقطع النت أو اتسكرت التاب قبل ما توصل، الرسالة
  // تضل محفوظة فعلياً وبتنبعت تلقائياً أول ما نرجع نتصل - بدل ما تعتمد
  // بس على تخزين Socket.io المؤقت بالذاكرة (RAM) اللي بيضيع لو سكّرت
  // التاب أو عملت ريفرش وانت أوفلاين.
  const OUTBOX_PREFIX = "webchat_outbox:";

  const loadOutbox = useCallback((chatId) => {
    if (!chatId) return [];
    try {
      const raw = localStorage.getItem(OUTBOX_PREFIX + chatId);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }, []);

  const saveOutboxList = useCallback((chatId, list) => {
    if (!chatId) return;
    try {
      if (list.length) localStorage.setItem(OUTBOX_PREFIX + chatId, JSON.stringify(list));
      else localStorage.removeItem(OUTBOX_PREFIX + chatId);
    } catch {
      // تجاهل - أسوأ حالة منفقد ضمان الإرسال التلقائي بس، الرسالة لسا
      // ظاهرة بالواجهة (بحالة pending) والعميل يقدر يعيد فتح الصفحة لاحقاً
    }
  }, []);

  // بتبعت رسالة وحدة من الـoutbox عبر الـsocket وبتستنى تأكيد (ack) حقيقي
  // من الباك إند إنه انحفظت (شوف client_message بـwebChat.service.js) -
  // بمهلة قصوى 6 ثواني، وإلا نعتبرها فشلت ونسيبها بالـoutbox لمحاولة
  // لاحقة بدل ما نعلّق بانتظارها للأبد
  const sendQueuedMessage = useCallback((entry) => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        resolve(false);
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }, 6000);
      socket.emit("client_message", { text: entry.text, clientMsgId: entry.clientMsgId, geo: geoRef.current }, (ack) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(Boolean(ack && ack.ok));
      });
    });
  }, []);

  // بتحاول تفضّي كل الرسائل المتراكمة بالـoutbox بالترتيب (وحدة وحدة) -
  // بتتنادى أول ما نتصل/نرجع نتصل بنجاح (شوف "joined" تحت)، عشان أي
  // رسالة كانت عالقة وقت انقطاع النت تنبعت تلقائياً بدون ما العميل
  // يحتاج يعمل أي شي أو حتى ينتبه إنه صار انقطاع أصلاً
  const flushOutbox = useCallback(
    async (chatId) => {
      const id = chatId || chatIdRef.current;
      if (!id) return;
      const list = loadOutbox(id);
      if (!list.length) return; // ما كان في شي عالق أصلاً - ما في داعي نكمل
      let recovered = 0;
      for (const entry of list) {
        const ok = await sendQueuedMessage(entry);
        if (!ok) break; // منحافظ على الترتيب - منوقف هون ومنكمل بمحاولة الفلاش الجاية
        recovered += 1;
        const remaining = loadOutbox(id).filter((e) => e.clientMsgId !== entry.clientMsgId);
        saveOutboxList(id, remaining);
        setMessages((prev) => prev.map((m) => (m.clientMsgId === entry.clientMsgId ? { ...m, pending: false } : m)));
      }

      // لو فعلاً نجحنا نبعت رسالة كانت عالقة بالطابور، هاد دليل إنه صار
      // انقطاع نت حقيقي وهلق رجع - منعلم العميل بإشعار نظام حقيقي (مش بس
      // شريط داخل الصفحة، شوف OfflineBanner) حتى لو التاب بالخلفية، بنفس
      // منطق تعافي طابور صور الوجبات بـsw.js
      if (recovered > 0 && "serviceWorker" in navigator && Notification?.permission === "granted") {
        try {
          const registration = await navigator.serviceWorker.ready;
          await registration.showNotification("عاد الاتصال بالإنترنت ✅", {
            body: recovered === 1 ? "تم إرسال رسالتك يلي كانت محفوظة تلقائياً" : `تم إرسال ${recovered} رسائل كانت محفوظة تلقائياً`,
            icon: "/pwa-icon-192.png",
            badge: "/pwa-icon-192.png",
            dir: "rtl",
            lang: "ar",
            data: { url: "/" },
          });
        } catch {
          // تجاهل - أسوأ حالة العميل ما بيشوف إشعار الرجوع، بس الرسالة
          // نفسها أصلاً انبعتت بنجاح فوق (الجزء الجوهري ضمن)
        }
      }
    },
    [loadOutbox, saveOutboxList, sendQueuedMessage]
  );

  const HISTORY_CACHE_PREFIX = "webchat_history_cache:";

  // بتخزّن آخر نسخة معروفة من المحادثة (آخر ٦٠ رسالة) محلياً بكل مرة
  // تتحدّث - عشان لو العميل رجع فتح التطبيق والنت مقطوع بالكامل (مش مجرد
  // انقطاع بمنتصف محادثة شغالة أصلاً، هاد الـoutbox يغطيه لحاله)، يقدر
  // يشوف على الأقل آخر شي كان موجود بدل شاشة خطأ فاضية
  useEffect(() => {
    if (!chatId || !messages.length) return;
    try {
      localStorage.setItem(HISTORY_CACHE_PREFIX + chatId, JSON.stringify(messages.slice(-60)));
    } catch {
      // تجاهل - أسوأ حالة ما تنحفظ نسخة احتياطية، المحادثة الحقيقية
      // بالسيرفر مش متأثرة إطلاقاً
    }
  }, [chatId, messages]);

  // لو ما قدرنا نتصل بالسيرفر إطلاقاً خلال مهلة معقولة (مش مجرد بطء لحظي)
  // ومعنا نسخة محفوظة محلياً من محادثة سابقة، منعرضها بدل ما يضل العميل
  // واقف قدام شاشة تحميل/خطأ فاضية - بوضع "قراءة فقط" واضح (بانر + تعطيل
  // صندوق الكتابة)، لحد ما النت يرجع ويتصل عادي (بلحظتها منستبدلها بالنسخة
  // الحقيقية من السيرفر تلقائياً، شوف "joined" تحت)
  useEffect(() => {
    // 🩹 [إصلاح] ضفنا "verifying" هون كمان - لازم هالفولباك يشتغل وهو
    // بهاي الشاشة كمان (مش بس "chat"/"registering")، وإلا لو صار انقطاع
    // نت حقيقي وقت التحقق من الحساب، العميل يضل عالق بشاشة "عم نتأكد من
    // حسابك..." للأبد بدل ما يشوف نسخته المحفوظة محلياً
    if (screen !== "chat" && screen !== "registering" && screen !== "verifying") return;
    if (connectionState === "connected") return; // متصل فعلياً - ولا داعي لأي نسخة محلية
    const savedChatId = localStorage.getItem(storageKey);
    if (!savedChatId) return; // زائر جديد كلياً - ما في نسخة محفوظة أصلاً لنعرضها

    // ⚠️ ما منعتبرها "أوفلاين" لمجرد إنه لسا "عم يحاول يتصل" (connecting) -
    // هاي حالة طبيعية أول ما تفتح الصفحة وممكن تاخذ كذا ثانية حتى مع نت
    // ممتاز (سيرفر بطيء يرد أول مرة مثلاً)، مش دليل انقطاع نت حقيقي. لازم
    // دليل فعلي: إما المتصفح نفسه بيأكد إنه ما في نت (navigator.onLine)،
    // أو صار خطأ اتصال صريح (join_error/error) - وقتها بس منعتمد النسخة
    // المحلية، بعد مهلة قصيرة لتجنب الفلاش على انقطاع لحظي بيصلح لحاله
    const hasRealOfflineEvidence = !navigator.onLine || connectionState === "error";
    if (!hasRealOfflineEvidence) return;

    const timer = setTimeout(() => {
      try {
        const cached = localStorage.getItem(HISTORY_CACHE_PREFIX + savedChatId);
        if (cached) {
          const cachedMessages = JSON.parse(cached);
          if (Array.isArray(cachedMessages) && cachedMessages.length) {
            setMessages(cachedMessages);
            setChatId(savedChatId);
            chatIdRef.current = savedChatId;
            setIsOfflineFallback(true);
            setScreen("chat");
          }
        }
      } catch {
        // تجاهل - أسوأ حالة يضل العميل بشاشة الاتصال العادية
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, [screen, connectionState, storageKey]);

  useEffect(() => {
    // 🩹 [إصلاح] "verifying" مضافة هون كمان عشان نتصل ونتحقق من السيرفر
    // فوراً لعميل عنده chatId محفوظ من زيارة سابقة (بدل ما نفتح واجهة
    // المحادثة الكاملة قبل التأكد إنه حسابه لسا موجود - شوف تعريف "screen" فوق)
    if (screen !== "chat" && screen !== "registering" && screen !== "verifying") return; // لسا بشاشة الترحيب - ما في داعي نفتح اتصال

    const savedChatId = localStorage.getItem(storageKey);
    const socket = io(API_ORIGIN, { path: "/socket.io", transports: ["polling", "websocket"] });
    socketRef.current = socket;

    // 🩹 [إصلاح] عداد محاولات الاتصال الفاشلة المتتالية (شوف connect_error
    // تحت) - قبل هيك أول اتصال فاشل كان يخلي الحالة "connecting" للأبد
    // (منطق "prev === connected ? reconnecting : connecting")، فلو النت
    // فعلياً مقطوع (بس navigator.onLine لسا true - واي فاي متصل بس بدون
    // نت فعلي عند مزوّد الخدمة) كانت hasRealOfflineEvidence تحت (يلي
    // بتعرض النسخة المحفوظة محلياً) ما بتتفعل أبداً لأنها بتعتمد بس على
    // connectionState === "error"، فيضل العميل عالق بشاشة "عم نتأكد من
    // حسابك..." للأبد. هلق بعد كم محاولة فاشلة متتالية (بدون ما يتصل ولو
    // مرة وحدة) منعتبرها "error" فعلياً بغض النظر عن navigator.onLine.
    let failedAttempts = 0;

    socket.on("connect", () => {
      failedAttempts = 0;
      socket.emit("join", {
        slug,
        chatId: savedChatId,
        viaQr,
        referralCode,
        geo: geoRef.current,
        // فرق زمني (مش توقيت مطلق) - شوف شرح pageLoadAtRef فوق
        qrScannedMsAgo: Math.max(0, Date.now() - pageLoadAtRef.current),
      });
    });

    socket.on("joined", (data) => {
      // الباك إند بيتحقق إنه في حساب عميل فعلي وراء هاد الـchatId المحفوظ
      // (لو كان أصلاً محفوظ من قبل) - لو صاحب المنشأة حذف العميل من صفحة
      // "العملاء" بالداشبورد، هلق ما عاد في حساب حقيقي وراه، فبنصفّر كل
      // شي محلياً ونعامله كزائر جديد كلياً (لازم يمسح QR ويسجّل من الصفر)
      if (data.customerExists === false) {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // تجاهل
        }
        chatIdRef.current = null;
        setChatId(null);
        setMessages([]);
        setEstablishment(null);
        socket.disconnect();
        setScreen("welcome");
        return;
      }

      chatIdRef.current = data.chatId;
      setChatId(data.chatId);
      localStorage.setItem(storageKey, data.chatId);
      setEstablishment(data);
      setConnectionState("connected");
      // 🩹 [إصلاح] لو كنا بشاشة "verifying" (عميل راجع بـchatId محفوظ)
      // وتأكدنا هلق إنه حسابه لسا موجود فعلاً (customerExists !== false
      // فوق) - هلق بس منفتح واجهة المحادثة الحقيقية. ما منلمس الشاشة لو
      // كانت "registering" أصلاً (هاي بتضل زي ما هي لحد ما يخلص هاندشيك
      // التسجيل الكامل ويوصل لشاشة "intro")
      if (screen === "verifying") setScreen("chat");
      setIsOfflineFallback(false);
      if (data.chatLocked && chatIdRef.current) saveOutboxList(chatIdRef.current, []);
      setChatLocked(Boolean(data.chatLocked));
      setAdminChatOpen(Boolean(data.adminChatOverride));

      // 🩹 [إصلاح] مزامنة lastQrScanKey (localStorage) مع lastVisitAt الجاي
      // من السيرفر (CustomerProfile - نفس المرجع يلي whatsapp.service.js
      // بيتحقق منه لنافذة الـ١٢ ساعة). قبل هالإصلاح كان showQrRescanIcon
      // يعتمد حصراً على localStorage المحلي - لو ضاع (كاش انمسح، جهاز/متصفح
      // تاني، اختصار PWA انثبّت من جديد...) زر "امسح QR الآن" كان يضل مخفي
      // للأبد حتى لو فعلياً عدّت أكتر من ١٢ ساعة على آخر زيارة وصار
      // chatLocked=true - لأنه lastScan كان صفر ("ما عنا مرجعية وقت حقيقية").
      // هلق منستخدم قيمة السيرفر كمرجع أدق كل مرة توصل (وقت آخر زيارة
      // فعلية)، ومنحدّث qrIconTick عشان showQrRescanIcon (useMemo) يعيد
      // يتحقق فوراً بدل ما يستنى الـtick الدقيقة العادي.
      if (typeof data.lastVisitAt === "number" && data.lastVisitAt > 0) {
        try {
          const currentLocal = Number(localStorage.getItem(lastQrScanKey)) || 0;
          // منآخذ الأحدث بين القيمتين - لو المحلية أحدث (مثلاً مسح QR جوا
          // الشات لتوّه بنفس التاب) منخليها، وإلا منستخدم مرجع السيرفر
          if (data.lastVisitAt > currentLocal) {
            localStorage.setItem(lastQrScanKey, String(data.lastVisitAt));
          }
        } catch {
          // تجاهل - لو localStorage مش متاح، بيضل الاعتماد على السيرفر
          // (chatLocked) بس بدون تحديد وقت دقيق للزر
        }
        setQrIconTick((t) => t + 1);
      }

      // 🩹 [إصلاح جذري] القرار الجاهز جاي من السيرفر مباشرة - ما بيعتمد
      // على أي localStorage أو حساب محلي، فبيشتغل صح فوراً حتى لو ضاع
      // الكاش المحلي أو كان أول اتصال من جهاز/متصفح جديد كلياً
      setServerShowQrRescanIcon(Boolean(data.showQrRescanIcon));

      // بيرجع المحادثة السابقة كاملة من الباك إند (لو عميل راجع بنفس
      // الـchatId) - هيك المحادثة بتضل موجودة حتى لو عمل ريفرش للصفحة،
      // بدل ما تنمسح وتبلش فاضية من جديد كل مرة
      if (Array.isArray(data.history)) {
        // 🩹 [إصلاح] بنستبعد من history رسائل هاندشيك التسجيل (الاسم/الرقم
        // يلي انبعتوا تلقائياً وقت التسجيل، وما بيمثلوا رسالة حقيقية كتبها
        // الزبون) - السيرفر بيخزنهم كرسائل عادية بالمحادثة، فلو ما فلترناهم
        // هون رح يرجعوا يظهروا كفقاعات "أنا" كل ما يوصل history جديد (أول
        // اتصال، أو أي ريفرش/إعادة اتصال بعد هيك)، حتى إنه إحنا أصلاً
        // بطّلنا نضيفهم محلياً وقت إرسالهم (شوف "bot_message" تحت)
        let regInfo = null;
        try {
          regInfo = JSON.parse(localStorage.getItem(regInfoKey) || "null");
        } catch {
          regInfo = null;
        }
        const regName = regInfo?.name?.trim();
        const regPhoneDigits = (regInfo?.phone || "").replace(/[^\d]/g, "");
        const isHandshakeEcho = (m) => {
          if (m.from !== "me" || typeof m.text !== "string") return false;
          const text = m.text.trim();
          if (regName && text === regName) return true;
          if (regPhoneDigits && text.replace(/[^\d]/g, "") === regPhoneDigits) return true;
          return false;
        };
        // [Change 5] نضيف imageUrl عشان صور الوجبات تظهر من التاريخ بعد الريفرش
        const historyMessages = data.history
          .filter((m) => !isHandshakeEcho(m))
          .map((m) => ({ id: m.id, from: m.from, text: m.text, imageUrl: m.imageUrl || null, at: m.at, needsReminder: Boolean(m.needsReminder) }));
        // أي رسالة لسا بالـoutbox (اتبعتت بس ما توصل تأكيد إنها انحفظت -
        // مثلاً اتسكرت التاب والنت مقطوع) ما رح تكون جوا history (لأنها
        // أصلاً ما وصلت السيرفر بعد) - منضيفها يدوياً بحالة "pending" عشان
        // ما تختفي من قدام العميل، وبعدين منحاول نبعتها فوراً تحت
        const pendingOutbox = loadOutbox(data.chatId).map((e) => ({
          id: `pending-${e.clientMsgId}`,
          from: "me",
          text: e.text,
          at: e.at,
          clientMsgId: e.clientMsgId,
          pending: true,
        }));
        setMessages([...historyMessages, ...pendingOutbox]);
      }
      flushOutbox(data.chatId);

      // لو جاي من شاشة الترحيب (اسم/رقم جاهزين)، منبعت الاسم فوراً - هاي
      // أول رسالة "تواصل" بس (زي ما لو مسح QR لأول مرة)، والبوت هلق رح
      // يردّ برسالة ترحيب ويطلب الاسم رسمياً (مش هيك ماشي، شوف الشرح تحت).
      // 🩹 [إصلاح] hideBubble:true - هاي بس تريغر تقني للبوت، مش رد حقيقي
      // من العميل بعد؛ نفس الاسم رح ينبعت تاني بعد شوي كجواب حقيقي (وهاد
      // يلي بيظهر كفقاعة فعلياً - شوف "bot_message" تحت) - فبدون هالعلامة
      // كان الاسم يطلع مرتين بالمحادثة (نفس الفقاعة بالضبط) بدل مرة وحدة.
      // 🩹 [إصلاح] كنا منعيد كل هاندشيك التسجيل (اسم -> رقم) من الصفر بكل
      // مرة يوصل فيها حدث "joined" - وهاد مش بس أول اتصال، وإنما أي إعادة
      // اتصال تلقائية لسوكيت.آي أو (شبكة ضعيفة، تبديل تاب بالموبايل...)
      // أثناء التسجيل نفسه، لأنه pendingRegistrationRef ما بينمسح إلا بعد
      // ما تنعمل العضوية فعلياً بنجاح. فكانت النتيجة: لو صار أي انقطاع/
      // إعادة اتصال بمنتصف التسجيل (حتى لو المستخدم أصلاً خلص وبعت اسمه
      // وعم ينتظر رد طلب الرقم)، الكود هون كان يصفّر الخطوة لـ"awaiting_welcome"
      // من جديد ويعيد بعت الاسم - فيطلع الاسم كفقاعة مكررة، وبعدها خطوة
      // الرقم ما كانت تكمل صح لأنها رجعت تبلش من الاسم بدل ما تكمل من
      // وين وقفت. الحل: هالهاندشيك التلقائي لازم ينطلق مرة وحدة بس - أول
      // اتصال حقيقي بعد الفورم (لما الخطوة لسا "idle") - مش بكل reconnect.
      const pending = pendingRegistrationRef.current;
      if (pending && registrationStepRef.current === "idle") {
        registrationStepRef.current = "awaiting_welcome";
        socket.emit("client_message", {
          text: pending.name,
          silent: true,
          hideBubble: true,
          geo: geoRef.current,
          clientMsgId: handshakeMsgIdsRef.current.activation,
        });
      } else if (!pending && !visitTriggerSentRef.current) {
        // عميل راجع (chatId موجود مسبقاً) - يعني هاد مسح QR جديد على
        // طاولة، تماماً متل ما بوت الواتساب بيتعامل مع مسح QR متكرر: أي
        // "تواصل" جديد بيتفحص تلقائياً (نافذة الـ١٢ ساعة) ويُحسب زيارة
        // جديدة لو عدّت المدة، أو يتجاهل بصمت لو ضمن نفس الزيارة. هاي
        // الرسالة مش من كتابة العميل الفعلية، فما منظهرها بالمحادثة.
        // 🩹 [إصلاح] visitCheck:true - عشان الباك إند يعرف يميّزها عن رد
        // فعلي من الزبون ويتجاهلها بالكامل لو الزبون أصلاً بمنتصف خطوة
        // (مستني يرد على سؤال) بدل ما تنبلع داخل معالج الخطوة الحالية
        // وتتفسر غلط كجواب (شوف _visitCheck بـwhatsapp.service.js).
        visitTriggerSentRef.current = true;
        socket.emit("client_message", { text: "•", hideBubble: true, visitCheck: true });
      }
    });

    socket.on("join_error", (err) => {
      setErrorMessage(err?.message || "تعذّر فتح المحادثة");
      setConnectionState("error");
    });

    socket.on("bot_message", (data) => {
      setBotTyping(false);

      // خلال "هاندشيك" التسجيل التلقائي (ترحيب+طلب الاسم، شكراً+طلب
      // الرقم، تأكيد إنشاء العضوية) ما منعرض ولا وحدة من هاي الرسائل
      // كفقاعات محادثة - كلها بتصير وراء شاشة "جاري إنشاء حسابك..."
      // (registering)، العميل أصلاً مش شايفها لحظة صيرورتها. قبل هالإصلاح
      // كانت تتخزن بمصفوفة الرسائل رغم هيك، فلما ينتقل لاحقاً لتبويب
      // الشات الحقيقي كانت تطلع فجأة كل هالرسائل التقنية سوا. هلق منعرض
      // ردود البوت بس لو التسجيل خلص أصلاً (idle = عميل قديم مسجل من
      // زمان، done = تسجيل جديد خلص للتو) - أي رسالة بعد هيك بتظهر طبيعي.
      const isRegistrationHandshake =
        registrationStepRef.current !== "idle" && registrationStepRef.current !== "done";
      if (!isRegistrationHandshake) {
        pushMessage({ from: "bot", text: data.text, imageUrl: data.imageUrl || null, at: data.at });
      }

      // كشف رسالة "ملخص نهاية الزيارة" (نص ثابت بالقالب، شوف
      // whatsapp.service.js) - لما توصل، معناها الزيارة خلصت فعلياً،
      // فمنقفل صندوق الإرسال فوراً (بدون ما ننتظر ريفرش/إعادة اتصال
      // جديدة عشان نعرف)
      if (typeof data.text === "string" && data.text.includes("انتهت زيارتك بنجاح")) {
        setChatLocked(true);
        if (chatIdRef.current) saveOutboxList(chatIdRef.current, []); // مسح الطابور عند انتهاء الزيارة
      }

      // لو كنا بمنتصف محاولة تسجيل (شاشة "جاري إنشاء حسابك...") ووصل رد
      // البوت "لازم تمسح رمز QR..." - معناها الباك إند رفض التسجيل لأنه
      // مش جاي فعلياً من مسح QR صحيح (isValidQrVisit بـwhatsapp.service.js).
      // بدون هالفحص، كنا رح نضل عالقين على شاشة التحميل للأبد بصمت.
      // فبنرجعه لشاشة الترحيب مع رسالة خطأ واضحة تفسّرله السبب.
      if (
        (registrationStepRef.current === "awaiting_welcome" || registrationStepRef.current === "awaiting_phone_request") &&
        typeof data.text === "string" &&
        data.text.includes("لازم تمسح رمز QR")
      ) {
        registrationStepRef.current = "idle";
        pendingRegistrationRef.current = null;
        setRegistrationError("لازم تمسح رمز QR الموجود بالمحل مباشرة عشان تقدر تسجّل - افتح كاميرا جوالك وامسحه من جديد.");
        setScreen("welcome");
        return;
      }

      // أول رد من البوت بيكون "أهلاً بكـ بمجتمع... يرجى تزويدي بالاسم" -
      // هاي أول "تواصل" بس، ما بتُعتبر الاسم بعد (نفس آلية بوت الواتساب
      // بالضبط: أول رسالة = زي مسح QR، والاسم الحقيقي لازم يجي كرسالة
      // تانية منفصلة). فمنبعت الاسم من جديد هلق، وهاد الرد هيك بيتم قبوله
      // فعلياً كاسم.
      if (
        registrationStepRef.current === "awaiting_welcome" &&
        pendingRegistrationRef.current &&
        !nameBubbleSentRef.current
      ) {
        const name = pendingRegistrationRef.current.name;
        registrationStepRef.current = "awaiting_phone_request";
        // 🔄 [تراجع بطلب صريح] رجعنا لإخفاء فقاعة الاسم كرسالة "مرسلة من
        // الزبون" بالمحادثة - الاسم والرقم منجمعهم فقط لأجل الداشبورد/
        // قاعدة البيانات (صاحب المنشأة)، ما إلهم داعي يظهروا للزبون نفسه
        // كأنه هو كتبهم كرسالة، خصوصاً إنه أصلاً صايرين وراء شاشة "جاري
        // إنشاء حسابك...". الإرسال الفعلي للباك إند (عشان يتسجل بالنظام)
        // ضل زي ما هو - بس شلنا استدعاء pushMessage يلي كان يعرضها كفقاعة.
        // 🩹 nameBubbleSentRef + clientMsgId ثابت: لو نفس رد البوت ("ابعت
        // اسمك") وصل أكتر من مرة (مثلاً بعد إعادة اتصال) ما منكرر الإرسال
        // - مرة وحدة بس لكل محاولة تسجيل.
        nameBubbleSentRef.current = true;
        socketRef.current?.emit("client_message", {
          text: name,
          silent: true,
          geo: geoRef.current,
          clientMsgId: handshakeMsgIdsRef.current.name,
        });
        return;
      }

      // كشف رسالة "ابعتلنا رقم واتسابك" تلقائياً - لما تجي، منرد عليها
      // فوراً برقم الجوال يلي أخذناه بشاشة الترحيب، بدل ما ننتظر العميل
      // يكتبه يدوياً (هو أصلاً كتبه قبل شوي بالفورم)
      if (registrationStepRef.current === "awaiting_phone_request" && pendingRegistrationRef.current) {
        const looksLikePhoneRequest = data.text?.includes("رقمـ") || (data.text?.includes("رقم") && data.text?.includes("واتس"));
        if (looksLikePhoneRequest && !phoneBubbleSentRef.current) {
          const phone = pendingRegistrationRef.current.phone;
          registrationStepRef.current = "awaiting_membership_confirmation";
          // 🔄 [تراجع بطلب صريح] نفس منطق الاسم فوق - ما منعرض فقاعة الرقم
          // كرسالة "مرسلة من الزبون" بالمحادثة، بس ضل الإرسال الفعلي
          // للباك إند زي ما هو (phoneBubbleSentRef + clientMsgId ثابت
          // يمنعوا تكرار الإرسال لنفس محاولة التسجيل)
          phoneBubbleSentRef.current = true;
          socketRef.current?.emit("client_message", {
            text: phone,
            silent: true,
            geo: geoRef.current,
            clientMsgId: handshakeMsgIdsRef.current.phone,
          });
        }
      }

      // كشف رسالة "تم إنشاء عضويتك بنجاح" - هاي علامة إنه التسجيل خلص
      // فعلياً (الحساب اتعمل بقاعدة البيانات). وقتها بس منطلع من شاشة
      // "جاري إنشاء حسابك..." لشاشة الترحيب بفكرة المجتمع
      if (registrationStepRef.current === "awaiting_membership_confirmation" && data.text?.includes("إنشاء عضويت")) {
        const reg = pendingRegistrationRef.current;
        if (reg?.phone && reg?.password) {
          setWebChatPassword({ slug, phone: reg.phone, password: reg.password }).catch(() => { });
        }
        registrationStepRef.current = "done";
        pendingRegistrationRef.current = null;
        setScreen("chat");
      }
    });

    socket.on("bot_typing", (data) => setBotTyping(Boolean(data?.typing)));

    // 🆕 [فتح المحادثة يدوياً] صاحب المنشأة فتح/سكر صندوق الكتابة يدوياً
    // من صفحة "المحادثات" وقت ما الشات كان مقفول - منحدّث فوراً بدون
    // ما نحتاج ريفرش للصفحة (شوف setManualChatOverride بـwebChat.service.js)
    socket.on("admin_chat_override", (data) => {
      setAdminChatOpen(Boolean(data?.open));
    });

    // 🆕 [تذكير شات الويب] وصلت علامة "؟!" لرسالة بوت سابقة (العميل ضل
    // واقف بدون رد عليها - شوف markMessageNeedsReminder بـwebChat.service.js)
    // منحدّث الرسالة المطابقة بمصفوفة الرسائل المحلية عشان تظهر العلامة
    // فوراً بدون ما يحتاج ريفرش للصفحة
    socket.on("message_reminder", (data) => {
      if (!data?.messageId) return;
      setMessages((prev) => prev.map((m) => (m.id === data.messageId ? { ...m, needsReminder: true } : m)));
    });

    socket.on("connect_error", () => {
      failedAttempts += 1;
      setConnectionState((prev) => {
        if (prev === "connected") return "reconnecting";
        // ثاني محاولة فاشلة متتالية بدون أي اتصال ناجح قبلها = دليل كافي
        // إنه في مشكلة اتصال حقيقية (مش مجرد تأخر عادي لأول محاولة) -
        // منعتبرها "error" عشان فولباك النسخة المحفوظة محلياً يشتغل
        return failedAttempts >= 2 ? "error" : "connecting";
      });
    });

    socket.on("disconnect", () => setConnectionState("reconnecting"));

    // 🩹 [إصلاح] لما التطبيق (خصوصاً PWA مثبّت على الموبايل) يكون
    // بالخلفية، المتصفح بيجمّد تنفيذ الجافاسكربت - يعني الـsocket ما
    // بيلاحظ انقطاع الاتصال (مثلاً بسبب إعادة تشغيل السيرفر وقت ديبلوي)
    // ولا يعيد الاتصال تلقائياً إلا لما يرجع المستخدم يفتح التطبيق فعلياً.
    // بدون هاد المستمع، عميل فاتح تابه/تطبيقه بالخلفية وقت أي ديبلوي
    // بيضل عالق على بيانات "join" قديمة (مثلاً lastVisitAt قديم/فاضي)
    // لحد ما يسكّر التطبيق ويفتحه من جديد يدوياً. هلق: كل مرة يرجع فيها
    // التطبيق يصير ظاهر (visibilitychange -> "visible")، منبعت "join" من
    // جديد فوراً (بغض النظر عن حالة الاتصال) - هيك منضمن مزامنة فورية مع
    // أحدث بيانات بالسيرفر (chatLocked, lastVisitAt, history...) بدون ما
    // يحتاج العميل يعمل أي شي يدوي.
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      socket.emit("join", {
        slug,
        chatId: localStorage.getItem(storageKey),
        viaQr,
        referralCode,
        geo: geoRef.current,
        qrScannedMsAgo: Math.max(0, Date.now() - pageLoadAtRef.current),
      });
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      socket.disconnect();
    };
  }, [slug, storageKey, pushMessage, screen, viaQr, referralCode]);

  // نفس شرط "عدّت نافذة الزيارة" يلي الباك إند بيتحقق منه (VISIT_WINDOW_HOURS
  // بـwhatsapp.service.js، ١٢ ساعة افتراضياً) - بس هون بس عشان نقرر نوري
  // الأيقونة ولا لأ، مش قرار نهائي (القرار الحقيقي دايماً بالسيرفر)
  const localShowQrRescanIcon = useMemo(() => {
    if (screen !== "chat" || !chatId) return false;
    try {
      const lastScan = Number(localStorage.getItem(lastQrScanKey)) || 0;
      if (!lastScan) return false; // ما عنا مرجعية وقت حقيقية - ما منظهر الأيقونة
      return Date.now() - lastScan >= QR_REMINDER_WINDOW_MS;
    } catch {
      return false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, chatId, lastQrScanKey, qrIconTick]);

  // 🩹 [إصلاح جذري] القيمة النهائية المعروضة: قرار السيرفر (مصدر الحقيقة،
  // موثوق ١٠٠% ومش معتمد على أي شي محلي) "أو" الحساب المحلي (طبقة احتياطية
  // بس لو التاب ضل مفتوح وعدّت الـ١٢ ساعة بنفس الجلسة بدون reconnect جديد)
  const showQrRescanIcon = serverShowQrRescanIcon || localShowQrRescanIcon;

  // بينفّذ لما مسح QR جوا الشات (InChatQrScanner) ينجح ويتحقق إنه فعلاً
  // كود هاد المحل - منبعت trigger زيارة جديدة عبر نفس الـsocket المفتوح
  // أصلاً (بدون أي reload)، بالظبط متل أول اتصال، بس هلق مع viaQr:true
  // طازة عشان isValidQrVisit بالباك إند يقبلها كزيارة حقيقية جديدة
  function handleQrRescanSuccess() {
    setShowQrScanner(false);
    setChatLocked(false); // [Change 2] فتح صندوق الكتابة فوراً بعد مسح QR ناجح
    try {
      localStorage.setItem(lastQrScanKey, String(Date.now()));
    } catch {
      // تجاهل
    }
    setQrIconTick((t) => t + 1); // يخفي الأيقونة فوراً لحد ما تعدي ١٢ ساعة تانية
    setServerShowQrRescanIcon(false); // 🩹 [إصلاح جذري] نفس الشي لقرار السيرفر

    const emitVisitTrigger = (geo) => {
      socketRef.current?.emit("client_message", { text: "•", silent: true, geo, viaQr: true });
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => emitVisitTrigger({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => emitVisitTrigger(null),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
      );
    } else {
      emitVisitTrigger(null);
    }
  }

  function handleAuthSuccess({ chatId: verifiedChatId, name: verifiedName, phone: verifiedPhone }) {
    try {
      localStorage.setItem(storageKey, verifiedChatId);
      localStorage.setItem(regInfoKey, JSON.stringify({ name: verifiedName || "", phone: verifiedPhone || "" }));
    } catch {
      // Ignore storage errors
    }
    chatIdRef.current = verifiedChatId;
    setChatId(verifiedChatId);
    setWelcomeName(verifiedName || "");
    setScreen("verifying");
  }

  async function handleWelcomeSubmit({ name, phone, password }) {
    setRegistrationError("");

    // 🩹 [إصلاح] قبل ما نعتبرها تسجيل جديد بالكامل، منتحقق أولاً إنه ما
    // في أصلاً حساب مسجّل بنفس رقم الهاتف بهاي المنشأة (شوف recoverAccount
    // بالباك إند). هاي الحالة بتصير كتير لما العميل يفتح شات الويب من
    // دومين/جهاز/متصفح جديد (مثلاً بعد تغيير الدومين أو تثبيت الاختصار
    // من جديد) - عندها localStorage فاضي (ما في chatId محفوظ) رغم إنه
    // العميل أصلاً مسجّل بالنظام من زيارة سابقة. من دون هاد التحقق، كنا
    // ننشئله waId/حساب جديد بالكامل فيوصل لشاشة "جاري إنشاء حسابك..."
    // من جديد وتختفي عليه كل محادثته وسجله القديم (مع إنه لسا مسجّل أصلاً)
    try {
      const recovered = await recoverWebChatAccount({ slug, phone });
      if (recovered?.found && recovered?.chatId) {
        try {
          localStorage.setItem(storageKey, recovered.chatId);
          localStorage.setItem(regInfoKey, JSON.stringify({ name: recovered.name || name, phone }));
        } catch {
          // تجاهل - لو localStorage مش متاح، بنكمل عادي (بس بدون استمرارية)
        }
        chatIdRef.current = recovered.chatId;
        setChatId(recovered.chatId);
        setWelcomeName(recovered.name || name);
        // "verifying" بتفتح اتصال socket جديد بالـchatId المسترجَع وبتتحقق
        // من السيرفر، وبترجّع له نفس محادثته ونقاطه القديمة - بدون أي
        // تسجيل جديد ولا فقدان لسجله
        setScreen("verifying");
        return;
      }
    } catch {
      // فشل التحقق (غالباً انقطاع نت) - منكمل بمسار التسجيل العادي بدل
      // ما نعلّق العميل بلا أي رد فعل
    }

    pendingRegistrationRef.current = { name, phone, password };
    // بنحفظ الاسم/الرقم محلياً عشان نقدر نفلترهم لاحقاً من history
    // الراجعة من السيرفر (شوف تعريف regInfoKey فوق للتفاصيل)
    try {
      localStorage.setItem(regInfoKey, JSON.stringify({ name, phone }));
    } catch {
      // تجاهل
    }
    // 🩹 [إصلاح] تصفير حراس الفقاعة المكررة مع كل محاولة تسجيل جديدة
    // (مثلاً لو التسجيل الأول فشل ورجع العميل عبى شاشة الترحيب وأعاد
    // الإرسال - هاي محاولة جديدة، مفروض تسمح بفقاعة اسم/رقم جديدة)
    nameBubbleSentRef.current = false;
    phoneBubbleSentRef.current = false;
    handshakeMsgIdsRef.current = {
      activation: `hs-activation-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: `hs-name-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      phone: `hs-phone-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    };
    setWelcomeName(name);
    setScreen("chat");
  }

  // ربط manifest.json الخاص بهاي المنشأة تحديداً (اسمها/شعارها/لونها) -
  // لازم يكون ديناميكي لأنه المنصة multi-tenant، ما فيه ملف ثابت واحد
  // يصلح لكل المنشآت. منضيف/منحدّث وسم <link rel="manifest"> يدوياً.
  useEffect(() => {
    // 🩹 [إصلاح] بنشيل وسم <link rel="manifest"> القديم ونعمل وحدة جديدة
    // كل مرة (بدل ما نغيّر href بس على نفس العنصر) - بعض نسخ WebKit/سفاري
    // ما بترجع تجيب manifest.json من جديد لمجرد تغيير href على عنصر
    // موجود أصلاً بالـDOM (بتضل معتمدة على أول نسخة جابتها وقت ما الصفحة
    // فتحت لأول مرة)، فحتى لو صار cid صحيح بالرابط الجديد، سفاري ممكن
    // يضل شايف النسخة القديمة (بدون cid) وقت "إضافة للشاشة الرئيسية".
    // إنشاء عنصر جديد بالكامل بيجبر إعادة الجلب الفعلي.
    const oldLink = document.querySelector('link[rel="manifest"]');
    if (oldLink) oldLink.remove();
    const link = document.createElement("link");
    link.rel = "manifest";
    document.head.appendChild(link);
    // [Change 1] نضيف chatId لرابط manifest عشان start_url يحتويه ويحفظ
    // الجلسة لما العميل يفتح التطبيق المثبّت مرة تانية (خصوصاً iOS)
    const savedChatIdForManifest = (() => { try { return localStorage.getItem(storageKey); } catch { return null; } })();

    // 🩹 [Change 2] نضيف علامة "مسح QR" (qr=1) لرابط الـmanifest كمان لما
    // تكون viaQr صحيحة حالياً - عشان start_url تبع الاختصار المثبّت يحمل
    // ?src=qr من نفسه. هاد بيحل مشكلة آيفون تحديداً: تطبيقات "إضافة للشاشة
    // الرئيسية" بتشتغل بحاوية تخزين (localStorage/sessionStorage) منفصلة
    // كلياً عن Safari، فلو العميل مسح QR وثبّت الاختصار وفتحه فوراً (قبل ما
    // يكمّل التسجيل من صفحة Safari نفسها)، إشارة viaQr المحفوظة بـSafari
    // ما توصل للاختصار الجديد أبداً ويضل عالق ما يقدر يسجّل ("لازم تمسح
    // رمز QR..." رغم إنه فعلياً مسحه قبل ثواني). بتضمينها هون، الإشارة
    // بتنخبز مباشرة جوا start_url الاختصار نفسه، بغض النظر عن أي تخزين.
    //
    // ⚠️ آمنة تماماً حتى لو ضلّت محفوظة بالاختصار للأبد بعد التسجيل: هاي
    // العلامة (src=qr) بتأثر بس على أول تسجيل (completeFirstVisitRegistration
    // بـwhatsapp.service.js) - الزيارات المتكررة بعد التسجيل بتتطلب حصراً
    // مسح QR جوا الشات نفسه (_viaQrRescan، شرط منفصل كلياً)، فما في أي خطر
    // إساءة استخدام لتكرار احتساب زيارات.
    const qrParam = viaQr ? "qr=1" : "";
    const cidParam = savedChatIdForManifest ? `cid=${encodeURIComponent(savedChatIdForManifest)}` : "";
    const manifestQuery = [qrParam, cidParam].filter(Boolean).join("&");
    // 🩹 "_t" هون بس لكسر أي كاش قد يصير على مستوى جلب ملف manifest.json
    // نفسه (شوف الشرح فوق عند إنشاء العنصر من جديد) - ما بيأثر إطلاقاً
    // على start_url الفعلي جوا محتوى الـmanifest (هاد مبني بالباك إند من
    // qr/cid بس، بدون أي علاقة بهاد الباراميتر - شوف getManifest بالباك إند)
    const cacheBuster = `_t=${Date.now()}`;
    link.href = `${API_ORIGIN}/api/web-chat/${slug}/manifest.json?${[manifestQuery, cacheBuster].filter(Boolean).join("&")}`;

    let themeMeta = document.querySelector('meta[name="theme-color"]');
    if (!themeMeta) {
      themeMeta = document.createElement("meta");
      themeMeta.name = "theme-color";
      document.head.appendChild(themeMeta);
    }
    // كان قبل مربوط بلون هوية المنشأة (THEME.headerBg) - بيلوّن شريط
    // الحالة (الوقت/البطارية/الشبكة) بالمتصفح ولون الخلفية خلف النوتش
    // بنفس لون المنشأة (أحمر، أخضر...)، وطلب إزالته - هلق ثابت أبيض
    // بغض النظر عن لون المنشأة
    themeMeta.content = "#ffffff";
    // 🩹 [إصلاح] لازم "chatId" (الـstate، مش بس القراءة المباشرة من
    // localStorage فوق) بالـdependency array هون - وإلا لو العميل مسح QR
    // وهو أصلاً عميل جديد (ما عندوش chatId محفوظ لحظة أول mount)، هاد
    // الـeffect كان يشتغل مرة وحدة بس بداية الصفحة (وقتها cid فاضي)، وما
    // كان يعيد نفسه أبداً بعدين لما التسجيل يخلص فعلياً ويتحفظ chatId
    // جديد (لأنه slug/viaQr نفسهم ما بيتغيروا خلال نفس الجلسة). فلو العميل
    // ثبّت الاختصار "إضافة للشاشة الرئيسية" بعد ما خلّص تسجيله مباشرة (وهاد
    // بالضبط التسلسل الطبيعي المتوقع)، آيفون كان ياخذ start_url بدون cid=
    // (نفس الرابط القديم قبل التسجيل) - وبما إنه التطبيق المثبّت بحاوية
    // تخزين منفصلة كلياً عن Safari (شوف الشرح المطوّل فوق عند qrParam)،
    // الاختصار الجديد ما كان يقدر يعرف chatId إطلاقاً ويطلعله شاشة تسجيل
    // من جديد رغم إنه أصلاً سجّل قبل ثواني. بإضافة chatId هون، الـeffect
    // بيعيد نفسه فور ما التسجيل يخلص ويحدّث رابط الـmanifest بالـcid
    // الصحيح - فأي تثبيت اختصار بعد هيك بياخذ start_url فيه cid فعلاً.
  }, [slug, viaQr, chatId]);

  // وسوم آيفون (Safari) الخاصة - manifest.json + display:"standalone" مش
  // كافيين لوحدهم على iOS؛ سفاري بتتجاهلهم تماماً ولازم وسوم apple-* يدوية
  // وإلا التطبيق بيفتح بشريط عنوان سفاري العادي حتى لو ضفته للشاشة الرئيسية
  // (بعكس أندرويد/كروم يلي بياخذ display من الـmanifest مباشرة)
  useEffect(() => {
    function setMeta(name, content) {
      let el = document.querySelector(`meta[name="${name}"]`);
      if (!el) {
        el = document.createElement("meta");
        el.name = name;
        document.head.appendChild(el);
      }
      el.content = content;
    }

    // yes = يفتح بدون أي شريط سفاري (شريط العنوان/الأدوات) لما يتفتح من
    // أيقونة الشاشة الرئيسية - هاد أساس المطلب "بدون شريط العنوان" لآيفون
    setMeta("mobile-web-app-capable", "yes");
    // default = شريط الحالة (الوقت/البطارية) شفاف فوق محتوى الصفحة
    setMeta("apple-mobile-web-app-status-bar-style", "default");

    const displayName = establishment?.establishmentName || earlyInfo?.name;
    if (displayName) setMeta("apple-mobile-web-app-title", displayName);

    // 🩹 [إصلاح] <title> بـindex.html ثابت "كيان" وما كان بينتحدّث أبداً من
    // جوا شات الويب - المشكلة: لو كروم (أندرويد) ما قدر يتحقق من صلاحية
    // manifest.json الديناميكي تبع المنشأة بالوقت المناسب (تحميل متأخر
    // شوي، مشكلة شبكة مؤقتة...)، بيرجع تلقائياً لخطة بديلة: يعمل اختصار
    // عادي (بوكماركة) بالاسم/الأيقونة المتوفرين بالصفحة نفسها بدل الـ
    // manifest - وهون بالظبط كان بيلتقط <title> الثابت "كيان" بدل اسم
    // المنشأة الحقيقي. هلق منحدّثه هون بنفس لحظة ما بيانات المنشأة توصل،
    // فحتى لو صار fallback، بيلتقط الاسم الصحيح
    if (displayName) document.title = displayName;

    const logo = resolveImageUrl(establishment?.establishmentLogo || earlyInfo?.logoUrl);
    const iconHref = logo || `${API_ORIGIN}/api/web-chat/${slug}/fallback-icon.svg`;
    let touchIcon = document.querySelector('link[rel="apple-touch-icon"]');
    if (!touchIcon) {
      touchIcon = document.createElement("link");
      touchIcon.rel = "apple-touch-icon";
      document.head.appendChild(touchIcon);
    }
    touchIcon.href = iconHref;
  }, [slug, establishment?.establishmentName, establishment?.establishmentLogo, earlyInfo?.name, earlyInfo?.logoUrl]);

  // تسجيل الـService Worker مرة وحدة (شرط أساسي لـPWA + لازم له عشان
  // إشعارات Push تشتغل أصلاً)
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((err) => console.error("فشل تسجيل Service Worker:", err));
    }
  }, []);

  // فحص مرة وحدة عند الفتح: localStorage شغال فعلياً ولا لأ (وضع تصفح
  // خاص ببعض المتصفحات بيرمي خطأ عند أي setItem، أو بيمسح كل شي أول ما
  // تسكر التاب) - لو مش شغال، منعلم العميل صراحة بدل ما نعده بحفظ
  // تلقائي أثناء انقطاع النت وهو مش فعلياً موجود
  useEffect(() => {
    try {
      const testKey = "__kyan_storage_test__";
      localStorage.setItem(testKey, "1");
      localStorage.removeItem(testKey);
    } catch {
      setStorageUnavailable(true);
    }
  }, []);

  // التقاط حدث "قابل للتثبيت" (كروم/أندرويد بس - آيفون سفاري ما بيدعم
  // هاد الحدث إطلاقاً، لازم تثبيت يدوي من قائمة المشاركة) - بنمنع المتصفح
  // من عرض شريطه التلقائي الافتراضي، ومنحتفظ فيه لحد ما نستخدمه إحنا من
  // زر مخصّص بصفحة "الرئيسية"
  const isStandaloneNow = useMemo(
    () => Boolean(window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone),
    []
  );

  useEffect(() => {
    function handleBeforeInstallPrompt(e) {
      e.preventDefault();
      setInstallPromptEvent(e);
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    function handleAppInstalled() {
      setInstallPromptEvent(null);
      setIsAppInstalled(true);
      // منحفظ "تم التثبيت" بشكل دائم بالـlocalStorage - عشان لو رجع فتح
      // رابط عادي بالمتصفح (مثلاً من مسح QR جديد) بزيارة لاحقة، نعرف إنه
      // أصلاً عنده اختصار مثبّت (مستخدمة بمنطق alreadyInstalled تحت)
      try {
        localStorage.setItem(INSTALLED_FLAG_KEY, "1");
      } catch {
        // تجاهل
      }
    }
    window.addEventListener("appinstalled", handleAppInstalled);

    // لو أصلاً فاتح التطبيق المثبّت (مش المتصفح العادي)، ما في داعي نوريه
    // زر التثبيت إطلاقاً، وكمان نأكّد العلامة الدائمة لأنه أكيد مثبّت
    if (isStandaloneNow) {
      setIsAppInstalled(true);
      try {
        localStorage.setItem(INSTALLED_FLAG_KEY, "1");
      } catch {
        // تجاهل
      }
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, [isStandaloneNow]);

  // أندرويد بس: العميل عنده اختصار مثبّت مسبقاً (زيارة سابقة) وهلق فاتح
  // الرابط من تبويب متصفح عادي (مش من جوا التطبيق المثبّت نفسه، مثلاً
  // بعد ما مسح QR من جديد) - منحاول نسلّم قرار "مين بيفتح هاد الرابط"
  // لنظام أندرويد نفسه عن طريق رابط intent:// بدل ما يضل الفتح محصور
  // جوا كروم؛ لو في WebAPK مسجّل لنفس النطاق (الحالة الطبيعية لو ثبّته
  // فعلياً من زر "ثبّت")، أندرويد بيعرضله يفتحه بالتطبيق مباشرة.
  // ⚠️ هاد اجتهاد بحدود الممكن تقنياً بس - آيفون (سفاري) ما عنده أي آلية
  // مكافئة إطلاقاً (قيد نظام أبل نفسه، مش إشي منقدر نتحايل عليه من
  // موقعنا)، وحتى بأندرويد النتيجة مش مضمونة ١٠٠٪ (بتعتمد على كروم فعلياً
  // سجّل WebAPK، وعلى تطبيق مسح الـQR نفسه إنه بيسلّم الرابط لنظام
  // التشغيل بدل ما يفتحه بمتصفح/WebView داخلي خاص فيه - أشياء برّا
  // سيطرتنا كموقع). منجرّبها مرة وحدة بس لكل تبويب (sessionStorage) عشان
  // نتجنب أي حلقة إعادة توجيه لو المحاولة رجّعت نفس الصفحة (fallback).
  useEffect(() => {
    if (isStandaloneNow || !isAndroid) return;
    let alreadyInstalled = false;
    try {
      alreadyInstalled = localStorage.getItem(INSTALLED_FLAG_KEY) === "1";
    } catch {
      return;
    }
    if (!alreadyInstalled) return;
    try {
      if (sessionStorage.getItem(PWA_HANDOFF_ATTEMPTED_KEY) === "1") return;
      sessionStorage.setItem(PWA_HANDOFF_ATTEMPTED_KEY, "1");
    } catch {
      return; // ما فينا نضمن عدم التكرار - أحسن ما نحاول أصلاً من حلقة محتملة
    }
    const current = window.location.href;
    const withoutScheme = current.replace(/^https?:\/\//, "");
    const intentUrl =
      `intent://${withoutScheme}#Intent;scheme=https;action=android.intent.action.VIEW;` +
      `category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(current)};end`;
    window.location.href = intentUrl;
  }, [isStandaloneNow, isAndroid]);

  async function handleInstallClick() {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    const { outcome } = await installPromptEvent.userChoice;
    if (outcome === "accepted") setIsAppInstalled(true);
    setInstallPromptEvent(null);
  }

  // الاشتراك بإشعارات Push - بس لما نوصل فعلياً للمحادثة (مش بشاشة
  // الترحيب) وعندنا chatId، وبس مرة وحدة لكل chatId (ما منكرر الطلب كل
  // ما يفتح التاب لو أصلاً مشترك)
  //
  // 🩹 [إصلاح إشعارات آيفون] WebKit (سفاري/آيفون) بتفرض شرطين إضافيين ما
  // كانوا متوفرين قبل: (١) ما فيه Push إطلاقاً إلا لو التطبيق "standalone"
  // (مضاف للشاشة الرئيسية فعلياً، مش مجرد تاب سفاري عادي)، و(٢) طلب
  // الإذن Notification.requestPermission() لازم ينطلق كنتيجة مباشرة
  // لضغطة/تفاعل مستخدم حقيقي - لو انطلق تلقائياً من useEffect (زي ما كان
  // صاير قبل) سفاري بيرفضه بصمت أو ما بيعرض النافذة إطلاقاً، حتى لو
  // المستخدم أصلاً مثبّت الاختصار. فهون منفصل المنطق: أندرويد/ديسكتوب
  // يضلوا يطلبوا الإذن تلقائياً زي ما كانوا (شغالين تمام أصلاً)، وآيفون
  // بس منستنى ضغطة المستخدم على البانر تحت (IOSNotificationPrompt).
  const handleLogout = useCallback(() => {
    const activeChatId = chatIdRef.current || chatId;
    try {
      localStorage.removeItem(storageKey);
      localStorage.removeItem(regInfoKey);
      if (activeChatId) {
        localStorage.removeItem(`webchat_account_cache:${activeChatId}`);
        localStorage.removeItem(`${HISTORY_CACHE_PREFIX}${activeChatId}`);
        localStorage.removeItem(`${OUTBOX_PREFIX}${activeChatId}`);
      }
      sessionStorage.removeItem(`webchat_via_qr_${slug}`);
      // Strip ?cid= and ?handoff= from the browser URL so refreshing doesn't re-authenticate
      const url = new URL(window.location.href);
      url.searchParams.delete("cid");
      url.searchParams.delete("handoff");
      if (url.toString() !== window.location.href) {
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      // Ignore storage/URL cleanup errors
    }
    try {
      socketRef.current?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    chatIdRef.current = "";
    pendingRegistrationRef.current = null;
    registrationStepRef.current = "idle";
    nameBubbleSentRef.current = false;
    phoneBubbleSentRef.current = false;
    setChatId("");
    setMessages([]);
    setRegistrationError("");
    setActiveTab("chat");
    setScreen("welcome");
  }, [slug, storageKey, regInfoKey, chatId]);

  const subscribeToPushNow = async (forcePrompt = false) => {
    if (!chatId) return false;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;

    const optedOutKey = `kyan_push_opted_out:${chatId}`;
    if (!forcePrompt && localStorage.getItem(optedOutKey) === "1") return false;

    const alreadySubscribedKey = `kyan_push_subscribed:${chatId}`;
    if (!forcePrompt && localStorage.getItem(alreadySubscribedKey)) return true;

    try {
      const publicKey = await fetchVapidPublicKey();
      if (!publicKey) return false; // السيرفر ما فيه مفاتيح VAPID مضبوطة - نتجاهل بصمت

      const permission = await Notification.requestPermission();
      if (permission !== "granted") return false;

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      await subscribeToPush({ slug, chatId, subscription: subscription.toJSON() });
      localStorage.setItem(alreadySubscribedKey, "1");
      localStorage.removeItem(optedOutKey);
      return true;
    } catch (err) {
      console.error("تعذّر تفعيل إشعارات Push:", err.message);
      return false;
    }
  };

  const unsubscribePushNow = async () => {
    if (!chatId) return;
    localStorage.setItem(`kyan_push_opted_out:${chatId}`, "1");
    localStorage.removeItem(`kyan_push_subscribed:${chatId}`);
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.ready;
        const sub = await registration.pushManager?.getSubscription();
        if (sub) {
          const endpoint = sub.endpoint;
          await sub.unsubscribe().catch(() => { });
          await unsubscribeFromPush({ slug, endpoint }).catch(() => { });
        }
      }
    } catch {
      // ignore
    }
  };

  const [showIOSNotifyPrompt, setShowIOSNotifyPrompt] = useState(false);
  const [iosNotifyBusy, setIosNotifyBusy] = useState(false);

  useEffect(() => {
    if (screen !== "chat" || !chatId) return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    if (Notification.permission === "denied") return;

    const alreadySubscribedKey = `kyan_push_subscribed:${chatId}`;
    if (localStorage.getItem(alreadySubscribedKey)) return;

    if (isIOS) {
      // مش standalone (تاب سفاري عادي) - PushManager أصلاً ما بتكون
      // موجودة بهاي الحالة على آيفون فالسطر فوق كان رح يوقفنا، بس منسيبها
      // كطبقة حماية إضافية واضحة بدل الاعتماد الضمني بس. إذن ممنوح مسبقاً
      // (نادر، مثلاً كان مضبوط من قبل) - منشترك مباشرة بدون ما نحتاج ضغطة
      // جديدة. غير هيك (الحالة الشائعة: "default") - منستنى ضغطة المستخدم
      // عالبانر تحت، ما منطلب الإذن تلقائياً.
      if (!isStandaloneNow) return;
      if (Notification.permission === "granted") {
        subscribeToPushNow();
      } else {
        setShowIOSNotifyPrompt(true);
      }
      return;
    }

    // أندرويد/ديسكتوب - نفس السلوك التلقائي القديم، شغال تمام هون
    let cancelled = false;
    (async () => {
      const ok = await subscribeToPushNow();
      if (cancelled) return;
      if (!ok) return;
    })();

    return () => {
      cancelled = true;
    };
  }, [screen, chatId, slug, isIOS, isStandaloneNow]);

  async function handleEnableIOSNotifications() {
    setIosNotifyBusy(true);
    await subscribeToPushNow();
    setIosNotifyBusy(false);
    setShowIOSNotifyPrompt(false);
  }

  // التمرير الذكي لأسفل القائمة
  const scrollToBottom = (smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, botTyping]);

  const handleScroll = () => {
    if (!chatContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
    const isFarFromBottom = scrollHeight - scrollTop - clientHeight > 150;
    setShowScrollBtn(isFarFromBottom);
  };

  function handleSend() {
    const text = draft.trim();
    if (!text || !chatIdRef.current || inputLocked) return;
    const clientMsgId =
      typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    const at = new Date().toISOString();

    pushMessage({ from: "me", text, at, clientMsgId, pending: true });
    setDraft("");

    // منخزّن بالـoutbox *قبل* حتى ما نحاول نبعتها - لو النت مقطوع أو
    // اتسكرت التاب فوراً بعدها، الرسالة تضل محفوظة وبتنبعت تلقائياً أول
    // ما نرجع نتصل (شوف flushOutbox بحدث "joined")
    const list = loadOutbox(chatIdRef.current);
    list.push({ clientMsgId, text, at });
    saveOutboxList(chatIdRef.current, list);

    sendQueuedMessage({ clientMsgId, text }).then((ok) => {
      if (!ok) return; // بتضل بالـoutbox، رح تنبعت تلقائياً بمحاولة الفلاش الجاية
      const remaining = loadOutbox(chatIdRef.current).filter((e) => e.clientMsgId !== clientMsgId);
      saveOutboxList(chatIdRef.current, remaining);
      setMessages((prev) => prev.map((m) => (m.clientMsgId === clientMsgId ? { ...m, pending: false } : m)));
    });
  }

  async function handlePhotoSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !chatIdRef.current) return;

    const previewUrl = URL.createObjectURL(file);
    pushMessage({ from: "me", text: "", imagePreview: previewUrl, at: new Date().toISOString() });

    setUploadingPhoto(true);
    try {
      await uploadWebChatMealPhoto({ slug, file, chatId: chatIdRef.current });
    } catch (err) {
      // "Failed to fetch" = فشل شبكة حقيقي (أوفلاين)، مش رفض من السيرفر
      // (اللي عنده رسالة عربية واضحة من err.message أصلاً) - بهاي الحالة
      // بس منستخدم Background Sync، لأنه ما في داعي نأجّل خطأ سيرفر حقيقي
      // (مثلاً صورة كبيرة/نوع غير مدعوم) لمحاولة لاحقة رح تفشل بنفس الشكل
      const isNetworkFailure = err instanceof TypeError;
      if (isNetworkFailure) {
        try {
          const queued = await queuePhotoForBackgroundSync({
            endpoint: `${API_ORIGIN}/api/web-chat/${slug}/photo`,
            slug,
            chatId: chatIdRef.current,
            file,
          });
          pushMessage({
            from: "system",
            text: queued
              ? "النت مقطوع مؤقتاً - رح تنرفع الصورة تلقائياً أول ما يرجع النت"
              : "النت مقطوع، وما قدرنا نحفظ الصورة للمحاولة لاحقاً على هاد المتصفح - جرب ترفعها يدوياً بعد رجوع النت",
            at: new Date().toISOString(),
          });
        } catch {
          pushMessage({ from: "system", text: "تعذّر رفع الصورة، جرب مرة أخرى", at: new Date().toISOString() });
        }
      } else {
        pushMessage({ from: "system", text: err.message || "تعذّر رفع الصورة، جرب مرة أخرى", at: new Date().toISOString() });
      }
    } finally {
      setUploadingPhoto(false);
    }
  }

  const headerInitial = useMemo(
    () => (establishment?.establishmentName || earlyInfo?.name || "؟").trim().charAt(0),
    [establishment, earlyInfo]
  );

  const installBannerProps = {
    canInstall: Boolean(installPromptEvent),
    isIOS,
    isAndroid,
    isAppInstalled,
    onInstallClick: handleInstallClick,
  };

  if (screen === "welcome") {
    return (
      <ThemeContext.Provider value={THEME}>
        <WelcomeScreen
          slug={slug}
          onSubmit={handleWelcomeSubmit}
          onAuthSuccess={handleAuthSuccess}
          // 🔄 [تراجع مقصود] كنا نمرر null هون عن قصد لمنع التثبيت قبل
          // خلاص التسجيل (شوف الشرح المطوّل جوا WelcomeScreen نفسها) -
          // هلق بطلب صريح رجّعنا تمرير installBannerProps الحقيقية عشان
          // البانر يظهر بكل الشاشات. الخطر المعروف (فقدان إشارة QR على
          // آيفون لو انثبّت من هون) موثّق بالتعليق جوا WelcomeScreen.
          installBannerProps={installBannerProps}
          logoUrl={establishment?.establishmentLogo || earlyInfo?.logoUrl}
          establishmentName={establishment?.establishmentName || earlyInfo?.name}
          externalError={registrationError}
        />
      </ThemeContext.Provider>
    );
  }

  if (screen === "needQr") {
    return (
      <ThemeContext.Provider value={THEME}>
        <NeedQrScreen slug={slug} />
      </ThemeContext.Provider>
    );
  }

  if (screen === "registering") {
    return (
      <ThemeContext.Provider value={THEME}>
        <RegisteringScreen
          name={welcomeName}
          logoUrl={establishment?.establishmentLogo || earlyInfo?.logoUrl}
          establishmentName={establishment?.establishmentName || earlyInfo?.name}
        />
      </ThemeContext.Provider>
    );
  }

  // 🩹 [إصلاح] شاشة تحميل بسيطة لعميل راجع (chatId محفوظ من زيارة
  // سابقة) لحد ما يتأكد السيرفر إنه حسابه لسا موجود - شوف شرح "verifying"
  // بتعريف "screen" فوق. بدون هاي الشاشة كنا نفتح واجهة المحادثة الكاملة
  // فوراً وبعدين نرجعها فجأة لشاشة التسجيل لو الحساب طلع محذوف - فلاش
  // مربك لثوانٍ.
  if (screen === "verifying") {
    return <InitialLoadingScreen />;
  }

  return (
    <ThemeContext.Provider value={THEME}>
      <div
        dir="rtl"
        style={{
          height: "100dvh",
          display: "flex",
          flexDirection: "column",
          background: THEME.bgChat,
          fontFamily: "'IBM Plex Sans Arabic', sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <InstallBanner {...installBannerProps} establishmentName={establishment?.establishmentName} />
        <IOSNotificationPrompt show={showIOSNotifyPrompt} busy={iosNotifyBusy} onEnableClick={handleEnableIOSNotifications} />
        <OfflineBanner connectionState={connectionState} hasChatFooter={activeTab === "chat"} />
        {storageUnavailable && (
          <div
            style={{
              position: "fixed",
              top: "calc(env(safe-area-inset-top, 0px) + 8px)",
              left: 12,
              right: 12,
              zIndex: 60,
              textAlign: "center",
              fontSize: 12,
              fontWeight: 600,
              color: "#7C2D12",
              background: "#FEF3C7",
              border: "1px solid #FCD34D",
              borderRadius: 12,
              padding: "8px 14px",
            }}
          >
            ⚠️ متصفحك بوضع تصفح خاص - ميزة "حفظ الرسائل تلقائياً عند انقطاع النت" مش شغالة هلق. لا تسكر الصفحة وانت أوفلاين.
          </div>
        )}
        {/* 🩹 [Change] رسالة "أنت غير متصل حالياً - هاي آخر نسخة محفوظة" اتشالت
          من الواجهة بناءً على طلب صريح (مزعجة للعميل) - بس isOfflineFallback
          نفسها ضلت زي ما هي وبتشتغل عادي (شوف setIsOfflineFallback فوق):
          لسا بيتم تحميل آخر نسخة محفوظة من المحادثة محلياً لما يفشل الاتصال،
          بس من غير ما نعرض أي بانر/نص للعميل عن هالشي. */}
        {/* تذكير مسح QR بعد ١٢ ساعة كان نص/بانر، وبعدين صار أيقونة صغيرة
          بالهيدر - اتشالت هي كمان بناءً على طلب صريح (كانت مكررة مع زر
          "امسح QR الآن" بشاشة انتهاء المحادثة تحت). هلق المدخل الوحيد
          لمسح QR من جوا الشات هو هداك الزر بس (شوف showQrRescanIcon +
          InChatQrScanner تحت). منطق قبول الزيارة نفسه (isValidQrVisit +
          VISIT_WINDOW_HOURS بالباك إند) ضل زي ما هو بدون أي تغيير */}

        {/* ----------------- الهيدر العلوي - بس بتبويب الشات ----------------- */}
        {activeTab === "chat" && (
          <header
            style={{
              background: "#075E54",
              color: "#fff",
              padding: "12px 18px",
              display: "flex",
              alignItems: "center",
              gap: 14,
              boxShadow: "0 4px 20px rgba(0,0,0,0.08)",
              zIndex: 10,
              flexShrink: 0,
            }}
          >
            <div
              style={{
                position: "relative",
                width: 44,
                height: 44,
                borderRadius: "50%",
                background: "rgba(255,255,255,0.15)",
                backdropFilter: "blur(10px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: 18,
                border: "1.5px solid rgba(255,255,255,0.2)",
                overflow: "hidden",
                flexShrink: 0,
              }}
            >
              {(establishment?.establishmentLogo || earlyInfo?.logoUrl) ? (
                <FadeInImage
                  src={resolveImageUrl(establishment?.establishmentLogo || earlyInfo?.logoUrl)}
                  alt=""
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                headerInitial
              )}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 16, letterSpacing: "-0.2px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {establishment?.establishmentName || earlyInfo?.name || "محادثة الدعم"}
              </div>
              <div style={{ fontSize: 12, opacity: 0.85, marginTop: 1, display: "flex", alignItems: "center", gap: 5 }}>
                {connectionState === "connected" && !botTyping && "متصل الآن"}
                {connectionState === "connected" && botTyping && <span style={{ color: "#A7F3D0", fontWeight: 600 }}>يكتب الآن...</span>}
                {connectionState === "connecting" && "جاري الاتصال..."}
                {connectionState === "reconnecting" && "جاري إعادت الاتصال..."}
                {connectionState === "error" && <span style={{ color: "#FCA5A5" }}>عُطل في الاتصال</span>}
              </div>
            </div>

          </header>
        )}

        {showQrScanner && (
          <InChatQrScanner slug={slug} onSuccess={handleQrRescanSuccess} onClose={() => setShowQrScanner(false)} />
        )}

        {activeTab === "home" ? (
          <>
            {usingCachedInfo && <StaleDataNotice />}
            <HomeView
              logoUrl={establishment?.establishmentLogo || earlyInfo?.logoUrl}
              establishmentName={establishment?.establishmentName || earlyInfo?.name}
              promoText={promoText}
              promotions={promotions}
              slug={slug}
              chatId={chatId}
              establishmentId={establishment?.establishmentId}
            />
          </>
        ) : activeTab === "account" ? (
          <AccountView slug={slug} chatId={chatId} onLogout={handleLogout} onEnablePush={() => subscribeToPushNow(true)} onDisablePush={unsubscribePushNow} />
        ) : activeTab === "coupons" ? (
          <CouponsView slug={slug} chatId={chatId} currencyCode={earlyInfo?.currencyCode || "ILS"} />
        ) : activeTab === "menu" ? (
          <MenuCurtainReveal
            trigger={menuOpenCount}
            THEME={THEME}
            logoUrl={establishment?.establishmentLogo || earlyInfo?.logoUrl}
            establishmentName={establishment?.establishmentName || earlyInfo?.name}
          >
            <div className="wc-scroll" style={{ flex: 1, minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
              <PublicMenu slugProp={slug} hideDialog />
            </div>
          </MenuCurtainReveal>
        ) : activeTab === "about" ? (
          <>
            {usingCachedInfo && <StaleDataNotice />}
            <DeliveryView
              deliveryWhatsAppNumber={deliveryWhatsAppNumber}
              establishmentName={establishment?.establishmentName || earlyInfo?.name}
              logoUrl={establishment?.establishmentLogo || earlyInfo?.logoUrl}
            />
          </>
        ) : (
          <>
            {/* غلاف position:relative محصور بحدود صندوق المحادثة بالضبط (مو
          الشاشة كلها) - عشان زر "النزول للأسفل" (تحت) ينحسب من جواه هو،
          مش من جوا حاوية الشاشة الكاملة زي ما كان قبل (كان بيطلع أحياناً
          خارج/فوق حدود صندوق المحادثة تبعاً لطول الفوتر/التبويبات) */}
            <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
              {/* ----------------- منطقة المحادثة ----------------- */}
              <main
                ref={chatContainerRef}
                onScroll={handleScroll}
                className="wc-scroll"
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: "20px 16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  backgroundStyle: "flat",
                  backgroundImage: `radial-gradient(rgba(0, 0, 0, 0.03) 1px, transparent 0)`,
                  backgroundSize: "24px 24px",
                }}
              >
                {connectionState === "error" && (
                  <div
                    style={{
                      textAlign: "center",
                      color: THEME.danger,
                      background: "#FEF2F2",
                      border: "1px solid #FECACA",
                      borderRadius: 14,
                      padding: "12px 18px",
                      margin: "auto",
                      maxWidth: "85%",
                      fontSize: 13.5,
                      fontWeight: 500,
                      boxShadow: "0 2px 10px rgba(0,0,0,0.02)",
                    }}
                  >
                    {errorMessage || "تعذّر فتح المحادثة، يرجى التحديث."}
                  </div>
                )}

                {messages.map((m) => {
                  if (m.from === "system") {
                    return (
                      <div
                        key={m.id}
                        style={{
                          textAlign: "center",
                          fontSize: 12,
                          color: THEME.textSecondary,
                          background: "rgba(255, 255, 255, 0.8)",
                          backdropFilter: "blur(4px)",
                          borderRadius: 20,
                          padding: "5px 14px",
                          alignSelf: "center",
                          border: `1px solid ${THEME.border}`,
                          margin: "6px 0",
                          boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
                        }}
                      >
                        {m.text}
                      </div>
                    );
                  }

                  const isMe = m.from === "me";

                  return (
                    <div
                      key={m.id}
                      style={{
                        display: "flex",
                        maxWidth: "82%",
                        marginInlineStart: isMe ? "auto" : 0,
                        marginInlineEnd: isMe ? 0 : "auto",
                        animation: "fadeIn 0.2s cubic-bezier(0, 0, 0.2, 1)",
                      }}
                    >
                      <div
                        style={{
                          background: isMe ? THEME.bubbleOut : THEME.bubbleIn,
                          borderRadius: 16,
                          borderTopRightRadius: isMe ? 4 : 16,
                          borderTopLeftRadius: isMe ? 16 : 4,
                          padding: "8px 12px 6px",
                          boxShadow: "0 2px 5px rgba(0,0,0,0.04)",
                          border: `1px solid ${isMe ? "rgba(16, 185, 129, 0.15)" : THEME.border}`,
                          minWidth: 70,
                          position: "relative",
                        }}
                      >
                        {/* [Change 5] نعرض الصورة من blob (محلي) أو من رابط الخادم (بعد ريفرش) */}
                        {(m.imagePreview || m.imageUrl) && (
                          <div style={{ borderRadius: 12, overflow: "hidden", marginBottom: m.text ? 6 : 2 }}>
                            <img loading="lazy" src={m.imagePreview || resolveImageUrl(m.imageUrl)} alt="" style={{ width: "100%", maxWidth: 260, height: "auto", display: "block" }} />
                          </div>
                        )}

                        {m.text && (
                          <div style={{ fontSize: 14.5, color: THEME.textPrimary, whiteSpace: "pre-wrap", lineHeight: 1.55, wordBreak: "break-word" }}>
                            {renderWhatsAppText(m.text)}
                          </div>
                        )}

                        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 3, marginTop: 3 }}>
                          <span style={{ fontSize: 10.5, color: THEME.textSecondary, opacity: 0.85 }}>{formatTime(m.at)}</span>
                          {isMe && (m.pending ? <PendingClockIcon color={THEME.textSecondary} /> : <CheckDoubleIcon color={THEME.headerBg} />)}
                        </div>
                      </div>

                      {/* 🆕 [تذكير شات الويب] علامة "؟!" تحت فقاعة رسالة البوت -
                  العميل ضل واقف بدون رد عليها لمدة "مدة تذكير البوت" (شوف
                  markMessageNeedsReminder بـwebChat.service.js). علامة
                  دائمة (سجل تاريخي إنه انذكر) - ما بتختفي حتى لو رد لاحقاً */}
                      {!isMe && m.needsReminder && (
                        <div
                          style={{
                            fontSize: 11.5,
                            color: THEME.textSecondary,
                            marginTop: 3,
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                            opacity: 0.85,
                          }}
                        >
                          <span>؟!</span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* كبسولة يكتب الآن */}
                {botTyping && (
                  <div style={{ display: "flex", maxWidth: "80%", marginInlineEnd: "auto" }}>
                    <div
                      style={{
                        background: THEME.bubbleIn,
                        borderRadius: 16,
                        borderTopLeftRadius: 4,
                        padding: "12px 16px",
                        boxShadow: "0 2px 5px rgba(0,0,0,0.04)",
                        border: `1px solid ${THEME.border}`,
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            background: THEME.accent,
                            display: "inline-block",
                            animation: "typing-bounce 1.4s infinite ease-in-out",
                            animationDelay: `${i * 0.2}s`,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div ref={bottomRef} />
              </main>

              {/* زر الانتقال السريع لأسفل - جوا نفس الغلاف يلي لفينا فيه main
          فوق، فـbottom/left هون محسوبين نسبةً لحدود صندوق المحادثة نفسه
          بالضبط، مش الشاشة كلها */}
              {showScrollBtn && (
                <button
                  onClick={() => scrollToBottom()}
                  aria-label="النزول للأسفل"
                  style={{
                    position: "absolute",
                    bottom: 16,
                    left: 16,
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    background: "#fff",
                    border: `1px solid ${THEME.border}`,
                    boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    color: THEME.textSecondary,
                    zIndex: 5,
                    transition: "all 0.2s ease",
                  }}
                >
                  <ArrowDownIcon />
                </button>
              )}
            </div>

            {/* ----------------- شريط الإدخال السفلي ----------------- */}
            <footer
              style={{
                padding: "10px 14px 14px",
                background: "#FFFFFF",
                borderTop: `1px solid ${THEME.border}`,
                flexShrink: 0,
              }}
            >
              {inputLocked ? (
                // [Change 2] الزيارة خلصت - بنعرض زر ماسح QR داخل الشات مباشرة
                // عشان العميل يقدر يبلّش زيارة جديدة بدون ما يطلع من التطبيق
                <div
                  style={{
                    maxWidth: 800,
                    margin: "0 auto",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 10,
                    padding: "10px 16px",
                  }}
                >
                  <div style={{ textAlign: "center", fontSize: 12.5, color: THEME.textSecondary, background: THEME.bgChat, borderRadius: 14, padding: "10px 14px", lineHeight: 1.8, width: "100%" }}>
                    نتمنى أن نراك قريبًا في {establishment?.establishmentName || earlyInfo?.name || "المحل"}، ولا تنسَ مسح رمز QR في زيارتك القادمة
                  </div>
                  {/* 🩹 [إصلاح] زر "امسح QR الآن" هلق بيظهر بس بعد ما تعدي نفس
                نافذة الـ١٢ ساعة يلي الباك إند فعلياً بيتحقق منها (شوف
                VISIT_WINDOW_MS بـwhatsapp.service.js) - نفس شرط showQrRescanIcon
                يلي بيتحكم بأيقونة الهيدر. قبل هالإصلاح كان الزر يظهر فوراً
                لحظة ما تخلص الزيارة (chatLocked=true) بغض النظر عن الوقت -
                فالعميل كان يقدر يمسح QR فوراً بس أي زيارة جديدة كانت أصلاً
                رح ترفض من الباك إند (لأنه لسا ضمن نفس نافذة الـ١٢ ساعة)
                بدون أي تفسير واضح إله ليش. */}
                  {showQrRescanIcon && (
                    <button
                      onClick={() => setShowQrScanner(true)}
                      style={{
                        border: `2px solid ${THEME.headerBg || "#075E54"}`,
                        borderRadius: 14,
                        padding: "10px 22px",
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: THEME.headerBg || "#075E54",
                        background: "transparent",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 7,
                      }}
                    >
                      <QrCodeScannerIcon style={{ fontSize: 18 }} /> امسح QR الآن
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ display: "flex", alignItems: "flex-end", gap: 8, maxWidth: 800, margin: "0 auto" }}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelected}
                    style={{ display: "none" }}
                  />

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={connectionState !== "connected" || uploadingPhoto}
                    aria-label="ارفع صورة"
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 14,
                      border: "none",
                      background: THEME.bgChat,
                      color: THEME.headerBg,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: connectionState === "connected" && !uploadingPhoto ? "pointer" : "not-allowed",
                      flexShrink: 0,
                      opacity: uploadingPhoto ? 0.5 : 1,
                      transition: "background 0.2s ease, transform 0.1s ease",
                    }}
                  >
                    <CameraIcon />
                  </button>

                  <div
                    style={{
                      flex: 1,
                      background: THEME.bgChat,
                      borderRadius: 16,
                      padding: "4px 14px",
                      display: "flex",
                      alignItems: "center",
                      border: `1px solid ${THEME.border}`,
                    }}
                  >
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder={inputLocked ? "انتهت المحادثة - امسح QR لزيارة جديدة" : connectionState === "connected" ? "اكتب رسالتك..." : "بانتظار الاتصال..."}
                      disabled={connectionState !== "connected" || inputLocked}
                      rows={1}
                      style={{
                        width: "100%",
                        border: "none",
                        outline: "none",
                        background: "transparent",
                        fontSize: 16,
                        fontFamily: "inherit",
                        resize: "none",
                        maxHeight: 100,
                        padding: "8px 0",
                        color: THEME.textPrimary,
                      }}
                    />
                  </div>

                  <button
                    onClick={handleSend}
                    disabled={connectionState !== "connected" || !draft.trim() || inputLocked}
                    aria-label="إرسال"
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 14,
                      border: "none",
                      background: draft.trim() && connectionState === "connected" ? THEME.accent : "#E5E7EB",
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: draft.trim() && connectionState === "connected" ? "pointer" : "default",
                      flexShrink: 0,
                      transition: "all 0.2s ease",
                      transform: draft.trim() ? "scale(1)" : "scale(0.96)",
                    }}
                  >
                    <SendIcon />
                  </button>
                </div>
              )}
            </footer>
          </>
        )}

        {/* ----------------- شريط تبويبات سفلي (الشات / حسابي) ----------------- */}
        <nav
          style={{
            display: "flex",
            borderTop: `1px solid ${THEME.border}`,
            background: "#fff",
            flexShrink: 0,
            paddingBottom: "env(safe-area-inset-bottom, 0px)",
          }}
        >
          {/* حجم ووزن الخط (strokeWidth) موحّد صراحة لكل الأيقونات الست هون
            - كل أيقونة إلها حجم افتراضي مختلف شوي بأماكن استخدامها التانية
            بالصفحة (شوف تعريف كل واحدة فوق)، فـsize={21} strokeWidth={2}
            هون بيلغي/يوحّد هاد الاختلاف تحديداً بالشريط السفلي بس، بدون ما
            يأثر على شكلها بباقي الصفحة. (fontSize="medium" اللي كانت
            موجودة قبل هيك ما كانت بتعمل شي أصلاً - مكوّنات SVG مخصصة مش
            بتستقبل هاد الـprop) */}
          {[
            { key: "home", label: "الرئيسية", icon: <HomeIcon size={21} strokeWidth={2} /> },
            { key: "chat", label: "الرسائل", icon: <ChatIcon size={21} strokeWidth={2} /> },
            { key: "menu", label: "المنيو", icon: <ListOutlinedIcon style={{ fontSize: 21 }} /> },
            { key: "coupons", label: "الهدايا", icon: <TicketIcon size={21} strokeWidth={2} /> },
            ...(deliveryEnabled ? [{ key: "about", label: "ديلفري", icon: <DirectionsBikeOutlinedIcon style={{ fontSize: 21 }} /> }] : []),
            { key: "account", label: "حسابي", icon: <PersonIcon size={21} strokeWidth={2} /> },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => {
                setActiveTab(tab.key);
                if (tab.key === "menu") setMenuOpenCount((n) => n + 1);
              }}
              style={{
                flex: 1,
                border: "none",
                background: "transparent",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 3,
                padding: "9px 0 8px",
                cursor: "pointer",
                color: activeTab === tab.key ? THEME.accent : THEME.textSecondary,
                fontWeight: activeTab === tab.key ? 700 : 500,
                transition: "color 0.15s ease",
              }}
            >
              {tab.icon}
              <span style={{ fontSize: 11.5 }}>{tab.label}</span>
            </button>
          ))}
        </nav>
        <div style={{ textAlign: "center", fontSize: 10, color: THEME.textSecondary, opacity: 0.6, padding: "4px 0 6px", paddingBottom: "calc(6px + env(safe-area-inset-bottom, 0px))", background: "#fff" }}>
          تطوير Kyan — © {CURRENT_YEAR} جميع الحقوق محفوظة
        </div>

        {/* ----------------- Keyframes Styles ----------------- */}
        <style>{`
        @keyframes typing-bounce {
          0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
          40% { transform: scale(1); opacity: 1; }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        textarea::placeholder {
          color: #9CA3AF;
        }
        ${SCROLLBAR_HIDE_CSS}
      `}</style>
      </div>
    </ThemeContext.Provider>
  );
}