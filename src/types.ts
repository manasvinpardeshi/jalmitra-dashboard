export type PoolState =
  | 'IDLE'
  | 'MUNICIPAL_ACTIVE'
  | 'POLLING'
  | 'LEAD_BOOKING'
  | 'EN_ROUTE'
  | 'UNLOADING'
  | 'VERIFIED'
  | 'DISPUTED';

export type PipelineStatus =
  | 'FLOWING'
  | 'CUT'
  | 'TANKER_EN_ROUTE'
  | 'UNLOADING'
  | 'VERIFIED'
  | 'DISPUTED';

export type ClusterId = 'B4' | 'A2' | 'C1';

export interface Building {
  id: string;
  name: string;
  sumpPercent: number;
  startSump: number;
  flowLpm: number;
  pipelineStatus: PipelineStatus;
  optInStatus: 'PENDING' | 'OPTED_IN' | 'DECLINED';
  orderedLiters: number;
  deliveredLiters: number;
  isClusterLead: boolean;
}

export interface WhatsAppLog {
  id: string;
  time: string;
  sender: string;
  message: string;
  direction: 'OUTBOUND' | 'INBOUND';
}

export interface SocietyTemplate {
  id: string;
  name: string;
  crisisSump: number;
  normalSump: number;
  crisisStatus: 'FLOWING' | 'CUT';
  orderLiters: number;
  isClusterLead: boolean;
  /** SVG spatial coordinates in a 760x360 viewBox */
  mapPos: { x: number; y: number };
}

export interface ClusterConfig {
  id: ClusterId;
  code: string;
  name: string;
  dropdownLabel: string;
  areaLabel: string;
  isLiveLambda: boolean;
  fraudTargetId: string;
  societies: SocietyTemplate[];
}

export const FULL_SUMP = 92;
export const LOCAL_FLOW_LPM = 112;
// Button 1: a Wokwi municipal reading below this means "water cut"
export const CUT_THRESHOLD_LPM = 15;
// Button 3: how long to wait for Wokwi flow before falling back to the scripted 112 L/min
export const WAIT_FOR_WOKWI_SECS = 8;
// Demo pacing: litres added per second = flow (L/min) x DEMO_SPEEDUP.
export const DEMO_SPEEDUP = 10;
export const BULK_RATE_PER_10KL = 950;
export const SOLO_SURGE_RATE_PER_10KL = 1350;
export const SAVINGS_PER_KL = 95;
export const SHORT_LITERS = 1500;
export const TANKER = 'MH-12-AB-1234';

export const CLUSTERS: Record<ClusterId, ClusterConfig> = {
  B4: {
    id: 'B4',
    code: 'CLUSTER#B4',
    name: 'Wakad, Pune',
    dropdownLabel: 'CLUSTER#B4 — Wakad, Pune',
    areaLabel: 'Wakad • PCMC Zone B',
    isLiveLambda: true,
    fraudTargetId: 'METRO',
    societies: [
      {
        id: 'OAKWOOD',
        name: 'Oakwood Apts',
        crisisSump: 18,
        normalSump: 64,
        crisisStatus: 'CUT',
        orderLiters: 10000,
        isClusterLead: true,
        mapPos: { x: 300, y: 95 },
      },
      {
        id: 'GREENVIEW',
        name: 'Greenview Towers',
        crisisSump: 22,
        normalSump: 58,
        crisisStatus: 'CUT',
        orderLiters: 8000,
        isClusterLead: false,
        mapPos: { x: 580, y: 95 },
      },
      {
        id: 'SUNSHINE',
        name: 'Sunshine Residency',
        crisisSump: 75,
        normalSump: 71,
        crisisStatus: 'FLOWING',
        orderLiters: 0,
        isClusterLead: false,
        mapPos: { x: 300, y: 255 },
      },
      {
        id: 'METRO',
        name: 'Metro Heights',
        crisisSump: 30,
        normalSump: 61,
        crisisStatus: 'CUT',
        orderLiters: 7000,
        isClusterLead: false,
        mapPos: { x: 580, y: 255 },
      },
    ],
  },
  A2: {
    id: 'A2',
    code: 'CLUSTER#A2',
    name: 'Baner, Pune',
    dropdownLabel: 'CLUSTER#A2 — Baner, Pune',
    areaLabel: 'Baner • Balewadi High St',
    isLiveLambda: false,
    fraudTargetId: 'KUMAR',
    societies: [
      {
        id: 'PANCHSHIL',
        name: 'Panchshil Woods',
        crisisSump: 16,
        normalSump: 66,
        crisisStatus: 'CUT',
        orderLiters: 12000,
        isClusterLead: true,
        mapPos: { x: 270, y: 88 },
      },
      {
        id: 'REGENCY',
        name: 'Regency Astra',
        crisisSump: 21,
        normalSump: 62,
        crisisStatus: 'CUT',
        orderLiters: 9000,
        isClusterLead: false,
        mapPos: { x: 525, y: 82 },
      },
      {
        id: 'TEERTH',
        name: 'Teerth Towers',
        crisisSump: 78,
        normalSump: 74,
        crisisStatus: 'FLOWING',
        orderLiters: 0,
        isClusterLead: false,
        mapPos: { x: 645, y: 185 },
      },
      {
        id: 'KUMAR',
        name: 'Kumar Peninsula',
        crisisSump: 25,
        normalSump: 59,
        crisisStatus: 'CUT',
        orderLiters: 8000,
        isClusterLead: false,
        mapPos: { x: 505, y: 278 },
      },
      {
        id: 'VEERBHADRA',
        name: 'Veerbhadra Palms',
        crisisSump: 28,
        normalSump: 63,
        crisisStatus: 'CUT',
        orderLiters: 6000,
        isClusterLead: false,
        mapPos: { x: 265, y: 268 },
      },
    ],
  },
  C1: {
    id: 'C1',
    code: 'CLUSTER#C1',
    name: 'Hinjawadi Phase 1',
    dropdownLabel: 'CLUSTER#C1 — Hinjawadi Phase 1',
    areaLabel: 'Hinjawadi • Rajiv Gandhi IT Park',
    isLiveLambda: false,
    fraudTargetId: 'PARANJAPE',
    societies: [
      {
        id: 'BLUE_RIDGE',
        name: 'Blue Ridge Twp',
        crisisSump: 19,
        normalSump: 68,
        crisisStatus: 'CUT',
        orderLiters: 11000,
        isClusterLead: true,
        mapPos: { x: 300, y: 95 },
      },
      {
        id: 'MEGHA',
        name: 'Meghapolis Splendour',
        crisisSump: 24,
        normalSump: 60,
        crisisStatus: 'CUT',
        orderLiters: 8500,
        isClusterLead: false,
        mapPos: { x: 580, y: 95 },
      },
      {
        id: 'LIFE_REP',
        name: 'Life Republic R1',
        crisisSump: 73,
        normalSump: 75,
        crisisStatus: 'FLOWING',
        orderLiters: 0,
        isClusterLead: false,
        mapPos: { x: 300, y: 255 },
      },
      {
        id: 'PARANJAPE',
        name: 'Paranjape Twin Towers',
        crisisSump: 27,
        normalSump: 61,
        crisisStatus: 'CUT',
        orderLiters: 6500,
        isClusterLead: false,
        mapPos: { x: 580, y: 255 },
      },
    ],
  },
};

export const CLUSTER_LIST: ClusterConfig[] = [CLUSTERS.B4, CLUSTERS.A2, CLUSTERS.C1];

export const nowTime = () =>
  new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function makeBaseBuildings(cluster: ClusterConfig): Building[] {
  return cluster.societies.map((s) => ({
    id: s.id,
    name: s.name,
    sumpPercent: s.crisisSump,
    startSump: s.crisisSump,
    flowLpm: 0,
    pipelineStatus: s.crisisStatus,
    optInStatus: 'PENDING',
    orderedLiters: 0,
    deliveredLiters: 0,
    isClusterLead: s.isClusterLead,
  }));
}

export function makeNormalBuildings(cluster: ClusterConfig): Building[] {
  return cluster.societies.map((s) => ({
    id: s.id,
    name: s.name,
    sumpPercent: s.normalSump,
    startSump: s.normalSump,
    flowLpm: 0,
    pipelineStatus: 'FLOWING',
    optInStatus: 'PENDING',
    orderedLiters: 0,
    deliveredLiters: 0,
    isClusterLead: s.isClusterLead,
  }));
}

export function makeInitialLogs(cluster: ClusterConfig): WhatsAppLog[] {
  return [
    {
      id: `w-init-${cluster.id}-${Date.now()}`,
      time: nowTime(),
      sender: 'JalMitra Bot',
      message: `${cluster.code} (${cluster.name}) telemetry active. Monitoring municipal inlet pressure & sump levels across ${cluster.societies.length} societies.${cluster.isLiveLambda ? '' : ' [Simulated Cluster]'}`,
      direction: 'OUTBOUND',
    },
  ];
}

export function getStatusBadge(status: PipelineStatus) {
  switch (status) {
    case 'FLOWING':
      return { bg: '#064e3b', color: '#34d399', label: 'MUNICIPAL FLOWING', border: '#10b981' };
    case 'CUT':
      return { bg: '#7f1d1d', color: '#f87171', label: 'SUPPLY CUT', border: '#ef4444' };
    case 'TANKER_EN_ROUTE':
      return { bg: '#1e3a8a', color: '#60a5fa', label: 'TANKER EN ROUTE', border: '#3b82f6' };
    case 'UNLOADING':
      return { bg: '#78350f', color: '#fbbf24', label: 'UNLOADING LIVE', border: '#f59e0b' };
    case 'VERIFIED':
      return { bg: '#064e3b', color: '#34d399', label: 'VERIFIED', border: '#10b981' };
    default:
      return { bg: '#7f1d1d', color: '#fca5a5', label: 'DISPUTED', border: '#ef4444' };
  }
}
