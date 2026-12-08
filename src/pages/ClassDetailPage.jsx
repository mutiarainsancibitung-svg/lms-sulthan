import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  Send,
  BookOpen,
  ClipboardList,
  CalendarDays,
  Megaphone,
  Users,
  Eye,
  ExternalLink,
  Play,
  UserPlus,
  UserMinus,
  CheckCircle2,
  FileSpreadsheet,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { ProviderBadge } from '../components/ui/ProviderBadge';
import { PreviewModal } from '../components/ui/PreviewModal';
import { LayoutSwitcher, getGridColsClass, useLayoutCols } from '../components/ui/LayoutSwitcher';
import { useToast } from '../components/ui/ToastProvider';
import { getCourseTheme } from '../utils/courseTheme';
import { downloadWorkbook } from '../utils/exportXlsx';
import { formatDateTime, getPreviewInfo, imageSourceUrl, parseDate } from '../utils/format';
import { isTeacherRole, roleLabel } from '../utils/auth';

export function ClassDetailPage({ classId, onNavigate }) {
  const { user, data, mutate, setActiveClassId } = useLms();
  const toast = useToast();
  const isTeacher = isTeacherRole(user);

  const classes = data?.classes || [];
  const clsIndex = classes.findIndex((c) => Number(c.id) === Number(classId));
  const cls = classes[clsIndex];

  const [tab, setTab] = useState('stream'); // Google Classroom: stream | classwork | schedule | people | grades
  const [streamCols, setStreamCols] = useLayoutCols('class_stream', 2);
  const [cwAssignCols, setCwAssignCols] = useLayoutCols('class_assignments', 3);
  const [cwMeetCols, setCwMeetCols] = useLayoutCols('class_meetings', 3);
  const [peopleCols, setPeopleCols] = useLayoutCols('class_people', 3);
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);
  const [streamMsg, setStreamMsg] = useState('');
  const [studentToAdd, setStudentToAdd] = useState('');
  const [busy, setBusy] = useState(false);

  const classMaterials = useMemo(() => {
    const ids = new Set(
      (data?.material_classes || []).filter((mc) => Number(mc.class_id) === Number(classId)).map((mc) => Number(mc.material_id))
    );
    return (data?.materials || [])
      .filter((m) => ids.has(Number(m.id)))
      .sort((a, b) => (parseDate(b.created_at)?.getTime() || 0) - (parseDate(a.created_at)?.getTime() || 0));
  }, [data, classId]);

  const classAssignments = useMemo(() => {
    const ids = new Set(
      (data?.assignment_classes || []).filter((ac) => Number(ac.class_id) === Number(classId)).map((ac) => Number(ac.assignment_id))
    );
    return (data?.assignments || [])
      .filter((a) => ids.has(Number(a.id)))
      .sort((a, b) => (parseDate(b.due_at)?.getTime() || 0) - (parseDate(a.due_at)?.getTime() || 0));
  }, [data, classId]);

  const classAnnouncements = useMemo(() => {
    const ids = new Set(
      (data?.announcement_classes || []).filter((ac) => Number(ac.class_id) === Number(classId)).map((ac) => Number(ac.announcement_id))
    );
    return (data?.announcements || []).filter((a) => ids.has(Number(a.id)));
  }, [data, classId]);

  const classMeetings = useMemo(
    () => (data?.meetings || []).filter((m) => Number(m.class_id) === Number(classId)),
    [data, classId]
  );

  const classDiscussions = useMemo(() => {
    return (data?.discussions || [])
      .filter((d) => Number(d.class_id) === Number(classId) && d.kind === 'stream')
      .sort((a, b) => (parseDate(b.created_at)?.getTime() || 0) - (parseDate(a.created_at)?.getTime() || 0));
  }, [data, classId]);

  const participantsMap = useMemo(() => {
    const map = new Map();
    for (const p of data?.participants || data?.students || []) {
      map.set(Number(p.id), p);
    }
    if (user) map.set(Number(user.id), user);
    return map;
  }, [data, user]);

  const memberStudents = useMemo(() => {
    const memberIds = new Set(
      (data?.class_members || []).filter((cm) => Number(cm.class_id) === Number(classId)).map((cm) => Number(cm.student_id))
    );
    return (data?.participants || data?.students || [])
      .filter((s) => memberIds.has(Number(s.id)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data, classId]);

  const nonMemberStudents = useMemo(() => {
    const memberIds = new Set(memberStudents.map((s) => Number(s.id)));
    return (data?.students || []).filter((s) => !memberIds.has(Number(s.id)));
  }, [data, memberStudents]);

  // Unified chronological Stream feed (Announcements + Class Forum Posts + Assignments + Materials)
  const streamItems = useMemo(() => {
    const items = [];
    for (const a of classAnnouncements) {
      items.push({ kind: 'announcement', id: `ann_${a.id}`, title: a.title, body: a.body, link: a.link, date: a.created_at });
    }
    for (const d of classDiscussions) {
      const sender = participantsMap.get(Number(d.sender_id));
      items.push({
        kind: 'discussion',
        id: `disc_${d.id}`,
        title: sender?.name || 'Anggota Kelas',
        role: isTeacherRole(sender) ? roleLabel(sender) : 'Mahasiswa',
        body: d.message,
        date: d.created_at,
      });
    }
    for (const asg of classAssignments.slice(0, 4)) {
      items.push({ kind: 'assignment', id: `asg_${asg.id}`, title: `Tugas: ${asg.title}`, body: `Tenggat ${formatDateTime(asg.due_at)}`, date: asg.created_at });
    }
    for (const mat of classMaterials.slice(0, 4)) {
      items.push({ kind: 'material', id: `mat_${mat.id}`, title: `Materi Baru: ${mat.title}`, body: mat.description || 'Materi tersedia untuk dipelajari', date: mat.created_at, raw: mat });
    }
    return items.sort((a, b) => (parseDate(b.date)?.getTime() || 0) - (parseDate(a.date)?.getTime() || 0));
  }, [classAnnouncements, classDiscussions, classAssignments, classMaterials, participantsMap]);

  if (!cls) {
    return (
      <Card>
        <p className="text-sm text-slate-600">Kelas tidak ditemukan.</p>
        <Button variant="secondary" className="mt-3" onClick={() => onNavigate('classes')}>
          Kembali ke Kelas Saya
        </Button>
      </Card>
    );
  }

  const theme = getCourseTheme(cls, clsIndex);
  const bgUrl = imageSourceUrl(cls.background_url);
  const activePlayerMat = selectedMaterial || classMaterials[0] || null;
  const activePlayerInfo = activePlayerMat
    ? getPreviewInfo(activePlayerMat.url, activePlayerMat.material_type, activePlayerMat.file_name, activePlayerMat.file_mime)
    : null;

  const postToStream = async (e) => {
    e.preventDefault();
    if (!streamMsg.trim()) return;
    setBusy(true);
    try {
      await mutate('discussions_post', { class_id: cls.id, kind: 'stream', message: streamMsg.trim() });
      setStreamMsg('');
      toast.success('Pesan berhasil diposting ke Forum Kelas.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const jumpFiltered = (page) => {
    setActiveClassId(Number(cls.id));
    onNavigate(page);
  };

  const subLookup = new Map(
    (data?.submissions || []).map((s) => [`${s.assignment_id}:${s.student_id}`, s])
  );

  const exportClassGrades = () => {
    const headers = ['No', 'NIM', 'Nama Mahasiswa', ...classAssignments.map((a) => a.title)];
    const rows = memberStudents.map((st, idx) => [
      idx + 1,
      st.student_no || '-',
      st.name,
      ...classAssignments.map((a) => {
        const sub = subLookup.get(`${a.id}:${st.id}`);
        if (!sub) return 'Belum';
        return sub.grade !== null && sub.grade !== undefined && sub.grade !== '' ? sub.grade : 'Terkumpul';
      }),
    ]);
    downloadWorkbook(`Nilai_${cls.code}.xlsx`, [{ name: 'Buku_Nilai', headers, rows }]);
    toast.success(`Buku nilai ${cls.code} diunduh (.xlsx).`);
  };

  const tabs = [
    { id: 'stream', label: 'Forum (Stream)' },
    { id: 'classwork', label: `Tugas & Materi (${classMaterials.length + classAssignments.length})` },
    { id: 'schedule', label: `Jadwal (${classMeetings.length})` },
    { id: 'people', label: `Orang (${memberStudents.length})` },
    ...(isTeacher ? [{ id: 'grades', label: 'Buku Nilai' }] : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={() => onNavigate('classes')}>
          <ArrowLeft className="w-4 h-4" />
          Semua Kelas
        </Button>

        {/* Google Classroom Top Tabs */}
        <div className="flex flex-wrap gap-1.5 bg-white p-1 rounded-2xl border border-slate-100 shadow-soft">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                tab === t.id
                  ? 'bg-[#2EC985] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Curated Gradient Header Banner */}
      <div
        className={`rounded-2xl p-6 sm:p-8 text-white shadow-card bg-gradient-to-r ${theme.gradient} relative overflow-hidden`}
        style={
          bgUrl
            ? {
                backgroundImage: `linear-gradient(120deg, rgba(15,23,42,0.68), rgba(15,23,42,0.35)), url('${bgUrl}')`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(cls.code);
                toast.success(`Kode kelas ${cls.code} disalin!`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-sm text-xs font-bold mb-2 transition-colors"
            >
              <span>Kode Kelas: {cls.code}</span>
              <Copy className="w-3.5 h-3.5" />
            </button>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">{cls.name}</h1>
            <p className="text-xs sm:text-sm text-white/90 mt-1">
              {memberStudents.length} peserta · {classMaterials.length} materi · {classAssignments.length} tugas
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="white"
              onClick={() => jumpFiltered('assignments')}
            >
              <ClipboardList className="w-4 h-4 text-emerald-600" />
              <span className="text-emerald-600">{isTeacher ? 'Kelola & Nilai Tugas' : 'Kumpulkan Tugas'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* TAB 1: FORUM / STREAM (Google Classroom Style) */}
      {tab === 'stream' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-4">
            <Card>
              <h3 className="text-sm font-extrabold text-slate-800 mb-2">Info Kelas</h3>
              {cls.description ? (
                <div className="text-xs text-slate-600 break-words">
                  {cls.description.startsWith('http') ? (
                    <a
                      href={cls.description}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-600 font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Buka Link Informasi Kelas
                    </a>
                  ) : (
                    cls.description
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Gunakan Forum untuk berdiskusi dan melihat update terbaru.</p>
              )}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Kode Gabung</span>
                <span className="font-extrabold text-emerald-700 tracking-wider">{cls.code}</span>
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-extrabold text-slate-800">Tugas Terbaru</h3>
                <button
                  type="button"
                  onClick={() => setTab('classwork')}
                  className="text-xs font-semibold text-emerald-600 hover:underline"
                >
                  Lihat semua
                </button>
              </div>
              {classAssignments.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada tugas.</p>
              ) : (
                <div className="space-y-2">
                  {classAssignments.slice(0, 3).map((a) => (
                    <div
                      key={a.id}
                      onClick={() => jumpFiltered('assignments')}
                      className="p-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50/60 cursor-pointer transition-colors"
                    >
                      <div className="text-xs font-bold text-slate-800 truncate">{a.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(a.due_at)}</div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="lg:col-span-8 space-y-4">
            {/* Stream Composer */}
            <Card>
              <form onSubmit={postToStream} className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#2EC985] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {user?.name?.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 space-y-2">
                  <textarea
                    rows={2}
                    value={streamMsg}
                    onChange={(e) => setStreamMsg(e.target.value)}
                    placeholder="Bagikan pengumuman, pertanyaan, atau diskusi dengan seluruh kelas..."
                    className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" loading={busy} disabled={!streamMsg.trim()}>
                      <Send className="w-3.5 h-3.5" />
                      Posting ke Forum
                    </Button>
                  </div>
                </div>
              </form>
            </Card>

            {/* Stream Feed */}
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Aktivitas Forum ({streamItems.length})
              </span>
              <LayoutSwitcher value={streamCols} onChange={setStreamCols} compact />
            </div>
            {streamItems.length === 0 ? (
              <Card>
                <p className="text-xs text-slate-400 text-center py-8">Belum ada aktivitas di Forum kelas ini.</p>
              </Card>
            ) : (
              <div className={getGridColsClass(streamCols, { gap: 'gap-4' })}>
                {streamItems.map((item) => (
                  <Card key={item.id} className="flex flex-col justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          item.kind === 'announcement'
                            ? 'bg-amber-50 text-amber-600'
                            : item.kind === 'assignment'
                              ? 'bg-indigo-50 text-indigo-600'
                              : item.kind === 'material'
                                ? 'bg-emerald-50 text-emerald-600'
                                : 'bg-sky-50 text-sky-600'
                        }`}
                      >
                        {item.kind === 'announcement' ? (
                          <Megaphone className="w-5 h-5" />
                        ) : item.kind === 'assignment' ? (
                          <ClipboardList className="w-5 h-5" />
                        ) : (
                          <BookOpen className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-bold text-slate-800 line-clamp-1">{item.title}</span>
                            {item.role && <Badge tone="emerald">{item.role}</Badge>}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{formatDateTime(item.date)}</div>
                        <p className="text-xs sm:text-sm text-slate-600 mt-2 whitespace-pre-line">{item.body}</p>
                      </div>
                    </div>
                    {(item.link || item.raw) && (
                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-end gap-3">
                        {item.link && (
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Buka Tautan
                          </a>
                        )}
                        {item.raw && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMaterial(item.raw);
                              setTab('classwork');
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:underline"
                          >
                            <Play className="w-3.5 h-3.5" /> Buka di Course Player
                          </button>
                        )}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TUGAS & MATERI (Estudy Image 3 Course Player + Classwork) */}
      {tab === 'classwork' && (
        <div className="space-y-5">
          {/* Course Material Player (Image 3 Layout) */}
          {classMaterials.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <Card className="lg:col-span-8 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <ProviderBadge
                      url={activePlayerMat?.url}
                      type={activePlayerMat?.material_type}
                      fileName={activePlayerMat?.file_name}
                    />
                    <h3 className="text-base font-extrabold text-slate-800 mt-1.5">{activePlayerMat?.title}</h3>
                  </div>
                  <a
                    href={activePlayerMat?.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Buka Sumber
                  </a>
                </div>

                <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 h-[380px] flex items-center justify-center">
                  {activePlayerInfo?.kind === 'image' ? (
                    <img src={activePlayerInfo.embedUrl} alt={activePlayerMat?.title} className="max-h-full object-contain" />
                  ) : activePlayerInfo?.kind === 'video' ? (
                    <video src={activePlayerInfo.embedUrl} controls className="w-full h-full bg-black" />
                  ) : activePlayerInfo?.embedUrl ? (
                    <iframe
                      src={activePlayerInfo.embedUrl}
                      title={activePlayerMat?.title}
                      className="w-full h-full border-0 bg-white"
                      allowFullScreen
                    />
                  ) : (
                    <div className="text-xs text-slate-500 p-6 text-center">{activePlayerInfo?.note}</div>
                  )}
                </div>

                {activePlayerMat?.description && (
                  <p className="text-xs text-slate-600">{activePlayerMat.description}</p>
                )}
              </Card>

              <Card className="lg:col-span-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-800">Daftar Materi ({classMaterials.length})</h3>
                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => jumpFiltered('materials')}
                      className="text-xs font-bold text-emerald-600 hover:underline"
                    >
                      + Kelola
                    </button>
                  )}
                </div>
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {classMaterials.map((m, i) => {
                    const isActive = Number(activePlayerMat?.id) === Number(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMaterial(m)}
                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                          isActive
                            ? 'bg-emerald-50 border-emerald-300'
                            : 'bg-white border-slate-100 hover:border-emerald-200'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 ${
                            isActive ? 'bg-[#2EC985] text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 line-clamp-2">{m.title}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{formatDateTime(m.created_at)}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            </div>
          )}

          {/* Assignments List */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-base font-extrabold text-slate-800">Tugas Kelas ({classAssignments.length})</h3>
              <div className="flex items-center gap-2">
                <LayoutSwitcher value={cwAssignCols} onChange={setCwAssignCols} compact />
                <Button size="sm" onClick={() => jumpFiltered('assignments')}>
                  {isTeacher ? 'Kelola & Beri Nilai' : 'Buka Halaman Tugas'}
                </Button>
              </div>
            </div>
            {classAssignments.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">Belum ada tugas pada kelas ini.</p>
            ) : (
              <div className={getGridColsClass(cwAssignCols, { gap: 'gap-4' })}>
                {classAssignments.map((a) => {
                  const mySub = !isTeacher ? subLookup.get(`${a.id}:${user.id}`) : null;
                  return (
                    <div
                      key={a.id}
                      onClick={() => jumpFiltered('assignments')}
                      className="p-4 rounded-xl border border-slate-100 hover:border-emerald-200 hover:bg-emerald-50/20 flex flex-col justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-800 line-clamp-2 min-h-[2.5rem]">{a.title}</div>
                        <div className="text-xs text-slate-500 line-clamp-2 mt-1">{a.description}</div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                        <Badge tone="amber" className="whitespace-nowrap">Tenggat {formatDateTime(a.due_at)}</Badge>
                        {mySub && (
                          <Badge tone="emerald" className="whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {mySub.grade !== null && mySub.grade !== undefined ? `Nilai ${mySub.grade}` : 'Diserahkan'}
                          </Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: SCHEDULE */}
      {tab === 'schedule' && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-extrabold text-slate-800">Jadwal Pertemuan &amp; Presensi</h3>
            <div className="flex items-center gap-2">
              <LayoutSwitcher value={cwMeetCols} onChange={setCwMeetCols} compact />
              <Button size="sm" onClick={() => jumpFiltered('meetings')}>
                <CalendarDays className="w-4 h-4" />
                Kelola Jadwal &amp; .ICS
              </Button>
            </div>
          </div>
          {classMeetings.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">Belum ada jadwal pertemuan di kelas ini.</p>
          ) : (
            <div className={getGridColsClass(cwMeetCols, { gap: 'gap-4' })}>
              {classMeetings.map((m) => (
                <div key={m.id} className="p-4 rounded-xl border border-slate-100 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-800 line-clamp-2">{m.title}</div>
                    <div className="text-xs text-slate-500 mt-1">{formatDateTime(m.start_at)} – {formatDateTime(m.end_at)}</div>
                  </div>
                  <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                    <Badge tone={m.status === 'released' ? 'emerald' : 'slate'} className="whitespace-nowrap">{m.status.toUpperCase()}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* TAB 4: PEOPLE */}
      {tab === 'people' && (
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-800">Peserta Kelas ({memberStudents.length})</h3>
              <p className="text-xs text-slate-500">Bagikan kode <b>{cls.code}</b> agar mahasiswa dapat bergabung otomatis.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <LayoutSwitcher value={peopleCols} onChange={setPeopleCols} compact />
              {isTeacher && nonMemberStudents.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    value={studentToAdd}
                    onChange={(e) => setStudentToAdd(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white max-w-[220px]"
                  >
                    <option value="">+ Tambahkan mahasiswa...</option>
                    {nonMemberStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.student_no || s.username})
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    disabled={!studentToAdd}
                    loading={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await mutate('class_add_member', { class_id: cls.id, student_id: Number(studentToAdd) });
                        toast.success('Mahasiswa ditambahkan ke kelas.');
                        setStudentToAdd('');
                      } catch (err) {
                        toast.error(err.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <UserPlus className="w-4 h-4" />
                    Tambah
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className={getGridColsClass(peopleCols, { gap: 'gap-3', dense: true })}>
            {memberStudents.map((st) => (
              <div key={st.id} className="p-3 rounded-xl border border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center justify-center shrink-0">
                    {st.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{st.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">{st.student_no || 'Mahasiswa'}</div>
                  </div>
                </div>
                {isTeacher && (
                  <button
                    type="button"
                    onClick={() =>
                      mutate('class_remove_member', { class_id: cls.id, student_id: st.id }).then(() =>
                        toast.success('Peserta dikeluarkan dari kelas.')
                      )
                    }
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Keluarkan dari kelas"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* TAB 5: GOOGLE CLASSROOM GRADEBOOK MATRIX (TEACHER) */}
      {tab === 'grades' && isTeacher && (
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-800">Buku Nilai Kelas</h3>
              <p className="text-xs text-slate-500">Matriks nilai seluruh mahasiswa untuk setiap tugas di kelas ini.</p>
            </div>
            <Button size="sm" variant="softSuccess" onClick={exportClassGrades}>
              <FileSpreadsheet className="w-4 h-4" />
              Export Excel (.xlsx)
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-2.5 pr-4 sticky left-0 bg-white">Mahasiswa</th>
                  {classAssignments.map((a) => (
                    <th key={a.id} className="py-2.5 px-3 min-w-[120px] truncate">
                      {a.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {memberStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-bold text-slate-800 sticky left-0 bg-white">
                      {st.name}
                    </td>
                    {classAssignments.map((a) => {
                      const sub = subLookup.get(`${a.id}:${st.id}`);
                      return (
                        <td key={a.id} className="py-2.5 px-3">
                          {!sub ? (
                            <span className="text-slate-300">-</span>
                          ) : sub.grade !== null && sub.grade !== undefined && sub.grade !== '' ? (
                            <Badge tone="emerald">{sub.grade}</Badge>
                          ) : (
                            <Badge tone="amber">Belum dinilai</Badge>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <PreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title}
        url={previewItem?.url}
        type={previewItem?.material_type}
        fileName={previewItem?.file_name}
        mimeType={previewItem?.file_mime}
      />
    </div>
  );
}
