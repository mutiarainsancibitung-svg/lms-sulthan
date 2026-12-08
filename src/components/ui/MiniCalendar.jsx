import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';
import { parseDate } from '../../utils/format';

const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function keyOf(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function MiniCalendar({ events = [], onViewCalendar }) {
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedKey, setSelectedKey] = useState(keyOf(today));

  const eventMap = useMemo(() => {
    const map = new Map();
    for (const ev of events) {
      const d = parseDate(ev.date);
      if (!d) continue;
      const k = keyOf(d);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(ev);
    }
    return map;
  }, [events]);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const list = [];
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthDays - i);
      list.push({ date: d, outside: true, key: keyOf(d) });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      list.push({ date: d, outside: false, key: keyOf(d) });
    }
    while (list.length % 7 !== 0 || list.length < 35) {
      const nextIdx = list.length - (startWeekday + daysInMonth) + 1;
      const d = new Date(year, month + 1, nextIdx);
      list.push({ date: d, outside: true, key: keyOf(d) });
    }
    return list;
  }, [cursor]);

  const selectedEvents = eventMap.get(selectedKey) || [];

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-slate-700 min-w-[125px] text-center">
            {MONTHS[cursor.getMonth()]} {cursor.getFullYear()}
          </span>
          <button
            type="button"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        {onViewCalendar && (
          <button
            type="button"
            onClick={onViewCalendar}
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
          >
            Lihat Jadwal
          </button>
        )}
      </div>

      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400 mb-1.5">
        {DAYS.map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {cells.map((cell) => {
          const isSelected = cell.key === selectedKey;
          const isToday = cell.key === keyOf(today);
          const isSunday = cell.date.getDay() === 0;
          const dayEvents = eventMap.get(cell.key) || [];
          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => setSelectedKey(cell.key)}
              className={`relative h-8 rounded-lg font-medium flex flex-col items-center justify-center transition-colors ${
                isSelected
                  ? 'bg-[#2EC985] text-white font-bold shadow-sm'
                  : cell.outside
                    ? 'text-slate-300 hover:bg-slate-50'
                    : isSunday
                      ? 'text-rose-500 hover:bg-rose-50'
                      : isToday
                        ? 'bg-emerald-50 text-emerald-700 font-bold'
                        : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{cell.date.getDate()}</span>
              {dayEvents.length > 0 && (
                <span
                  className={`w-1.5 h-1.5 rounded-sm mt-0.5 ${
                    isSelected ? 'bg-white' : 'bg-blue-500'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {selectedEvents.length > 0 ? (
        <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 max-h-24 overflow-y-auto">
          {selectedEvents.slice(0, 3).map((ev, idx) => (
            <div key={idx} className="flex items-center gap-2 text-xs">
              <span
                className={`w-2 h-2 rounded-sm shrink-0 ${
                  ev.kind === 'meeting' ? 'bg-blue-500' : 'bg-amber-500'
                }`}
              />
              <span className="truncate font-medium text-slate-700">{ev.title}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-400">
          <CalendarIcon className="w-3.5 h-3.5" />
          <span>Tidak ada agenda pada tanggal terpilih</span>
        </div>
      )}
    </div>
  );
}
