import React from "react";

export type EdgeRefractionMode = "push" | "absorb";

export const EdgeRefractionControl: React.FC<{
  value: EdgeRefractionMode;
  onChange: (mode: EdgeRefractionMode) => void;
  compact?: boolean;
  style?: React.CSSProperties;
}> = ({ value, onChange, compact = false, style }) => (
  <div
    role="group"
    aria-label="Modo de refracción de los bordes"
    style={{
      display: "flex",
      justifyContent: compact ? "flex-start" : "flex-end",
      alignItems: "center",
      gap: compact ? 2 : 4,
      flexWrap: compact ? "wrap" : undefined,
      minWidth: 0,
      minHeight: 28,
      color: "rgba(255,255,255,0.62)",
      fontSize: compact ? 10 : 11,
      ...style,
    }}
  >
    <span style={{ marginRight: compact ? 2 : 4 }}>Bordes</span>
    {([
      ["push", "Empujar"],
      ["absorb", "Absorber"],
    ] as const).map(([mode, label]) => (
      <button
        key={mode}
        type="button"
        aria-pressed={value === mode}
        onClick={() => onChange(mode)}
        style={{
          padding: compact ? "3px 5px" : "4px 8px",
          border: "1px solid rgba(255,255,255,0.14)",
          borderRadius: 8,
          background: value === mode
            ? "rgba(255,255,255,0.16)"
            : "rgba(255,255,255,0.04)",
          color: value === mode ? "#fff" : "rgba(255,255,255,0.58)",
          fontSize: compact ? 10 : 11,
          cursor: "pointer",
        }}
      >
        {label}
      </button>
    ))}
  </div>
);
