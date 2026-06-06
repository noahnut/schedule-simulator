import React from "react";
import { ClusterContext } from "./context/ClusterContext";
import { useClusterState } from "./hooks/useClusterState";
import { Header } from "./components/layout/Header";
import { Sidebar } from "./components/layout/Sidebar";
import { ClusterView } from "./components/cluster/ClusterView";
import { EventLog } from "./components/EventLog";

export default function App() {
  const { state, error, refresh } = useClusterState(1500);

  return (
    <ClusterContext.Provider value={{ state, error, refresh }}>
      <div style={appStyle}>
        <Header />
        <div style={bodyStyle}>
          <Sidebar />
          <ClusterView />
        </div>
        <EventLog />
      </div>
    </ClusterContext.Provider>
  );
}

const appStyle: React.CSSProperties = {
  display: "flex", flexDirection: "column",
  height: "100vh", background: "#020617",
  fontFamily: "'Inter', -apple-system, sans-serif",
  color: "#f1f5f9",
};
const bodyStyle: React.CSSProperties = {
  display: "flex", flex: 1, overflow: "hidden",
};
