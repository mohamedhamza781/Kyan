import { Box, Typography, useTheme } from "@mui/material";

/**
 * Responsive CSS Grid container that enforces uniform column widths (minmax(0, 1fr))
 * and equal row heights (gridAutoRows: "1fr") across all StatCard instances.
 */
export function StatGrid({ children, columns = 4, sx }) {
  const mdCols = columns === 3 ? "repeat(3, minmax(0, 1fr))" : "repeat(4, minmax(0, 1fr))";
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "minmax(0, 1fr)",
          sm: "repeat(2, minmax(0, 1fr))",
          md: mdCols,
        },
        gridAutoRows: "1fr",
        gap: 2,
        alignItems: "stretch",
        ...sx,
      }}
    >
      {children}
    </Box>
  );
}

/**
 * Standardized KPI / statistic card with fixed internal slot proportions,
 * consistent padding, clamped multi-line labels/descriptions, and tabular numerals.
 */
export function StatCard({
  label,
  value,
  delta,
  urgent = false,
  unit,
  icon,
  accentColor,
  delay = 0,
  onClick,
  sx,
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const accent = accentColor || theme.palette.primary.main;
  const formattedValue = value ?? "—";

  return (
    <Box
      onClick={onClick}
      sx={{
        height: "100%",
        minHeight: 92,
        width: "100%",
        minWidth: 0,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        borderRadius: "14px",
        p: 2,
        textAlign: "start",
        cursor: onClick ? "pointer" : "default",
        background: isDark ? "rgba(255, 255, 255, 0.04)" : "#FFFFFF",
        border: `1px solid ${isDark ? "rgba(255,255,255,0.08)" : "#E2E8F0"}`,
        boxShadow: isDark
          ? "0 2px 12px rgba(0,0,0,0.3)"
          : "0 1px 3px rgba(15, 23, 42, 0.04)",
        transition: "transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease",
        willChange: "transform, box-shadow",

        // Keep fadeUp animation separated from hover state
        opacity: 0,
        animation: "fadeUp 0.35s ease forwards",
        animationDelay: `${delay * 0.05}s`,

        "@keyframes fadeUp": {
          "0%": { opacity: 0, transform: "translateY(8px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },

        "&:hover": {
          transform: onClick ? "translateY(-2px)" : "none",
          borderColor: onClick ? accent : (isDark ? "rgba(255,255,255,0.14)" : "#CBD5E1"),
          boxShadow: isDark
            ? "0 8px 24px rgba(0,0,0,0.38)"
            : "0 6px 18px rgba(15, 23, 42, 0.07)",
        },
        ...sx,
      }}
    >
      {/* Slot 1: Header (optional icon + clamped 2-line title) */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.25,
          mb: 0.75,
          minWidth: 0,
        }}
      >
        {icon && (
          <Box
            sx={{
              width: 32,
              height: 32,
              borderRadius: "10px",
              background: `${accent}18`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: accent,
              flexShrink: 0,
            }}
          >
            {icon}
          </Box>
        )}
        <Typography
          title={typeof label === "string" ? label : undefined}
          sx={{
            fontFamily: '"Cairo", "Inter", sans-serif',
            fontSize: "0.8rem",
            fontWeight: 600,
            lineHeight: 1.35,
            color: "text.secondary",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            textOverflow: "ellipsis",
            minWidth: 0,
            flex: 1,
            alignContent: "center",
          }}
        >
          {label}
        </Typography>
      </Box>

      {/* Slot 2: Main numerical value + optional unit */}
      <Box
        sx={{
          display: "flex",
          alignItems: "baseline",
          gap: 0.75,
          minWidth: 0,
          my: 0.25,
        }}
      >
        <Typography
          title={String(formattedValue)}
          sx={{
            fontFamily: '"Cairo", "Inter", sans-serif',
            fontSize: "clamp(1.2rem, 1.75vw, 1.5rem)",
            fontWeight: 800,
            lineHeight: 1.15,
            fontVariantNumeric: "tabular-nums",
            color: "text.primary",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            minWidth: 0,
          }}
        >
          {formattedValue}
        </Typography>
        {unit && (
          <Typography
            sx={{
              fontSize: "0.8rem",
              fontWeight: 600,
              color: "text.secondary",
              fontFamily: '"Cairo", "Inter", sans-serif',
              flexShrink: 0,
              whiteSpace: "nowrap",
            }}
          >
            {unit}
          </Typography>
        )}
      </Box>

      {delta ? (
        <Typography
          title={typeof delta === "string" ? delta : undefined}
          sx={{
            mt: 0.75,
            fontFamily: '"Cairo", "Inter", sans-serif',
            fontSize: "0.73rem",
            lineHeight: 1.35,
            color: urgent ? "#EF4444" : "text.secondary",
            fontWeight: urgent ? 700 : 400,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {delta}
        </Typography>
      ) : null}
    </Box>
  );
}
