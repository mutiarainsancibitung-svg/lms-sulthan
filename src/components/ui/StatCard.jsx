import React from 'react';
import { motion } from 'framer-motion';

const PALETTE = {
  blue: {
    box: 'bg-blue-50 text-blue-600',
    caption: 'text-blue-600',
  },
  emerald: {
    box: 'bg-emerald-50 text-emerald-600',
    caption: 'text-emerald-600',
  },
  violet: {
    box: 'bg-violet-50 text-violet-600',
    caption: 'text-violet-600',
  },
  amber: {
    box: 'bg-amber-50 text-amber-600',
    caption: 'text-amber-600',
  },
  rose: {
    box: 'bg-rose-50 text-rose-600',
    caption: 'text-rose-600',
  },
};

export function StatCard({ icon: Icon, label, value, caption, tone = 'blue', delay = 0, onClick }) {
  const colors = PALETTE[tone] || PALETTE.blue;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay }}
      whileHover={{ y: -2 }}
      onClick={onClick}
      className={`bg-white rounded-2xl border border-slate-100 shadow-soft p-4 flex items-center gap-3.5 transition-shadow hover:shadow-card ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${colors.box}`}>
        {Icon && <Icon className="w-6 h-6" strokeWidth={2} />}
      </div>
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500 truncate">{label}</div>
        <div className="text-2xl font-extrabold text-slate-800 tracking-tight leading-tight mt-0.5">{value}</div>
        {caption && <div className={`text-[11px] font-semibold mt-0.5 truncate ${colors.caption}`}>{caption}</div>}
      </div>
    </motion.div>
  );
}
