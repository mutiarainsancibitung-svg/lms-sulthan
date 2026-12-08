import React from 'react';

export function ClassMultiSelect({ classes = [], selectedIds = [], onChange, label = 'Bagikan ke Kelas' }) {
  const allSelected = classes.length > 0 && selectedIds.length === classes.length;

  const toggleAll = () => {
    if (allSelected) onChange([]);
    else onChange(classes.map((c) => Number(c.id)));
  };

  const toggleOne = (id) => {
    const numId = Number(id);
    if (selectedIds.includes(numId)) onChange(selectedIds.filter((x) => x !== numId));
    else onChange([...selectedIds, numId]);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-xs font-bold text-slate-700">{label}</label>
        {classes.length > 1 && (
          <button
            type="button"
            onClick={toggleAll}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            {allSelected ? 'Batal Pilih Semua' : 'Pilih Semua'}
          </button>
        )}
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 max-h-44 overflow-y-auto space-y-1.5">
        {classes.length === 0 ? (
          <div className="text-xs text-slate-500 p-2">Belum ada kelas tersedia.</div>
        ) : (
          classes.map((c) => {
            const checked = selectedIds.includes(Number(c.id));
            return (
              <label
                key={c.id}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer text-xs transition-colors ${
                  checked ? 'bg-blue-50 text-blue-800 font-semibold' : 'hover:bg-white text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleOne(c.id)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="truncate flex-1">{c.name}</span>
                <span className="text-[11px] font-semibold text-slate-400">{c.code}</span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
