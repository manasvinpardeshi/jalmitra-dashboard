import { useState, useEffect } from 'react';

type PoolState =
  | 'IDLE'
  | 'MUNICIPAL_ACTIVE'
  | 'POLLING'
  | 'LEAD_BOOKING'
  | 'EN_ROUTE'
  | 'UNLOADING'
  | 'VERIFIED';

interface Building {
  id: 'OAKWOOD' | 'GREENVIEW' | 'SUNSHINE' | 'METRO';
  name: string;
  sumpPercent: number;
  flowLpm: number;
  pipelineStatus: 'FLOWING' | 'CUT' | 'TANKER_EN_ROUTE' | 'UNLOADING';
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

export default function App() {
  const [poolState, setPoolState] = useState<PoolState>('IDLE');
  const [pollSecondsLeft, setPollSecondsLeft] = useState<number>(0);
  const [tankerPlate, setTankerPlate] = useState<string>('—');
  const [apiMode, setApiMode] = useState<'DEMO' | 'LIVE'>('DEMO');
  const [liveEndpoint, setLiveEndpoint] = useState<string>('');

  const [buildings, setBuildings] = useState<Building[]>([
    { id: 'OAKWOOD', name: 'Oakwood Residency', sumpPercent: 64, flowLpm: 88, pipelineStatus: 'FLOWING', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: true },
    { id: 'GREENVIEW', name: 'Greenview Heights', sumpPercent: 58, flowLpm: 82, pipelineStatus: 'FLOWING', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
    { id: 'SUNSHINE', name: 'Sunshine Towers', sumpPercent: 71, flowLpm: 91, pipelineStatus: 'FLOWING', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
    { id: 'METRO', name: 'Metro Enclave', sumpPercent: 61, flowLpm: 84, pipelineStatus: 'FLOWING', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
  ]);

  const [waLogs, setWaLogs] = useState<WhatsAppLog[]>([
    {
      id: 'w-init',
      time: '06:00 AM',
      sender: 'JalMitra Bot',
      message: 'Cluster B4 telemetry active. Municipal line pressure nominal across all 4 societies.',
      direction: 'OUTBOUND',
    },
  ]);

  // Countdown & tanker unloading progress animation
  useEffect(() => {
    const timer = setInterval(() => {
      if (poolState === 'POLLING' && pollSecondsLeft > 0) {
        setPollSecondsLeft((s) => Math.max(0, s - 1));
      }

      if (poolState === 'UNLOADING') {
        setBuildings((prev) => {
          let allDone = true;
          const updated = prev.map((b) => {
            if (b.optInStatus === 'OPTED_IN' && b.deliveredLiters < b.orderedLiters) {
              allDone = false;
              const nextDelivered = Math.min(b.orderedLiters, b.deliveredLiters + 1250);
              const nextSump = Math.min(95, Math.round(b.sumpPercent + 4));
              return {
                ...b,
                deliveredLiters: nextDelivered,
                sumpPercent: nextSump,
                flowLpm: nextDelivered < b.orderedLiters ? 112 : 0,
              };
            }
            return { ...b, flowLpm: 0 };
          });

          if (allDone) {
            setPoolState('VERIFIED');
            setWaLogs((logs) => [
              {
                id: String(Date.now()),
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                sender: 'AuditLambda',
                message: '✅ Unload verified via Wokwi ESP32 flow sensor! 25,000 L delivered (100% match). Itemized WhatsApp receipts dispatched.',
                direction: 'OUTBOUND',
              },
              ...logs,
            ]);
          }
          return updated;
        });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [poolState, pollSecondsLeft]);

  // Shared Contract Demo Trigger Actions
  const handleTriggerCron = async () => {
    if (apiMode === 'LIVE' && liveEndpoint) {
      await fetch(`${liveEndpoint}/demo/trigger-cron`, { method: 'POST' }).catch(() => {});
    }

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setPoolState('POLLING');
    setPollSecondsLeft(300);
    setTankerPlate('—');
    setBuildings([
      { id: 'OAKWOOD', name: 'Oakwood Residency', sumpPercent: 22, flowLpm: 0, pipelineStatus: 'CUT', optInStatus: 'OPTED_IN', orderedLiters: 10000, deliveredLiters: 0, isClusterLead: true },
      { id: 'GREENVIEW', name: 'Greenview Heights', sumpPercent: 19, flowLpm: 0, pipelineStatus: 'CUT', optInStatus: 'OPTED_IN', orderedLiters: 8000, deliveredLiters: 0, isClusterLead: false },
      { id: 'SUNSHINE', name: 'Sunshine Towers', sumpPercent: 68, flowLpm: 0, pipelineStatus: 'CUT', optInStatus: 'DECLINED', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
      { id: 'METRO', name: 'Metro Enclave', sumpPercent: 25, flowLpm: 0, pipelineStatus: 'CUT', optInStatus: 'PENDING', orderedLiters: 7000, deliveredLiters: 0, isClusterLead: false },
    ]);
    setWaLogs((prev) => [
      { id: String(Date.now() + 2), time: now, sender: 'Greenview Sec.', message: 'YES 8000', direction: 'INBOUND' },
      { id: String(Date.now() + 1), time: now, sender: 'Oakwood (Lead)', message: 'YES 10000', direction: 'INBOUND' },
      {
        id: String(Date.now()),
        time: now,
        sender: 'JalMitra Bot',
        message: '🚨 06:30 AM Municipal cut detected in Cluster B4! Reply "YES <liters>" or "NO" to join bulk tanker pool.',
        direction: 'OUTBOUND',
      },
      ...prev,
    ]);
  };

  const handleForceCutoff = async () => {
    if (apiMode === 'LIVE' && liveEndpoint) {
      await fetch(`${liveEndpoint}/demo/force-cutoff`, { method: 'POST' }).catch(() => {});
    }

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setPollSecondsLeft(0);
    setPoolState('EN_ROUTE');
    setTankerPlate('MH-12-AB-1234');
    setBuildings((prev) =>
      prev.map((b) =>
        b.id === 'METRO'
          ? { ...b, optInStatus: 'OPTED_IN', orderedLiters: 7000, pipelineStatus: 'TANKER_EN_ROUTE' }
          : b.optInStatus === 'OPTED_IN'
          ? { ...b, pipelineStatus: 'TANKER_EN_ROUTE' }
          : b
      )
    );
    setWaLogs((prev) => [
      {
        id: String(Date.now() + 1),
        time: now,
        sender: 'Oakwood (Cluster Lead)',
        message: 'BOOKED MH-12-AB-1234 (25,000 L Jumbo Tanker @ ₹2,400 bulk rate)',
        direction: 'INBOUND',
      },
      {
        id: String(Date.now()),
        time: now,
        sender: 'Metro Enclave',
        message: 'YES 7000',
        direction: 'INBOUND',
      },
      ...prev,
    ]);
  };

  const handleSimulateUnload = async () => {
    if (apiMode === 'LIVE' && liveEndpoint) {
      await fetch(`${liveEndpoint}/demo/simulate-unload`, { method: 'POST' }).catch(() => {});
    }

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setPoolState('UNLOADING');
    setBuildings((prev) =>
      prev.map((b) =>
        b.optInStatus === 'OPTED_IN'
          ? { ...b, pipelineStatus: 'UNLOADING', flowLpm: 112 }
          : b
      )
    );
    setWaLogs((prev) => [
      {
        id: String(Date.now()),
        time: now,
        sender: 'IoT Sensor (ESP32)',
        message: '📡 Tanker MH-12-AB-1234 manifold connected. Flow rate: 112 L/min into Cluster B4 sumps...',
        direction: 'OUTBOUND',
      },
      ...prev,
    ]);
  };

  const resetToIdle = () => {
    setPoolState('IDLE');
    setPollSecondsLeft(0);
    setTankerPlate('—');
    setBuildings([
      { id: 'OAKWOOD', name: 'Oakwood Residency', sumpPercent: 64, flowLpm: 88, pipelineStatus: 'FLOWING', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: true },
      { id: 'GREENVIEW', name: 'Greenview Heights', sumpPercent: 58, flowLpm: 82, pipelineStatus: 'FLOWING', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
      { id: 'SUNSHINE', name: 'Sunshine Towers', sumpPercent: 71, flowLpm: 91, pipelineStatus: 'FLOWING', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
      { id: 'METRO', name: 'Metro Enclave', sumpPercent: 61, flowLpm: 84, pipelineStatus: 'FLOWING', optInStatus: 'PENDING', orderedLiters: 0, deliveredLiters: 0, isClusterLead: false },
    ]);
  };

  const totalOrdered = buildings.reduce((sum, b) => sum + b.orderedLiters, 0);
  const totalDelivered = buildings.reduce((sum, b) => sum + b.deliveredLiters, 0);
  const poolSavingsInr = totalOrdered > 0 ? Math.round((totalOrdered / 1000) * 95) : 0;

  const getStatusBadge = (status: Building['pipelineStatus']) => {
    if (status === 'FLOWING') return { bg: '#064e3b', color: '#34d399', label: 'MUNICIPAL FLOWING' };
    if (status === 'CUT') return { bg: '#7f1d1d', color: '#f87171', label: 'SUPPLY CUT' };
    if (status === 'TANKER_EN_ROUTE') return { bg: '#1e3a8a', color: '#60a5fa', label: 'TANKER EN ROUTE' };
    return { bg: '#78350f', color: '#fbbf24', label: 'UNLOADING LIVE' };
  };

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
            <span style={{ background: '#312e81', color: '#c7d2fe', padding: '4px 10px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 700 }}>
              STATE: {poolState}
            </span>
          </div>
          <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: '0.85rem' }}>
            Automated Tanker Pooling, WhatsApp Coordination & IoT Flow Audit
          </p>
        </div>

        {/* Shared Contract Demo Trigger Buttons */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleTriggerCron}
            style={{ padding: '9px 13px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem', background: poolState === 'POLLING' ? '#ef4444' : '#1e293b', color: '#fff' }}
          >
            1. Simulate 6:30 AM Cron
          </button>
          <button
            type="button"
            onClick={handleForceCutoff}
            style={{ padding: '9px 13px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem', background: poolState === 'EN_ROUTE' ? '#2563eb' : '#1e293b', color: '#fff' }}
          >
            2. Fast-Forward Poll Cutoff
          </button>
          <button
            type="button"
            onClick={handleSimulateUnload}
            style={{ padding: '9px 13px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem', background: poolState === 'UNLOADING' || poolState === 'VERIFIED' ? '#10b981' : '#1e293b', color: '#fff' }}
          >
            3. Simulate Tanker Unload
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

      {/* Optional Backend Sync Bar (For Person A Integration Later) */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#111827', border: '1px solid #1f2937', borderRadius: '8px', padding: '8px 14px', marginBottom: '18px', flexWrap: 'wrap', gap: '10px', fontSize: '0.8rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ color: '#94a3b8' }}>Data Source:</span>
          <button
            type="button"
            onClick={() => setApiMode(apiMode === 'DEMO' ? 'LIVE' : 'DEMO')}
            style={{ background: apiMode === 'DEMO' ? '#065f46' : '#1d4ed8', color: '#fff', border: 'none', borderRadius: '6px', padding: '4px 10px', fontWeight: 600, cursor: 'pointer' }}
          >
            {apiMode === 'DEMO' ? 'Local Simulator (Active)' : 'Person A Live API'}
          </button>
          {apiMode === 'LIVE' && (
            <input
              type="text"
              placeholder="Paste Person A API Gateway URL..."
              value={liveEndpoint}
              onChange={(e) => setLiveEndpoint(e.target.value)}
              style={{ background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: '6px', padding: '4px 10px', width: '260px' }}
            />
          )}
        </div>
        <div style={{ color: '#94a3b8' }}>
          Assigned Tanker: <strong style={{ color: '#38bdf8' }}>{tankerPlate}</strong> • Pooled Volume: <strong style={{ color: '#10b981' }}>{totalOrdered.toLocaleString()} L</strong>
        </div>
      </div>

      {/* Main 2-Column Workspace: Cluster B4 Map + Live WhatsApp Pool Tracker */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '18px', marginBottom: '18px' }}>
        {/* Left: Cluster B4 Neighborhood Topology */}
        <div style={{ background: '#111827', border: '1px solid #1f2937', borderRadius: '12px', padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>🗺️ Cluster B4 Society Grid (4 Societies)</h2>
            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Green = Flowing • Red = Cut • Blue = Tanker</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {buildings.map((b) => {
              const badge = getStatusBadge(b.pipelineStatus);
              const borderColor =
                b.pipelineStatus === 'FLOWING'
                  ? '#10b981'
                  : b.pipelineStatus === 'CUT'
                  ? '#ef4444'
                  : b.pipelineStatus === 'TANKER_EN_ROUTE'
                  ? '#3b82f6'
                  : '#f59e0b';

              return (
                <div
                  key={b.id}
                  style={{
                    background: '#1e293b',
                    border: `2px solid ${borderColor}`,
                    borderRadius: '10px',
                    padding: '12px',
                  }}
                >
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
                          width: `${b.sumpPercent}%`,
                          height: '100%',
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

        {/* Right: Live WhatsApp Pool Tracker & Stream */}
        <div style={{ background: '#111827', border: '1px solid #1f2937', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>💬 Live WhatsApp Pool Tracker</h2>
            {poolState === 'POLLING' && (
              <span style={{ background: '#7f1d1d', color: '#fca5a5', padding: '3px 9px', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 700 }}>
                ⏱ Cutoff in {Math.floor(pollSecondsLeft / 60)}:{String(pollSecondsLeft % 60).padStart(2, '0')}
              </span>
            )}
          </div>

          {/* Opt-In Status Pills */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginBottom: '12px' }}>
            {buildings.map((b) => {
              const icon = b.optInStatus === 'OPTED_IN' ? '✅' : b.optInStatus === 'DECLINED' ? '❌' : '⏳';
              return (
                <div key={b.id} style={{ background: '#1e293b', padding: '8px', borderRadius: '8px', textAlign: 'center', fontSize: '0.75rem' }}>
                  <div style={{ fontWeight: 700 }}>{b.id}</div>
                  <div style={{ margin: '3px 0' }}>{icon} {b.optInStatus}</div>
                  <div style={{ color: '#38bdf8' }}>{b.orderedLiters > 0 ? `${b.orderedLiters.toLocaleString()} L` : '—'}</div>
                </div>
              );
            })}
          </div>

          {/* Live Message Log */}
          <div style={{ background: '#0b1120', borderRadius: '8px', padding: '10px', flex: 1, maxHeight: '195px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {waLogs.map((log) => (
              <div
                key={log.id}
                style={{
                  background: log.direction === 'INBOUND' ? '#1e293b' : '#0f2942',
                  borderLeft: `3px solid ${log.direction === 'INBOUND' ? '#10b981' : '#38bdf8'}`,
                  padding: '8px 10px',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '2px' }}>
                  <strong>{log.sender}</strong>
                  <span>{log.time}</span>
                </div>
                <div>{log.message}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom: Sensor Audit & Savings Ledger Table */}
      <section style={{ background: '#111827', border: '1px solid #1f2937', borderRadius: '12px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>📊 IoT Audit & Bulk Pooling Savings Ledger</h2>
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
                const saving = b.orderedLiters > 0 ? Math.round((b.orderedLiters / 1000) * 95) : 0;
                return (
                  <tr key={b.id} style={{ borderBottom: '1px solid #1e293b' }}>
                    <td style={{ padding: '10px', fontWeight: 600 }}>{b.name}</td>
                    <td style={{ padding: '10px', color: b.isClusterLead ? '#facc15' : '#94a3b8' }}>
                      {b.isClusterLead ? '★ Cluster Lead' : 'Member'}
                    </td>
                    <td style={{ padding: '10px' }}>{b.orderedLiters.toLocaleString()} L</td>
                    <td style={{ padding: '10px', color: '#38bdf8', fontWeight: 600 }}>{b.deliveredLiters.toLocaleString()} L</td>
                    <td style={{ padding: '10px', color: b.orderedLiters === 0 ? '#64748b' : variance === 0 ? '#10b981' : '#f59e0b' }}>
                      {b.orderedLiters === 0 ? '—' : variance === 0 ? '0 L (100% Verified)' : `${variance.toLocaleString()} L (In Progress)`}
                    </td>
                    <td style={{ padding: '10px', color: '#10b981', fontWeight: 600 }}>₹{saving}</td>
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