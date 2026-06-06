import React, { useState } from "react";
import type { Affinity } from "../../types";

interface Props {
  affinity: Affinity | undefined;
  onChange: (a: Affinity | undefined) => void;
}

export function AffinityEditor({ affinity, onChange }: Props) {
  const [open, setOpen] = useState(false);

  const setAffinityLabel = (selectorKey: string, selectorVal: string) => {
    if (!selectorKey) return;
    onChange({
      podAffinity: {
        requiredDuringScheduling: [
          { labelSelector: { [selectorKey]: selectorVal }, topologyKey: "kubernetes.io/hostname" },
        ],
      },
    });
  };

  const setAntiAffinityLabel = (selectorKey: string, selectorVal: string) => {
    if (!selectorKey) return;
    onChange({
      podAntiAffinity: {
        requiredDuringScheduling: [
          { labelSelector: { [selectorKey]: selectorVal }, topologyKey: "kubernetes.io/hostname" },
        ],
      },
    });
  };

  const clear = () => onChange(undefined);

  const [mode, setMode] = useState<"affinity" | "anti-affinity">("affinity");
  const [key, setKey] = useState("app");
  const [val, setVal] = useState("");

  const apply = () => {
    if (mode === "affinity") setAffinityLabel(key, val);
    else setAntiAffinityLabel(key, val);
    setOpen(false);
  };

  const summary = affinity
    ? affinity.podAffinity
      ? `Affinity: ${JSON.stringify(affinity.podAffinity.requiredDuringScheduling?.[0]?.labelSelector ?? {})}`
      : affinity.podAntiAffinity
      ? `Anti-affinity: ${JSON.stringify(affinity.podAntiAffinity.requiredDuringScheduling?.[0]?.labelSelector ?? {})}`
      : "Affinity set"
    : "None";

  return (
    <div>
      <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 6 }}>Affinity / Anti-affinity</div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span style={{ fontSize: 12, color: "#64748b", flex: 1 }}>{summary}</span>
        <button type="button" onClick={() => setOpen(true)} style={editBtnStyle}>Edit</button>
        {affinity && <button type="button" onClick={clear} style={clearBtnStyle}>Clear</button>}
      </div>

      {open && (
        <div style={panelStyle}>
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <select style={selectStyle} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="affinity">Pod Affinity (co-locate)</option>
              <option value="anti-affinity">Pod Anti-affinity (spread)</option>
            </select>
          </div>
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: "#64748b", marginBottom: 4 }}>Match pods with</div>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input style={inputStyle} placeholder="key" value={key} onChange={(e) => setKey(e.target.value)} />
              <span style={{ color: "#475569", flexShrink: 0 }}>=</span>
              <input style={inputStyle} placeholder="value" value={val} onChange={(e) => setVal(e.target.value)} />
            </div>
          </div>
          <div style={{ fontSize: 11, color: "#475569", marginBottom: 8 }}>
            topologyKey: kubernetes.io/hostname (per-node)
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={apply} style={applyBtnStyle}>Apply</button>
            <button type="button" onClick={() => setOpen(false)} style={cancelBtnStyle}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

const panelStyle: React.CSSProperties = {
  marginTop: 8, background: "#1e293b", border: "1px solid #334155",
  borderRadius: 6, padding: 12,
};
const inputStyle: React.CSSProperties = {
  flex: 1, background: "#0f172a", border: "1px solid #334155",
  color: "#f1f5f9", borderRadius: 4, padding: "4px 8px", fontSize: 12,
};
const selectStyle: React.CSSProperties = {
  flex: 1, background: "#0f172a", border: "1px solid #334155",
  color: "#f1f5f9", borderRadius: 4, padding: "4px 6px", fontSize: 12,
};
const editBtnStyle: React.CSSProperties = {
  background: "#1e3a5f", border: "1px solid #1d4ed8", color: "#7dd3fc",
  borderRadius: 4, padding: "4px 10px", fontSize: 12, cursor: "pointer",
};
const clearBtnStyle: React.CSSProperties = {
  background: "none", border: "none", color: "#ef4444", fontSize: 12, cursor: "pointer",
};
const applyBtnStyle: React.CSSProperties = {
  background: "#3b82f6", color: "#fff", border: "none",
  borderRadius: 4, padding: "6px 12px", fontSize: 12, cursor: "pointer",
};
const cancelBtnStyle: React.CSSProperties = {
  background: "none", border: "1px solid #334155", color: "#64748b",
  borderRadius: 4, padding: "6px 12px", fontSize: 12, cursor: "pointer",
};
