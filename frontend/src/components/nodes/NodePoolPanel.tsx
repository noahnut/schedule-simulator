import React, { useState } from "react";
import { syncNodePool } from "../../api";
import { useCluster } from "../../context/ClusterContext";

const SIZES = ["nano", "small", "medium", "large", "xlarge"] as const;
type Size = typeof SIZES[number];

const SIZE_LABELS: Record<Size, string> = {
  nano:   "1C/2G",
  small:  "2C/4G",
  medium: "4C/8G",
  large:  "8C/16G",
  xlarge: "16C/32G",
};

export function NodePoolPanel() {
  const { refresh } = useCluster();
  const [prefix, setPrefix] = useState("worker");
  const [size, setSize] = useState<Size>("medium");
  const [count, setCount] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function applyPool(desiredCount: number) {
    if (!prefix.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await syncNodePool({ prefix: prefix.trim(), size, count: desiredCount });
      setCount(desiredCount);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={containerStyle}>
      <div style={titleStyle}>Node Pool</div>

      <div style={row}>
        <label style={labelStyle}>Prefix</label>
        <input
          style={inputStyle}
          value={prefix}
          onChange={(e) => setPrefix(e.target.value)}
          placeholder="worker"
        />
      </div>

      <div style={row}>
        <label style={labelStyle}>Size</label>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {SIZES.map((s) => (
            <button
              key={s}
              onClick={() => setSize(s)}
              title={SIZE_LABELS[s]}
              style={{ ...presetBtn, ...(size === s ? activePreset : {}) }}
            >
              {s}
            </button>
          ))}
        </div>
        <div style={{ fontSize: 11, color: "#475569", marginTop: 4 }}>{SIZE_LABELS[size]}</div>
      </div>

      <div style={row}>
        <label style={labelStyle}>Count</label>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            onClick={() => applyPool(Math.max(0, count - 1))}
            disabled={loading || count <= 0}
            style={countBtn}
          >
            −
          </button>
          <input
            type="number"
            min={0}
            value={count}
            onChange={(e) => setCount(Math.max(0, parseInt(e.target.value) || 0))}
            style={{ ...inputStyle, width: 52, textAlign: "center" }}
          />
          <button
            onClick={() => applyPool(count + 1)}
            disabled={loading}
            style={countBtn}
          >
            +
          </button>
        </div>
      </div>

      <button
        onClick={() => applyPool(count)}
        disabled={loading || !prefix.trim()}
        style={{ ...applyBtn, opacity: loading || !prefix.trim() ? 0.5 : 1 }}
      >
        {loading ? "Syncing…" : "Apply Pool"}
      </button>

      {error && <div style={errorStyle}>{error}</div>}
    </div>
  );
}

const containerStyle: React.CSSProperties = {
  borderTop: "1px solid #1e293b",
  paddingTop: 16,
  marginTop: 16,
};
const titleStyle: React.CSSProperties = {
  fontSize: 12, fontWeight: 600, color: "#94a3b8",
  textTransform: "uppercase", letterSpacing: 1, marginBottom: 12,
};
const row: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, marginBottom: 10 };
const labelStyle: React.CSSProperties = { fontSize: 12, color: "#64748b" };
const inputStyle: React.CSSProperties = {
  background: "#1e293b", border: "1px solid #334155",
  color: "#f1f5f9", borderRadius: 4, padding: "6px 10px", fontSize: 13,
};
const presetBtn: React.CSSProperties = {
  background: "#1e293b", border: "1px solid #334155", color: "#94a3b8",
  borderRadius: 4, padding: "4px 8px", fontSize: 11, cursor: "pointer",
};
const activePreset: React.CSSProperties = {
  background: "#1d4ed8", border: "1px solid #3b82f6", color: "#fff",
};
const countBtn: React.CSSProperties = {
  background: "#1e293b", border: "1px solid #334155", color: "#f1f5f9",
  borderRadius: 4, width: 30, height: 30, fontSize: 16, cursor: "pointer",
  display: "flex", alignItems: "center", justifyContent: "center",
};
const applyBtn: React.CSSProperties = {
  background: "#3b82f6", color: "#fff", border: "none",
  borderRadius: 4, padding: "8px 14px", cursor: "pointer", fontSize: 13, width: "100%",
};
const errorStyle: React.CSSProperties = { color: "#ef4444", fontSize: 12, marginTop: 6 };
