import React, { useState } from 'react';
import { Columns2, Columns3, LayoutGrid, Rows3 } from 'lucide-react';

const COL_META = {
  1: { Icon: Rows3, short: '1', full: '1 Kolom', title: '1 Kolom (Menurun ke bawah)' },
  2: { Icon: Columns2, short: '2', full: '2 Kolom', title: 'Tampilan 2 Kolom' },
  3: { Icon: Columns3, short: '3', full: '3 Kolom', title: 'Tampilan 3 Kolom' },
  4: { Icon: LayoutGrid, short: '4', full: '4 Kolom', title: 'Tampilan 4 Kolom' },
};

const GRID_DEFAULT = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 md:grid-cols-2',
  3: 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
};

const GRID_DENSE = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
};

export function useLayoutCols(storageKey, defaultCols = 3, allowed = [1, 2, 3]) {
  const [cols, setCols] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem(`lms_layout_cols_${storageKey}`));
      if (allowed.includes(saved)) return saved;
    } catch {
      // Ignore storage access errors in restricted environments
    }
    return defaultCols;
  });

  const updateCols = (next) => {
    const num = Number(next);
    if (!allowed.includes(num)) return;
    setCols(num);
    try {
      window.localStorage.setItem(`lms_layout_cols_${storageKey}`, String(num));
    } catch {
      // Ignore storage write errors
    }
  };

  return [cols, updateCols];
}

export function getGridColsClass(cols, { gap = 'gap-5', dense = false } = {}) {
  const map = dense ? GRID_DENSE : GRID_DEFAULT;
  return `grid ${map[cols] || GRID_DEFAULT[3]} ${gap}`;
}

export function LayoutSwitcher({
  value,
  onChange,
  options = [1, 2, 3],
  compact = false,
  className = '',
}) {
  return (
    <div
      role="group"
      aria-label="Pilihan jumlah kolom tampilan"
      className={`inline-flex items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-2xl shadow-sm shrink-0 ${className}`}
    >
      {options.map((n) => {
        const meta = COL_META[n] || COL_META[3];
        const Icon = meta.Icon;
        const active = Number(value) === n;
        return (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            title={meta.title}
            aria-pressed={active}
            className={`inline-flex items-center rounded-xl font-bold transition-all whitespace-nowrap ${
              compact ? 'gap-1 px-2 py-1 text-[11px]' : 'gap-1.5 px-2.5 py-1.5 text-xs'
            } ${
              active
                ? 'bg-[#2EC985] text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            {compact ? (
              <span>{meta.short}</span>
            ) : (
              <>
                <span className="hidden md:inline">{meta.full}</span>
                <span className="md:hidden">{meta.short}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
