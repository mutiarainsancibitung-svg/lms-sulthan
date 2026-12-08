import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutGrid,
  BookOpen,
  ClipboardList,
  FolderOpen,
  MessageSquare,
  CalendarDays,
  CalendarCheck2,
  Megaphone,
  Users,
  FileSpreadsheet,
  Bell,
  Settings,
  UserCircle,
  LogOut,
  Search,
  Menu,
  X,
  GraduationCap,
  Filter,
  Plus,
  KeyRound,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { useLms } from '../../context/LmsContext';
import { imageSourceUrl, formatDateTime } from '../../utils/format';
import { isSuperAdmin, isTeacherRole, roleLabel } from '../../utils/auth';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { LiveClock } from '../ui/LiveClock';
import { useToast } from '../ui/ToastProvider';

export function AppShell({ activePage, onNavigate, pageTitle, children }) {
  const { user, settings, data, unreadCount, activeClassId, setActiveClassId, logout, mutate } = useLms();
  const toast = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);

  const isTeacher = isTeacherRole(user);
  const isAdmin = isSuperAdmin(user);
  const classes = data?.classes || [];
  const logoSrc = imageSourceUrl(settings?.logo_url);

  const navItems = useMemo(() => {
    const common = [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
      { id: 'classes', label: 'Kelas Saya', icon: BookOpen },
      { id: 'materials', label: 'Materi & Modul', icon: FolderOpen },
      { id: 'assignments', label: isTeacher ? 'Tugas & Nilai' : 'Tugas Saya', icon: ClipboardList },
      { id: 'chat', label: 'Diskusi & Chat', icon: MessageSquare },
      { id: 'meetings', label: 'Jadwal Kuliah', icon: CalendarDays },
      { id: 'attendance', label: 'Presensi', icon: CalendarCheck2 },
      { id: 'announcements', label: 'Pengumuman', icon: Megaphone },
    ];
    if (isTeacher) {
      common.push(
        { id: 'students', label: 'Mahasiswa', icon: Users },
        { id: 'rekap', label: 'Rekap Excel', icon: FileSpreadsheet }
      );
      if (isAdmin) {
        common.push({ id: 'roles', label: 'Peran & Pengguna', icon: ShieldCheck });
      }
    }
    common.push(
      { id: 'settings', label: isTeacher ? 'Pengaturan' : 'Profil Saya', icon: isTeacher ? Settings : UserCircle }
    );
    return common;
  }, [isTeacher, isAdmin]);

  const searchResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (q.length < 2 || !data) return [];
    const results = [];
    for (const c of data.classes || []) {
      if (c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)) {
        results.push({ type: 'Kelas', title: c.name, sub: c.code, page: 'class', classId: Number(c.id) });
      }
    }
    for (const a of data.assignments || []) {
      if (a.title.toLowerCase().includes(q)) {
        results.push({ type: 'Tugas', title: a.title, sub: `Tenggat ${formatDateTime(a.due_at)}`, page: 'assignments' });
      }
    }
    for (const m of data.materials || []) {
      if (m.title.toLowerCase().includes(q)) {
        results.push({ type: 'Materi', title: m.title, sub: m.material_type === 'file' ? 'File Drive' : 'Link', page: 'materials' });
      }
    }
    return results.slice(0, 6);
  }, [searchTerm, data]);

  const initial = (user?.name || 'U').trim().charAt(0).toUpperCase();
  const latestNotifs = (data?.notifications || []).slice(0, 5);

  const go = (page, classId = null) => {
    setSidebarOpen(false);
    setSearchTerm('');
    setNotifOpen(false);
    onNavigate(page, classId !== null ? { classId } : {});
  };

  const handleJoinClass = async (e) => {
    e.preventDefault();
    setJoining(true);
    try {
      const res = await mutate('class_join_by_code', { code: joinCode.trim().toUpperCase() });
      toast.success(`Berhasil bergabung ke kelas ${res.joinedClass?.name || joinCode}!`);
      setJoinOpen(false);
      setJoinCode('');
      if (res.joinedClass?.id) go('class', Number(res.joinedClass.id));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setJoining(false);
    }
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-white/90 shadow-soft select-none overflow-hidden">
      {/* Estudy Top Brand Block */}
      <div className="px-5 pt-6 pb-4 text-center border-b border-slate-100/80 relative">
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden absolute top-4 right-4 p-1.5 rounded-xl bg-slate-100 text-slate-600"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2EC985] to-teal-500 text-white flex items-center justify-center mx-auto mb-2.5 overflow-hidden shadow-sm">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt="Logo"
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                e.currentTarget.nextElementSibling.style.display = 'flex';
              }}
            />
          ) : null}
          <div className={`${logoSrc ? 'hidden' : 'flex'} items-center justify-center w-full h-full`}>
            <GraduationCap className="w-6 h-6 text-white" />
          </div>
        </div>
        <div className="text-base font-extrabold text-slate-800 leading-tight">
          {settings?.app_name || 'LMS SULTHAN'}
        </div>
        <div className="text-[11px] font-medium text-slate-400 mt-0.5 line-clamp-1">
          {settings?.institution_name || 'UIN Jakarta'}
        </div>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 py-3 px-2.5 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            activePage === item.id || (item.id === 'classes' && activePage === 'class');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => go(item.id)}
              className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                isActive
                  ? 'bg-emerald-50/80 text-[#19a868] font-bold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-lg bg-[#2EC985]" />
              )}
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate flex-1 text-left">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Bottom Classroom CTA Card matching Estudy sidebar footer */}
      <div className="p-3.5 border-t border-slate-100 space-y-2">
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-indigo-50/60 border border-emerald-100/70 text-center">
          <div className="text-[11px] font-semibold text-slate-600 mb-2">
            {isTeacher ? 'Kelola ruang kelas baru' : 'Punya kode kelas dari dosen?'}
          </div>
          {isTeacher ? (
            <Button size="sm" className="w-full" onClick={() => go('classes')}>
              <Plus className="w-4 h-4" />
              Kelola Kelas
            </Button>
          ) : (
            <Button size="sm" className="w-full" onClick={() => setJoinOpen(true)}>
              <KeyRound className="w-4 h-4" />
              Gabung Kelas
            </Button>
          )}
        </div>

        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Keluar Akun</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop Floating Sidebar */}
      <aside className="hidden lg:block w-[250px] shrink-0 sticky top-0 h-screen p-3 pr-0">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex p-3">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ type: 'spring', damping: 26, stiffness: 280 }}
              className="relative z-10 w-[255px] h-full"
            >
              <SidebarContent />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 px-4 sm:px-6 pt-3 pb-2">
          <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-white/90 shadow-soft px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
                aria-label="Buka menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-800 truncate">
                {pageTitle}
              </h2>

              {classes.length > 0 && !['dashboard', 'students', 'roles', 'settings', 'notifications', 'chat'].includes(activePage) && (
                <div className="hidden md:flex items-center gap-1.5 bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 ml-1">
                  <Filter className="w-3.5 h-3.5 text-[#2EC985] shrink-0" />
                  <select
                    value={activeClassId}
                    onChange={(e) => setActiveClassId(Number(e.target.value))}
                    className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none max-w-[190px]"
                  >
                    <option value={0}>Semua Kelas ({classes.length})</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              {/* Live Hari, Tanggal & Jam */}
              <LiveClock className="hidden md:inline-flex" />

              {/* Search Bar */}
              <div className="relative hidden sm:block w-44 lg:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari kelas, tugas, materi..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs font-medium bg-slate-50/90 border border-slate-200/70 rounded-xl focus:outline-none focus:border-emerald-400 focus:bg-white transition-all"
                />
                {searchResults.length > 0 && (
                  <div className="absolute right-0 left-0 mt-1.5 bg-white rounded-2xl border border-slate-100 shadow-xl p-2 z-50 space-y-1">
                    {searchResults.map((r, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          if (r.classId) go('class', r.classId);
                          else go(r.page);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-emerald-50/70 text-left"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">{r.title}</div>
                          <div className="text-[11px] text-slate-500 truncate">{r.sub}</div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                          {r.type}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="relative p-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200/70 transition-colors"
                  aria-label="Notifikasi"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-lg bg-[#2EC985] text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-100 shadow-xl p-3 z-50">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-800">Notifikasi Terbaru</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => mutate('notifications_mark_read', { all: true })}
                          className="text-[11px] font-semibold text-emerald-600 hover:underline"
                        >
                          Tandai dibaca
                        </button>
                      )}
                    </div>
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {latestNotifs.length === 0 ? (
                        <div className="text-xs text-slate-400 text-center py-6">Belum ada notifikasi.</div>
                      ) : (
                        latestNotifs.map((n) => (
                          <div
                            key={n.id}
                            onClick={() => go('notifications')}
                            className={`p-2.5 rounded-xl cursor-pointer transition-colors ${
                              Number(n.is_read) === 0 ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="text-xs font-bold text-slate-800 line-clamp-1">{n.title}</div>
                            <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{n.message}</div>
                            <div className="text-[10px] text-emerald-600 font-semibold mt-1">
                              {formatDateTime(n.created_at)}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => go('notifications')}
                      className="mt-2 pt-2 border-t border-slate-100 w-full flex items-center justify-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                    >
                      Lihat Semua Notifikasi <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Profile Pill */}
              <button
                type="button"
                onClick={() => go('settings')}
                className="flex items-center gap-2.5 pl-1 pr-2.5 py-1 rounded-xl hover:bg-slate-50 transition-colors text-left"
              >
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#2EC985] to-indigo-500 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {initial}
                </div>
                <div className="hidden sm:block min-w-0">
                  <div className="text-xs font-bold text-slate-800 truncate max-w-[130px]">{user?.name}</div>
                  <div className="text-[10px] text-slate-500 truncate max-w-[130px]">
                    {isTeacher ? roleLabel(user) : user?.student_no || user?.username}
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="md:hidden mt-1.5 flex justify-end">
            <LiveClock compact className="w-full justify-center" />
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-3 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Quick Join Class Modal (Google Classroom Style) */}
      <Modal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Gabung Kelas dengan Kode"
        subtitle="Minta kode kelas kepada dosen pengampu (contoh: IPS-1A, MEDIA-5A)"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setJoinOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="joinClassForm" loading={joining}>
              Gabung Kelas
            </Button>
          </>
        }
      >
        <form id="joinClassForm" onSubmit={handleJoinClass} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Kode Kelas</label>
            <input
              required
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Contoh: IPS-1A"
              className="w-full px-4 py-2.5 text-sm font-bold tracking-wider uppercase border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
