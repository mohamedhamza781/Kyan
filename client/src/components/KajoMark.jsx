export function KajoMark({ height = 34, inverted = false }) {
  return (
    <img
      src="/kyan-logo.png"
      alt="Kyan"
      style={{
        height: Math.round(height * 1.15),
        width: "auto",
        display: "block",
        objectFit: "contain",
        userSelect: "none",
        filter: inverted ? "brightness(0) invert(1)" : "none",
      }}
    />
  );
}

export const KyanMark = KajoMark;
