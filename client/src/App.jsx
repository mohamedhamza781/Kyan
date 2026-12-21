import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { ProtectedRoute } from "./auth/ProtectedRoute";

// كل الصفحات كانت قبل هيك بـimport عادي (فوري) - يعني كل زيارة للموقع
// (حتى لصفحة تسجيل الدخول بس) كانت تحمّل كود كل صفحات الداشبورد كامل
// دفعة وحدة بأول تحميل (ملف JS واحد ضخم). هلق كل صفحة بملفها المنفصل
// وما بتنحمّل إلا لما المستخدم فعلياً يزورها (code splitting)، فأول تحميل
// للموقع صار أخف وأسرع بكثير - خصوصاً لصفحة المنيو العامة وشات الويب
// (يفتحهم زبون خارجي مباشرة، أهم حاجة يكونوا سريعين).
const DashboardLayout = lazy(() => import("./layouts/DashboardLayout"));
const SuperAdmin = lazy(() => import("./pages/SuperAdmin"));
const PlatformCampaigns = lazy(() => import("./pages/PlatformCampaigns"));
const Users = lazy(() => import("./pages/Users"));
const ManualWhatsAppConnection = lazy(() => import("./pages/ManualWhatsAppConnection"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Menu = lazy(() => import("./pages/Menu"));
const Customers = lazy(() => import("./pages/Customers"));
const CustomerProfile = lazy(() => import("./pages/CustomerProfile"));
const RFM = lazy(() => import("./pages/RFM"));
const Analytics = lazy(() => import("./pages/Analytics"));
const CustomerFollowUps = lazy(() => import("./pages/CustomerFollowUps"));
const VisitsAndConversations = lazy(() => import("./pages/VisitsAndConversations"));
const Branches = lazy(() => import("./pages/Branches"));
const Coupons = lazy(() => import("./pages/Coupons"));
const RewardCodes = lazy(() => import("./pages/RewardCodes"));
const LoyaltyTiers = lazy(() => import("./pages/LoyaltyTiers"));
const CustomerNotifications = lazy(() => import("./pages/CustomerNotifications"));
const Subscriptions = lazy(() => import("./pages/Subscriptions"));
const ConversationRatings = lazy(() => import("./pages/ConversationRatings"));
const Notifications = lazy(() => import("./pages/Notifications"));
const PublicMenu = lazy(() => import("./pages/PublicMenu"));
const WebChat = lazy(() => import("./pages/WebChat"));
const Login = lazy(() => import("./pages/Login"));

function PortalRedirect() {
  const { slug } = useParams();
  const location = useLocation();
  return <Navigate to={`/chat/${encodeURIComponent(slug || "")}${location.search || ""}`} replace />;
}
const Forbidden = lazy(() => import("./pages/Forbidden"));

// شاشة تحميل بسيطة بتظهر فقط لحظة انتقال لصفحة لسا ما اتحمّلت (عادةً
// أجزاء من الثانية على نت عادي، بعدها المتصفح بيخزّنها Cache ومانرجع
// نستناها تاني - شوف vite.config.js لإعدادات الـcaching)
function RouteLoadingFallback() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        fontFamily: "'Cairo', sans-serif",
        color: "#94A3B8",
      }}
    >
      <div
        style={{
          width: 36,
          height: 36,
          border: "3px solid #E2E8F0",
          borderTopColor: "#0F5C47",
          borderRadius: "50%",
          animation: "app-route-spin 0.8s linear infinite",
        }}
      />
      <style>{`@keyframes app-route-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// 🩹 [فصل الـmanifest + وسوم آيفون] الداشبورد له manifest.json ثابت
// (اسمه "كيان")، وكل منشأة إلها manifest.json ديناميكي خاص فيها (شوف
// WebChat.jsx). لازم نضيف/نحدّث وسم <link rel="manifest"> بالجافاسكربت
// هون بدل ما يكون موجود بشكل ثابت جوا index.html - وإلا أي صفحة
// /chat/:slug أو /m/:slug كانت رح تبلّش بmanifest الداشبورد الخاطئ لحد
// ما React يشتغل ويستبدله (سباق race condition كان بيسبب تثبيت اختصار
// خاطئ أحياناً). هون منتأكد إنه manifest الداشبورد بيتحط بس لما نكون
// فعلياً بصفحة داشبورد/تسجيل دخول، مش بصفحات المنشأة/المنيو العامة
// (هدول عندهم منطقهم الخاص).
//
// 🆕 نفس المشكلة بالظبط لاقيناها بـapple-touch-icon (أيقونة "إضافة
// للصفحة الرئيسية" على آيفون/Safari) وapple-mobile-web-app-title: صفحة
// WebChat.jsx بتحطهم لشعار/اسم المنشأة، بس ما بترجعهم للافتراضي لو
// العميل انتقل (تنقّل داخلي SPA، بدون ريفرش كامل) من شات المنشأة لصفحة
// تانية (مثلاً /login) - فتضل الأيقونة عالقة على شعار المنشأة القديم
// حتى وهو واقف بصفحة الداشبورد. أي "إضافة للصفحة الرئيسية" على آيفون
// بهاي الحالة بتطلع بأيقونة منشأة + محتوى داشبورد - بالظبط الخلل يلي
// صار. الحل نفسه: نرجّعهم للقيمة الافتراضية بمجرد ما نطلع من صفحات
// المنشأة/المنيو.
const DEFAULT_APPLE_TOUCH_ICON = "/icons/apple-touch-icon.png";
const DEFAULT_APPLE_WEB_APP_TITLE = "كيان";

function setMetaTag(name, content) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.name = name;
    document.head.appendChild(el);
  }
  el.content = content;
}

// المسارات الثابتة الوحيدة يلي مسموحة كـsegment أول بالرابط (مطابقة
// لنفس القائمة يلي بالراوتس تحت + reservedSlugs.js بالباك اند) - أي
// segment أول غيرهم معناه إنه صفحة منشأة عامة (kyan.app/:slug)
const RESERVED_TOP_LEVEL_SEGMENTS = ["login", "403", "users", "whatsapp-bot", "admin", "chat"];

function isTenantScopedPath(pathname) {
  if (pathname.startsWith("/chat/")) return true;
  if (pathname === "/") return false;
  const firstSegment = pathname.split("/")[1];
  return !RESERVED_TOP_LEVEL_SEGMENTS.includes(firstSegment);
}

function useDashboardManifest() {
  const location = useLocation();
  useEffect(() => {
    const isTenantScopedPage = isTenantScopedPath(location.pathname);
    if (isTenantScopedPage) return; // WebChat.jsx / PublicMenu.jsx (لو إلها منطق مشابه) بيتكفلوا فيها لحالهم

    let link = document.querySelector('link[rel="manifest"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "manifest";
      document.head.appendChild(link);
    }
    link.href = "/manifest.json";

    // إرجاع أيقونة وعنوان آيفون للافتراضي (شوف الشرح فوق) - وإلا ممكن
    // يضلوا عالقين على قيم آخر منشأة زارها العميل بنفس التاب
    let touchIcon = document.querySelector('link[rel="apple-touch-icon"]');
    if (!touchIcon) {
      touchIcon = document.createElement("link");
      touchIcon.rel = "apple-touch-icon";
      document.head.appendChild(touchIcon);
    }
    touchIcon.href = DEFAULT_APPLE_TOUCH_ICON;
    setMetaTag("apple-mobile-web-app-title", DEFAULT_APPLE_WEB_APP_TITLE);
  }, [location.pathname]);
}

export default function App() {
  useDashboardManifest();
  const location = useLocation();
  const isTenantPage = isTenantScopedPath(location.pathname);
  return (
    <Suspense fallback={isTenantPage ? null : <RouteLoadingFallback />}>
      <Routes>
        {/* تسجيل الدخول */}
        <Route path="/login" element={<Login />} />
        <Route path="/403" element={<Forbidden />} />

        {/* لوحة Super Admin — قائمة كل المنشآت، بدون شريط جانبي (ما في منشأة محدّدة بعد) */}
        <Route
          path="/"
          element={
            <ProtectedRoute role="super_admin">
              <SuperAdmin />
            </ProtectedRoute>
          }
        />
        <Route
          path="/users"
          element={
            <ProtectedRoute role="super_admin">
              <Users />
            </ProtectedRoute>
          }
        />
        <Route
          path="/platform-campaigns"
          element={
            <ProtectedRoute role="super_admin">
              <PlatformCampaigns />
            </ProtectedRoute>
          }
        />

        {/* الصفحة العامة لكل منشأة — بدون شريط جانبي أو مصادقة. مسار واحد
          فقط (kyan.app/:slug) بدون بادئة /m/. React Router v6 بيرتّب
          المسارات الثابتة (زي /login، /users) فوق المسارات الديناميكية
          هاي دايماً بغض النظر عن ترتيب التصريح، وslug المحجوزة زي "admin"
          أو "login" ممنوعة أصلاً وقت إنشاء المنشأة (شوف reservedSlugs.js
          بالباك اند) - فما في تعارض حقيقي ممكن يصير. */}
        <Route path="/:slug" element={<PublicMenu />} />

        {/* شات الويب - بديل واتساب الكامل، بدون تسجيل دخول، بنفس منطق البوت */}
        <Route path="/chat/:slug" element={<WebChat />} />
        <Route path="/portal/:slug" element={<PortalRedirect />} />

        {/* لوحة منشأة محدّدة — نفس شاشات كيان، بس مفلترة حسب :establishmentId */}
        <Route
          path="/admin/:establishmentId"
          element={
            <ProtectedRoute role="establishment_admin">
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
        <Route index element={<Dashboard />} />
        <Route path="menu" element={<Menu />} />
        <Route
          path="customers"
          element={
            <ProtectedRoute role="super_admin">
              <Customers />
            </ProtectedRoute>
          }
        />
        <Route
          path="customers/:customerId"
          element={
            <ProtectedRoute role="super_admin">
              <CustomerProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="rfm"
          element={
            <ProtectedRoute role="super_admin">
              <RFM />
            </ProtectedRoute>
          }
        />
        <Route path="points" element={<Navigate to="../coupons" replace />} />
        <Route
          path="analytics"
          element={
            <ProtectedRoute role="super_admin">
              <Analytics />
            </ProtectedRoute>
          }
        />
        <Route
          path="followups"
          element={
            <ProtectedRoute role="super_admin">
              <CustomerFollowUps />
            </ProtectedRoute>
          }
        />
        <Route
          path="visits"
          element={
            <ProtectedRoute role="super_admin">
              <VisitsAndConversations />
            </ProtectedRoute>
          }
        />
        <Route
          path="conversations"
          element={
            <ProtectedRoute role="super_admin">
              <VisitsAndConversations />
            </ProtectedRoute>
          }
        />
        <Route path="coupons" element={<Coupons />} />
        <Route path="reward-codes" element={<RewardCodes />} />
        <Route path="loyalty-tiers" element={<LoyaltyTiers />} />
        <Route path="customer-notifications" element={<CustomerNotifications />} />
        <Route path="subscriptions" element={<Subscriptions />} />
        <Route path="conversation-ratings" element={<ConversationRatings />} />
        <Route
          path="notifications"
          element={
            <ProtectedRoute role="super_admin">
              <Notifications />
            </ProtectedRoute>
          }
        />
        <Route path="branches" element={<Branches />} />
        <Route
          path="manual-whatsapp"
          element={
            <ProtectedRoute role="super_admin">
              <ManualWhatsAppConnection />
            </ProtectedRoute>
          }
        />
      </Route>
    </Routes>
    </Suspense >
  );
}