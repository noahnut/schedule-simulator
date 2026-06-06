import React, { useState, useEffect, useRef } from "react";
import type { Pod } from "../../types";
import { useCluster } from "../../context/ClusterContext";
import { NodeCard } from "./NodeCard";
import { NodeEditor } from "../nodes/NodeEditor";
import { PodDetail } from "../pods/PodDetail";

const CARD_W = 280;
const CARD_H = 260; // fallback only
const GAP = 16;
const COLS = 3;

type Positions = Record<string, { x: number; y: number }>;

function loadPositions(): Positions {
  try {
    return JSON.parse(localStorage.getItem("nodePositions") ?? "{}");
  } catch {
    return {};
  }
}

export function ClusterView() {
  const { state } = useCluster();
  const [selectedPodId, setSelectedPodId] = useState<string | null>(null);
  const selectedPod = selectedPodId ? (state?.pods.find((p) => p.id === selectedPodId) ?? null) : null;
  const [editNodeId, setEditNodeId] = useState<string | null>(null);
  const editNode = editNodeId ? (state?.nodes.find((n) => n.id === editNodeId) ?? null) : null;
  const [positions, setPositions] = useState<Positions>(loadPositions);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;

  // Refs to measure actual card DOM heights
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  function cardH(nodeId: string): number {
    return cardRefs.current[nodeId]?.offsetHeight ?? CARD_H;
  }
  function cardW(nodeId: string): number {
    return cardRefs.current[nodeId]?.offsetWidth ?? CARD_W;
  }

  // After a drag drop, push the card out of any overlapping cards
  function resolveOverlaps(nodeId: string, x: number, y: number, allPos: Positions): { x: number; y: number } {
    const myW = cardW(nodeId);
    const myH = cardH(nodeId);
    let cx = x;
    let cy = y;

    for (let iter = 0; iter < 20; iter++) {
      let moved = false;
      for (const [id, op] of Object.entries(allPos)) {
        if (id === nodeId) continue;
        const ow = cardW(id);
        const oh = cardH(id);
        const pad = GAP;
        if (cx < op.x + ow + pad && cx + myW + pad > op.x &&
            cy < op.y + oh + pad && cy + myH + pad > op.y) {
          // Overlap — push in the axis with least penetration
          const pushRight  = op.x + ow + pad - cx;
          const pushLeft   = cx + myW + pad - op.x;
          const pushDown   = op.y + oh + pad - cy;
          const pushUp     = cy + myH + pad - op.y;
          const min = Math.min(pushRight, pushLeft, pushDown, pushUp);
          if (min === pushRight)      cx += pushRight;
          else if (min === pushLeft)  cx -= pushLeft;
          else if (min === pushDown)  cy += pushDown;
          else                        cy -= pushUp;
          cx = Math.max(0, cx);
          cy = Math.max(0, cy);
          moved = true;
        }
      }
      if (!moved) break;
    }
    return { x: cx, y: cy };
  }

  // Assign default grid positions for new nodes (using measured heights when available)
  useEffect(() => {
    if (!state?.nodes) return;
    const next = { ...positionsRef.current };
    let changed = false;
    let rowY = 0;
    let colIdx = 0;
    let maxRowH = 0;

    state.nodes.forEach((node, i) => {
      if (!next[node.id]) {
        if (colIdx === COLS) {
          rowY += maxRowH + GAP;
          maxRowH = 0;
          colIdx = 0;
        }
        next[node.id] = { x: colIdx * (CARD_W + GAP), y: rowY };
        maxRowH = Math.max(maxRowH, cardH(node.id));
        colIdx++;
        changed = true;
      } else {
        // Advance grid tracking for already-placed nodes
        const col = i % COLS;
        if (col === 0 && i > 0) {
          rowY += maxRowH + GAP;
          maxRowH = 0;
        }
        maxRowH = Math.max(maxRowH, cardH(node.id));
        colIdx = col + 1;
      }
    });

    if (changed) {
      setPositions(next);
      localStorage.setItem("nodePositions", JSON.stringify(next));
    }
  }, [state?.nodes]);

  // Global drag handlers
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    function onMove(e: MouseEvent) {
      const d = dragRef.current;
      if (!d) return;
      setPositions((prev) => ({
        ...prev,
        [d.id]: {
          x: Math.max(0, d.origX + e.clientX - d.startX),
          y: Math.max(0, d.origY + e.clientY - d.startY),
        },
      }));
    }
    function onUp() {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      // Resolve overlaps with final positions
      setPositions((prev) => {
        const resolved = resolveOverlaps(d.id, prev[d.id].x, prev[d.id].y, prev);
        const next = { ...prev, [d.id]: resolved };
        localStorage.setItem("nodePositions", JSON.stringify(next));
        return next;
      });
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  function startDrag(e: React.MouseEvent, nodeId: string) {
    if ((e.target as HTMLElement).closest("button, input, select, textarea, a")) return;
    e.preventDefault();
    const pos = positionsRef.current[nodeId] ?? { x: 0, y: 0 };
    dragRef.current = { id: nodeId, startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };
  }

  function autoArrange() {
    if (!state?.nodes) return;
    const next: Positions = {};
    let rowY = 0;
    let maxRowH = 0;
    state.nodes.forEach((node, i) => {
      const col = i % COLS;
      if (col === 0 && i > 0) {
        rowY += maxRowH + GAP;
        maxRowH = 0;
      }
      next[node.id] = { x: col * (CARD_W + GAP), y: rowY };
      maxRowH = Math.max(maxRowH, cardH(node.id));
    });
    setPositions(next);
    localStorage.setItem("nodePositions", JSON.stringify(next));
  }

  if (!state) return <div style={{ color: "#475569", padding: 24 }}>Connecting…</div>;

  const pendingPods = state.pods.filter((p) => p.phase === "Pending");
  const failedPods = state.pods.filter((p) => p.phase === "Failed");

  const canvasH = state.nodes.length === 0 ? 200 :
    Math.max(400, ...state.nodes.map((n) => (positions[n.id]?.y ?? 0) + cardH(n.id) + GAP));

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column" }}>
        {/* Draggable canvas */}
        <div style={{ position: "relative", minHeight: canvasH }}>
          {state.nodes.length === 0 && (
            <div style={{ color: "#475569", fontSize: 14 }}>No nodes yet — add one in the sidebar.</div>
          )}
          {state.nodes.map((n) => {
            const pos = positions[n.id] ?? { x: 0, y: 0 };
            return (
              <div
                key={n.id}
                ref={(el) => { cardRefs.current[n.id] = el; }}
                style={{ position: "absolute", left: pos.x, top: pos.y, cursor: "grab", userSelect: "none" }}
                onMouseDown={(e) => startDrag(e, n.id)}
                onDoubleClick={(e) => {
                  if ((e.target as HTMLElement).closest("button, input, select, textarea, a")) return;
                  setEditNodeId(n.id);
                }}
              >
                <NodeCard node={n} pods={state.pods} onPodClick={(p) => setSelectedPodId(p.id)} onEdit={() => setEditNodeId(n.id)} />
              </div>
            );
          })}
        </div>

        {/* Pending / Failed pods */}
        {(pendingPods.length > 0 || failedPods.length > 0) && (
          <div style={{ marginTop: 24 }}>
            {pendingPods.length > 0 && (
              <div style={unscheduledBox("#422006", "#f59e0b")}>
                <div style={{ fontWeight: 600, marginBottom: 8 }}>Pending ({pendingPods.length})</div>
                {pendingPods.map((p) => (
                  <div key={p.id} onClick={() => setSelectedPodId(p.id)} style={podRow}>
                    {p.name} <span style={{ color: "#64748b" }}>· {p.namespace}</span>
                  </div>
                ))}
              </div>
            )}
            {failedPods.length > 0 && (
              <div style={{ ...unscheduledBox("#450a0a", "#ef4444"), marginTop: 12 }}>
                <div style={{ fontWeight: 600, marginBottom: 8 }}>Failed / Unschedulable ({failedPods.length})</div>
                {failedPods.map((p) => (
                  <div key={p.id} onClick={() => setSelectedPodId(p.id)} style={podRow}>
                    {p.name} <span style={{ color: "#64748b" }}>· {p.namespace}</span>
                    {p.scheduleTrace?.failReason && (
                      <span style={{ color: "#ef4444", fontSize: 11, marginLeft: 8 }}>{p.scheduleTrace.failReason}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom toolbar */}
      <div style={toolbar}>
        <span style={toolbarLabel}>Canvas</span>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={autoArrange} style={toolbarBtn} title="Snap all nodes back to a grid">
            ⊞ Auto-arrange
          </button>
        </div>
      </div>

      {selectedPod && <PodDetail key={selectedPod.id} pod={selectedPod} onClose={() => setSelectedPodId(null)} />}
      {editNode && <NodeEditor key={editNode.id} node={editNode} onClose={() => setEditNodeId(null)} />}
    </div>
  );
}

function unscheduledBox(bg: string, border: string): React.CSSProperties {
  return {
    background: bg + "33",
    border: `1px solid ${border}55`,
    borderRadius: 8,
    padding: 14,
    fontSize: 13,
    color: "#f1f5f9",
  };
}

const podRow: React.CSSProperties = {
  cursor: "pointer", padding: "4px 0", borderBottom: "1px solid rgba(255,255,255,0.05)",
};
const toolbar: React.CSSProperties = {
  display: "flex", alignItems: "center", justifyContent: "space-between",
  padding: "6px 16px", borderTop: "1px solid #1e293b", background: "#020617",
  flexShrink: 0, height: 40, boxSizing: "border-box",
};
const toolbarLabel: React.CSSProperties = {
  fontSize: 11, fontWeight: 600, color: "#334155", textTransform: "uppercase", letterSpacing: 1,
};
const toolbarBtn: React.CSSProperties = {
  background: "none", border: "1px solid #1e293b", color: "#64748b",
  borderRadius: 4, padding: "3px 10px", fontSize: 11, cursor: "pointer",
};
