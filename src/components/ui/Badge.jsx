import React from 'react';

const TONES = {
  blue: 'bg-blue-50 text-blue-700 border-blue-200/60',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/60',
  violet: 'bg-violet-50 text-violet-700 border-violet-200/60',
  amber: 'bg-amber-50 text-amber-700 border-amber-200/60',
  rose: 'bg-rose-50 text-rose-700 border-rose-200/60',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200/60',
  slate: 'bg-slate-100 text-slate-700 border-slate-200/60',
};

export function Badge({ children, tone = 'slate', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border ${TONES[tone] || TONES.slate} ${className}`}
    >
      {children}
    </span>
  );
}
