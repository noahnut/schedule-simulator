import React from "react";
import { useCluster } from "../../context/ClusterContext";

export function Header() {
  const { state, error } = useCluster();
  const mode = state?.schedulerMode ?? "—";
  const nodeCount = state?.nodes.length ?? 0;
  const podCount = state?.pods.filter((p) => p.phase === "Running").length ?? 0;

  return (
    <div style={headerStyle}>
      <div style={{ fontWeight: 700, color: "#f1f5f9", fontSize: 15, letterSpacing: -0.5 }}>
        K8s Scheduler Simulator
      </div>
      <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
        {error && <span style={{ color: "#ef4444", fontSize: 12 }}>{error}</span>}
        <span style={stat}>{nodeCount} nodes</span>
        <span style={stat}>{podCount} running pods</span>
        <span style={modeBadge}>{mode}</span>
      </div>
    </div>
  );
}

const headerStyle: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
  padding: "10px 20px", background: "#0f172a", borderBottom: "1px solid #1e293b",
  flexShrink: 0, height: 48,
};
const stat: React.CSSProperties = { color: "#64748b", fontSize: 12 };
const modeBadge: React.CSSProperties = {
  background: "#1e3a5f", color: "#7dd3fc",
  borderRadius: 10, padding: "2px 10px", fontSize: 11, fontWeight: 500,
};
