import { useState } from "react";
import { IconButton, Tooltip } from "@mui/material";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

/**
 * Reusable Refresh IconButton supporting:
 * 1. Normal Refresh icon
 * 2. Spin animation while refreshing
 * 3. Disabled state during refresh to prevent duplicate requests
 * 4. Automatic reset on success
 * 5. Inline error message with retry action on failure
 */
export function RefreshIconButton({
  onRefresh,
  size = "small",
  color = "inherit",
  tooltip = "تحديث",
  errorText = "تعذّر التحديث",
  sx,
  errorSx,
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleClick = async () => {
    if (refreshing || typeof onRefresh !== "function") return;
    setRefreshing(true);
    setErrorMsg("");
    try {
      await onRefresh();
    } catch (err) {
      setErrorMsg(err?.message || errorText);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <Tooltip title={refreshing ? "جاري التحديث..." : tooltip}>
        <span>
          <IconButton
            size={size}
            onClick={handleClick}
            disabled={refreshing}
            aria-label={tooltip}
            sx={{
              color,
              transition: "transform 0.2s ease, opacity 0.2s ease",
              "&.Mui-disabled": {
                color,
                opacity: 0.7,
              },
              ...sx,
            }}
          >
            <RefreshRoundedIcon
              fontSize={size === "large" ? "medium" : "small"}
              sx={{
                animation: refreshing ? "kyan-refresh-spin 0.8s linear infinite" : "none",
                "@keyframes kyan-refresh-spin": {
                  "0%": { transform: "rotate(0deg)" },
                  "100%": { transform: "rotate(360deg)" },
                },
              }}
            />
          </IconButton>
        </span>
      </Tooltip>

      {errorMsg && (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 11.5,
            color: "#EF4444",
            background: "rgba(239, 68, 68, 0.1)",
            border: "1px solid rgba(239, 68, 68, 0.25)",
            borderRadius: 999,
            padding: "2px 10px",
            fontWeight: 600,
            ...errorSx,
          }}
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={handleClick}
            style={{
              border: "none",
              background: "transparent",
              color: "#DC2626",
              fontWeight: 800,
              fontSize: 11.5,
              cursor: "pointer",
              padding: 0,
              textDecoration: "underline",
              fontFamily: "inherit",
            }}
          >
            إعادة المحاولة
          </button>
        </span>
      )}
    </div>
  );
}
