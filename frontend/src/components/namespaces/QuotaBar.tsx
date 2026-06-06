import React from "react";
import type { ResourceQuota } from "../../types";
import { ResourceBar } from "../shared/ResourceBar";

interface Props {
  quota: ResourceQuota;
}

export function QuotaBar({ quota }: Props) {
  return (
    <div style={{ marginTop: 8 }}>
      {quota.maxCpu > 0 && <ResourceBar label="CPU" used={quota.usedCpu} total={quota.maxCpu} unit="m" />}
      {quota.maxMemory > 0 && <ResourceBar label="Mem" used={quota.usedMemory} total={quota.maxMemory} unit=" MiB" />}
      {quota.maxPods > 0 && <ResourceBar label="Pods" used={quota.usedPods} total={quota.maxPods} />}
    </div>
  );
}
