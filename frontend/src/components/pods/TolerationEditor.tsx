import React from "react";
import type { Toleration, TaintEffect } from "../../types";

interface Props {
  tolerations: Toleration[];
  onChange: (t: Toleration[]) => void;
}

export function TolerationEditor({ tolerations, onChange }: Props) {
  const add = () =>
    onChange([...tolerations, { key: "", operator: "Equal", value: "", effect: "" as TaintEffect }]);

  const remove = (i: number) => onChange(tolerations.filter((_, idx) => idx !== i));

  const update = (i: number, field: keyof Toleration, val: string) => {
    const next = tolerations.map((t, idx) => (idx === i ? { ...t, [field]: val } : t));
    onChange(next);
  };

  return (
    <div>
      <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 6 }}>Tolerations</div>
      {tolerations.map((t, i) => (
        <div key={i} style={{ display: "flex", gap: 4, marginBottom: 6, alignItems: "center", flexWrap: "wrap" }}>
          <input style={{ ...inputStyle, flex: 1 }} placeholder="key" value={t.key} onChange={(e) => update(i, "key", e.target.value)} />
          <select style={selectStyle} value={t.operator} onChange={(e) => update(i, "operator", e.target.value)}>
            <option value="Equal">Equal</option>
            <option value="Exists">Exists</option>
          </select>
          {t.operator === "Equal" && (
            <input style={{ ...inputStyle, flex: 1 }} placeholder="value" value={t.value} onChange={(e) => update(i, "value", e.target.value)} />
          )}
          <select style={selectStyle} value={t.effect} onChange={(e) => update(i, "effect", e.target.value)}>
            <option value="">Any</option>
            <option value="NoSchedule">NoSchedule</option>
            <option value="PreferNoSchedule">PreferNoSchedule</option>
            <option value="NoExecute">NoExecute</option>
          </select>
          <button onClick={() => remove(i)} style={rmBtnStyle}>×</button>
        </div>
      ))}
      <button type="button" onClick={add} style={addBtnStyle}>+ Add Toleration</button>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  background: "#1e293b", border: "1px solid #334155",
  color: "#f1f5f9", borderRadius: 4, padding: "4px 8px", fontSize: 12,
};
const selectStyle: React.CSSProperties = {
  background: "#1e293b", border: "1px solid #334155",
  color: "#f1f5f9", borderRadius: 4, padding: "4px 6px", fontSize: 12,
};
const rmBtnStyle: React.CSSProperties = {
  background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 16,
};
const addBtnStyle: React.CSSProperties = {
  background: "none", border: "1px dashed #334155", color: "#64748b",
  borderRadius: 4, padding: "4px 10px", fontSize: 12, cursor: "pointer",
};
