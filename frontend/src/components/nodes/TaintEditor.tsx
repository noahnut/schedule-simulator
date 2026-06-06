import React from "react";
import type { Taint, TaintEffect } from "../../types";

interface Props {
  taints: Taint[];
  onChange: (taints: Taint[]) => void;
}

export function TaintEditor({ taints, onChange }: Props) {
  const add = () =>
    onChange([...taints, { key: "", value: "", effect: "NoSchedule" }]);

  const remove = (i: number) => onChange(taints.filter((_, idx) => idx !== i));

  const update = (i: number, field: keyof Taint, val: string) => {
    const next = taints.map((t, idx) => (idx === i ? { ...t, [field]: val } : t));
    onChange(next);
  };

  return (
    <div>
      <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 6 }}>Taints</div>
      {taints.map((t, i) => (
        <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6, alignItems: "center" }}>
          <input style={inputStyle} placeholder="key" value={t.key} onChange={(e) => update(i, "key", e.target.value)} />
          <span style={{ color: "#475569" }}>=</span>
          <input style={inputStyle} placeholder="value" value={t.value} onChange={(e) => update(i, "value", e.target.value)} />
          <select style={selectStyle} value={t.effect} onChange={(e) => update(i, "effect", e.target.value as TaintEffect)}>
            <option value="NoSchedule">NoSchedule</option>
            <option value="PreferNoSchedule">PreferNoSchedule</option>
            <option value="NoExecute">NoExecute</option>
          </select>
          <button onClick={() => remove(i)} style={rmBtnStyle}>×</button>
        </div>
      ))}
      <button onClick={add} style={addBtnStyle}>+ Add Taint</button>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  flex: 1, background: "#1e293b", border: "1px solid #334155",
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
