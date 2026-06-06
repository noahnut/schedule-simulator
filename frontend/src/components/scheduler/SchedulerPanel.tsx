import React from "react";
import { setSchedulerMode } from "../../api";
import { useCluster } from "../../context/ClusterContext";

const MODES: Record<string, { label: string; description: string }> = {
  "least-requested": {
    label: "Least Requested",
    description: "Spreads pods across nodes, preferring nodes with the most available CPU and memory. Default Kubernetes behavior.",
  },
  "best-fit": {
    label: "Best Fit",
    description: "Bin-packs pods onto already-used nodes first, leaving some nodes empty for burst capacity.",
  },
};

export function SchedulerPanel() {
  const { state, refresh } = useCluster();
  const mode = state?.schedulerMode ?? "least-requested";

  async function handleChange(newMode: string) {
    await setSchedulerMode(newMode).catch(console.error);
    refresh();
  }

  return (
    <div>
      <div style={sectionTitle}>Scheduler</div>
      {Object.entries(MODES).map(([key, info]) => (
        <label key={key} style={{ display: "block", marginBottom: 8, cursor: "pointer" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="radio"
              name="scheduler"
              value={key}
              checked={mode === key}
              onChange={() => handleChange(key)}
              style={{ accentColor: "#3b82f6" }}
            />
            <span style={{ color: "#f1f5f9", fontSize: 13, fontWeight: 500 }}>{info.label}</span>
          </div>
          <div style={{ color: "#64748b", fontSize: 11, marginLeft: 20, marginTop: 2 }}>{info.description}</div>
        </label>
      ))}
    </div>
  );
}

const sectionTitle: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, marginBottom: 10 };
