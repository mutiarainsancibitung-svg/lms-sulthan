import React, { useMemo, useState } from 'react';
import { MessageSquare, Send, Search, Users, BookOpen } from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/ToastProvider';
import { formatDateTime, parseDate } from '../utils/format';
import { isTeacherRole, roleLabel } from '../utils/auth';

/**
 * Estudy Image 4 inspired two-pane Discussion & Direct Chat module.
 */
export function ChatPage() {
  const { user, data, mutate } = useLms();
  const toast = useToast();

  const classes = data?.classes || [];
  const participants = data?.participants || data?.students || [];
  const discussions = data?.discussions || [];

  const [mode, setMode] = useState('classes'); // 'classes' | 'peers'
  const [search, setSearch] = useState('');
  const [selectedClassId, setSelectedClassId] = useState(() => classes[0]?.id || null);
  const [selectedPeerId, setSelectedPeerId] = useState(null);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);

  const userMap = useMemo(() => {
    const m = new Map();
    for (const p of participants) m.set(Number(p.id), p);
    if (user) m.set(Number(user.id), user);
    return m;
  }, [participants, user]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q));
  }, [classes, search]);

  const filteredPeers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants
      .filter((p) => Number(p.id) !== Number(user?.id))
      .filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [participants, user, search]);

  const activeThread = useMemo(() => {
    if (mode === 'classes' && selectedClassId) {
      return discussions
        .filter((d) => d.kind === 'stream' && Number(d.class_id) === Number(selectedClassId))
        .sort((a, b) => (parseDate(a.created_at)?.getTime() || 0) - (parseDate(b.created_at)?.getTime() || 0));
    }
    if (mode === 'peers' && selectedPeerId) {
      return discussions
        .filter(
          (d) =>
            d.kind === 'direct' &&
            ((Number(d.sender_id) === Number(user?.id) && Number(d.recipient_id) === Number(selectedPeerId)) ||
              (Number(d.sender_id) === Number(selectedPeerId) && Number(d.recipient_id) === Number(user?.id)))
        )
        .sort((a, b) => (parseDate(a.created_at)?.getTime() || 0) - (parseDate(b.created_at)?.getTime() || 0));
    }
    return [];
  }, [discussions, mode, selectedClassId, selectedPeerId, user]);

  const activeTitle =
    mode === 'classes'
      ? classes.find((c) => Number(c.id) === Number(selectedClassId))?.name || 'Pilih Kelas'
      : userMap.get(Number(selectedPeerId))?.name || 'Pilih Kontak';

  const handleSend = async (e) => {
    e.preventDefault();
    if (!messageText.trim()) return;
    setSending(true);
    try {
      await mutate('discussions_post', {
        kind: mode === 'classes' ? 'stream' : 'direct',
        class_id: mode === 'classes' ? Number(selectedClassId) : 0,
        recipient_id: mode === 'peers' ? Number(selectedPeerId) : null,
        message: messageText.trim(),
      });
      setMessageText('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-140px)] min-h-[540px]">
      {/* Left Conversations List */}
      <Card className="lg:col-span-4 flex flex-col overflow-hidden">
        <div className="space-y-3 pb-3 border-b border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kelas atau kontak..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('classes')}
              className={`py-2 rounded-xl text-xs font-bold transition-all ${
                mode === 'classes'
                  ? 'bg-[#2EC985] text-white shadow-sm'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Forum Kelas
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('peers');
                if (!selectedPeerId && filteredPeers[0]) setSelectedPeerId(filteredPeers[0].id);
              }}
              className={`py-2 rounded-xl text-xs font-bold transition-all ${
                mode === 'peers'
                  ? 'bg-[#2EC985] text-white shadow-sm'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Pesan Pribadi
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto pt-2 space-y-1">
          {mode === 'classes' ? (
            filteredClasses.map((c) => {
              const active = Number(selectedClassId) === Number(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClassId(c.id)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors ${
                    active ? 'bg-emerald-50 border border-emerald-200' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{c.name}</div>
                    <div className="text-[11px] text-slate-400">{c.code}</div>
                  </div>
                </button>
              );
            })
          ) : (
            filteredPeers.slice(0, 60).map((p) => {
              const active = Number(selectedPeerId) === Number(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPeerId(p.id)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors ${
                    active ? 'bg-emerald-50 border border-emerald-200' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                    {p.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {isTeacherRole(p) ? roleLabel(p) : p.student_no || 'Mahasiswa'}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </Card>

      {/* Right Chat Stream */}
      <Card className="lg:col-span-8 flex flex-col overflow-hidden">
        <div className="pb-3.5 border-b border-slate-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2EC985] to-teal-500 text-white flex items-center justify-center shrink-0">
            {mode === 'classes' ? <MessageSquare className="w-5 h-5" /> : <Users className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-800">{activeTitle}</h3>
            <p className="text-[11px] text-emerald-600 font-semibold">
              {mode === 'classes' ? 'Diskusi terbuka anggota kelas' : 'Percakapan langsung'}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-4 space-y-3">
          {activeThread.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="Belum ada pesan"
              description="Mulai diskusi atau ajukan pertanyaan terkait materi perkuliahan."
            />
          ) : (
            activeThread.map((msg) => {
              const mine = Number(msg.sender_id) === Number(user?.id);
              const sender = userMap.get(Number(msg.sender_id));
              return (
                <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                  <div className="text-[10px] font-bold text-slate-400 mb-1 px-1">
                    {mine ? 'Anda' : sender?.name || 'Pengguna'} · {formatDateTime(msg.created_at)}
                  </div>
                  <div
                    className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                      mine
                        ? 'bg-[#2EC985] text-white shadow-sm'
                        : 'bg-slate-50 border border-slate-100 text-slate-700'
                    }`}
                  >
                    {msg.message}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSend} className="pt-3 border-t border-slate-100 flex items-center gap-2.5">
          <input
            type="text"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Tulis pesan..."
            disabled={(mode === 'classes' && !selectedClassId) || (mode === 'peers' && !selectedPeerId)}
            className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
          />
          <Button
            type="submit"
            loading={sending}
            disabled={!messageText.trim() || (mode === 'classes' && !selectedClassId) || (mode === 'peers' && !selectedPeerId)}
          >
            <Send className="w-4 h-4" />
            Kirim
          </Button>
        </form>
      </Card>
    </div>
  );
}
