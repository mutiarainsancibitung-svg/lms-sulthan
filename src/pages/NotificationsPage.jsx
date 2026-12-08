import React, { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LayoutSwitcher, getGridColsClass, useLayoutCols } from '../components/ui/LayoutSwitcher';
import { useToast } from '../components/ui/ToastProvider';
import { formatDateTime } from '../utils/format';

export function NotificationsPage({ onNavigate }) {
  const { data, unreadCount, mutate } = useLms();
  const toast = useToast();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [cols, setCols] = useLayoutCols('notifications', 3);

  const list = (data?.notifications || []).filter((n) => !onlyUnread || Number(n.is_read) === 0);

  const resolvePage = (url) => {
    if (!url) return 'dashboard';
    if (url.includes('assignment')) return 'assignments';
    if (url.includes('material')) return 'materials';
    if (url.includes('meeting')) return 'meetings';
    if (url.includes('attendance')) return 'attendance';
    if (url.includes('class')) return 'classes';
    return 'dashboard';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">Pusat Notifikasi</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Riwayat informasi pengumuman, materi, tugas, nilai, dan presensi ({unreadCount} belum dibaca).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LayoutSwitcher value={cols} onChange={setCols} />
          <Button
            size="sm"
            variant={onlyUnread ? 'primary' : 'outline'}
            onClick={() => setOnlyUnread((v) => !v)}
          >
            {onlyUnread ? 'Menampilkan Belum Dibaca' : 'Filter Belum Dibaca'}
          </Button>
          {unreadCount > 0 && (
            <Button
              size="sm"
              variant="softPrimary"
              onClick={() =>
                mutate('notifications_mark_read', { all: true }).then(() =>
                  toast.success('Semua notifikasi ditandai dibaca.')
                )
              }
            >
              <CheckCheck className="w-4 h-4" />
              Tandai Semua Dibaca
            </Button>
          )}
        </div>
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState icon={Bell} title="Tidak ada notifikasi" description="Semua pemberitahuan sudah terbaca." />
        </Card>
      ) : (
        <div className={getGridColsClass(cols, { gap: 'gap-4' })}>
          {list.map((n) => {
            const unread = Number(n.is_read) === 0;
            return (
              <Card
                key={n.id}
                onClick={() => {
                  if (unread) mutate('notifications_mark_read', { id: n.id });
                  onNavigate(resolvePage(n.action_url));
                }}
                className={`flex flex-col justify-between gap-3 cursor-pointer transition-all hover:shadow-md ${
                  unread ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/70' : 'hover:border-emerald-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      unread ? 'bg-[#2EC985] text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold text-slate-800 line-clamp-2">{n.title}</span>
                      {unread && <Badge tone="emerald" className="shrink-0">Baru</Badge>}
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 whitespace-pre-line">{n.message}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100/80 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{unread ? 'Belum dibaca' : 'Sudah dibaca'}</span>
                  <span>{formatDateTime(n.created_at)}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
