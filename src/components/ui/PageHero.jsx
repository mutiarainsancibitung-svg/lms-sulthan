import React from 'react';
import { motion } from 'framer-motion';

export function PageHero({ kicker, title, accent, subtitle, action }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2EC985] via-[#34CF8E] to-[#4AD9A0] text-white px-6 py-6 mb-5 shadow-card"
    >
      <div className="absolute -right-8 -top-10 w-44 h-44 rounded-2xl bg-white/10 rotate-12 pointer-events-none" />
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="max-w-xl">
          {kicker && (
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-50/90 mb-1">
              {kicker}
            </div>
          )}
          <h1 className="text-xl sm:text-2xl font-extrabold leading-snug">
            {title} {accent && <span className="text-white">{accent}</span>}
          </h1>
          {subtitle && <p className="text-xs sm:text-sm text-emerald-50/95 mt-1.5 leading-relaxed">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      {/* Estudy-style clean illustration on right */}
      <svg
        className="hidden lg:block absolute right-7 bottom-0 h-32 w-48 pointer-events-none"
        viewBox="0 0 220 135"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="76" y="16" width="84" height="114" rx="8" fill="#E0E7FF" fillOpacity="0.95" />
        <rect x="86" y="34" width="60" height="6" rx="3" fill="#C7D2FE" />
        <rect x="86" y="48" width="52" height="6" rx="3" fill="#C7D2FE" />
        <rect x="86" y="62" width="58" height="6" rx="3" fill="#C7D2FE" />
        <rect x="86" y="76" width="44" height="6" rx="3" fill="#C7D2FE" />
        <rect x="86" y="90" width="54" height="6" rx="3" fill="#C7D2FE" />
        {/* Stylized student figure */}
        <circle cx="118" cy="24" r="9" fill="#312E81" />
        <rect x="108" y="34" width="20" height="22" rx="6" fill="#4ADE80" />
        <path d="M108 54L100 72H115L118 54Z" fill="#6366F1" />
        <path d="M118 54L124 74H136L128 54Z" fill="#4F46E5" />
        {/* Giant Pencil */}
        <g transform="rotate(-24 148 80)">
          <rect x="142" y="42" width="11" height="68" rx="3" fill="#F59E0B" />
          <polygon points="142,110 153,110 147.5,123" fill="#FDE68A" />
          <polygon points="146,119 149,119 147.5,123" fill="#1E293B" />
        </g>
      </svg>
    </motion.div>
  );
}
