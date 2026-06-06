export type Labels = Record<string, string>;

export type TaintEffect = "NoSchedule" | "PreferNoSchedule" | "NoExecute";

export interface Taint {
  key: string;
  value: string;
  effect: TaintEffect;
}

export interface Toleration {
  key: string;
  operator: "Equal" | "Exists";
  value: string;
  effect: TaintEffect | "";
}

export interface PodAffinityTerm {
  labelSelector: Labels;
  topologyKey: string;
}

export interface WeightedPodAffinityTerm {
  weight: number;
  term: PodAffinityTerm;
}

export interface PodAffinity {
  requiredDuringScheduling?: PodAffinityTerm[];
  preferredDuringScheduling?: WeightedPodAffinityTerm[];
}

export interface PodAntiAffinity {
  requiredDuringScheduling?: PodAffinityTerm[];
  preferredDuringScheduling?: WeightedPodAffinityTerm[];
}

export interface Affinity {
  podAffinity?: PodAffinity;
  podAntiAffinity?: PodAntiAffinity;
}

export interface ResourceList {
  cpu: number;
  memory: number;
}

export interface ResourceRequirements {
  requests: ResourceList;
  limits: ResourceList;
}

export type NodeCondition = "Ready" | "NotReady";

export interface Node {
  id: string;
  labels: Labels;
  taints: Taint[];
  capacity: ResourceList;
  condition: NodeCondition;
  usedCpu: number;
  usedMem: number;
  podIds: string[];
}

export type PodPhase = "Pending" | "Running" | "Failed";

export interface OwnerRef {
  kind: string;
  name: string;
}

export interface FilterResult {
  nodeId: string;
  plugin: string;
  passed: boolean;
  reason?: string;
}

export interface PluginScoreResult {
  plugin: string;
  rawScore: number;
  weight: number;
}

export interface ScoreResult {
  nodeId: string;
  score: number;
  pluginScores?: PluginScoreResult[];
}

export interface ScheduleTrace {
  filteredNodes: FilterResult[];
  scoredNodes?: ScoreResult[];
  selectedNode?: string;
  failReason?: string;
}

export type UsageMode = "fixed" | "random";

export interface Pod {
  id: string;
  name: string;
  namespace: string;
  labels: Labels;
  resources: ResourceRequirements;
  tolerations: Toleration[];
  affinity?: Affinity;
  nodeId: string;
  phase: PodPhase;
  ownerRef?: OwnerRef;
  createdAt: string;
  scheduleTrace?: ScheduleTrace;
  actualCpu: number;
  actualMem: number;
  usageMode?: UsageMode;
  targetCpu?: number;
  targetMem?: number;
}

export interface PodTemplate {
  labels: Labels;
  resources: ResourceRequirements;
  tolerations?: Toleration[];
  affinity?: Affinity;
}

export interface ReplicaSet {
  id: string;
  name: string;
  namespace: string;
  desiredReplicas: number;
  readyReplicas: number;
  selector: Labels;
  template: PodTemplate;
  createdAt: string;
}

export interface Deployment {
  id: string;
  name: string;
  namespace: string;
  replicas: number;
  selector: Labels;
  template: PodTemplate;
  activeReplicaSet: string;
  createdAt: string;
}

export interface ResourceQuota {
  maxCpu: number;
  maxMemory: number;
  maxPods: number;
  usedCpu: number;
  usedMemory: number;
  usedPods: number;
}

export interface Namespace {
  name: string;
  labels: Labels;
  quota?: ResourceQuota;
}

export type EventLevel = "info" | "warn" | "error";

export interface ClusterEvent {
  time: string;
  message: string;
  level: EventLevel;
  namespace?: string;
  object?: string;
}

export type AutoscalerMode = "off" | "cluster-autoscaler" | "karpenter";

export interface NodeGroup {
  name: string;
  cpu: number;
  memory: number;
  minNodes: number;
  maxNodes: number;
  labels?: Record<string, string>;
  taints?: Taint[];
}

export interface InstanceType {
  name: string;
  cpu: number;
  memory: number;
}

export interface AutoscalerConfig {
  mode: AutoscalerMode;
  nodeGroups: NodeGroup[];
  instanceTypes: InstanceType[];
  scaleDown: boolean;
}

export interface ClusterState {
  nodes: Node[];
  pods: Pod[];
  replicaSets: ReplicaSet[];
  deployments: Deployment[];
  namespaces: Namespace[];
  events: ClusterEvent[];
  schedulerMode: string;
  autoscalerConfig: AutoscalerConfig;
}
