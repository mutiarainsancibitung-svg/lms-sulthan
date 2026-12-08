import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  GraduationCap,
  ArrowRight,
  UploadCloud,
  CalendarCheck2,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  BookOpen,
  Users,
  FileSpreadsheet,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import { apiCall } from '../utils/api';
import { imageSourceUrl } from '../utils/format';
import { Button } from '../components/ui/Button';
import { LiveClock } from '../components/ui/LiveClock';

export function LandingPage({ onNavigateAuth }) {
  const [info, setInfo] = useState({
    settings: {
      app_name: 'LMS SULTHAN',
      institution_name: 'PGMI - UIN Syarif Hidayatullah Jakarta',
      logo_url: '/lms-logo.png',
    },
    stats: { classes: 7, students: 234, materials: 8, assignments: 19 },
  });

  useEffect(() => {
    apiCall('landing_stats', {}, { token: '' })
      .then((res) => {
        if (res) setInfo(res);
      })
      .catch(() => {});
  }, []);

  const logoSrc = imageSourceUrl(info?.settings?.logo_url);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar — Clean, NO Login/Register Form */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2EC985] to-teal-500 text-white flex items-center justify-center shadow-sm overflow-hidden">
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
                <GraduationCap className="w-5 h-5" />
              </div>
            </div>
            <div>
              <div className="text-base font-extrabold text-slate-800 leading-tight">
                {info.settings?.app_name || 'LMS SULTHAN'}
              </div>
              <div className="text-[11px] font-medium text-slate-500 hidden sm:block">
                {info.settings?.institution_name || 'PGMI - UIN Syarif Hidayatullah Jakarta'}
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
            <a href="#beranda" className="hover:text-emerald-600 transition-colors">
              Beranda
            </a>
            <a href="#alur-classroom" className="hover:text-emerald-600 transition-colors">
              Alur Kelas
            </a>
            <a href="#keunggulan" className="hover:text-emerald-600 transition-colors">
              Keunggulan
            </a>
            <a href="#panduan" className="hover:text-emerald-600 transition-colors">
              Panduan
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <LiveClock compact className="hidden xl:inline-flex" />
            <Button variant="outline" size="sm" onClick={() => onNavigateAuth('login')}>
              Masuk
            </Button>
            <Button variant="primary" size="sm" onClick={() => onNavigateAuth('register')}>
              Daftar Akun Google
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section — Wave Split Inspired by Image 8 + Estudy Mint Pastel Palette */}
      <section id="beranda" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6 pb-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="relative rounded-2xl bg-white border border-white/80 shadow-soft overflow-hidden"
        >
          {/* Decorative Wavy Mint-Teal Right Backdrop */}
          <svg
            className="hidden lg:block absolute inset-y-0 right-0 h-full w-[58%] pointer-events-none"
            viewBox="0 0 600 500"
            preserveAspectRatio="none"
          >
            <path
              d="M90,0 C140,65 55,135 100,210 C145,285 45,355 85,430 C110,475 75,500 75,500 L600,500 L600,0 Z"
              fill="#ECFDF5"
            />
            <path
              d="M150,0 C190,80 110,160 155,245 C195,320 110,410 140,500 L600,500 L600,0 Z"
              fill="#D1FAE5"
              fillOpacity="0.45"
            />
          </svg>

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center p-7 sm:p-11 lg:p-14">
            {/* Left Illustration Composition (No Form on Landing Page!) */}
            <div className="lg:col-span-6 flex items-center justify-center">
              <div className="relative w-full max-w-md">
                <svg viewBox="0 0 420 350" className="w-full h-auto drop-shadow-sm" fill="none">
                  {/* Soft ambient shapes */}
                  <circle cx="80" cy="65" r="28" fill="#D1FAE5" fillOpacity="0.7" />
                  <rect x="295" y="45" width="90" height="120" rx="14" transform="rotate(8 295 45)" fill="#FDE68A" fillOpacity="0.65" />
                  <path d="M40 215 Q95 140 120 260 Z" fill="#A7F3D0" fillOpacity="0.65" />

                  {/* Smartphone / LMS Screen Frame */}
                  <rect x="115" y="46" width="175" height="275" rx="18" fill="#FFFFFF" stroke="#0F766E" strokeWidth="4" />
                  <rect x="172" y="56" width="60" height="5" rx="2.5" fill="#CBD5E1" />

                  {/* Graduation Cap on top left */}
                  <g transform="rotate(-14 118 68)">
                    <polygon points="65,68 125,44 185,68 125,92" fill="#0D9488" />
                    <path d="M90,78 V98 C90,108 160,108 160,98 V78 Z" fill="#0F766E" />
                    <line x1="72" y1="70" x2="72" y2="102" stroke="#F59E0B" strokeWidth="3" />
                    <circle cx="72" cy="104" r="4" fill="#F59E0B" />
                  </g>

                  {/* Chat / Classroom Stream Cards inside screen */}
                  <rect x="132" y="96" width="118" height="28" rx="8" fill="#F43F5E" fillOpacity="0.85" />
                  <circle cx="268" cy="110" r="14" fill="#FFE4E6" />
                  <rect x="85" y="138" width="155" height="44" rx="10" fill="#FDE68A" />
                  <rect x="98" y="150" width="90" height="6" rx="3" fill="#B45309" fillOpacity="0.5" />
                  <rect x="98" y="162" width="122" height="5" rx="2.5" fill="#B45309" fillOpacity="0.35" />

                  <rect x="155" y="196" width="155" height="44" rx="10" fill="#2EC985" />
                  <rect x="169" y="208" width="98" height="6" rx="3" fill="#FFFFFF" fillOpacity="0.85" />
                  <rect x="169" y="220" width="120" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.65" />

                  <rect x="132" y="254" width="118" height="28" rx="8" fill="#6366F1" fillOpacity="0.85" />
                  <circle cx="268" cy="268" r="14" fill="#E0E7FF" />

                  {/* Headphones bottom left */}
                  <path d="M58,270 V245 C58,210 116,210 116,245 V270" stroke="#0F766E" strokeWidth="5" fill="none" />
                  <rect x="48" y="258" width="18" height="36" rx="8" fill="#F59E0B" />
                  <rect x="108" y="258" width="18" height="36" rx="8" fill="#F59E0B" />

                  {/* Books + Mic bottom right */}
                  <rect x="278" y="268" width="98" height="22" rx="6" fill="#0D9488" />
                  <rect x="284" y="294" width="92" height="20" rx="6" fill="#FDBA74" />
                  <rect x="312" y="196" width="32" height="48" rx="14" fill="#0EA5E9" />
                  <path d="M302,226 C302,248 354,248 354,226" stroke="#F43F5E" strokeWidth="3.5" fill="none" />
                  <line x1="328" y1="244" x2="328" y2="266" stroke="#0F766E" strokeWidth="4" />

                  {/* Decorative squiggles */}
                  <path d="M38 118 Q48 110 58 118 T78 118 T98 118" stroke="#10B981" strokeWidth="2.5" fill="none" />
                  <path d="M292 332 Q302 324 312 332 T332 332 T352 332" stroke="#6366F1" strokeWidth="2.5" fill="none" />
                </svg>
              </div>
            </div>

            {/* Right Bold Headline & Pure Action CTAs */}
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Platform Pembelajaran Digital Terpadu</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-800 leading-[1.12] tracking-tight">
                Perkuliahan Modern
                <span className="block text-[#2EC985] mt-1">Semudah Classroom</span>
              </h1>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                Gabung kelas cukup dengan kode, akses materi interaktif langsung di dalam portal,
                kumpulkan tugas dengan upload file langsung ke Google Drive, pantau jadwal kuliah,
                serta isi presensi GPS dalam satu ekosistem yang cepat dan rapi.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button size="lg" onClick={() => onNavigateAuth('login')}>
                  <span>Masuk ke Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <Button size="lg" variant="outline" onClick={() => onNavigateAuth('register')}>
                  <span>Daftar via Akun Google</span>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-2 text-xs font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2EC985]" />
                  Upload File Google Drive
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2EC985]" />
                  Database Google Sheets
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2EC985]" />
                  Reset Akun via Google
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Live Academic Stats Strip */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: BookOpen, label: 'Kelas Perkuliahan', value: info.stats.classes, bg: 'bg-emerald-50 text-emerald-600' },
            { icon: Users, label: 'Mahasiswa Terdaftar', value: `${info.stats.students}+`, bg: 'bg-indigo-50 text-indigo-600' },
            { icon: UploadCloud, label: 'Materi & Modul', value: info.stats.materials, bg: 'bg-sky-50 text-sky-600' },
            { icon: FileSpreadsheet, label: 'Tugas Terkelola', value: info.stats.assignments, bg: 'bg-amber-50 text-amber-600' },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-white rounded-2xl border border-white/90 shadow-soft p-5 flex items-center gap-4"
            >
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${item.bg}`}>
                <item.icon className="w-6 h-6" />
              </div>
              <div>
                <div className="text-2xl font-extrabold text-slate-800 leading-none">{item.value}</div>
                <div className="text-xs font-semibold text-slate-500 mt-1">{item.label}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4-Step Google Classroom Workflow */}
      <section id="alur-classroom" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
            Alur Belajar Sederhana
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-800 mt-1">
            Semudah Google Classroom, Lebih Kaya Fitur Akademik
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              step: '01',
              title: 'Daftar / Masuk Google',
              desc: 'Mahasiswa baru dapat mendaftar cepat memakai Akun Google dan langsung terhubung ke kelas.',
              tone: 'bg-emerald-50 text-emerald-700',
            },
            {
              step: '02',
              title: 'Gabung Kode Kelas',
              desc: 'Masukkan kode kelas unik dari dosen untuk membuka Forum Stream, Materi, dan Tugas Kelas.',
              tone: 'bg-indigo-50 text-indigo-700',
            },
            {
              step: '03',
              title: 'Upload File ke Drive',
              desc: 'Kumpulkan tugas PDF, dokumen, slide, gambar, atau link eksternal langsung tersimpan rapi di Drive.',
              tone: 'bg-sky-50 text-sky-700',
            },
            {
              step: '04',
              title: 'Presensi & Nilai',
              desc: 'Jadwal kuliah, kalender .ics, presensi GPS opsional, revisi personal, dan rekap Excel otomatis.',
              tone: 'bg-amber-50 text-amber-700',
            },
          ].map((s) => (
            <div key={s.step} className="bg-white rounded-2xl border border-white/80 shadow-soft p-6">
              <span className={`inline-block px-3 py-1 rounded-xl text-xs font-extrabold mb-3 ${s.tone}`}>
                Langkah {s.step}
              </span>
              <h3 className="text-base font-extrabold text-slate-800">{s.title}</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-2 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Highlights */}
      <section id="keunggulan" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              icon: UploadCloud,
              title: 'Smart Upload & Viewer',
              desc: 'Preview PDF, video, Google Drive, Slides, hingga Canva langsung di halaman tanpa tab berantakan.',
              bg: 'bg-emerald-50 text-emerald-600',
            },
            {
              icon: MessageSquare,
              title: 'Forum Kelas & Diskusi',
              desc: 'Stream pengumuman kelas dan chat langsung antara dosen dan mahasiswa untuk tanya jawab cepat.',
              bg: 'bg-violet-50 text-violet-600',
            },
            {
              icon: CalendarCheck2,
              title: 'Jadwal & Presensi GPS',
              desc: 'Presensi mode Dosen atau Mahasiswa dengan perekaman koordinat GPS, radius opsional, dan ekspor .ics.',
              bg: 'bg-amber-50 text-amber-600',
            },
          ].map((f) => (
            <div key={f.title} className="bg-white rounded-2xl border border-white/80 shadow-soft p-6 flex gap-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${f.bg}`}>
                <f.icon className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-800">{f.title}</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Panduan Akses Akun */}
      <section id="panduan" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 pb-14">
        <div className="rounded-2xl bg-gradient-to-r from-[#2EC985] to-teal-500 text-white p-7 sm:p-10 shadow-card flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-50 mb-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Siap Memulai Perkuliahan?</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-snug">
              Masuk dengan Akun Anda atau Daftar Cepat via Akun Google
            </h2>
            <p className="text-sm text-emerald-50 mt-2">
              Lupa password akun lama? Reset langsung dengan memasukkan alamat Akun Google yang terdaftar di database LMS.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateAuth('login')}
              className="px-5 py-3 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-sm font-bold shadow-sm transition-colors"
            >
              Masuk Sekarang
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth('reset')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-700/40 hover:bg-emerald-700/60 border border-white/30 text-white text-sm font-bold transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              Reset Password
            </button>
          </div>
        </div>
      </section>

      <footer className="mt-auto bg-white/80 border-t border-slate-100 py-5 px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© 2026 {info.settings?.app_name || 'LMS SULTHAN'} · {info.settings?.institution_name}</span>
          <span>Google Apps Script · Google Sheets &amp; Drive · Cloudflare Workers</span>
        </div>
      </footer>
    </div>
  );
}
