import React from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-[#2EC985] hover:bg-[#22b573] text-white shadow-sm shadow-emerald-500/20',
  secondary: 'bg-slate-100 hover:bg-slate-200 text-slate-700',
  white: 'bg-white/95 hover:bg-white text-emerald-600 shadow-sm font-bold',
  outline: 'bg-white border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 text-slate-700',
  ghost: 'bg-transparent hover:bg-slate-100 text-slate-600',
  success: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20',
  warning: 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm shadow-amber-500/20',
  danger: 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-600/20',
  softDanger: 'bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/70',
  softPrimary: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/70',
  softSuccess: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/70',
  softWarning: 'bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/70',
  indigo: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-600/20',
};

const SIZES = {
  xs: 'px-2.5 py-1.5 text-xs rounded-lg gap-1.5',
  sm: 'px-3 py-1.5 text-xs sm:text-sm rounded-xl gap-1.5',
  md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-5 py-3 text-sm font-semibold rounded-xl gap-2',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
