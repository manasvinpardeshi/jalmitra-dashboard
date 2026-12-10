import { useState } from 'react';
import type { Building, ClusterConfig, PoolState } from '../types';
import { getStatusBadge, TANKER } from '../types';

interface ClusterMapProps {
  cluster: ClusterConfig;
  buildings: Building[];
  poolState: PoolState;
  tankerPlate: string;
}

type ViewMode = 'SPLIT' | 'MAP' | 'GRID';

export default function ClusterMap({
  cluster,
  buildings,
  poolState,
  tankerPlate,
}: ClusterMapProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('SPLIT');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const posById = new Map(cluster.societies.map((s) => [s.id, s.mapPos]));

  const anyMunicipalCut =
    poolState !== 'MUNICIPAL_ACTIVE' &&
    buildings.some((b) => b.pipelineStatus !== 'FLOWING');

  const isSocietyMunicipalFlowing = (b: Building) =>
    poolState === 'MUNICIPAL_ACTIVE' || b.pipelineStatus === 'FLOWING';

  const displayPlate = tankerPlate && tankerPlate !== '—' ? tankerPlate : TANKER;

  // Determine tanker spatial state
  const unloadingBuilding = buildings.find((b) => b.pipelineStatus === 'UNLOADING');
  const disputedBuilding = buildings.find((b) => b.pipelineStatus === 'DISPUTED');
  const optedInBuildings = buildings.filter(
    (b) => b.optInStatus === 'OPTED_IN' && b.orderedLiters > 0
  );
  const firstOptedPos = optedInBuildings[0]
    ? posById.get(optedInBuildings[0].id)
    : cluster.societies[0]?.mapPos;
  const lastOptedPos =
    optedInBuildings.length > 0
      ? posById.get(optedInBuildings[optedInBuildings.length - 1].id)
      : firstOptedPos;

  const dockTarget =
    unloadingBuilding ??
    disputedBuilding ??
    (poolState === 'VERIFIED' ? optedInBuildings[optedInBuildings.length - 1] : undefined);
  const dockTargetPos = dockTarget ? posById.get(dockTarget.id) : undefined;

  const getDockCoords = (pos: { x: number; y: number }) => {
    if (pos.y < 140) return { x: pos.x, y: pos.y + 62, hoseToY: pos.y + 42 };
    if (pos.y > 210) return { x: pos.x, y: pos.y - 62, hoseToY: pos.y - 42 };
    return { x: pos.x - 108, y: pos.y, hoseToY: pos.y };
  };

  const dockedCoords = dockTargetPos ? getDockCoords(dockTargetPos) : null;

  // Route path for EN_ROUTE tanker animation
  const routeEnd = firstOptedPos ?? { x: 300, y: 95 };
  const routeTurnY = routeEnd.y < 140 ? routeEnd.y + 62 : routeEnd.y - 62;
  const enRoutePath = `M 82 238 L 82 178 L ${routeEnd.x} 178 L ${routeEnd.x} ${routeTurnY}`;

  // Active inspected society for the footer bar
  const inspectedBuilding =
    buildings.find((b) => b.id === selectedId) ??
    unloadingBuilding ??
    disputedBuilding ??
    buildings.find((b) => b.isClusterLead) ??
    buildings[0];

  const showTankerMotion = poolState === 'EN_ROUTE';
  const showTankerDocked =
    (poolState === 'UNLOADING' || poolState === 'VERIFIED' || poolState === 'DISPUTED') &&
    dockedCoords !== null &&
    dockTargetPos !== undefined;

  const renderTankerUnit = (
    x: number,
    y: number,
    accentColor: string,
    statusLabel?: string
  ) => (
    <g transform={`translate(${x}, ${y})`}>
      {poolState === 'DISPUTED' && (
        <circle
          r="28"
          fill="none"
          stroke="#ef4444"
          strokeWidth="2.5"
          className="pipeline-pulse"
        />
      )}
      {poolState === 'UNLOADING' && (
        <circle
          r="26"
          fill="rgba(245, 158, 11, 0.14)"
          stroke="#f59e0b"
          strokeWidth="1.5"
          className="pipeline-pulse"
        />
      )}
      {/* Truck body */}
      <rect
        x="-26"
        y="-12"
        width="36"
        height="20"
        rx="5"
        fill="#0f172a"
        stroke={accentColor}
        strokeWidth="2"
      />
      {/* Water tank highlight */}
      <rect x="-22" y="-8" width="28" height="12" rx="3" fill={accentColor} opacity="0.28" />
      {/* Cab */}
      <path
        d="M 10 -9 L 21 -9 L 25 -2 L 25 8 L 10 8 Z"
        fill="#1e293b"
        stroke={accentColor}
        strokeWidth="1.8"
      />
      <rect x="14" y="-6" width="7" height="5" rx="1" fill="#bae6fd" />
      {/* Wheels */}
      <circle cx="-15" cy="9" r="3.5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.5" />
      <circle cx="0" cy="9" r="3.5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.5" />
      <circle cx="17" cy="9" r="3.5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.5" />
      {/* License plate pill */}
      <rect
        x="-38"
        y="-28"
        width="76"
        height="14"
        rx="4"
        fill="#020617"
        stroke={accentColor}
        strokeWidth="1"
      />
      <text
        x="0"
        y="-18.5"
        textAnchor="middle"
        fill="#f8fafc"
        fontSize="8.2"
        fontWeight="700"
        fontFamily="ui-monospace, monospace"
      >
        {displayPlate}
      </text>
      {statusLabel && (
        <text
          x="0"
          y="22"
          textAnchor="middle"
          fill={accentColor}
          fontSize="8"
          fontWeight="700"
        >
          {statusLabel}
        </text>
      )}
    </g>
  );

  return (
    <div
      style={{
        background: '#111827',
        border: '1px solid #1f2937',
        borderRadius: '12px',
        padding: '16px',
      }}
    >
      {/* Header + View Switcher */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', color: '#f8fafc' }}>
            🗺️ {cluster.code} Pipeline Topology &amp; Society Grid ({buildings.length}{' '}
            Societies)
          </h2>
          <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: '2px' }}>
            {cluster.areaLabel} • Green = Flowing • Pulsing Red = Cut • Animated Tanker ={' '}
            {TANKER}
          </div>
        </div>

        <div
          role="group"
          aria-label="Cluster display mode"
          style={{
            display: 'inline-flex',
            background: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: '8px',
            padding: '2px',
            gap: '2px',
          }}
        >
          {(['SPLIT', 'MAP', 'GRID'] as const).map((mode) => {
            const active = viewMode === mode;
            const label =
              mode === 'SPLIT' ? 'Map + Grid' : mode === 'MAP' ? 'Map Only' : 'Grid Only';
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                aria-pressed={active}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  background: active ? '#1d4ed8' : 'transparent',
                  color: active ? '#ffffff' : '#94a3b8',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive SVG Neighborhood Pipeline & Transit Map */}
      {viewMode !== 'GRID' && (
        <div
          style={{
            background: '#090f1d',
            border: '1px solid #1e293b',
            borderRadius: '10px',
            padding: '10px',
            marginBottom: viewMode === 'SPLIT' ? '14px' : '0',
          }}
        >
          <svg
            viewBox="0 0 760 360"
            role="img"
            aria-label={`${cluster.code} interactive municipal water pipeline and tanker transit map`}
            style={{ width: '100%', height: 'auto', display: 'block' }}
          >
            <defs>
              <pattern
                id={`grid-${cluster.id}`}
                width="24"
                height="24"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 24 0 L 0 0 0 24"
                  fill="none"
                  stroke="#131f35"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            {/* Blueprint grid background */}
            <rect width="760" height="360" rx="8" fill="#090f1d" />
            <rect width="760" height="360" rx="8" fill={`url(#grid-${cluster.id})`} />

            {/* Neighborhood Road Corridors */}
            <path
              d="M 82 238 L 82 178 L 658 178"
              fill="none"
              stroke="#172033"
              strokeWidth="22"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 82 238 L 82 178 L 658 178"
              fill="none"
              stroke="#334155"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
            {/* Vertical feeder avenues to opted-in societies */}
            {optedInBuildings.map((b) => {
              const p = posById.get(b.id);
              if (!p) return null;
              const targetY = p.y < 140 ? p.y + 42 : p.y > 210 ? p.y - 42 : p.y;
              return (
                <line
                  key={`road-${b.id}`}
                  x1={p.x}
                  y1={178}
                  x2={p.x}
                  y2={targetY}
                  stroke="#172033"
                  strokeWidth="16"
                />
              );
            })}

            {/* Municipal Pipeline Trunk Spine */}
            <path
              d="M 82 76 L 166 76 L 166 24 L 660 24 M 166 76 L 166 336 L 600 336"
              fill="none"
              stroke={anyMunicipalCut ? '#ef4444' : '#10b981'}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={anyMunicipalCut ? 'pipeline-pulse' : 'pipeline-flow'}
            />

            {/* Per-Society Municipal Branch Pipelines */}
            {buildings.map((b) => {
              const pos = posById.get(b.id);
              if (!pos) return null;
              const flowing = isSocietyMunicipalFlowing(b);
              const isTopOrMid = pos.y <= 200;
              const pipeYStart = isTopOrMid ? 24 : 336;
              const pipeYEnd = isTopOrMid ? pos.y - 42 : pos.y + 42;
              return (
                <g key={`pipe-${b.id}`}>
                  <line
                    x1={pos.x}
                    y1={pipeYStart}
                    x2={pos.x}
                    y2={pipeYEnd}
                    stroke={flowing ? '#10b981' : '#ef4444'}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    className={flowing ? 'pipeline-flow' : 'pipeline-pulse'}
                  />
                  {/* Valve dot at society inlet */}
                  <circle
                    cx={pos.x}
                    cy={pipeYEnd}
                    r="4.5"
                    fill={flowing ? '#10b981' : '#ef4444'}
                    stroke="#090f1d"
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}

            {/* Active Tanker Route Highlight */}
            {(poolState === 'EN_ROUTE' ||
              poolState === 'UNLOADING' ||
              poolState === 'VERIFIED' ||
              poolState === 'DISPUTED') && (
              <path
                d={`M 82 238 L 82 178 L ${lastOptedPos?.x ?? 580} 178`}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                opacity="0.7"
              />
            )}

            {/* Municipal Trunk Valve Station */}
            <g transform="translate(22, 42)">
              <rect
                width="120"
                height="68"
                rx="8"
                fill="#0f172a"
                stroke={anyMunicipalCut ? '#ef4444' : '#10b981'}
                strokeWidth="2"
              />
              <text x="10" y="20" fill="#94a3b8" fontSize="8.5" fontWeight="700">
                MUNICIPAL MAIN
              </text>
              <text x="10" y="37" fill="#f8fafc" fontSize="10.5" fontWeight="700">
                {cluster.id === 'B4' ? 'PCMC Trunk' : 'PMC Trunk'}
              </text>
              <rect
                x="10"
                y="45"
                width="74"
                height="15"
                rx="4"
                fill={anyMunicipalCut ? '#7f1d1d' : '#064e3b'}
              />
              <text
                x="47"
                y="55.5"
                textAnchor="middle"
                fill={anyMunicipalCut ? '#fca5a5' : '#34d399'}
                fontSize="8"
                fontWeight="700"
              >
                {anyMunicipalCut ? 'VALVE CUT' : 'FLOWING'}
              </text>
            </g>

            {/* Tanker Dispatch Hub */}
            <g transform="translate(22, 238)">
              <rect
                width="120"
                height="72"
                rx="8"
                fill="#0f172a"
                stroke={
                  poolState === 'EN_ROUTE' || poolState === 'UNLOADING'
                    ? '#38bdf8'
                    : '#334155'
                }
                strokeWidth="1.8"
              />
              <text x="10" y="20" fill="#94a3b8" fontSize="8.5" fontWeight="700">
                TANKER DEPOT
              </text>
              <text x="10" y="37" fill="#38bdf8" fontSize="10" fontWeight="700">
                {displayPlate}
              </text>
              <text x="10" y="54" fill="#cbd5e1" fontSize="8.5">
                {poolState === 'EN_ROUTE'
                  ? 'Dispatched • En Route'
                  : poolState === 'UNLOADING'
                  ? 'Docked at Society'
                  : poolState === 'VERIFIED'
                  ? 'Delivery Complete'
                  : poolState === 'DISPUTED'
                  ? 'Audit Disputed'
                  : 'Standby (25,000 L)'}
              </text>
            </g>

            {/* Society Nodes with Live Sump Gauges */}
            {buildings.map((b) => {
              const pos = posById.get(b.id);
              if (!pos) return null;
              const badge = getStatusBadge(b.pipelineStatus);
              const isSelected = inspectedBuilding?.id === b.id;
              const sumpColor =
                b.sumpPercent < 30
                  ? '#ef4444'
                  : b.sumpPercent >= 70
                  ? '#10b981'
                  : '#38bdf8';

              return (
                <g
                  key={`node-${b.id}`}
                  transform={`translate(${pos.x - 74}, ${pos.y - 42})`}
                  onClick={() => setSelectedId(b.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(b.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${b.name}, sump ${b.sumpPercent} percent, status ${badge.label}`}
                  style={{ cursor: 'pointer', outline: 'none' }}
                >
                  <rect
                    width="148"
                    height="84"
                    rx="10"
                    fill="#111c33"
                    stroke={isSelected ? '#f8fafc' : badge.border}
                    strokeWidth={isSelected ? '2.5' : '2'}
                    className={
                      b.pipelineStatus === 'CUT' ? 'pipeline-pulse-stroke' : undefined
                    }
                  />
                  {/* Society Name + Lead Tag */}
                  <text
                    x="10"
                    y="19"
                    fill="#f8fafc"
                    fontSize="10.5"
                    fontWeight="700"
                  >
                    {b.name.length > 17 ? `${b.name.slice(0, 16)}…` : b.name}
                  </text>
                  {b.isClusterLead && (
                    <g transform="translate(108, 7)">
                      <rect width="32" height="14" rx="7" fill="#422006" />
                      <text
                        x="16"
                        y="17"
                        transform="translate(0, -7)"
                        textAnchor="middle"
                        fill="#facc15"
                        fontSize="7.5"
                        fontWeight="700"
                      >
                        ★ LEAD
                      </text>
                    </g>
                  )}

                  {/* Sump Gauge Label + Bar */}
                  <text x="10" y="36" fill="#94a3b8" fontSize="8.5">
                    Sump
                  </text>
                  <text
                    x="138"
                    y="36"
                    textAnchor="end"
                    fill="#f8fafc"
                    fontSize="9.5"
                    fontWeight="700"
                  >
                    {b.sumpPercent}%
                  </text>
                  <rect x="10" y="42" width="128" height="8" rx="4" fill="#090f1d" />
                  <rect
                    x="10"
                    y="42"
                    width={Math.max(4, (128 * b.sumpPercent) / 100)}
                    height="8"
                    rx="4"
                    fill={sumpColor}
                    style={{ transition: 'width 0.4s ease' }}
                  />

                  {/* Status Pill + Flow */}
                  <rect
                    x="10"
                    y="58"
                    width="82"
                    height="17"
                    rx="5"
                    fill={badge.bg}
                  />
                  <text
                    x="51"
                    y="69.5"
                    textAnchor="middle"
                    fill={badge.color}
                    fontSize="7.3"
                    fontWeight="700"
                  >
                    {badge.label.replace('MUNICIPAL ', '')}
                  </text>
                  <text
                    x="138"
                    y="69.5"
                    textAnchor="end"
                    fill={b.flowLpm > 0 ? '#fbbf24' : '#64748b'}
                    fontSize="8.5"
                    fontWeight="700"
                  >
                    {b.flowLpm > 0 ? `${b.flowLpm} L/m` : b.orderedLiters > 0 ? `${(b.orderedLiters / 1000).toFixed(1)}kL` : '0 L'}
                  </text>
                </g>
              );
            })}

            {/* Tanker Docked Hose during UNLOADING */}
            {poolState === 'UNLOADING' && dockedCoords && dockTargetPos && (
              <line
                x1={dockedCoords.x}
                y1={dockedCoords.y}
                x2={
                  dockTargetPos.y >= 140 && dockTargetPos.y <= 210
                    ? dockTargetPos.x - 74
                    : dockTargetPos.x
                }
                y2={dockedCoords.hoseToY}
                stroke="#f59e0b"
                strokeWidth="4"
                strokeDasharray="5 4"
                className="pipeline-flow"
              />
            )}

            {/* Animated Tanker Icon: Parked at Depot (IDLE/POLLING) */}
            {(poolState === 'IDLE' || poolState === 'POLLING' || poolState === 'LEAD_BOOKING') &&
              renderTankerUnit(82, 286, '#475569')}

            {/* Animated Tanker Icon: Moving along route during EN_ROUTE */}
            {showTankerMotion && (
              <g>
                <animateMotion
                  dur="3.6s"
                  repeatCount="indefinite"
                  path={enRoutePath}
                />
                {renderTankerUnit(0, 0, '#38bdf8', 'EN ROUTE')}
              </g>
            )}

            {/* Animated Tanker Icon: Docked at opted-in society during UNLOADING / VERIFIED / DISPUTED */}
            {showTankerDocked &&
              dockedCoords &&
              renderTankerUnit(
                dockedCoords.x,
                dockedCoords.y,
                poolState === 'DISPUTED'
                  ? '#ef4444'
                  : poolState === 'VERIFIED'
                  ? '#10b981'
                  : '#f59e0b',
                poolState === 'UNLOADING'
                  ? `${unloadingBuilding?.flowLpm ?? 0} L/min`
                  : poolState === 'VERIFIED'
                  ? 'VERIFIED ✓'
                  : 'DISPUTED ⚠'
              )}
          </svg>

          {/* Interactive Selected Society Telemetry Bar */}
          {inspectedBuilding && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                marginTop: '8px',
                padding: '7px 10px',
                background: '#0f172a',
                borderRadius: '7px',
                border: '1px solid #1e293b',
                fontSize: '0.76rem',
              }}
            >
              <div style={{ color: '#e2e8f0' }}>
                <strong style={{ color: '#38bdf8' }}>{inspectedBuilding.name}</strong>{' '}
                <span style={{ color: '#64748b' }}>({inspectedBuilding.id})</span>
                {inspectedBuilding.isClusterLead ? ' • ★ Cluster Lead' : ''}
              </div>
              <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', color: '#cbd5e1' }}>
                <span>
                  Sump: <strong>{inspectedBuilding.sumpPercent}%</strong>
                </span>
                <span>
                  Ordered:{' '}
                  <strong>{inspectedBuilding.orderedLiters.toLocaleString()} L</strong>
                </span>
                <span>
                  Metered:{' '}
                  <strong style={{ color: '#10b981' }}>
                    {inspectedBuilding.deliveredLiters.toLocaleString()} L
                  </strong>
                </span>
                <span>
                  Inlet Flow:{' '}
                  <strong style={{ color: '#fbbf24' }}>
                    {inspectedBuilding.flowLpm} L/min
                  </strong>
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Society Cards Grid */}
      {viewMode !== 'MAP' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
            gap: '12px',
          }}
        >
          {buildings.map((b) => {
            const badge = getStatusBadge(b.pipelineStatus);
            const isSelected = inspectedBuilding?.id === b.id;
            return (
              <div
                key={b.id}
                onClick={() => setSelectedId(b.id)}
                style={{
                  background: '#1e293b',
                  border: `2px solid ${isSelected ? '#38bdf8' : badge.border}`,
                  borderRadius: '10px',
                  padding: '12px',
                  cursor: 'pointer',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '6px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{b.name}</div>
                    <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>ID: {b.id}</div>
                  </div>
                  {b.isClusterLead && (
                    <span
                      style={{
                        background: '#422006',
                        color: '#facc15',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: '999px',
                      }}
                    >
                      ★ LEAD
                    </span>
                  )}
                </div>

                <div style={{ marginTop: '10px' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.78rem',
                      marginBottom: '4px',
                    }}
                  >
                    <span style={{ color: '#cbd5e1' }}>Sump Level</span>
                    <strong>{b.sumpPercent}%</strong>
                  </div>
                  <div
                    style={{
                      background: '#0f172a',
                      height: '7px',
                      borderRadius: '4px',
                      overflow: 'hidden',
                    }}
                  >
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

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '10px',
                    fontSize: '0.75rem',
                  }}
                >
                  <span
                    style={{
                      background: badge.bg,
                      color: badge.color,
                      padding: '2px 7px',
                      borderRadius: '6px',
                      fontWeight: 700,
                    }}
                  >
                    {badge.label}
                  </span>
                  <span style={{ color: '#cbd5e1' }}>{b.flowLpm} L/min</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
