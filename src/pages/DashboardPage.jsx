import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  BookOpen,
  ClipboardList,
  Megaphone,
  Award,
  KeyRound,
  Plus,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { PageHero } from '../components/ui/PageHero';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { MiniCalendar } from '../components/ui/MiniCalendar';
import { DonutChart } from '../components/ui/DonutChart';
import { ActivityLineChart } from '../components/ui/ActivityLineChart';
import { LayoutSwitcher, getGridColsClass, useLayoutCols } from '../components/ui/LayoutSwitcher';
import { getCourseTheme } from '../utils/courseTheme';
import { formatDateOnly, formatDateTime, getGreeting, parseDate } from '../utils/format';
import { isTeacherRole } from '../utils/auth';

export function DashboardPage({ onNavigate }) {
  const { user, data } = useLms();
  const isTeacher = isTeacherRole(user);
  const [courseFilter, setCourseFilter] = useState('all'); // 'all' | 'ongoing' | 'complete'
  const [coursesCols, setCoursesCols] = useLayoutCols('dashboard_courses', 2);

  const classes = data?.classes || [];
  const assignments = data?.assignments || [];
  const assignmentClasses = data?.assignment_classes || [];
  const materialClasses = data?.material_classes || [];
  const submissions = data?.submissions || [];
  const announcements = data?.announcements || [];
  const meetings = data?.meetings || [];
  const attendances = data?.attendances || [];

  // Donut Chart (Image 1 "Learning Time / Progres")
  const donutData = useMemo(() => {
    const graded = submissions.filter((s) => s.grade !== null && s.grade !== undefined && s.grade !== '');
    if (graded.length > 0) {
      const exc = graded.filter((s) => Number(s.grade) >= 85).length;
      const good = graded.filter((s) => Number(s.grade) >= 70 && Number(s.grade) < 85).length;
      const avg = graded.filter((s) => Number(s.grade) < 70).length;
      const mean = Math.round(graded.reduce((acc, s) => acc + Number(s.grade), 0) / graded.length);
      return {
        centerValue: `${mean}`,
        centerLabel: 'Rata-rata',
        segments: [
          { label: 'Sangat Baik', value: exc, color: '#2EC985' },
          { label: 'Baik', value: good, color: '#818CF8' },
          { label: 'Perlu Ditingkatkan', value: avg, color: '#FB923C' },
        ],
      };
    }

    const total = Math.max(1, assignments.length);
    const done = submissions.length;
    const files = submissions.filter((s) => s.submission_type === 'file').length;
    const links = Math.max(0, done - files);
    const pending = Math.max(0, total - done);
    const pct = Math.min(100, Math.round((done / total) * 100));
    return {
      centerValue: `${pct}%`,
      centerLabel: 'Tugas Selesai',
      segments: [
        { label: 'Upload File', value: files || 1, color: '#2EC985' },
        { label: 'Link Tugas', value: links, color: '#818CF8' },
        { label: 'Belum Kumpul', value: pending, color: '#FB923C' },
      ],
    };
  }, [submissions, assignments]);

  // Activity spline points (Image 1 "My Activity")
  const activityPoints = useMemo(() => {
    const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const buckets = [0, 0, 0, 0, 0, 0, 0];
    for (const s of submissions) {
      const d = parseDate(s.submitted_at);
      if (d) buckets[d.getDay()] += 1;
    }
    for (const a of attendances) {
      const d = parseDate(a.marked_at);
      if (d) buckets[d.getDay()] += 1;
    }
    const ordered = [6, 0, 1, 2, 3, 4, 5]; // Sat -> Fri like Image 1
    return ordered.map((idx) => ({
      label: days[idx],
      value: buckets[idx],
    }));
  }, [submissions, attendances]);

  // Enriched course cards with curated designer themes
  const courseCards = useMemo(() => {
    return classes.map((cls, idx) => {
      const cid = Number(cls.id);
      const theme = getCourseTheme(cls, idx);
      const clsAssignIds = assignmentClasses
        .filter((ac) => Number(ac.class_id) === cid)
        .map((ac) => Number(ac.assignment_id));
      const clsMatCount = materialClasses.filter((mc) => Number(mc.class_id) === cid).length;
      const clsAssignSet = new Set(clsAssignIds);
      const subCount = isTeacher
        ? submissions.filter((s) => clsAssignSet.has(Number(s.assignment_id))).length
        : new Set(
            submissions
              .filter((s) => clsAssignSet.has(Number(s.assignment_id)))
              .map((s) => Number(s.assignment_id))
          ).size;

      const pct =
        clsAssignIds.length === 0
          ? 100
          : isTeacher
            ? Math.min(100, Math.round((subCount / Math.max(1, clsAssignIds.length * 10)) * 100))
            : Math.min(100, Math.round((subCount / clsAssignIds.length) * 100));

      return {
        ...cls,
        theme,
        assignCount: clsAssignIds.length,
        matCount: clsMatCount,
        pct,
        status: pct >= 100 ? 'complete' : 'ongoing',
      };
    });
  }, [classes, assignmentClasses, materialClasses, submissions, isTeacher]);

  const filteredCourses = courseCards.filter((c) =>
    courseFilter === 'all' ? true : c.status === courseFilter
  );

  // Upcoming tasks for right panel
  const upcomingTasks = useMemo(() => {
    const subSet = new Set(submissions.map((s) => Number(s.assignment_id)));
    return [...assignments]
      .sort((a, b) => (parseDate(b.due_at)?.getTime() || 0) - (parseDate(a.due_at)?.getTime() || 0))
      .slice(0, 4)
      .map((a) => ({
        ...a,
        done: !isTeacher && subSet.has(Number(a.id)),
      }));
  }, [assignments, submissions, isTeacher]);

  const calendarEvents = useMemo(() => {
    const list = [];
    for (const a of assignments) list.push({ date: a.due_at, title: `Deadline: ${a.title}`, kind: 'assignment' });
    for (const m of meetings) list.push({ date: m.start_at, title: `Kuliah: ${m.title}`, kind: 'meeting' });
    return list;
  }, [assignments, meetings]);

  const recentAnnouncements = [...announcements]
    .sort((a, b) => (parseDate(b.created_at)?.getTime() || 0) - (parseDate(a.created_at)?.getTime() || 0))
    .slice(0, 3);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Main Center Column (Estudy Image 1 Layout) */}
      <div className="xl:col-span-8 space-y-5">
        <PageHero
          title={`${getGreeting()},`}
          accent={`${user?.name}!`}
          subtitle={
            isTeacher
              ? `Anda mengelola ${classes.length} kelas aktif, ${assignments.length} tugas, dan ${submissions.length} pengumpulan mahasiswa.`
              : `Anda tergabung di ${classes.length} kelas dengan ${submissions.length} tugas telah dikumpulkan. Lanjutkan belajar hari ini!`
          }
          action={
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-xs sm:text-sm font-bold shadow-sm transition-colors"
            >
              {isTeacher ? <Plus className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
              <span>{isTeacher ? 'Kelola Kelas' : 'Buka / Gabung Kelas'}</span>
            </button>
          }
        />

        {/* Dual Analytics Cards: Donut + Wavy Line Chart */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <Card className="md:col-span-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-slate-800">Ringkasan Progres</h3>
              <button
                type="button"
                onClick={() => onNavigate('assignments')}
                className="text-xs font-semibold text-emerald-600 hover:underline"
              >
                Detail
              </button>
            </div>
            <DonutChart
              segments={donutData.segments}
              centerValue={donutData.centerValue}
              centerLabel={donutData.centerLabel}
            />
          </Card>

          <Card className="md:col-span-7">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-extrabold text-slate-800">Aktivitas Belajar Mingguan</h3>
              <Badge tone="emerald">Per Hari</Badge>
            </div>
            <ActivityLineChart points={activityPoints} />
          </Card>
        </div>

        {/* My Courses List Card (Image 1 Bottom Center) */}
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="text-base font-extrabold text-slate-800">Kelas Saya</h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'ongoing', label: 'Berjalan' },
                  { id: 'complete', label: 'Selesai' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCourseFilter(tab.id)}
                    className={`px-3 py-1 rounded-xl transition-colors ${
                      courseFilter === tab.id
                        ? 'bg-emerald-50 text-emerald-700 font-bold'
                        : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <LayoutSwitcher value={coursesCols} onChange={setCoursesCols} options={[1, 2, 3]} compact />
            </div>
          </div>

          <div className={getGridColsClass(coursesCols, { gap: 'gap-3.5' })}>
            {filteredCourses.length === 0 ? (
              <div className="col-span-full text-center text-xs text-slate-400 py-8">
                Belum ada kelas pada filter ini.
              </div>
            ) : (
              filteredCourses.slice(0, 6).map((cls) => {
                const IconComp = cls.theme.Icon;
                const isList = coursesCols === 1;
                return (
                  <div
                    key={cls.id}
                    onClick={() => onNavigate('class', { classId: Number(cls.id) })}
                    className={`p-3.5 rounded-2xl border border-slate-100 hover:border-emerald-200 hover:bg-emerald-50/20 flex flex-col justify-between gap-3 cursor-pointer transition-all ${
                      isList ? 'sm:flex-row sm:items-center' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-2xl ${cls.theme.iconBg} text-white flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        <IconComp className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-800 line-clamp-1">{cls.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {cls.code} · {cls.matCount} Materi · {cls.assignCount} Tugas
                        </div>
                      </div>
                    </div>

                    <div
                      className={
                        isList
                          ? 'flex items-center justify-between sm:justify-end gap-4 shrink-0'
                          : 'flex items-center justify-between gap-3 pt-2 border-t border-slate-100/80'
                      }
                    >
                      <div className={`flex items-center gap-2 min-w-0 ${isList ? 'w-28' : 'flex-1'}`}>
                        <span className="text-xs font-bold text-slate-600 w-8 shrink-0">{cls.pct}%</span>
                        <div className="flex-1 h-1.5 rounded-xl bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-xl bg-[#2EC985]"
                            style={{ width: `${cls.pct}%` }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        className="px-3 py-1.5 rounded-xl border border-emerald-200 text-emerald-700 hover:bg-[#2EC985] hover:text-white hover:border-[#2EC985] text-xs font-bold transition-colors shrink-0 whitespace-nowrap"
                      >
                        Buka Kelas
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* Right Sticky Panel (Image 1 Right Sidebar: Calendar + Upcoming Tasks + Notices) */}
      <div className="xl:col-span-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-1 gap-5 self-start">
        <Card>
          <MiniCalendar events={calendarEvents} onViewCalendar={() => onNavigate('meetings')} />
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-sm font-extrabold text-slate-800">Tugas Terkini</h3>
            <button
              type="button"
              onClick={() => onNavigate('assignments')}
              className="text-xs font-semibold text-emerald-600 hover:underline inline-flex items-center gap-1"
            >
              Semua <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-2.5">
            {upcomingTasks.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-6">Belum ada tugas.</div>
            ) : (
              upcomingTasks.map((t, i) => (
                <div
                  key={t.id}
                  onClick={() => onNavigate('assignments')}
                  className="p-3 rounded-xl border border-slate-100 hover:border-emerald-200 flex items-center gap-3 cursor-pointer transition-colors"
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      i % 2 === 0
                        ? 'bg-indigo-50 text-indigo-600'
                        : 'bg-emerald-50 text-emerald-600'
                    }`}
                  >
                    <ClipboardList className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-800 truncate">{t.title}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" />
                      <span>{formatDateTime(t.due_at)}</span>
                    </div>
                  </div>
                  {t.done && <Badge tone="emerald">Selesai</Badge>}
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-slate-800">Info &amp; Pengumuman</h3>
            <button
              type="button"
              onClick={() => onNavigate('announcements')}
              className="text-xs font-semibold text-emerald-600 hover:underline"
            >
              Semua
            </button>
          </div>
          <div className="space-y-2">
            {recentAnnouncements.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-4">Belum ada pengumuman.</div>
            ) : (
              recentAnnouncements.map((n) => (
                <div
                  key={n.id}
                  onClick={() => onNavigate('announcements')}
                  className="p-3 rounded-xl bg-slate-50/80 hover:bg-emerald-50/50 cursor-pointer flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Megaphone className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-700 truncate">{n.title}</span>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 shrink-0">
                    {formatDateOnly(n.created_at)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
