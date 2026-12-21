import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import { Box, Stack, Typography, Avatar, Menu, MenuItem, ListItemIcon, Divider } from "@mui/material";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import StorefrontRoundedIcon from "@mui/icons-material/StorefrontRounded";
import CampaignRoundedIcon from "@mui/icons-material/CampaignRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import { useState } from "react";
import { KajoMark } from "./KajoMark";
import { useAuth } from "../auth/AuthContext";

const TABS = [
  { to: "/", label: "المنشآت", icon: StorefrontRoundedIcon },
  { to: "/platform-campaigns", label: "الحملات المركزية", icon: CampaignRoundedIcon },
  { to: "/users", label: "المستخدمون", icon: PeopleAltRoundedIcon },
];

export function SuperAdminHeader({ subtitle = "لوحة المنصة — Super Admin" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser, logout } = useAuth();
  const [anchorEl, setAnchorEl] = useState(null);

  const initials = (currentUser?.name || "")
    .trim()
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

  return (
    <Box
      component="header"
      sx={{
        px: { xs: 2, sm: 3, md: 4 },
        py: 1.25,
        borderBottom: "1px solid #E2E8F0",
        position: "sticky",
        top: 0,
        zIndex: (theme) => theme.zIndex.appBar,
        backgroundColor: "rgba(255, 255, 255, 0.9)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        boxShadow: "0 1px 4px rgba(15, 23, 42, 0.03)",
      }}
    >
      <Box sx={{ maxWidth: 1440, mx: "auto" }}>
        <Stack spacing={1.25}>
          {/* Top bar row */}
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
              <Box
                component={RouterLink}
                to="/"
                sx={{ display: "flex", alignItems: "center", textDecoration: "none" }}
              >
                <KajoMark height={26} />
              </Box>
              <Divider orientation="vertical" flexItem sx={{ borderColor: "#E2E8F0", display: { xs: "none", sm: "block" } }} />
              <Typography
                noWrap
                variant="caption"
                sx={{
                  color: "#64748B",
                  fontFamily: '"Cairo"',
                  fontWeight: 600,
                  fontSize: "0.8rem",
                  display: { xs: "none", sm: "block" },
                }}
              >
                {subtitle}
              </Typography>
            </Stack>

            {/* Desktop inline tabs */}
            <Stack
              direction="row"
              spacing={0.75}
              alignItems="center"
              sx={{ display: { xs: "none", md: "flex" } }}
            >
              {TABS.map(({ to, label, icon: Icon }) => {
                const active = location.pathname === to;
                return (
                  <Box
                    key={to}
                    component={RouterLink}
                    to={to}
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.75,
                      px: 1.75,
                      py: 0.75,
                      borderRadius: "10px",
                      textDecoration: "none",
                      fontFamily: '"Cairo"',
                      fontWeight: active ? 700 : 600,
                      fontSize: "0.84rem",
                      whiteSpace: "nowrap",
                      color: active ? "#FFFFFF" : "#475569",
                      backgroundColor: active ? "#0F172A" : "transparent",
                      boxShadow: active ? "0 4px 12px rgba(15, 23, 42, 0.14)" : "none",
                      transition: "all 0.18s ease",
                      "&:hover": {
                        backgroundColor: active ? "#0F172A" : "#F1F5F9",
                        color: active ? "#FFFFFF" : "#0F172A",
                      },
                    }}
                  >
                    <Icon sx={{ fontSize: 18 }} />
                    <span>{label}</span>
                  </Box>
                );
              })}
            </Stack>

            {/* User profile menu trigger */}
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              onClick={(e) => setAnchorEl(e.currentTarget)}
              sx={{
                flexShrink: 0,
                cursor: "pointer",
                px: 1,
                py: 0.5,
                borderRadius: "12px",
                border: "1px solid #E2E8F0",
                bgcolor: "#F8FAFC",
                transition: "all 0.18s ease",
                "&:hover": { borderColor: "#CBD5E1", bgcolor: "#F1F5F9" },
              }}
            >
              <Avatar
                sx={{
                  width: 30,
                  height: 30,
                  bgcolor: "#0F172A",
                  color: "#FFFFFF",
                  fontSize: "0.75rem",
                  fontFamily: '"Cairo"',
                  fontWeight: 700,
                }}
              >
                {initials || "أد"}
              </Avatar>
              <Box sx={{ textAlign: "right", display: { xs: "none", sm: "block" } }}>
                <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.8rem", lineHeight: 1.2, color: "#0F172A" }}>
                  {currentUser?.name}
                </Typography>
                <Typography variant="caption" sx={{ color: "#64748B", fontFamily: '"Cairo"', fontSize: "0.68rem", display: "block" }}>
                  سوبر أدمن
                </Typography>
              </Box>
              <KeyboardArrowDownRoundedIcon sx={{ fontSize: 18, color: "#64748B" }} />
            </Stack>

            <Menu
              anchorEl={anchorEl}
              open={Boolean(anchorEl)}
              onClose={() => setAnchorEl(null)}
              PaperProps={{
                sx: {
                  mt: 1,
                  minWidth: 180,
                  borderRadius: "14px",
                  border: "1px solid #E2E8F0",
                  boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)",
                  p: 0.5,
                },
              }}
            >
              <MenuItem
                onClick={() => {
                  setAnchorEl(null);
                  logout();
                  navigate("/login");
                }}
                sx={{
                  borderRadius: "10px",
                  fontFamily: '"Cairo"',
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  color: "error.main",
                }}
              >
                <ListItemIcon sx={{ color: "error.main", minWidth: 32 }}>
                  <LogoutRoundedIcon fontSize="small" />
                </ListItemIcon>
                تسجيل خروج
              </MenuItem>
            </Menu>
          </Stack>

          {/* Mobile / Tablet horizontal tabs */}
          <Stack
            direction="row"
            spacing={0.75}
            sx={{
              display: { xs: "flex", md: "none" },
              overflowX: "auto",
              "&::-webkit-scrollbar": { display: "none" },
              scrollbarWidth: "none",
            }}
          >
            {TABS.map(({ to, label, icon: Icon }) => {
              const active = location.pathname === to;
              return (
                <Box
                  key={to}
                  component={RouterLink}
                  to={to}
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.75,
                    px: 1.5,
                    py: 0.7,
                    borderRadius: "10px",
                    textDecoration: "none",
                    fontFamily: '"Cairo"',
                    fontWeight: active ? 700 : 600,
                    fontSize: "0.82rem",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    color: active ? "#FFFFFF" : "#475569",
                    backgroundColor: active ? "#0F172A" : "#F8FAFC",
                    border: "1px solid",
                    borderColor: active ? "#0F172A" : "#E2E8F0",
                    transition: "all 0.18s ease",
                  }}
                >
                  <Icon sx={{ fontSize: 17 }} />
                  <span>{label}</span>
                </Box>
              );
            })}
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
}
