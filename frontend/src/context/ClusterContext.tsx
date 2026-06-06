import { createContext, useContext } from "react";
import type { ClusterState } from "../types";

interface ClusterContextValue {
  state: ClusterState | null;
  refresh: () => void;
  error: string | null;
}

export const ClusterContext = createContext<ClusterContextValue>({
  state: null,
  refresh: () => {},
  error: null,
});

export function useCluster() {
  return useContext(ClusterContext);
}
