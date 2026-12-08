import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GraduationCap } from 'lucide-react';
import { LmsProvider, useLms } from './context/LmsContext';
import { ToastProvider } from './components/ui/ToastProvider';
import { AppShell } from './components/layout/AppShell';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterGooglePage } from './pages/RegisterGooglePage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { ClassesPage } from './pages/ClassesPage';
import { ClassDetailPage } from './pages/ClassDetailPage';
import { AssignmentsPage } from './pages/AssignmentsPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { ChatPage } from './pages/ChatPage';
import { MeetingsPage } from './pages/MeetingsPage';
import { AttendancePage } from './pages/AttendancePage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { StudentsPage } from './pages/StudentsPage';
import { RolesPage } from './pages/RolesPage';
import { RekapPage } from './pages/RekapPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { isSuperAdmin, isTeacherRole } from './utils/auth';

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  classes: 'Kelas Saya',
  class: 'Ruang Kelas',
  assignments: 'Tugas & Nilai',
  materials: 'Materi & Modul',
  chat: 'Diskusi & Chat',
  meetings: 'Jadwal Kuliah',
  attendance: 'Presensi',
  announcements: 'Pengumuman',
  students: 'Mahasiswa',
  roles: 'Peran & Pengguna',
  rekap: 'Rekap Excel',
  notifications: 'Notifikasi',
  settings: 'Pengaturan',
};

const PUBLIC_VIEWS = new Set(['landing', 'login', 'registration', 'register', 'reset']);

function parseRouteFromLocation() {
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (!path) return { page: 'landing', classId: null };
  const parts = path.split('/');
  if (parts[0] === 'class' && parts[1]) {
    return { page: 'class', classId: Number(parts[1]) };
  }
  if (PUBLIC_VIEWS.has(parts[0]) || PAGE_TITLES[parts[0]]) {
    return { page: parts[0], classId: null };
  }
  return { page: 'landing', classId: null };
}

function RouterShell() {
  const { loading, user } = useLms();
  const [route, setRoute] = useState(parseRouteFromLocation);
  const [authExtra, setAuthExtra] = useState({});

  useEffect(() => {
    const onPop = () => setRoute(parseRouteFromLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (page, params = {}) => {
    const next = { page, classId: params.classId || null };
    setRoute(next);
    setAuthExtra(params);
    const url =
      page === 'landing'
        ? '/'
        : page === 'class' && next.classId
          ? `/class/${next.classId}`
          : `/${page}`;
    window.history.pushState({}, '', url);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#2EC985] text-white flex items-center justify-center animate-pulse shadow-card">
          <GraduationCap className="w-6 h-6" />
        </div>
        <div className="text-sm font-bold text-slate-600">Memuat LMS SULTHAN...</div>
      </div>
    );
  }

  // Unauthenticated routes: Landing Page FIRST (NO login/register form on Landing!)
  if (!user) {
    if (route.page === 'login') return <LoginPage onNavigateAuth={navigate} />;
    if (route.page === 'registration' || route.page === 'register') {
      return <RegisterGooglePage onNavigateAuth={navigate} prefillEmail={authExtra.prefillEmail || ''} />;
    }
    if (route.page === 'reset') return <ResetPasswordPage onNavigateAuth={navigate} />;
    return <LandingPage onNavigateAuth={navigate} />;
  }

  const isTeacher = isTeacherRole(user);
  const isAdmin = isSuperAdmin(user);
  let activePage = PUBLIC_VIEWS.has(route.page) ? 'dashboard' : route.page;
  if (!isTeacher && ['students', 'rekap', 'roles'].includes(activePage)) activePage = 'dashboard';
  if (!isAdmin && activePage === 'roles') activePage = 'dashboard';

  const pageTitle =
    activePage === 'settings' && !isTeacher
      ? 'Profil Saya'
      : activePage === 'assignments' && !isTeacher
        ? 'Tugas Saya'
        : PAGE_TITLES[activePage] || 'Dashboard';

  const renderPage = () => {
    switch (activePage) {
      case 'classes':
        return <ClassesPage onNavigate={navigate} />;
      case 'class':
        return <ClassDetailPage classId={route.classId} onNavigate={navigate} />;
      case 'assignments':
        return <AssignmentsPage onNavigate={navigate} />;
      case 'materials':
        return <MaterialsPage />;
      case 'chat':
        return <ChatPage />;
      case 'meetings':
        return <MeetingsPage onNavigate={navigate} />;
      case 'attendance':
        return <AttendancePage onNavigate={navigate} />;
      case 'announcements':
        return <AnnouncementsPage />;
      case 'students':
        return <StudentsPage />;
      case 'roles':
        return <RolesPage />;
      case 'rekap':
        return <RekapPage />;
      case 'notifications':
        return <NotificationsPage onNavigate={navigate} />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={navigate} />;
    }
  };

  return (
    <AppShell activePage={activePage} onNavigate={navigate} pageTitle={pageTitle}>
      <AnimatePresence mode="wait">
        <motion.div
          key={`${activePage}_${route.classId || ''}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
        >
          {renderPage()}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <LmsProvider>
        <RouterShell />
      </LmsProvider>
    </ToastProvider>
  );
}
