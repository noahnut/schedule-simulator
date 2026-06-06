import React, { useState } from "react";
import { NodeForm } from "../nodes/NodeForm";
import { NodePoolPanel } from "../nodes/NodePoolPanel";
import { PodForm } from "../pods/PodForm";
import { DeploymentList } from "../deployments/DeploymentList";
import { NamespacePanel } from "../namespaces/NamespacePanel";
import { SchedulerPanel } from "../scheduler/SchedulerPanel";
import { ApplyPanel } from "../apply/ApplyPanel";
import { SchedulePanel } from "../schedule/SchedulePanel";
import { AutoscalerPanel } from "../autoscaler/AutoscalerPanel";

type Tab = "cluster" | "pods" | "deployments" | "namespaces" | "scheduler" | "autoscaler" | "apply" | "history";

const TABS: { id: Tab; label: string }[] = [
  { id: "cluster", label: "Nodes" },
  { id: "pods", label: "Pods" },
  { id: "deployments", label: "Deployments" },
  { id: "namespaces", label: "Namespaces" },
  { id: "scheduler", label: "Scheduler" },
  { id: "autoscaler", label: "Autoscaler" },
  { id: "apply", label: "Apply" },
  { id: "history", label: "History" },
];

export function Sidebar() {
  const [tab, setTab] = useState<Tab>("cluster");

  return (
    <div style={sidebarStyle}>
      <div style={tabBar}>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{ ...tabBtn, ...(tab === t.id ? activeTab : {}) }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div style={content}>
        {tab === "cluster" && (
          <>
            <NodeForm />
            <NodePoolPanel />
          </>
        )}
        {tab === "pods" && <PodForm />}
        {tab === "deployments" && <DeploymentList />}
        {tab === "namespaces" && <NamespacePanel />}
        {tab === "scheduler" && <SchedulerPanel />}
        {tab === "autoscaler" && <AutoscalerPanel />}
        {tab === "apply" && <ApplyPanel />}
        {tab === "history" && <SchedulePanel />}
      </div>
    </div>
  );
}

const sidebarStyle: React.CSSProperties = {
  width: 280, flexShrink: 0,
  background: "#0a0f1e", borderRight: "1px solid #1e293b",
  display: "flex", flexDirection: "column",
  overflow: "hidden",
};
const tabBar: React.CSSProperties = {
  display: "flex", flexWrap: "wrap", gap: 2, padding: "8px 8px 0",
  borderBottom: "1px solid #1e293b",
};
const content: React.CSSProperties = { flex: 1, overflowY: "auto", padding: 16 };
const tabBtn: React.CSSProperties = {
  background: "none", border: "none", color: "#475569",
  fontSize: 12, cursor: "pointer", padding: "6px 10px", borderRadius: "4px 4px 0 0",
};
const activeTab: React.CSSProperties = {
  color: "#f1f5f9", background: "#1e293b",
};
