import React from 'react';
import { motion } from 'framer-motion';

/**
 * Smooth SVG spline curve chart inspired by the Estudy "My Activity" analytics card.
 */
export function ActivityLineChart({ points = [] }) {
  const safePoints =
    points.length > 0
      ? points
      : [
          { label: 'Sab', value: 1 },
          { label: 'Min', value: 3 },
          { label: 'Sen', value: 2 },
          { label: 'Sel', value: 5 },
          { label: 'Rab', value: 4 },
          { label: 'Kam', value: 6 },
          { label: 'Jum', value: 7 },
        ];

  const width = 340;
  const height = 135;
  const padX = 16;
  const padY = 22;
  const maxVal = Math.max(4, ...safePoints.map((p) => Number(p.value || 0)));

  const coords = safePoints.map((p, i) => {
    const x = padX + (i * (width - padX * 2)) / Math.max(1, safePoints.length - 1);
    const y = height - padY - (Number(p.value || 0) / maxVal) * (height - padY * 2);
    return { x, y, ...p };
  });

  // Build smooth cubic bezier path
  let pathD = '';
  if (coords.length > 0) {
    pathD = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const curr = coords[i];
      const next = coords[i + 1];
      const cx = (curr.x + next.x) / 2;
      pathD += ` C ${cx} ${curr.y}, ${cx} ${next.y}, ${next.x} ${next.y}`;
    }
  }

  const areaD =
    coords.length > 0
      ? `${pathD} L ${coords[coords.length - 1].x} ${height - 14} L ${coords[0].x} ${height - 14} Z`
      : '';

  const peak = coords.reduce((best, cur) => (cur.value >= best.value ? cur : best), coords[0]);

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 overflow-visible">
        <defs>
          <linearGradient id="estudyLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="55%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#2EC985" />
          </linearGradient>
          <linearGradient id="estudyAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2EC985" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#818CF8" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {areaD && <path d={areaD} fill="url(#estudyAreaGrad)" />}
        {pathD && (
          <motion.path
            d={pathD}
            fill="none"
            stroke="url(#estudyLineGrad)"
            strokeWidth="3.2"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
          />
        )}

        {peak && (
          <g>
            <line
              x1={peak.x}
              y1={peak.y + 6}
              x2={peak.x}
              y2={height - 14}
              stroke="#cbd5e1"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <circle cx={peak.x} cy={peak.y} r="5" fill="#2EC985" stroke="#ffffff" strokeWidth="2.5" />
            <text
              x={peak.x}
              y={Math.max(12, peak.y - 11)}
              textAnchor="middle"
              className="fill-emerald-600 text-[10px] font-extrabold"
            >
              {peak.value} Aktivitas
            </text>
          </g>
        )}
      </svg>

      <div className="flex items-center justify-between px-2 text-[11px] font-medium text-slate-400">
        {safePoints.map((p, idx) => (
          <span
            key={idx}
            className={peak && p.label === peak.label ? 'text-slate-800 font-bold' : ''}
          >
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}
