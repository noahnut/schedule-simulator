import React from "react";
import type { Pod } from "../../types";

interface Props {
  pod: Pod;
  onClick: (pod: Pod) => void;
  onDelete: (id: string) => void;
}

const phaseColor: Record<string, string> = {
  Running: "#22c55e",
  Pending: "#f59e0b",
  Failed: "#ef4444",
};

export function PodChip({ pod, onClick, onDelete }: Props) {
  const color = phaseColor[pod.phase] ?? "#94a3b8";
  const isOwned = !!pod.ownerRef;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 3 }}>
      <button
        onClick={() => onClick(pod)}
        style={{
          flex: 1, textAlign: "left", background: "rgba(255,255,255,0.04)",
          border: `1px solid ${color}33`, borderRadius: 4, padding: "3px 8px",
          cursor: "pointer", color: "#f1f5f9", fontSize: 11,
          display: "flex", alignItems: "center", gap: 6,
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: color, flexShrink: 0 }} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pod.name}</span>
        {isOwned && <span style={{ color: "#475569", fontSize: 10, marginLeft: "auto" }}>RS</span>}
      </button>
      {!isOwned && (
        <button
          onClick={() => onDelete(pod.id)}
          style={{ background: "none", border: "none", color: "#475569", cursor: "pointer", fontSize: 14, padding: "0 4px" }}
          title="Delete pod"
        >
          ×
        </button>
      )}
    </div>
  );
}
