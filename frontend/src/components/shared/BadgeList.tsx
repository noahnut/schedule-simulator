import React from "react";
import type { Taint } from "../../types";

interface LabelBadgesProps {
  labels: Record<string, string>;
}

export function LabelBadges({ labels }: LabelBadgesProps) {
  const entries = Object.entries(labels).filter(([k]) => k !== "kubernetes.io/hostname");
  if (entries.length === 0) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
      {entries.map(([k, v]) => (
        <span key={k} style={labelStyle}>
          {k}={v}
        </span>
      ))}
    </div>
  );
}

interface TaintBadgesProps {
  taints: Taint[];
}

export function TaintBadges({ taints }: TaintBadgesProps) {
  if (!taints || taints.length === 0) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
      {taints.map((t, i) => (
        <span key={i} style={taintStyle(t.effect)}>
          {t.key}={t.value}:{t.effect}
        </span>
      ))}
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  fontSize: 10,
  padding: "1px 6px",
  borderRadius: 10,
  background: "#1e3a5f",
  color: "#7dd3fc",
  fontFamily: "monospace",
};

function taintStyle(effect: string): React.CSSProperties {
  const colors: Record<string, { bg: string; fg: string }> = {
    NoSchedule: { bg: "#450a0a", fg: "#fca5a5" },
    PreferNoSchedule: { bg: "#422006", fg: "#fdba74" },
    NoExecute: { bg: "#2d1b69", fg: "#c4b5fd" },
  };
  const c = colors[effect] ?? { bg: "#1e293b", fg: "#94a3b8" };
  return {
    fontSize: 10,
    padding: "1px 6px",
    borderRadius: 10,
    background: c.bg,
    color: c.fg,
    fontFamily: "monospace",
  };
}
