import React, { useEffect, useState } from 'react';
import { CalendarDays, Clock } from 'lucide-react';

export function LiveClock({ compact = false, className = '' }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const dayDate = new Intl.DateTimeFormat('id-ID', {
    weekday: compact ? 'short' : 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(now);

  const timeStr = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(now)
    .replace(/\./g, ':');

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50/75 border border-emerald-200/70 text-emerald-800 whitespace-nowrap shrink-0 ${className}`}
    >
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
        <CalendarDays className="w-3.5 h-3.5 text-[#2EC985] shrink-0" />
        <span>{dayDate}</span>
      </span>
      <span className="text-emerald-300 text-xs">·</span>
      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold tabular-nums text-emerald-700">
        <Clock className="w-3.5 h-3.5 text-[#2EC985] shrink-0" />
        <span>{timeStr}</span>
      </span>
    </div>
  );
}
