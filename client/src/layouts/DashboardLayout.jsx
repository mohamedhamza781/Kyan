import { Outlet, useLocation, useParams, useNavigate } from "react-router-dom";
import {
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  AppBar,
  Typography,
  Avatar,
  Stack,
  Chip,
  Divider,
  Menu,
  MenuItem,
  ListItemIcon as MenuItemIcon,
  IconButton,
  Tooltip,
  Badge,
  useMediaQuery,
} from "@mui/material";
import { CacheProvider } from "@emotion/react";
import { ThemeProvider, useTheme } from "@mui/material/styles";
import { rtlCache } from "../theme/rtlCache";
import { ltrCache } from "../theme/ltrCache";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import SpaceDashboardRoundedIcon from "@mui/icons-material/SpaceDashboardRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import DonutLargeRoundedIcon from "@mui/icons-material/DonutLargeRounded";
import RedeemRoundedIcon from "@mui/icons-material/RedeemRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import NotificationsNoneRoundedIcon from "@mui/icons-material/NotificationsNoneRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import RestaurantMenuRoundedIcon from "@mui/icons-material/RestaurantMenuRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import InsightsRoundedIcon from "@mui/icons-material/InsightsRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import TranslateRoundedIcon from "@mui/icons-material/TranslateRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { useState, useEffect, useMemo } from "react";
import { createBusinessMuiTheme } from "../theme/theme";
import { resolveImageUrl } from "../api/uploads";
import { notificationsApi } from "../api/notifications";
import { KajoMark } from "../components/KajoMark";
import { useAuth } from "../auth/AuthContext";

const EXPANDED_DRAWER_WIDTH = 256;
const COLLAPSED_DRAWER_WIDTH = 76;

function BusinessLogoThumb({ logoUrl, name, height = 28, maxWidth = 72 }) {
  if (logoUrl) {
    return (
      <Box
        component="img"
        src={resolveImageUrl(logoUrl)}
        alt={name || ""}
        sx={{
          maxHeight: height,
          maxWidth,
          width: "auto",
          height: "auto",
          objectFit: "contain",
          display: "block",
          flexShrink: 0,
        }}
      />
    );
  }
  const initial = (name || "م").trim().charAt(0);
  return (
    <Box
      sx={{
        width: height,
        height,
        borderRadius: "8px",
        bgcolor: "primary.main",
        color: "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 800,
        fontSize: "0.8rem",
        flexShrink: 0,
      }}
    >
      {initial}
    </Box>
  );
}

export default function DashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { establishmentId } = useParams();
  const { establishments, currentUser, logout, ensureEstablishmentDetail } = useAuth();
  const establishment = establishments.find((e) => e.id === establishmentId) ?? establishments[0];
  const base = `/admin/${establishmentId}`;

  const [dir, setDir] = useState(() => document.documentElement.dir || "rtl");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("kyan_sidebar_collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [sidebarDark, setSidebarDark] = useState(() => {
    try {
      return localStorage.getItem("kyan_sidebar_dark") === "1";
    } catch {
      return false;
    }
  });
  const [profileAnchorEl, setProfileAnchorEl] = useState(null);
  const [switcherAnchorEl, setSwitcherAnchorEl] = useState(null);
  const [notifAnchorEl, setNotifAnchorEl] = useState(null);
  const [unreadNotifs, setUnreadNotifs] = useState([]);

  const isSuperAdmin = currentUser?.role === "super_admin";
  const avatarInitials = (currentUser?.name || "")
    .trim()
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

  const outerTheme = useTheme();
  const isMobile = useMediaQuery(outerTheme.breakpoints.down("md"));
  const [mobileOpen, setMobileOpen] = useState(false);

  const drawerWidth = !isMobile && sidebarCollapsed ? COLLAPSED_DRAWER_WIDTH : EXPANDED_DRAWER_WIDTH;

  const businessTheme = useMemo(
    () => createBusinessMuiTheme(establishment, dir),
    [establishment, dir],
  );
  const primaryColor = businessTheme.palette.primary.main;

  useEffect(() => {
    if (establishmentId) ensureEstablishmentDetail?.(establishmentId);
  }, [establishmentId, ensureEstablishmentDetail]);

  useEffect(() => {
    if (!establishmentId) return;
    let cancelled = false;
    notificationsApi
      .list(establishmentId, true)
      .then((res) => {
        if (!cancelled) setUnreadNotifs(res?.notifications || []);
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [establishmentId, location.pathname]);

  useEffect(() => {
    document.body.style.removeProperty("overflow");
    document.body.style.removeProperty("padding-right");
    document.body.style.removeProperty("pointer-events");
  }, [location.pathname]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  function toggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("kyan_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  function toggleSidebarDark() {
    setSidebarDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("kyan_sidebar_dark", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = dir === "rtl" ? "ar" : "en";
  }, [dir]);

  useEffect(() => {
    return () => {
      document.documentElement.dir = "rtl";
      document.documentElement.lang = "ar";
    };
  }, []);

  function toggleDirection() {
    setDir((prev) => (prev === "ltr" ? "rtl" : "ltr"));
  }

  const ALL_NAV_ITEMS = [
    { to: base, label: dir === "ltr" ? "Overview" : "نظرة عامة", icon: SpaceDashboardRoundedIcon, end: true },
    { to: `${base}/menu`, label: dir === "ltr" ? "Menu" : "المنيو", icon: RestaurantMenuRoundedIcon },
    { to: `${base}/customers`, label: dir === "ltr" ? "Customers" : "العملاء", icon: PeopleAltRoundedIcon, superAdminOnly: true },
    { to: `${base}/followups`, label: dir === "ltr" ? "Follow-ups" : "متابعة العملاء", icon: ReceiptLongRoundedIcon, superAdminOnly: true },
    {
      to: `${base}/visits`,
      matchPaths: [`${base}/visits`, `${base}/conversations`],
      label: dir === "ltr" ? "Visits & Chats" : "الزيارات والمحادثات",
      icon: HistoryRoundedIcon,
      superAdminOnly: true,
    },
    { to: `${base}/analytics`, label: dir === "ltr" ? "Analytics" : "تحليلات", icon: InsightsRoundedIcon, superAdminOnly: true },
    { to: `${base}/rfm`, label: dir === "ltr" ? "RFM Analysis" : "تحليل RFM", icon: DonutLargeRoundedIcon, superAdminOnly: true },
    {
      to: `${base}/coupons`,
      matchPaths: [`${base}/coupons`, `${base}/points`],
      label: dir === "ltr" ? "Points & Rewards" : "النقاط والهدايا",
      icon: RedeemRoundedIcon,
    },
    { to: `${base}/subscriptions`, label: dir === "ltr" ? "Subscription" : "الاشتراك", icon: SettingsRoundedIcon },
    { to: `${base}/conversation-ratings`, label: dir === "ltr" ? "Chat Ratings" : "تقييم المحادثات", icon: HistoryRoundedIcon },
    { to: `${base}/customer-notifications`, label: dir === "ltr" ? "Customer Alerts" : "إشعارات العملاء", icon: NotificationsActiveRoundedIcon },
    { to: `${base}/loyalty-tiers`, label: dir === "ltr" ? "Loyalty Tiers" : "شرائح الولاء", icon: RedeemRoundedIcon },
    { to: `${base}/reward-codes`, label: dir === "ltr" ? "Reward Codes" : "أكواد الجوائز", icon: RedeemRoundedIcon },
    { to: `${base}/notifications`, label: dir === "ltr" ? "Notifications" : "الإشعارات", icon: NotificationsActiveRoundedIcon, superAdminOnly: true },
    { to: `${base}/manual-whatsapp`, label: dir === "ltr" ? "Manual WhatsApp" : "رقم التواصل اليدوي", icon: WhatsAppIcon, superAdminOnly: true },
    { to: `${base}/branches`, label: dir === "ltr" ? "Settings" : "الإعدادات", icon: SettingsRoundedIcon },
  ];

  const NAV_ITEMS = isSuperAdmin ? ALL_NAV_ITEMS : ALL_NAV_ITEMS.filter((item) => !item.superAdminOnly);
  const isNavItemActive = (item) => {
    if (item.end) return location.pathname === item.to;
    if (item.matchPaths) return item.matchPaths.some((p) => location.pathname.startsWith(p));
    return location.pathname.startsWith(item.to);
  };
  const activeItem = NAV_ITEMS.find(isNavItemActive);
  const canSwitchBusiness = establishments.length > 1;

  const drawerContent = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
      {/* Kayan Platform Identity + Desktop Collapse Toggle */}
      <Toolbar
        sx={{
          px: sidebarCollapsed && !isMobile ? 1.5 : 2.5,
          pt: "env(safe-area-inset-top, 0px)",
          minHeight: "64px !important",
          justifyContent: sidebarCollapsed && !isMobile ? "center" : "space-between",
        }}
      >
        {!(sidebarCollapsed && !isMobile) && (
          <Box
            onClick={
              isSuperAdmin
                ? () => {
                  setMobileOpen(false);
                  navigate("/");
                }
                : undefined
            }
            sx={{ cursor: isSuperAdmin ? "pointer" : "default", display: "flex", alignItems: "center" }}
          >
            <KajoMark height={28} inverted={sidebarDark} />
          </Box>
        )}
        {!isMobile && (
          <Tooltip title={sidebarCollapsed ? (dir === "ltr" ? "Expand" : "توسيع القائمة") : (dir === "ltr" ? "Collapse" : "طي القائمة")}>
            <IconButton
              size="small"
              onClick={toggleSidebarCollapse}
              sx={{
                color: sidebarDark ? "rgba(255,255,255,0.75)" : "#475569",
                bgcolor: sidebarDark ? "rgba(255,255,255,0.08)" : "#F1F5F9",
                borderRadius: "8px",
                "&:hover": {
                  bgcolor: sidebarDark ? "rgba(255,255,255,0.16)" : "#E2E8F0",
                  color: sidebarDark ? "#FFFFFF" : "#0F172A",
                },
              }}
            >
              {sidebarCollapsed
                ? dir === "rtl"
                  ? <ChevronLeftRoundedIcon fontSize="small" />
                  : <ChevronRightRoundedIcon fontSize="small" />
                : dir === "rtl"
                  ? <ChevronRightRoundedIcon fontSize="small" />
                  : <ChevronLeftRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}
      </Toolbar>

      <Divider sx={{ borderColor: sidebarDark ? "rgba(255,255,255,0.08)" : "#E2E8F0" }} />

      {isSuperAdmin && !(sidebarCollapsed && !isMobile) && (
        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          onClick={() => {
            setMobileOpen(false);
            navigate("/");
          }}
          sx={{
            mx: 2.5,
            mt: 1.5,
            mb: 0.5,
            cursor: "pointer",
            color: sidebarDark ? "rgba(255,255,255,0.65)" : "#64748B",
            fontSize: "0.76rem",
            fontWeight: 600,
            transition: "color 0.2s ease",
            "&:hover": { color: sidebarDark ? "#FFFFFF" : "#0F172A" },
          }}
        >
          ← {dir === "ltr" ? "All Businesses" : "كل المنشآت"}
        </Stack>
      )}

      <List
        sx={{
          px: sidebarCollapsed && !isMobile ? 1.2 : 1.75,
          py: 2,
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
          scrollBehavior: "smooth",
          WebkitOverflowScrolling: "touch",
          overscrollBehavior: "contain",
          scrollbarWidth: "none",
          msOverflowStyle: "none",
          "&::-webkit-scrollbar": {
            display: "none",
            width: 0,
            height: 0,
          },
          "&::-webkit-scrollbar-track, &::-webkit-scrollbar-thumb, &::-webkit-scrollbar-button": {
            display: "none",
          },
        }}
      >
        {NAV_ITEMS.map((item) => {
          const { to, label, icon: Icon } = item;
          const isActive = isNavItemActive(item);
          const itemButton = (
            <ListItemButton
              key={to}
              onClick={() => {
                setMobileOpen(false);
                navigate(to);
              }}
              sx={{
                borderRadius: "12px",
                mb: 0.6,
                px: sidebarCollapsed && !isMobile ? 1.2 : 1.75,
                py: 1,
                justifyContent: sidebarCollapsed && !isMobile ? "center" : "flex-start",
                color: isActive ? "#FFFFFF" : sidebarDark ? "#FFFFFF" : "#0F172A",
                backgroundColor: isActive ? primaryColor : "transparent",
                boxShadow: isActive ? "0 4px 12px rgba(15, 23, 42, 0.12)" : "none",
                transition: "all 0.2s ease",
                "& .MuiListItemIcon-root": {
                  color: isActive ? "#FFFFFF" : sidebarDark ? "rgba(255,255,255,0.78)" : "#475569",
                  minWidth: sidebarCollapsed && !isMobile ? 0 : 34,
                  justifyContent: "center",
                },
                "&:hover": {
                  backgroundColor: isActive
                    ? primaryColor
                    : sidebarDark
                      ? "rgba(255,255,255,0.08)"
                      : "#F1F5F9",
                  color: isActive ? "#FFFFFF" : sidebarDark ? "#FFFFFF" : "#0F172A",
                  "& .MuiListItemIcon-root": {
                    color: isActive ? "#FFFFFF" : sidebarDark ? "#FFFFFF" : "#0F172A",
                  },
                },
              }}
            >
              <ListItemIcon>
                <Icon sx={{ fontSize: 20 }} />
              </ListItemIcon>
              {!(sidebarCollapsed && !isMobile) && (
                <ListItemText
                  primaryTypographyProps={{
                    fontSize: "0.85rem",
                    fontWeight: isActive ? 700 : 500,
                    noWrap: true,
                  }}
                >
                  {label}
                </ListItemText>
              )}
            </ListItemButton>
          );

          return sidebarCollapsed && !isMobile ? (
            <Tooltip key={to} title={label} placement={dir === "rtl" ? "left" : "right"}>
              {itemButton}
            </Tooltip>
          ) : (
            itemButton
          );
        })}
      </List>
    </Box>
  );

  const paperSx = {
    width: drawerWidth,
    boxSizing: "border-box",
    backgroundColor: sidebarDark ? "#000000" : "#FFFFFF",
    color: sidebarDark ? "#FFFFFF" : "#0F172A",
    border: "none",
    borderInlineEnd: `1px solid ${sidebarDark ? "rgba(255,255,255,0.12)" : "#E2E8F0"}`,
    borderRadius: 0,
    boxShadow: "none",
    transition: "width 0.2s ease, background-color 0.2s ease, color 0.2s ease",
    overflow: "hidden",
    scrollbarWidth: "none",
    msOverflowStyle: "none",
    "&::-webkit-scrollbar": {
      display: "none",
      width: 0,
      height: 0,
    },
  };

  return (
    <CacheProvider value={dir === "ltr" ? ltrCache : rtlCache}>
      <ThemeProvider theme={businessTheme}>
        <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
          {/* Compact Enterprise Top Bar */}
          <AppBar
            position="fixed"
            elevation={0}
            sx={{
              width: { xs: "100%", md: `calc(100% - ${drawerWidth}px)` },
              transition: "width 0.2s ease",
              background: "rgba(255, 255, 255, 0.88)",
              backdropFilter: "blur(14px)",
              WebkitBackdropFilter: "blur(14px)",
              color: "text.primary",
              border: "none",
              borderRadius: 0,
              borderBottom: "1px solid #E2E8F0",
              boxShadow: "0 1px 4px rgba(15, 23, 42, 0.03)",
              paddingTop: "env(safe-area-inset-top, 0px)",
            }}
          >
            <Toolbar sx={{ justifyContent: "space-between", px: { xs: 1.5, sm: 3 }, minHeight: "64px !important", gap: 1.5 }}>
              {/* Left / Start: Mobile Menu + Business Switcher + Active Page */}
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
                {isMobile && (
                  <IconButton onClick={() => setMobileOpen(true)} sx={{ color: "text.primary", flexShrink: 0 }} aria-label="فتح القائمة">
                    <MenuRoundedIcon />
                  </IconButton>
                )}

                {/* Current Business Identity & Switcher */}
                <Stack
                  direction="row"
                  spacing={1.25}
                  alignItems="center"
                  onClick={canSwitchBusiness ? (e) => setSwitcherAnchorEl(e.currentTarget) : undefined}
                  sx={{
                    px: 1.25,
                    py: 0.6,
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    bgcolor: "#F8FAFC",
                    cursor: canSwitchBusiness ? "pointer" : "default",
                    minWidth: 0,
                    transition: "border-color 0.2s ease, background-color 0.2s ease",
                    "&:hover": canSwitchBusiness ? { borderColor: primaryColor, bgcolor: "#FFFFFF" } : undefined,
                  }}
                >
                  <BusinessLogoThumb logoUrl={establishment?.logoUrl} name={establishment?.name} height={28} maxWidth={72} />
                  <Typography
                    noWrap
                    sx={{
                      fontWeight: 700,
                      fontSize: { xs: "0.85rem", sm: "0.92rem" },
                      color: "text.primary",
                      maxWidth: { xs: 110, sm: 180 },
                    }}
                  >
                    {establishment?.name ?? "..."}
                  </Typography>
                  {canSwitchBusiness && <KeyboardArrowDownRoundedIcon fontSize="small" sx={{ color: "text.secondary", flexShrink: 0 }} />}
                </Stack>

                <Divider orientation="vertical" flexItem sx={{ display: { xs: "none", sm: "block" }, my: 1.5, borderColor: "#E2E8F0" }} />

                <Typography
                  noWrap
                  sx={{
                    display: { xs: "none", sm: "block" },
                    fontWeight: 700,
                    fontSize: "0.95rem",
                    color: "text.secondary",
                  }}
                >
                  {activeItem?.label ?? ""}
                </Typography>
              </Stack>

              {/* Right / End: Notifications + Language + Admin Profile */}
              <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
                <Tooltip title={sidebarDark ? (dir === "ltr" ? "Light Sidebar" : "الوضع الفاتح للقائمة") : (dir === "ltr" ? "Dark Sidebar" : "الوضع الداكن للقائمة")}>
                  <IconButton
                    size="small"
                    onClick={toggleSidebarDark}
                    sx={{
                      color: sidebarDark ? primaryColor : "text.secondary",
                      border: "1px solid #E2E8F0",
                      borderRadius: "10px",
                      width: 36,
                      height: 36,
                      "&:hover": { color: primaryColor, borderColor: primaryColor },
                    }}
                  >
                    {sidebarDark ? <LightModeRoundedIcon fontSize="small" /> : <DarkModeRoundedIcon fontSize="small" />}
                  </IconButton>
                </Tooltip>

                <Tooltip title={dir === "ltr" ? "Notifications" : "الإشعارات"}>
                  <IconButton
                    size="small"
                    onClick={(e) => setNotifAnchorEl(e.currentTarget)}
                    sx={{
                      color: "text.secondary",
                      border: "1px solid #E2E8F0",
                      borderRadius: "10px",
                      width: 36,
                      height: 36,
                      "&:hover": { color: primaryColor, borderColor: primaryColor },
                    }}
                  >
                    <Badge badgeContent={unreadNotifs.length} color="primary" max={9}>
                      <NotificationsNoneRoundedIcon fontSize="small" />
                    </Badge>
                  </IconButton>
                </Tooltip>

                <Tooltip title={dir === "ltr" ? "Switch Language" : "تبديل اللغة"}>
                  <IconButton
                    size="small"
                    onClick={toggleDirection}
                    sx={{
                      color: "text.primary",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      border: "1px solid #E2E8F0",
                      borderRadius: "10px",
                      px: 1.1,
                      height: 36,
                      gap: 0.5,
                      "&:hover": { borderColor: primaryColor, color: primaryColor },
                    }}
                  >
                    <TranslateRoundedIcon sx={{ fontSize: 16 }} />
                    <span>{dir === "ltr" ? "AR" : "EN"}</span>
                  </IconButton>
                </Tooltip>

                <Avatar
                  onClick={(e) => setProfileAnchorEl(e.currentTarget)}
                  sx={{
                    width: 36,
                    height: 36,
                    bgcolor: primaryColor,
                    color: "#FFFFFF",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    transition: "transform 0.2s ease, box-shadow 0.2s ease",
                    "&:hover": {
                      transform: "scale(1.04)",
                      boxShadow: "0 4px 12px rgba(15, 23, 42, 0.15)",
                    },
                  }}
                >
                  {avatarInitials || "أد"}
                </Avatar>
              </Stack>
            </Toolbar>
          </AppBar>

          {/* Business Switcher Menu */}
          <Menu
            anchorEl={switcherAnchorEl}
            open={Boolean(switcherAnchorEl)}
            onClose={() => setSwitcherAnchorEl(null)}
            PaperProps={{
              sx: {
                borderRadius: "14px",
                p: 0.75,
                mt: 1,
                minWidth: 230,
                boxShadow: "0 12px 32px rgba(15, 23, 42, 0.12)",
              },
            }}
          >
            <Typography variant="caption" sx={{ px: 1.5, py: 0.75, display: "block", color: "text.secondary", fontWeight: 700 }}>
              {dir === "ltr" ? "Switch Business" : "تبديل المنشأة"}
            </Typography>
            {establishments.map((est) => {
              const isCurrent = est.id === establishment?.id;
              return (
                <MenuItem
                  key={est.id}
                  selected={isCurrent}
                  onClick={() => {
                    setSwitcherAnchorEl(null);
                    navigate(`/admin/${est.id}`);
                  }}
                  sx={{ borderRadius: "10px", gap: 1.25, py: 1 }}
                >
                  <BusinessLogoThumb logoUrl={est.logoUrl} name={est.name} height={24} maxWidth={48} />
                  <Typography noWrap sx={{ flex: 1, fontWeight: isCurrent ? 700 : 500, fontSize: "0.86rem" }}>
                    {est.name}
                  </Typography>
                  {isCurrent && <CheckRoundedIcon fontSize="small" color="primary" />}
                </MenuItem>
              );
            })}
          </Menu>

          {/* Notifications Menu */}
          <Menu
            anchorEl={notifAnchorEl}
            open={Boolean(notifAnchorEl)}
            onClose={() => setNotifAnchorEl(null)}
            PaperProps={{
              sx: {
                borderRadius: "14px",
                p: 1,
                mt: 1,
                width: 300,
                maxHeight: 360,
                boxShadow: "0 12px 32px rgba(15, 23, 42, 0.12)",
              },
            }}
          >
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 1, py: 0.5, mb: 0.5 }}>
              <Typography sx={{ fontWeight: 700, fontSize: "0.86rem" }}>
                {dir === "ltr" ? "Notifications" : "الإشعارات"}
              </Typography>
              <Chip size="small" label={unreadNotifs.length} color="primary" variant="outlined" />
            </Stack>
            <Divider sx={{ mb: 0.5 }} />
            {unreadNotifs.length === 0 ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", p: 2, textAlign: "center" }}>
                {dir === "ltr" ? "No unread notifications" : "لا توجد إشعارات غير مقروءة"}
              </Typography>
            ) : (
              unreadNotifs.slice(0, 5).map((n) => (
                <MenuItem
                  key={n._id || n.id}
                  onClick={() => {
                    setNotifAnchorEl(null);
                    if (isSuperAdmin) navigate(`${base}/notifications`);
                  }}
                  sx={{ borderRadius: "10px", whiteSpace: "normal", py: 1 }}
                >
                  <Typography variant="body2" sx={{ fontSize: "0.8rem" }}>
                    {n.message || n.title}
                  </Typography>
                </MenuItem>
              ))
            )}
          </Menu>

          {/* Profile Menu */}
          <Menu
            anchorEl={profileAnchorEl}
            open={Boolean(profileAnchorEl)}
            onClose={() => setProfileAnchorEl(null)}
            PaperProps={{
              sx: {
                borderRadius: "14px",
                p: 0.5,
                mt: 1,
                minWidth: 190,
                boxShadow: "0 12px 32px rgba(15, 23, 42, 0.12)",
              },
            }}
          >
            <Box sx={{ px: 1.5, py: 1 }}>
              <Typography sx={{ fontWeight: 700, fontSize: "0.88rem" }}>{currentUser?.name}</Typography>
              <Typography variant="caption" color="text.secondary">
                {isSuperAdmin ? (dir === "ltr" ? "Super Admin" : "مدير المنصة") : (dir === "ltr" ? "Business Admin" : "مدير المنشأة")}
              </Typography>
            </Box>
            <Divider sx={{ my: 0.5 }} />
            <MenuItem
              onClick={() => {
                setProfileAnchorEl(null);
                logout();
                navigate("/login");
              }}
              sx={{ borderRadius: "10px", fontWeight: 600, fontSize: "0.85rem" }}
            >
              <MenuItemIcon>
                <LogoutRoundedIcon fontSize="small" color="error" />
              </MenuItemIcon>
              {dir === "ltr" ? "Logout" : "تسجيل خروج"}
            </MenuItem>
          </Menu>

          {/* Sidebar Navigation: Mobile Temporary + Desktop Collapsible */}
          <Drawer
            variant="temporary"
            anchor="left"
            open={isMobile && mobileOpen}
            onClose={() => setMobileOpen(false)}
            transitionDuration={isMobile ? 0 : undefined}
            sx={{
              display: { xs: "block", md: "none" },
              "& .MuiDrawer-paper": { ...paperSx, width: EXPANDED_DRAWER_WIDTH },
            }}
          >
            {drawerContent}
          </Drawer>

          <Drawer
            variant="permanent"
            anchor="left"
            sx={{
              display: { xs: "none", md: "block" },
              width: drawerWidth,
              flexShrink: 0,
              transition: "width 0.2s ease",
              "& .MuiDrawer-paper": paperSx,
            }}
          >
            {drawerContent}
          </Drawer>

          {/* Main Content */}
          <Box
            component="main"
            sx={{
              flexGrow: 1,
              p: { xs: 2, sm: 3, md: 3.5 },
              width: { xs: "100%", md: `calc(100% - ${drawerWidth}px)` },
              transition: "width 0.2s ease",
              bgcolor: "background.default",
              minHeight: "100vh",
              overflowX: "hidden",
            }}
          >
            <Toolbar sx={{ mt: "env(safe-area-inset-top, 0px)", minHeight: "64px !important" }} />
            <Box sx={{ maxWidth: 1440, mx: "auto" }}>
              <Outlet />
            </Box>
          </Box>
        </Box>
      </ThemeProvider>
    </CacheProvider>
  );
}
