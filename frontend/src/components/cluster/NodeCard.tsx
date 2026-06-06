import React from "react";
import type { Node, Pod } from "../../types";
import { ResourceBar } from "../shared/ResourceBar";
import { TaintBadges, LabelBadges } from "../shared/BadgeList";
import { PodChip } from "./PodChip";
import { removeNode, deletePod } from "../../api";
import { useCluster } from "../../context/ClusterContext";

interface Props {
  node: Node;
  pods: Pod[];
  onPodClick: (pod: Pod) => void;
  onEdit: () => void;
}

export function NodeCard({ node, pods, onPodClick, onEdit }: Props) {
  const { refresh } = useCluster();

  async function handleRemoveNode() {
    if (!confirm(`Remove node ${node.id}? Running pods will be evicted.`)) return;
    await removeNode(node.id).catch(console.error);
    refresh();
  }

  async function handleDeletePod(id: string) {
    await deletePod(id).catch(console.error);
    refresh();
  }

  const nodePods = pods.filter((p) => p.nodeId === node.id && p.phase === "Running");
  const actualCpu = nodePods.reduce((sum, p) => sum + (p.actualCpu ?? 0), 0);
  const actualMem = nodePods.reduce((sum, p) => sum + (p.actualMem ?? 0), 0);
  const hasActual = nodePods.some((p) => p.usageMode);

  return (
    <div style={cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
        <div>
          <div style={{ fontWeight: 600, color: "#f1f5f9", fontSize: 14 }}>{node.id}</div>
          <LabelBadges labels={node.labels} />
          <TaintBadges taints={node.taints} />
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          <button onClick={onEdit} style={editBtnStyle} title="Edit node">✎</button>
          <button onClick={handleRemoveNode} style={removeBtnStyle} title="Remove node">×</button>
        </div>
      </div>

      <ResourceBar label="CPU rsv" used={node.usedCpu} total={node.capacity.cpu} unit="m" />
      {hasActual && <ResourceBar label="CPU act" used={actualCpu} total={node.capacity.cpu} unit="m" />}
      <ResourceBar label="Mem rsv" used={node.usedMem} total={node.capacity.memory} unit=" MiB" />
      {hasActual && <ResourceBar label="Mem act" used={actualMem} total={node.capacity.memory} unit=" MiB" />}

      <div style={{ marginTop: 10 }}>
        {nodePods.length === 0 ? (
          <div style={{ color: "#334155", fontSize: 11, textAlign: "center", padding: "8px 0" }}>no pods</div>
        ) : (
          nodePods.map((p) => (
            <PodChip key={p.id} pod={p} onClick={onPodClick} onDelete={handleDeletePod} />
          ))
        )}
      </div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: "#0f172a",
  border: "1px solid #1e293b",
  borderRadius: 8,
  padding: 14,
  minWidth: 220,
  maxWidth: 260,
};

const editBtnStyle: React.CSSProperties = {
  background: "none", border: "none", color: "#475569",
  cursor: "pointer", fontSize: 14, lineHeight: 1, padding: 0,
};
const removeBtnStyle: React.CSSProperties = {
  background: "none", border: "none", color: "#475569",
  cursor: "pointer", fontSize: 18, lineHeight: 1, padding: 0,
};
