import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Plus,
  Download,
  Upload,
  Play,
  Send,
  XCircle,
  Trash2,
  MapPin,
  Video,
  Clock,
  FileSpreadsheet,
  SlidersHorizontal,
  ExternalLink,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { LayoutSwitcher, getGridColsClass, useLayoutCols } from '../components/ui/LayoutSwitcher';
import { useToast } from '../components/ui/ToastProvider';
import { downloadMeetingIcs } from '../utils/ics';
import { downloadMeetingTemplateXlsx, parseXlsxFile } from '../utils/exportXlsx';
import {
  attendanceRuntimeState,
  formatDateTime,
  meetingTypeLabel,
  parseDate,
  toInputDateTime,
} from '../utils/format';
import { isTeacherRole } from '../utils/auth';

export function MeetingsPage({ onNavigate }) {
  const { user, data, settings, activeClassId, mutate } = useLms();
  const toast = useToast();
  const isTeacher = isTeacherRole(user);

  const classes = data?.classes || [];
  const meetings = data?.meetings || [];
  const templates = data?.meeting_templates || [];
  const sessions = data?.attendance_sessions || [];
  const attendances = data?.attendances || [];
  const classMap = useMemo(() => new Map(classes.map((c) => [Number(c.id), c])), [classes]);

  const [tab, setTab] = useState('schedule'); // 'schedule' | 'templates'
  const [cols, setCols] = useLayoutCols('meetings', 2);
  const [templateCols, setTemplateCols] = useLayoutCols('meeting_templates', 3);
  const [meetingModal, setMeetingModal] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState(null);
  const [templateModal, setTemplateModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [activateModal, setActivateModal] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [busy, setBusy] = useState(false);

  const [mForm, setMForm] = useState({
    template_id: '',
    class_id: '',
    meeting_number: '',
    title: '',
    meeting_type: 'offline',
    start_at: '',
    end_at: '',
    location: '',
    meeting_url: '',
    description: '',
    attendance_mode_default: 'student',
    attendance_open_before_minutes: 10,
    attendance_close_after_minutes: 15,
    attendance_require_location: false,
    attendance_radius_m: 100,
    reminder_24h: true,
    reminder_1h: true,
    publish_now: true,
  });

  const [tForm, setTForm] = useState({
    name: '',
    duration_minutes: 100,
    meeting_type: 'offline',
    location: '',
    meeting_url: '',
    description: '',
    default_attendance_mode: 'student',
    attendance_open_before_minutes: 10,
    attendance_close_after_minutes: 15,
    require_location: false,
    radius_m: 100,
    reminder_24h: true,
    reminder_1h: true,
  });

  const [actForm, setActForm] = useState({
    mode: 'student',
    open_at: '',
    close_at: '',
    require_location: false,
    latitude: '',
    longitude: '',
    radius_m: 100,
  });

  const visibleMeetings = useMemo(() => {
    return meetings
      .filter((m) => !activeClassId || Number(m.class_id) === Number(activeClassId))
      .map((m) => {
        const sess = sessions.find((s) => Number(s.meeting_id) === Number(m.id)) || null;
        const myAtt = sess ? attendances.find((a) => Number(a.session_id) === Number(sess.id)) : null;
        return {
          ...m,
          className: classMap.get(Number(m.class_id))?.name || '-',
          session: sess,
          attState: sess ? attendanceRuntimeState(sess) : 'none',
          myAttendance: myAtt?.status || null,
        };
      })
      .sort((a, b) => (parseDate(b.start_at)?.getTime() || 0) - (parseDate(a.start_at)?.getTime() || 0));
  }, [meetings, activeClassId, sessions, attendances, classMap]);

  const applyTemplateToForm = (tplId) => {
    const tpl = templates.find((t) => Number(t.id) === Number(tplId));
    if (!tpl) {
      setMForm((f) => ({ ...f, template_id: '' }));
      return;
    }
    setMForm((prev) => {
      let nextEnd = prev.end_at;
      if (prev.start_at) {
        const d = parseDate(prev.start_at);
        if (d) {
          d.setMinutes(d.getMinutes() + Number(tpl.duration_minutes || 100));
          nextEnd = toInputDateTime(d.toISOString());
        }
      }
      return {
        ...prev,
        template_id: String(tpl.id),
        meeting_type: tpl.meeting_type,
        location: tpl.location || '',
        meeting_url: tpl.meeting_url || '',
        description: tpl.description || '',
        attendance_mode_default: tpl.default_attendance_mode || 'student',
        attendance_open_before_minutes: tpl.attendance_open_before_minutes ?? 10,
        attendance_close_after_minutes: tpl.attendance_close_after_minutes ?? 15,
        attendance_require_location: Number(tpl.require_location) === 1,
        attendance_radius_m: tpl.radius_m ?? 100,
        reminder_24h: Number(tpl.reminder_24h) === 1,
        reminder_1h: Number(tpl.reminder_1h) === 1,
        end_at: nextEnd,
      };
    });
  };

  const openCreateMeeting = () => {
    const start = new Date(Date.now() + 3600000);
    const end = new Date(start.getTime() + 100 * 60000);
    setEditingMeeting(null);
    setMForm({
      template_id: '',
      class_id: activeClassId ? String(activeClassId) : String(classes[0]?.id || ''),
      meeting_number: '',
      title: '',
      meeting_type: 'offline',
      start_at: toInputDateTime(start.toISOString()),
      end_at: toInputDateTime(end.toISOString()),
      location: '',
      meeting_url: '',
      description: '',
      attendance_mode_default: 'student',
      attendance_open_before_minutes: 10,
      attendance_close_after_minutes: 15,
      attendance_require_location: false,
      attendance_radius_m: 100,
      reminder_24h: true,
      reminder_1h: true,
      publish_now: true,
    });
    setMeetingModal(true);
  };

  const openEditMeeting = (m) => {
    setEditingMeeting(m);
    setMForm({
      template_id: m.template_id ? String(m.template_id) : '',
      class_id: String(m.class_id),
      meeting_number: m.meeting_number || '',
      title: m.title,
      meeting_type: m.meeting_type || 'offline',
      start_at: toInputDateTime(m.start_at),
      end_at: toInputDateTime(m.end_at),
      location: m.location || '',
      meeting_url: m.meeting_url || '',
      description: m.description || '',
      attendance_mode_default: m.attendance_mode_default || 'student',
      attendance_open_before_minutes: m.attendance_open_before_minutes ?? 10,
      attendance_close_after_minutes: m.attendance_close_after_minutes ?? 15,
      attendance_require_location: Number(m.attendance_require_location) === 1,
      attendance_radius_m: m.attendance_radius_m ?? 100,
      reminder_24h: Number(m.reminder_24h) === 1,
      reminder_1h: Number(m.reminder_1h) === 1,
      publish_now: m.status === 'released',
    });
    setMeetingModal(true);
  };

  const saveMeeting = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await mutate('meeting_save', { id: editingMeeting?.id, ...mForm });
      toast.success(
        editingMeeting
          ? 'Jadwal diperbarui.'
          : mForm.publish_now
            ? 'Jadwal dibuat & langsung dirilis ke mahasiswa!'
            : 'Draft jadwal disimpan.'
      );
      setMeetingModal(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openActivate = (m) => {
    const startMs = parseDate(m.start_at)?.getTime() || Date.now();
    const endMs = parseDate(m.end_at)?.getTime() || Date.now() + 3600000;
    const open = new Date(startMs - Number(m.attendance_open_before_minutes || 10) * 60000);
    const close = new Date(endMs + Number(m.attendance_close_after_minutes || 15) * 60000);
    setActForm({
      mode: m.attendance_mode_default || 'student',
      open_at: toInputDateTime(open.toISOString()),
      close_at: toInputDateTime(close.toISOString()),
      require_location: Number(m.attendance_require_location) === 1,
      latitude: '',
      longitude: '',
      radius_m: m.attendance_radius_m || 100,
    });
    setActivateModal(m);
  };

  const captureTeacherLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Browser tidak mendukung geolocation.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setActForm((f) => ({
          ...f,
          latitude: pos.coords.latitude.toFixed(7),
          longitude: pos.coords.longitude.toFixed(7),
        }));
        toast.success('Titik pusat lokasi berhasil diambil.');
      },
      (err) => toast.error(`Gagal mengambil lokasi: ${err.message}`),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const submitActivate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await mutate('attendance_activate', { meeting_id: activateModal.id, ...actForm });
      toast.success('Sesi presensi diaktifkan & mahasiswa menerima notifikasi.');
      setActivateModal(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExcelImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const aoa = await parseXlsxFile(file);
      if (aoa.length < 2) throw new Error('File Excel tidak berisi data jadwal.');
      const parsedRows = aoa.slice(1).map((r) => {
        const rawDate = r[3];
        let dateStr = '';
        if (rawDate instanceof Date) {
          const p = (n) => String(n).padStart(2, '0');
          dateStr = `${rawDate.getFullYear()}-${p(rawDate.getMonth() + 1)}-${p(rawDate.getDate())}`;
        } else {
          dateStr = String(rawDate || '').trim().slice(0, 10);
        }
        const fmtTime = (val) => {
          if (val instanceof Date) {
            return `${String(val.getHours()).padStart(2, '0')}:${String(val.getMinutes()).padStart(2, '0')}:00`;
          }
          const s = String(val || '').trim();
          return s.length === 5 ? `${s}:00` : s;
        };
        const typeStr = String(r[6] || '').toLowerCase();
        return {
          class_code: String(r[0] || ''),
          meeting_number: r[1] || '',
          title: String(r[2] || ''),
          start_at: dateStr && r[4] ? `${dateStr} ${fmtTime(r[4])}` : '',
          end_at: dateStr && r[5] ? `${dateStr} ${fmtTime(r[5])}` : '',
          meeting_type: typeStr.includes('online') ? 'online' : typeStr.includes('hybrid') ? 'hybrid' : 'offline',
          location: String(r[7] || ''),
          meeting_url: String(r[8] || ''),
          description: String(r[9] || ''),
          attendance_mode_default: String(r[10] || '').toLowerCase().includes('teacher') ? 'teacher' : 'student',
          attendance_open_before_minutes: Number(r[11] || 10),
          attendance_close_after_minutes: Number(r[12] || 15),
          attendance_require_location: String(r[13] || '').toLowerCase() === 'ya',
          attendance_radius_m: Number(r[14] || 100),
        };
      });
      const res = await mutate('meeting_import', { rows: parsedRows });
      toast.success(`Import selesai: ${res.okCount} draft dibuat, ${res.skipCount} baris dilewati.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const saveTemplate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await mutate('template_save', { id: editingTemplate?.id, ...tForm });
      toast.success('Template pertemuan disimpan.');
      setTemplateModal(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!confirmState) return;
    setBusy(true);
    try {
      await mutate(confirmState.action, confirmState.payload);
      toast.success(confirmState.successMsg);
      setConfirmState(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">Jadwal &amp; Pertemuan</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {isTeacher
              ? 'Buat jadwal, impor Excel, unduh kalender .ics, dan aktifkan presensi langsung dari kartu pertemuan.'
              : 'Pantau jadwal kuliah yang dirilis, tambahkan ke kalender (.ics), dan akses presensi.'}
          </p>
        </div>

        {isTeacher && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadMeetingTemplateXlsx(classes)}
              disabled={classes.length === 0}
            >
              <Download className="w-4 h-4" />
              Template Excel
            </Button>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs sm:text-sm font-semibold cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Import Excel</span>
              <input type="file" accept=".xlsx" className="hidden" onChange={handleExcelImport} />
            </label>
            <Button size="sm" onClick={openCreateMeeting} disabled={classes.length === 0}>
              <Plus className="w-4 h-4" />
              Buat Jadwal
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {isTeacher ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('schedule')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                tab === 'schedule' ? 'bg-[#2EC985] text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              Jadwal Pertemuan ({visibleMeetings.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('templates')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                tab === 'templates' ? 'bg-[#2EC985] text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              Template Pertemuan ({templates.length})
            </button>
          </div>
        ) : (
          <div />
        )}
        <LayoutSwitcher
          value={tab === 'schedule' ? cols : templateCols}
          onChange={tab === 'schedule' ? setCols : setTemplateCols}
        />
      </div>

      {tab === 'schedule' && (
        <>
          {visibleMeetings.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Belum ada jadwal pertemuan"
              description={
                isTeacher
                  ? 'Buat jadwal pertemuan pertama atau import jadwal dari file Excel.'
                  : 'Jadwal pertemuan yang telah dirilis oleh dosen akan muncul di sini.'
              }
            />
          ) : (
            <div className={getGridColsClass(cols, { gap: 'gap-5' })}>
              {visibleMeetings.map((m) => (
                <Card key={m.id} className="flex flex-col justify-between gap-4">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={m.status === 'released' ? 'emerald' : m.status === 'cancelled' ? 'rose' : 'slate'}>
                        {m.status.toUpperCase()}
                      </Badge>
                      <Badge tone="indigo">{meetingTypeLabel(m.meeting_type)}</Badge>
                      <span className="text-xs font-bold text-emerald-600">{m.className}</span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-800">
                      {m.meeting_number ? `Pertemuan ${m.meeting_number} · ` : ''}
                      {m.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-500" />
                        {formatDateTime(m.start_at)} – {formatDateTime(m.end_at)}
                      </span>
                      {m.location && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-rose-500" />
                          {m.location}
                        </span>
                      )}
                      {m.meeting_url && (
                        <a
                          href={m.meeting_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-600 font-semibold hover:underline"
                        >
                          <Video className="w-3.5 h-3.5" /> Buka Link Meeting <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    {m.description && <p className="text-xs text-slate-500">{m.description}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => downloadMeetingIcs(m, settings?.app_name, m.className)}
                    >
                      <CalendarDays className="w-3.5 h-3.5" />
                      .ICS
                    </Button>

                    {isTeacher ? (
                      <>
                        {m.status === 'draft' && (
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() =>
                              mutate('meeting_release', { id: m.id }).then(() =>
                                toast.success('Jadwal dirilis & notifikasi dikirim.')
                              )
                            }
                          >
                            <Send className="w-3.5 h-3.5" />
                            Rilis
                          </Button>
                        )}
                        {m.status === 'released' && !m.session && (
                          <Button size="sm" variant="primary" onClick={() => openActivate(m)}>
                            <Play className="w-3.5 h-3.5" />
                            Aktifkan Presensi
                          </Button>
                        )}
                        {m.session && (
                          <Button size="sm" variant="softPrimary" onClick={() => onNavigate('attendance')}>
                            Kelola Presensi ({m.attState === 'active' ? 'Aktif' : 'Selesai'})
                          </Button>
                        )}
                        {m.status !== 'cancelled' && (
                          <Button size="sm" variant="outline" onClick={() => openEditMeeting(m)}>
                            Edit
                          </Button>
                        )}
                        {m.status === 'released' && (
                          <Button
                            size="sm"
                            variant="softWarning"
                            onClick={() =>
                              setConfirmState({
                                action: 'meeting_cancel',
                                payload: { id: m.id },
                                title: 'Batalkan Pertemuan?',
                                message: `Pertemuan "${m.title}" akan dibatalkan dan peserta mendapat notifikasi.`,
                                confirmText: 'Batalkan Pertemuan',
                                successMsg: 'Pertemuan dibatalkan.',
                              })
                            }
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="softDanger"
                          onClick={() =>
                            setConfirmState({
                              action: 'meeting_delete',
                              payload: { id: m.id },
                              title: 'Hapus Pertemuan?',
                              message: `Hapus pertemuan "${m.title}" beserta sesi presensinya secara permanen?`,
                              confirmText: 'Hapus',
                              successMsg: 'Pertemuan dihapus.',
                            })
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </>
                    ) : (
                      m.session && (
                        <Button
                          size="sm"
                          variant={m.attState === 'active' && !m.myAttendance ? 'success' : 'softPrimary'}
                          onClick={() => onNavigate('attendance')}
                        >
                          {m.myAttendance
                            ? `Presensi: ${m.myAttendance.toUpperCase()}`
                            : m.attState === 'active'
                              ? 'Isi Presensi Sekarang'
                              : 'Lihat Presensi'}
                        </Button>
                      )
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'templates' && isTeacher && (
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-800">Template Pertemuan Rutin</h3>
              <p className="text-xs text-slate-500">Percepat pengisian jadwal mingguan dengan preset durasi &amp; presensi.</p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setEditingTemplate(null);
                setTForm({
                  name: '',
                  duration_minutes: 100,
                  meeting_type: 'offline',
                  location: '',
                  meeting_url: '',
                  description: '',
                  default_attendance_mode: 'student',
                  attendance_open_before_minutes: 10,
                  attendance_close_after_minutes: 15,
                  require_location: false,
                  radius_m: 100,
                  reminder_24h: true,
                  reminder_1h: true,
                });
                setTemplateModal(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Tambah Template
            </Button>
          </div>
          {templates.length === 0 ? (
            <EmptyState icon={SlidersHorizontal} title="Belum ada template" description="Buat template agar pembuatan jadwal pertemuan lebih cepat." />
          ) : (
            <div className={getGridColsClass(templateCols, { gap: 'gap-4' })}>
              {templates.map((t) => (
                <div key={t.id} className="p-4 rounded-xl border border-slate-100 flex flex-col justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm text-slate-800 line-clamp-1">{t.name}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      {meetingTypeLabel(t.meeting_type)} · {t.duration_minutes} menit ·{' '}
                      {t.default_attendance_mode === 'teacher' ? 'Manual Teacher' : 'Manual Student'}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setEditingTemplate(t);
                        setTForm({ ...t, require_location: Number(t.require_location) === 1, reminder_24h: Number(t.reminder_24h) === 1, reminder_1h: Number(t.reminder_1h) === 1 });
                        setTemplateModal(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="xs"
                      variant="softDanger"
                      onClick={() => mutate('template_delete', { id: t.id }).then(() => toast.success('Template dihapus.'))}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Create/Edit Meeting Modal */}
      <Modal
        open={meetingModal}
        onClose={() => setMeetingModal(false)}
        title={editingMeeting ? 'Edit Jadwal Pertemuan' : 'Buat Jadwal Pertemuan'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setMeetingModal(false)}>
              Batal
            </Button>
            <Button type="submit" form="meetingForm" loading={busy}>
              Simpan Jadwal
            </Button>
          </>
        }
      >
        <form id="meetingForm" onSubmit={saveMeeting} className="space-y-4">
          {!editingMeeting && templates.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Gunakan Template (opsional)</label>
              <select
                value={mForm.template_id}
                onChange={(e) => applyTemplateToForm(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="">Tanpa template</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.duration_minutes} mnt)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Kelas</label>
              <select
                required
                value={mForm.class_id}
                onChange={(e) => setMForm({ ...mForm, class_id: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="">Pilih kelas...</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Pertemuan Ke</label>
              <input
                type="number"
                min="1"
                value={mForm.meeting_number}
                onChange={(e) => setMForm({ ...mForm, meeting_number: e.target.value })}
                placeholder="1"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Judul / Topik Pertemuan</label>
            <input
              required
              value={mForm.title}
              onChange={(e) => setMForm({ ...mForm, title: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Jenis</label>
              <select
                value={mForm.meeting_type}
                onChange={(e) => setMForm({ ...mForm, meeting_type: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="offline">Tatap Muka</option>
                <option value="online">Online</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Mulai</label>
              <input
                type="datetime-local"
                required
                value={mForm.start_at}
                onChange={(e) => setMForm({ ...mForm, start_at: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Selesai</label>
              <input
                type="datetime-local"
                required
                value={mForm.end_at}
                onChange={(e) => setMForm({ ...mForm, end_at: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Lokasi / Ruang</label>
              <input
                value={mForm.location}
                onChange={(e) => setMForm({ ...mForm, location: e.target.value })}
                placeholder="Ruang FITK 301"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Link Meeting</label>
              <input
                type="url"
                value={mForm.meeting_url}
                onChange={(e) => setMForm({ ...mForm, meeting_url: e.target.value })}
                placeholder="https://meet.google.com/..."
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {!editingMeeting && (
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs font-semibold text-blue-900 cursor-pointer">
              <input
                type="checkbox"
                checked={mForm.publish_now}
                onChange={(e) => setMForm({ ...mForm, publish_now: e.target.checked })}
                className="rounded text-blue-600"
              />
              Langsung Rilis ke Mahasiswa &amp; Kirim Notifikasi (hilangkan centang untuk simpan sebagai Draft)
            </label>
          )}
        </form>
      </Modal>

      {/* Activate Attendance Modal */}
      <Modal
        open={Boolean(activateModal)}
        onClose={() => setActivateModal(null)}
        title="Aktifkan Sesi Presensi"
        subtitle={activateModal?.title}
        footer={
          <>
            <Button variant="secondary" onClick={() => setActivateModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="activateForm" loading={busy}>
              Aktifkan Presensi
            </Button>
          </>
        }
      >
        <form id="activateForm" onSubmit={submitActivate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: 'student', title: 'Manual Student', desc: 'Mahasiswa mengisi Hadir/Izin/Sakit + GPS.' },
              { id: 'teacher', title: 'Manual Teacher', desc: 'Dosen mengisi kehadiran per peserta.' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActForm({ ...actForm, mode: opt.id })}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  actForm.mode === opt.id
                    ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-300'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-bold text-slate-800">{opt.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Buka Presensi</label>
              <input
                type="datetime-local"
                required
                value={actForm.open_at}
                onChange={(e) => setActForm({ ...actForm, open_at: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Tutup Presensi</label>
              <input
                type="datetime-local"
                required
                value={actForm.close_at}
                onChange={(e) => setActForm({ ...actForm, close_at: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {actForm.mode === 'student' && (
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={actForm.require_location}
                  onChange={(e) => setActForm({ ...actForm, require_location: e.target.checked })}
                  className="rounded text-blue-600"
                />
                Batasi Radius Lokasi (GPS) — Opsional
              </label>

              {actForm.require_location && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                  <Button type="button" variant="softPrimary" size="sm" onClick={captureTeacherLocation} className="sm:col-span-2">
                    <MapPin className="w-4 h-4" />
                    {actForm.latitude ? `${actForm.latitude}, ${actForm.longitude}` : 'Ambil Titik Pusat GPS'}
                  </Button>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="5"
                      value={actForm.radius_m}
                      onChange={(e) => setActForm({ ...actForm, radius_m: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
                    />
                    <span className="text-xs text-slate-500">m</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </form>
      </Modal>

      {/* Template Modal */}
      <Modal
        open={templateModal}
        onClose={() => setTemplateModal(false)}
        title={editingTemplate ? 'Edit Template' : 'Tambah Template Pertemuan'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTemplateModal(false)}>
              Batal
            </Button>
            <Button type="submit" form="tplForm" loading={busy}>
              Simpan Template
            </Button>
          </>
        }
      >
        <form id="tplForm" onSubmit={saveTemplate} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Nama Template</label>
              <input
                required
                value={tForm.name}
                onChange={(e) => setTForm({ ...tForm, name: e.target.value })}
                placeholder="Kuliah Reguler 2 SKS"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Durasi (menit)</label>
              <input
                type="number"
                min="15"
                value={tForm.duration_minutes}
                onChange={(e) => setTForm({ ...tForm, duration_minutes: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Jenis</label>
              <select
                value={tForm.meeting_type}
                onChange={(e) => setTForm({ ...tForm, meeting_type: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="offline">Tatap Muka</option>
                <option value="online">Online</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mode Presensi Default</label>
              <select
                value={tForm.default_attendance_mode}
                onChange={(e) => setTForm({ ...tForm, default_attendance_mode: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="student">Manual Student</option>
                <option value="teacher">Manual Teacher</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Lokasi Default</label>
            <input
              value={tForm.location}
              onChange={(e) => setTForm({ ...tForm, location: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirm}
        loading={busy}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmText={confirmState?.confirmText}
      />
    </div>
  );
}
