import { useState, useEffect, useRef, useCallback } from 'react';

type PoolState =
  | 'IDLE'
  | 'MUNICIPAL_ACTIVE'
  | 'POLLING'
  | 'LEAD_BOOKING'
  | 'EN_ROUTE'
  | 'UNLOADING'
  | 'VERIFIED'
  | 'DISPUTED';

type PipelineStatus = 'FLOWING' | 'CUT' | 'TANKER_EN_ROUTE' | 'UNLOADING' | 'VERIFIED' | 'DISPUTED';
type BuildingId = 'OAKWOOD' | 'GREENVIEW' | 'SUNSHINE' | 'METRO';

interface Building {
  id: BuildingId;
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

interface WhatsAppLog {
  id: string;
  time: string;
  sender: string;
  message: string;
  direction: 'OUTBOUND' | 'INBOUND';
}

const TELEGRAM_BOT_TOKEN = '8796210486:AAFl76LwlAuwdQHc8dGZ1-Ufid0XTw8iPgo';
const TELEGRAM_CHAT_ID = '-1005768127986';
const ORDERS: Record<BuildingId, number> = { OAKWOOD: 10000, GREENVIEW: 8000, SUNSHINE: 0, METRO: 7000 };
const FULL_SUMP = 92;
const LOCAL_FLOW_LPM = 112;
// Button 1: a Wokwi municipal reading below this means "water cut"
const CUT_THRESHOLD_LPM = 15;
// Button 3: how long to wait for Wokwi flow before falling back to the scripted 112 L/min
const WAIT_FOR_WOKWI_SECS = 8;
// Demo pacing: litres added per second = flow (L/min) x DEMO_SPEEDUP.
const DEMO_SPEEDUP = 10;
const SAVINGS_PER_KL = 95;
const SHORT_LITERS = 1500;
const TANKER = 'MH-12-AB-1234';

const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const sendToTelegram = (sender: string, message: string) => {
  fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: TELEGRAM_CHAT_ID,
      text: `🤖 *${sender}*\n${message}`,
      parse_mode: 'Markdown',
    }),
  }).catch((err) => console.error('Telegram error:', err));
};

// Crisis picture: 3 low sumps with supply cut, Sunshine fine at 75%


const makeBase = (): Building[] => [
  { id: 'OAKWOOD', name: 'Oakwood Apts', sumpPercent: 18, startSump: 18, flowLpm: 0, pipelineStatus: 'CUT', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: true },
  { id: 'GREENVIEW', name: 'Greenview Towers', sumpPercent: 22, startSump: 22, flowLpm: 0, pipelineStatus: 'CUT', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
  { id: 'SUNSHINE', name: 'Sunshine Residency', sumpPercent: 75, startSump: 75, flowLpm: 0, pipelineStatus: 'FLOWING', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
  { id: 'METRO', name: 'Metro Heights', sumpPercent: 30, startSump: 30, flowLpm: 0, pipelineStatus: 'CUT', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
];

// Normal day: municipal water flowing, sumps healthy, no tanker needed
const makeNormal = (): Building[] => {
  const sumps: Record<BuildingId, number> = { OAKWOOD: 64, GREENVIEW: 58, SUNSHINE: 71, METRO: 61 };
  return makeBase().map((b) => ({ ...b, sumpPercent: sumps[b.id], startSump: sumps[b.id], pipelineStatus: 'FLOWING' as const }));
};

const sumpFor = (b: Building, delivered: number) =>
  b.orderedLiters > 0
    ? Math.round(b.startSump + Math.min(1, delivered / b.orderedLiters) * (FULL_SUMP - b.startSump))
    : b.sumpPercent;

const targetFor = (b: Building, fraud: boolean) =>
  fraud && b.id === 'METRO' ? Math.max(0, b.orderedLiters - SHORT_LITERS) : b.orderedLiters;

// Sequential fill: one tanker total is poured into the opted-in societies in order
const applyTanker = (list: Building[], total: number, fraud: boolean, flowNow: number): Building[] => {
  let remaining = total;
  let currentTaken = false;
  return list.map((b) => {
    if (b.optInStatus !== 'OPTED_IN' || b.orderedLiters <= 0) return { ...b, flowLpm: 0 };
    const target = targetFor(b, fraud);
    const delivered = Math.min(target, Math.max(0, remaining));
    remaining -= delivered;
    const done = delivered >= target;

    let status: PipelineStatus;
    let flow = 0;
    if (done) {
      status = fraud && b.id === 'METRO' ? 'DISPUTED' : 'VERIFIED';
    } else if (!currentTaken) {
      currentTaken = true;
      status = 'UNLOADING';
      flow = flowNow;
    } else {
      status = 'TANKER_EN_ROUTE';
    }
    return { ...b, deliveredLiters: delivered, sumpPercent: sumpFor(b, delivered), flowLpm: flow, pipelineStatus: status };
  });
};

export default function App() {
  const [poolState, setPoolState] = useState<PoolState>('IDLE');
  const [pollSecondsLeft, setPollSecondsLeft] = useState<number>(0);
  const [tankerPlate, setTankerPlate] = useState<string>('—');
  const [apiMode, setApiMode] = useState<'DEMO' | 'LIVE'>('LIVE');
  const [liveEndpoint, setLiveEndpoint] = useState<string>(
    'https://6nuvqllduy6q7jyqg4dwnhuztq0klllm.lambda-url.ap-southeast-2.on.aws'
  );
  const [syncStatus, setSyncStatus] = useState<string>('Ready');
  const [fraudMode, setFraudMode] = useState<boolean>(false);
  const [shortStop, setShortStop] = useState<boolean>(false);
  const [telemetrySource, setTelemetrySource] = useState<'LIVE_SENSOR' | 'LOCAL_FALLBACK'>('LOCAL_FALLBACK');

  const [buildings, setBuildings] = useState<Building[]>(makeBase);
  const [waLogs, setWaLogs] = useState<WhatsAppLog[]>(() => [
    {
      id: 'w-init',
      time: nowTime(),
      sender: 'JalMitra Bot',
      message: 'Cluster #B4 telemetry active. Monitoring municipal inlet pressure & sump levels across 4 societies.',
      direction: 'OUTBOUND',
    },
  ]);

  const idCounter = useRef(0);
  const timeouts = useRef<number[]>([]);
  const liveFlowRef = useRef(0);
  const tankerTotal = useRef(0); // total litres poured by the tanker so far
  const localLock = useRef(false); // true only during 3b (scripted fraud): Wokwi ignored
  const vendorCut = useRef(false);
  const zeroTicks = useRef(0);
  const waitTicks = useRef(0);
  const checkId = useRef(0); // cancels a pending button-1 sensor read if Reset/another button is pressed
  // Which stage is allowed to read Wokwi flow: none (IDLE), waiting for tanker (EN_ROUTE), or unloading (UNLOAD)
  const phaseRef = useRef<'IDLE' | 'EN_ROUTE' | 'UNLOAD'>('IDLE');
  // Where unload flow comes from: waiting for Wokwi, Wokwi live, or scripted local
  const unloadSource = useRef<'WAIT' | 'LIVE' | 'LOCAL'>('WAIT');

  const addLog = useCallback((sender: string, message: string, direction: 'OUTBOUND' | 'INBOUND') => {
    idCounter.current += 1;
    const entry: WhatsAppLog = { id: `w-${Date.now()}-${idCounter.current}`, time: nowTime(), sender, message, direction };
    setWaLogs((logs) => [entry, ...logs]);

    if (direction === 'OUTBOUND') {
      sendToTelegram(sender, message);
    }
  }, []);

  const schedule = (fn: () => void, ms: number) => {
    timeouts.current.push(window.setTimeout(fn, ms));
  };
  const clearScheduled = () => {
    timeouts.current.forEach((t) => window.clearTimeout(t));
    timeouts.current = [];
  };
  useEffect(() => clearScheduled, []);

  const callBackend = (path: string) => {
    if (apiMode !== 'LIVE' || !liveEndpoint.trim()) return;
    const cleanBase = liveEndpoint.trim().replace(/\/+$/, '');
    setSyncStatus(`Sending ${path}...`);
    fetch(`${cleanBase}${path}`, { method: 'POST' })
      .then((res) => setSyncStatus(res.ok ? `Connected • 200 OK (${path})` : `HTTP ${res.status} on ${path}`))
      .catch(() => setSyncStatus(`CORS/Network blocked on ${path}`));
  };

  // One-off read of the Wokwi sensor number (used by button 1). Returns null if unavailable.
  const readSensor = async (): Promise<number | null> => {
    if (apiMode !== 'LIVE' || !liveEndpoint.trim()) return null;
    const cleanBase = liveEndpoint.trim().replace(/\/+$/, '');
    try {
      const res = await fetch(`${cleanBase}/state`);
      if (!res.ok) return null;
      const data = await res.json();
      const v = parseFloat(data.live_flow_lpm);
      return Number.isFinite(v) ? v : null;
    } catch {
      return null;
    }
  };

  const takeLocalControl = () => {
    checkId.current += 1;
    liveFlowRef.current = 0;
    tankerTotal.current = 0;
    vendorCut.current = false;
    zeroTicks.current = 0;
    waitTicks.current = 0;
    unloadSource.current = 'WAIT';
    phaseRef.current = 'IDLE';
    setShortStop(false);
    setTelemetrySource('LOCAL_FALLBACK');
  };

  // 1. Poll GET /state every 3s. Wokwi flow is only used after button 2 or button 3.
  useEffect(() => {
    if (apiMode !== 'LIVE' || !liveEndpoint.trim()) return;
    const cleanBase = liveEndpoint.trim().replace(/\/+$/, '');

    const pollInterval = setInterval(async () => {
      if (localLock.current) {
        setSyncStatus('Local demo running • Wokwi ignored (press Reset to hand back)');
        return;
      }
      try {
        const res = await fetch(`${cleanBase}/state`);
        if (!res.ok) {
          setSyncStatus(`Poll HTTP ${res.status} (/state)`);
          return;
        }
        const data = await res.json();
        if (localLock.current) return; // lock may have been set while this request was in flight
        const liveFlow = parseFloat(data.live_flow_lpm ?? '0') || 0;
        liveFlowRef.current = liveFlow;
        const phase = phaseRef.current;

        // Not in a tanker stage: just show the reading, never take over
        if (phase === 'IDLE') {
          setSyncStatus(`Connected • 200 OK (/state, sensor ${liveFlow} L/min)`);
          return;
        }

        // Button 2 done: tanker en route. Wokwi starting to stream = tanker unloading begins.
        if (phase === 'EN_ROUTE') {
          if (liveFlow <= 0) {
            setSyncStatus('Connected • 200 OK (/state, waiting for Wokwi tanker flow)');
            return;
          }
          phaseRef.current = 'UNLOAD';
          unloadSource.current = 'LIVE';
          tankerTotal.current = 0;
          zeroTicks.current = 0;
          setPoolState('UNLOADING');
          setPollSecondsLeft(0);
          addLog(
            'IoT Sensor (ESP32)',
            `📡 Tanker ${TANKER} manifold connected. Streaming live YF-DN40 flow pulses into Cluster #B4 sumps...`,
            'OUTBOUND'
          );
        }

        // Button 3: waiting for Wokwi to start streaming
        if (unloadSource.current === 'WAIT') {
          if (liveFlow <= 0) {
            setSyncStatus('Unload started • waiting for Wokwi flow...');
            return;
          }
          unloadSource.current = 'LIVE';
        }

        if (unloadSource.current === 'LOCAL') return; // button 3 fell back to the scripted flow

        setTelemetrySource('LIVE_SENSOR');
        setSyncStatus(`Live ESP32 Sync • ${liveFlow} L/min`);
        if (data.vendor) setTankerPlate(String(data.vendor));
      } catch (err) {
        setSyncStatus(`Poll error: ${err instanceof Error ? err.message : 'Network/CORS'}`);
      }
    }, 3000);

    return () => clearInterval(pollInterval);
  }, [apiMode, liveEndpoint, addLog]);

  // 2a. Poll countdown
  useEffect(() => {
    if (poolState !== 'POLLING') return;
    const t = setInterval(() => setPollSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [poolState]);

  // 2b. Unload tick (every 1s): pour the tanker flow in, society by society
  useEffect(() => {
    if (poolState !== 'UNLOADING') return;
    const t = setInterval(() => {
      let flow = 0;
      if (!vendorCut.current) {
        if (unloadSource.current === 'WAIT') {
          waitTicks.current += 1;
          if (waitTicks.current >= WAIT_FOR_WOKWI_SECS) {
            unloadSource.current = 'LOCAL'; // no Wokwi flow arrived: scripted fallback
            setTelemetrySource('LOCAL_FALLBACK');
          }
        } else if (unloadSource.current === 'LOCAL') {
          flow = LOCAL_FLOW_LPM;
        } else {
          flow = liveFlowRef.current;
        }
      }
      if (flow > 0) {
        tankerTotal.current += flow * DEMO_SPEEDUP;
        zeroTicks.current = 0;
      } else if (tankerTotal.current > 0) {
        zeroTicks.current += 1;
        if (zeroTicks.current >= 5) setShortStop(true); // flow died before everyone was filled
      }
      setBuildings((prev) => applyTanker(prev, tankerTotal.current, fraudMode, flow));
    }, 1000);
    return () => clearInterval(t);
  }, [poolState, fraudMode]);

  // 2c. Completion -> VERIFIED or DISPUTED
  useEffect(() => {
    if (poolState !== 'UNLOADING' || tankerTotal.current <= 0) return;
    const opted = buildings.filter((b) => b.optInStatus === 'OPTED_IN' && b.orderedLiters > 0);
    if (opted.length === 0) return;
    const allDone = opted.every((b) => b.deliveredLiters >= targetFor(b, fraudMode));
    if (!allDone && !shortStop) return;

    phaseRef.current = 'IDLE'; // finished: Wokwi no longer drives the dashboard until the next stage

    const totalOrd = buildings.reduce((s, b) => s + b.orderedLiters, 0);
    const totalDel = buildings.reduce((s, b) => s + b.deliveredLiters, 0);
    const saved = Math.round((totalOrd / 1000) * SAVINGS_PER_KL);
    const shorted = opted.filter((b) => b.deliveredLiters < b.orderedLiters);

    if (shorted.length > 0) {
      const first = shorted[0];
      const deficit = shorted.reduce((s, b) => s + (b.orderedLiters - b.deliveredLiters), 0);
      const withheld = Math.round((deficit / 1000) * SAVINGS_PER_KL);
      setBuildings((prev) =>
        prev.map((b) =>
          shorted.some((s) => s.id === b.id)
            ? { ...b, flowLpm: 0, pipelineStatus: 'DISPUTED' }
            : { ...b, flowLpm: 0 }
        )
      );
      setPoolState('DISPUTED');
      addLog(
        'AuditLambda (FRAUD ALERT)',
        `🚨 SHORT-DELIVERY DETECTED by ESP32 flow meter! ${first.name} received ${first.deliveredLiters.toLocaleString()} L vs ${first.orderedLiters.toLocaleString()} L ordered (-${deficit.toLocaleString()} L deficit). Auto-withheld ₹${withheld} from vendor payout.`,
        'OUTBOUND'
      );
    } else {
      setPoolState('VERIFIED');
      addLog(
        'AuditLambda',
        `✅ Unload verified via ESP32 flow sensor! ${totalDel.toLocaleString()} L delivered (100% match). Cluster saved ₹${saved.toLocaleString()} vs solo surge tankers. Itemized receipts dispatched.`,
        'OUTBOUND'
      );
    }
  }, [buildings, poolState, fraudMode, shortStop, addLog]);

  // ---------- Demo triggers ----------

  // Button 1: read the Wokwi number. Below the threshold = water cut, otherwise normal supply.
  const handleTriggerCron = async () => {
    clearScheduled();
    takeLocalControl();
    localLock.current = false;
    const myCheck = checkId.current;
    setFraudMode(false);
    setPollSecondsLeft(0);
    setTankerPlate('—');
    setPoolState('IDLE');
    setBuildings(makeBase());
    setSyncStatus('Reading municipal inlet sensor...');

    const reading = await readSensor();
    if (myCheck !== checkId.current) return; // Reset or another button was pressed meanwhile

    if (reading !== null) {
      addLog('IoT Sensor (ESP32)', `📡 Municipal inlet reading: ${reading} L/min`, 'OUTBOUND');
    }

    // Normal supply: no tanker needed
    if (reading !== null && reading >= CUT_THRESHOLD_LPM) {
      setBuildings(makeNormal());
      setPoolState('MUNICIPAL_ACTIVE');
      setSyncStatus(`Connected • 200 OK (municipal inlet ${reading} L/min)`);
      addLog(
        'JalMitra Bot',
        `✅ Municipal supply is flowing normally (${reading} L/min). No tanker pool needed.`,
        'OUTBOUND'
      );
      return;
    }

    // Supply cut: start the bot and the poll
    callBackend('/demo/trigger-cron');
    setPoolState('POLLING');
    setPollSecondsLeft(300);
    addLog(
      'JalMitra Bot',
      '🚨 Municipal supply cut detected in Cluster #B4! Reply "YES <liters>" or "NO" before cutoff to join bulk tanker pool.',
      'OUTBOUND'
    );

    schedule(() => {
      setBuildings((prev) => prev.map((b) => (b.id === 'OAKWOOD' ? { ...b, optInStatus: 'OPTED_IN', orderedLiters: ORDERS.OAKWOOD } : b)));
      addLog('Oakwood (Lead)', 'YES 10000', 'INBOUND');
    }, 900);
    schedule(() => {
      setBuildings((prev) => prev.map((b) => (b.id === 'GREENVIEW' ? { ...b, optInStatus: 'OPTED_IN', orderedLiters: ORDERS.GREENVIEW } : b)));
      addLog('Greenview Towers', 'YES 8000', 'INBOUND');
    }, 2200);
    schedule(() => {
      setBuildings((prev) => prev.map((b) => (b.id === 'SUNSHINE' ? { ...b, optInStatus: 'DECLINED' } : b)));
      addLog('Sunshine Residency', 'NO (Sump at 75%)', 'INBOUND');
    }, 3500);
  };

  const handleForceCutoff = () => {
    if (poolState === 'MUNICIPAL_ACTIVE') return;
    callBackend('/demo/force-cutoff');
    clearScheduled();
    takeLocalControl();
    localLock.current = false;
    phaseRef.current = 'EN_ROUTE'; // from here, Wokwi flow starts the unload
    setFraudMode(false);
    setPollSecondsLeft(0);
    setPoolState('EN_ROUTE');
    setTankerPlate(TANKER);
    setBuildings(
      makeBase().map((b) =>
        b.id === 'SUNSHINE'
          ? { ...b, optInStatus: 'DECLINED' as const, pipelineStatus: 'CUT' as const }
          : { ...b, optInStatus: 'OPTED_IN' as const, orderedLiters: ORDERS[b.id], pipelineStatus: 'TANKER_EN_ROUTE' as const }
      )
    );
    addLog('Metro Heights', 'YES 7000', 'INBOUND');
    addLog(
      'Oakwood (Cluster Lead)',
      `BOOKED ${TANKER} • 25,000 L Jumbo Tanker @ ₹950/10kL bulk rate (ETA 14 mins)`,
      'INBOUND'
    );
  };

  // Button 3: Wokwi-driven (falls back to scripted). Button 3b: scripted fraud, Wokwi ignored.
  const handleSimulateUnload = (simulateShortDelivery = false) => {
    if (poolState === 'MUNICIPAL_ACTIVE') return;
    callBackend('/demo/simulate-unload');
    clearScheduled();
    takeLocalControl();
    phaseRef.current = 'UNLOAD';
    if (simulateShortDelivery) {
      localLock.current = true;
      unloadSource.current = 'LOCAL';
    } else {
      localLock.current = false;
      unloadSource.current = 'WAIT';
    }
    setFraudMode(simulateShortDelivery);
    setPollSecondsLeft(0);
    setTankerPlate(TANKER);
    setPoolState('UNLOADING');
    setBuildings(
      makeBase().map((b) =>
        b.id === 'SUNSHINE'
          ? { ...b, optInStatus: 'DECLINED' as const, pipelineStatus: 'CUT' as const }
          : { ...b, optInStatus: 'OPTED_IN' as const, orderedLiters: ORDERS[b.id], pipelineStatus: 'TANKER_EN_ROUTE' as const }
      )
    );
    addLog(
      'IoT Sensor (ESP32)',
      `📡 Tanker ${TANKER} manifold connected. Streaming live YF-DN40 flow pulses into Cluster #B4 sumps...`,
      'OUTBOUND'
    );
  };

  const resetToIdle = () => {
    clearScheduled();
    takeLocalControl();
    localLock.current = false;
    setFraudMode(false);
    setPoolState('IDLE');
    setPollSecondsLeft(0);
    setTankerPlate('—');
    setSyncStatus('Ready');
    setBuildings(makeBase());
    setWaLogs([
      {
        id: `w-init-${Date.now()}`,
        time: nowTime(),
        sender: 'JalMitra Bot',
        message: 'Cluster #B4 telemetry active. Monitoring municipal inlet pressure & sump levels across 4 societies.',
        direction: 'OUTBOUND',
      },
    ]);
  };

  // ---------- Derived values ----------
  const totalOrdered = buildings.reduce((sum, b) => sum + b.orderedLiters, 0);
  const totalDelivered = buildings.reduce((sum, b) => sum + b.deliveredLiters, 0);
  const totalFlow = Math.round(buildings.reduce((sum, b) => sum + b.flowLpm, 0) * 10) / 10;
  const poolSavingsInr = totalOrdered > 0 ? Math.round((totalOrdered / 1000) * SAVINGS_PER_KL) : 0;
  const noCut = poolState === 'MUNICIPAL_ACTIVE';

  const getStatusBadge = (status: PipelineStatus) => {
    switch (status) {
      case 'FLOWING': return { bg: '#064e3b', color: '#34d399', label: 'MUNICIPAL FLOWING', border: '#10b981' };
      case 'CUT': return { bg: '#7f1d1d', color: '#f87171', label: 'SUPPLY CUT', border: '#ef4444' };
      case 'TANKER_EN_ROUTE': return { bg: '#1e3a8a', color: '#60a5fa', label: 'TANKER EN ROUTE', border: '#3b82f6' };
      case 'UNLOADING': return { bg: '#78350f', color: '#fbbf24', label: 'UNLOADING LIVE', border: '#f59e0b' };
      case 'VERIFIED': return { bg: '#064e3b', color: '#34d399', label: 'VERIFIED', border: '#10b981' };
      default: return { bg: '#7f1d1d', color: '#fca5a5', label: 'DISPUTED', border: '#ef4444' };
    }
  };

  const btn = (active: boolean, color: string, disabled = false): React.CSSProperties => ({
    padding: '9px 13px', borderRadius: '8px', border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer', fontWeight: 600,
    fontSize: '0.82rem', background: active ? color : '#1e293b', color: '#fff',
    opacity: disabled ? 0.35 : 1,
  });
  return (
    <div style={{ minHeight: '100vh', background: '#0b1120', color: '#f8fafc', fontFamily: 'system-ui, sans-serif', padding: '18px' }}>
      {/* Top Command & Demo Control Bar */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #1e293b', paddingBottom: '14px', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: '1.5rem' }}>💧 JalMitra Command Center</h1>
            <span style={{ background: '#1e293b', color: '#38bdf8', padding: '4px 10px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 700 }}>
              CLUSTER#B4 • PUNE
            </span>
            <span
              style={{
                background: poolState === 'DISPUTED' ? '#7f1d1d' : '#312e81',
                color: poolState === 'DISPUTED' ? '#fca5a5' : '#c7d2fe',
                padding: '4px 10px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 700,
              }}
            >
              STATE: {poolState}
            </span>
          </div>
          <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: '0.85rem' }}>
            Automated Tanker Pooling, WhatsApp Coordination &amp; IoT Flow Audit
          </p>
        </div>

         <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" onClick={handleTriggerCron} style={btn(poolState === 'POLLING', '#ef4444')}>
            1. Simulate Municipal Cut
          </button>
          <button
            type="button"
            onClick={handleForceCutoff}
            disabled={noCut}
            style={btn(poolState === 'EN_ROUTE', '#2563eb', noCut)}
          >
            2. Fast-Forward Poll Cutoff
          </button>
          <button
            type="button"
            onClick={() => handleSimulateUnload(false)}
            disabled={noCut}
            style={btn((poolState === 'UNLOADING' && !fraudMode) || poolState === 'VERIFIED', '#10b981', noCut)}
          >
            3. Simulate Tanker Unload
          </button>
          <button
            type="button"
            onClick={() => handleSimulateUnload(true)}
            disabled={noCut}
            style={btn(poolState === 'DISPUTED' || (poolState === 'UNLOADING' && fraudMode), '#dc2626', noCut)}
          >
            3b. Short-Delivery Fraud
          </button>
          <button
            type="button"
            onClick={() => { vendorCut.current = true; }}
            disabled={noCut}
            style={btn(poolState === 'DISPUTED', '#dc2626', noCut)}
          >
            ⚠ Vendor Disconnects Early
          </button>
          <button
            type="button"
            onClick={resetToIdle}
            style={{ padding: '9px 11px', borderRadius: '8px', border: '1px solid #334155', cursor: 'pointer', fontSize: '0.8rem', background: 'transparent', color: '#94a3b8' }}
          >
            Reset
          </button>
        </div>
      </header>

      {/* Backend Sync Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#111827', border: '1px solid #1f2937', borderRadius: '8px', padding: '8px 14px', marginBottom: '18px', flexWrap: 'wrap', gap: '10px', fontSize: '0.8rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ color: '#94a3b8' }}>Data Source:</span>
          <button
            type="button"
            onClick={() => setApiMode(apiMode === 'DEMO' ? 'LIVE' : 'DEMO')}
            style={{ background: apiMode === 'DEMO' ? '#065f46' : '#1d4ed8', color: '#fff', border: 'none', borderRadius: '6px', padding: '4px 10px', fontWeight: 600, cursor: 'pointer' }}
          >
            {apiMode === 'DEMO' ? 'Local Simulator (Active)' : 'Live API (Active)'}
          </button>
          {apiMode === 'LIVE' && (
            <>
              <input
                type="text"
                placeholder="Paste Lambda Function URL..."
                value={liveEndpoint}
                onChange={(e) => setLiveEndpoint(e.target.value)}
                style={{ background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: '6px', padding: '4px 10px', width: '320px' }}
              />
              <span style={{ color: syncStatus.includes('200 OK') || syncStatus.includes('Live ESP32') ? '#34d399' : syncStatus.includes('CORS') || syncStatus.includes('HTTP') || syncStatus.includes('error') ? '#f87171' : '#94a3b8', fontWeight: 600 }}>
                {syncStatus}
              </span>
              <span
                style={{
                  background: telemetrySource === 'LIVE_SENSOR' ? '#064e3b' : '#451a03',
                  color: telemetrySource === 'LIVE_SENSOR' ? '#34d399' : '#fbbf24',
                  border: `1px solid ${telemetrySource === 'LIVE_SENSOR' ? '#059669' : '#b45309'}`,
                  padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 700,
                }}
              >
                {telemetrySource === 'LIVE_SENSOR' ? '🟢 TELEMETRY: LIVE ESP32 / AWS' : '🟡 TELEMETRY:  DEMO FALLBACK'}
              </span>
            </>
          )}
        </div>
        <div style={{ color: '#94a3b8' }}>
          Assigned Tanker: <strong style={{ color: '#38bdf8' }}>{tankerPlate}</strong> • Pooled Volume:{' '}
          <strong style={{ color: '#10b981' }}>{totalOrdered.toLocaleString()} L</strong>
        </div>
      </div>

      {/* Live ESP32 Flow Telemetry Strip */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#0f172a', border: '1px solid #1e293b', borderRadius: '8px', padding: '10px 14px', marginBottom: '18px', fontSize: '0.82rem', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: poolState === 'UNLOADING' ? '#10b981' : '#38bdf8', display: 'inline-block' }} />
          <strong>ESP32 Live Flow Sensor (YF-DN40):</strong>
          <span style={{ color: '#38bdf8', fontWeight: 700 }}>{totalFlow} L/min</span>
        </div>
        <div style={{ color: '#94a3b8' }}>
          Telemetry Source: <strong style={{ color: '#e2e8f0' }}>Wokwi Virtual ESP32 → AWS Lambda</strong> • Total Metered:{' '}
          <strong style={{ color: '#10b981' }}>{totalDelivered.toLocaleString()} L</strong>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '18px', marginBottom: '18px' }}>
        {/* Left: Society grid */}
        <div style={{ background: '#111827', border: '1px solid #1f2937', borderRadius: '12px', padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '6px' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>🗺️ Cluster B4 Society Grid (4 Societies)</h2>
            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Green = Flowing • Red = Cut • Blue = Tanker</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {buildings.map((b) => {
              const badge = getStatusBadge(b.pipelineStatus);
              return (
                <div key={b.id} style={{ background: '#1e293b', border: `2px solid ${badge.border}`, borderRadius: '10px', padding: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{b.name}</div>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>ID: {b.id}</div>
                    </div>
                    {b.isClusterLead && (
                      <span style={{ background: '#422006', color: '#facc15', fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '999px' }}>
                        ★ LEAD
                      </span>
                    )}
                  </div>

                  <div style={{ marginTop: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                      <span style={{ color: '#cbd5e1' }}>Sump Level</span>
                      <strong>{b.sumpPercent}%</strong>
                    </div>
                    <div style={{ background: '#0f172a', height: '7px', borderRadius: '4px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${b.sumpPercent}%`, height: '100%',
                          background: b.sumpPercent < 30 ? '#ef4444' : '#38bdf8',
                          transition: 'width 0.4s',
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', fontSize: '0.75rem' }}>
                    <span style={{ background: badge.bg, color: badge.color, padding: '2px 7px', borderRadius: '6px', fontWeight: 700 }}>
                      {badge.label}
                    </span>
                    <span style={{ color: '#cbd5e1' }}>{b.flowLpm} L/min</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: WhatsApp tracker */}
        <div style={{ background: '#111827', border: '1px solid #1f2937', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>💬 Live WhatsApp Pool Tracker</h2>
            {poolState === 'POLLING' && (
              <span style={{ background: '#7f1d1d', color: '#fca5a5', padding: '3px 9px', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 700 }}>
                ⏱ Cutoff in {Math.floor(pollSecondsLeft / 60)}:{String(pollSecondsLeft % 60).padStart(2, '0')}
              </span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginBottom: '12px' }}>
            {buildings.map((b) => {
              const icon = b.optInStatus === 'OPTED_IN' ? '✅' : b.optInStatus === 'DECLINED' ? '❌' : '⏳';
              const liters = b.optInStatus === 'OPTED_IN' && b.orderedLiters > 0 ? ` (${b.orderedLiters.toLocaleString()} L)` : '';
              return (
                <div key={b.id} style={{ background: '#1e293b', padding: '8px', borderRadius: '8px', textAlign: 'center', fontSize: '0.75rem' }}>
                  <div style={{ fontWeight: 700 }}>{b.id}</div>
                  <div style={{ margin: '3px 0' }}>{icon} {b.optInStatus}{liters}</div>
                </div>
              );
            })}
          </div>

          <div style={{ background: '#0b1120', borderRadius: '8px', padding: '10px', flex: 1, maxHeight: '280px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {waLogs.map((log) => {
              const isFraud = log.sender.includes('FRAUD');
              return (
                <div
                  key={log.id}
                  style={{
                    background: isFraud ? '#450a0a' : log.direction === 'INBOUND' ? '#1e293b' : '#0f2942',
                    borderLeft: `3px solid ${isFraud ? '#ef4444' : log.direction === 'INBOUND' ? '#10b981' : '#38bdf8'}`,
                    padding: '8px 10px', borderRadius: '6px', fontSize: '0.8rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '2px' }}>
                    <strong>{log.sender}</strong>
                    <span>{log.time}</span>
                  </div>
                  <div>{log.message}</div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom: Audit & Savings Ledger */}
      <section style={{ background: '#111827', border: '1px solid #1f2937', borderRadius: '12px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>📊 IoT Audit &amp; Bulk Pooling Savings Ledger</h2>
          <div style={{ fontSize: '0.85rem', color: '#10b981', fontWeight: 700 }}>
            Cluster Bulk Savings: ₹{poolSavingsInr.toLocaleString()} • Delivered: {totalDelivered.toLocaleString()} / {totalOrdered.toLocaleString()} L
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #1e293b', color: '#94a3b8' }}>
                <th style={{ padding: '10px' }}>Society</th>
                <th style={{ padding: '10px' }}>Pool Role</th>
                <th style={{ padding: '10px' }}>Ordered (WhatsApp)</th>
                <th style={{ padding: '10px' }}>Sensor-Measured (ESP32)</th>
                <th style={{ padding: '10px' }}>Audit Variance</th>
                <th style={{ padding: '10px' }}>Est. Savings vs Solo Tanker</th>
              </tr>
            </thead>
            <tbody>
              {buildings.map((b) => {
                const variance = b.deliveredLiters - b.orderedLiters;
                const saving = b.orderedLiters > 0 ? Math.round((b.orderedLiters / 1000) * SAVINGS_PER_KL) : 0;
                const isShort = poolState === 'DISPUTED' && variance < 0;
                const withheld = isShort ? Math.round((-variance / 1000) * SAVINGS_PER_KL) : 0;

                return (
                  <tr key={b.id} style={{ borderBottom: '1px solid #1e293b' }}>
                    <td style={{ padding: '10px', fontWeight: 600 }}>{b.name}</td>
                    <td style={{ padding: '10px', color: b.isClusterLead ? '#facc15' : '#94a3b8' }}>
                      {b.isClusterLead ? '★ Cluster Lead' : 'Member'}
                    </td>
                    <td style={{ padding: '10px' }}>{b.orderedLiters.toLocaleString()} L</td>
                    <td style={{ padding: '10px', color: isShort ? '#f87171' : '#38bdf8', fontWeight: 600 }}>
                      {b.deliveredLiters.toLocaleString()} L
                    </td>
                    <td
                      style={{
                        padding: '10px',
                        fontWeight: isShort ? 700 : 400,
                        color: b.orderedLiters === 0 ? '#64748b' : variance === 0 ? '#10b981' : isShort ? '#ef4444' : '#f59e0b',
                      }}
                    >
                      {b.orderedLiters === 0
                        ? '—'
                        : variance === 0
                        ? '0 L (100% Verified)'
                        : isShort
                        ? `${variance.toLocaleString()} L (SHORT-DELIVERY ALERT)`
                        : `${variance.toLocaleString()} L (In Progress)`}
                    </td>
                    <td style={{ padding: '10px', color: '#10b981', fontWeight: 600 }}>
                      ₹{saving.toLocaleString()}
                      {isShort && <span style={{ color: '#f87171' }}> (₹{withheld} Payout Withheld)</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}