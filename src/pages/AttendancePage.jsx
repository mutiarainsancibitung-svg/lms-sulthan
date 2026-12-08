import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  MapPin,
  Check,
  Trash2,
  Lock,
  Unlock,
  ExternalLink,
  Sliders,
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
import {
  attendanceLabel,
  attendanceRuntimeState,
  formatDateTime,
  parseDate,
  toInputDateTime,
} from '../utils/format';
import { isTeacherRole } from '../utils/auth';

export function AttendancePage({ onNavigate }) {
  const { user, data, activeClassId, mutate } = useLms();
  const toast = useToast();
  const isTeacher = isTeacherRole(user);

  const classes = data?.classes || [];
  const sessions = data?.attendance_sessions || [];
  const attendances = data?.attendances || [];
  const classMembers = data?.class_members || [];
  const students = data?.students || [];
  const classMap = useMemo(() => new Map(classes.map((c) => [Number(c.id), c])), [classes]);

  const visibleSessions = useMemo(() => {
    return sessions
      .filter((s) => !activeClassId || Number(s.class_id) === Number(activeClassId))
      .map((s) => ({
        ...s,
        className: classMap.get(Number(s.class_id))?.name || '-',
        runtime: attendanceRuntimeState(s),
      }))
      .sort((a, b) => (parseDate(b.open_at)?.getTime() || 0) - (parseDate(a.open_at)?.getTime() || 0));
  }, [sessions, activeClassId, classMap]);

  if (!isTeacher) {
    return <StudentAttendanceView visibleSessions={visibleSessions} attendances={attendances} mutate={mutate} toast={toast} />;
  }

  return (
    <TeacherAttendanceView
      visibleSessions={visibleSessions}
      attendances={attendances}
      classMembers={classMembers}
      students={students}
      mutate={mutate}
      toast={toast}
      onNavigate={onNavigate}
    />
  );
}

function TeacherAttendanceView({ visibleSessions, attendances, classMembers, students, mutate, toast, onNavigate }) {
  const [selectedId, setSelectedId] = useState(() => visibleSessions[0]?.id || null);
  const [sessionCols, setSessionCols] = useLayoutCols('teacher_attendance', 3);
  const selected = visibleSessions.find((s) => Number(s.id) === Number(selectedId)) || visibleSessions[0] || null;
  const [editModal, setEditModal] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [confirmState, setConfirmState] = useState(null);
  const [busy, setBusy] = useState(false);

  const participantRows = useMemo(() => {
    if (!selected) return [];
    const enrolledIds = new Set(
      classMembers.filter((cm) => Number(cm.class_id) === Number(selected.class_id)).map((cm) => Number(cm.student_id))
    );
    const attMap = new Map(
      attendances.filter((a) => Number(a.session_id) === Number(selected.id)).map((a) => [Number(a.student_id), a])
    );
    return students
      .filter((s) => enrolledIds.has(Number(s.id)))
      .map((s) => ({ ...s, att: attMap.get(Number(s.id)) || null }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [selected, classMembers, students, attendances]);

  const counts = useMemo(() => {
    const res = { present: 0, permission: 0, sick: 0, alpha: 0, none: 0 };
    for (const r of participantRows) {
      res[r.att?.status || 'none']++;
    }
    return res;
  }, [participantRows]);

  const mark = async (studentId, status, note = '') => {
    setBusy(true);
    try {
      await mutate('attendance_manual_mark', { session_id: selected.id, student_id: studentId, status, note });
      toast.success('Status presensi diperbarui.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openEdit = () => {
    setEditForm({
      session_id: selected.id,
      title: selected.title,
      mode: selected.mode,
      open_at: toInputDateTime(selected.open_at),
      close_at: toInputDateTime(selected.close_at),
      require_location: Number(selected.require_location) === 1,
      latitude: selected.latitude ?? '',
      longitude: selected.longitude ?? '',
      radius_m: selected.radius_m ?? 100,
    });
    setEditModal(true);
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
          <h1 className="text-xl font-extrabold text-slate-800">Presensi &amp; Rekap GPS</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Sesi presensi diaktifkan dari Jadwal Pertemuan. Koordinat mahasiswa direkam otomatis.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => onNavigate('meetings')}>
          Buka Jadwal Pertemuan
        </Button>
      </div>

      <div className="space-y-5">
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800">Riwayat Sesi ({visibleSessions.length})</h3>
            <LayoutSwitcher value={sessionCols} onChange={setSessionCols} compact />
          </div>
          {visibleSessions.length === 0 ? (
            <EmptyState
              icon={CalendarCheck2}
              title="Belum ada sesi presensi"
              description="Aktifkan presensi dari halaman Jadwal Pertemuan."
            />
          ) : (
            <div className={`${getGridColsClass(sessionCols, { gap: 'gap-3', dense: true })} max-h-60 overflow-y-auto pr-1`}>
              {visibleSessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                    Number(selected?.id) === Number(s.id)
                      ? 'bg-emerald-50/80 border-emerald-300 shadow-sm'
                      : 'bg-white border-slate-100 hover:border-emerald-200 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-600 truncate">{s.className}</span>
                    <Badge tone={s.runtime === 'active' ? 'emerald' : 'slate'} className="whitespace-nowrap">
                      {s.runtime === 'active' ? 'AKTIF' : 'SELESAI'}
                    </Badge>
                  </div>
                  <div className="text-sm font-bold text-slate-800 mt-1 line-clamp-1">{s.title}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {s.mode === 'teacher' ? 'Manual Teacher' : 'Manual Student'} · {formatDateTime(s.open_at)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card>
          {!selected ? (
            <EmptyState icon={CalendarCheck2} title="Pilih sesi presensi" description="Pilih sesi pada daftar di atas untuk melihat detail & rekap." />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Badge tone="emerald">{selected.className}</Badge>
                    <Badge tone={selected.runtime === 'active' ? 'emerald' : 'slate'}>
                      {selected.runtime === 'active' ? 'SESI AKTIF' : 'DITUTUP'}
                    </Badge>
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-800">{selected.title}</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {formatDateTime(selected.open_at)} – {formatDateTime(selected.close_at)} ·{' '}
                    {selected.mode === 'teacher' ? 'Manual Teacher' : Number(selected.require_location) === 1 ? `Radius ${selected.radius_m} m` : 'Tanpa batas radius'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={openEdit}>
                    <Sliders className="w-3.5 h-3.5" />
                    Atur
                  </Button>
                  {selected.status === 'active' ? (
                    <Button
                      size="sm"
                      variant="warning"
                      onClick={() =>
                        setConfirmState({
                          action: 'attendance_close',
                          payload: { session_id: selected.id },
                          title: 'Tutup Sesi Presensi?',
                          message: 'Peserta yang belum tercatat akan otomatis diberi status Alfa.',
                          confirmText: 'Tutup Presensi',
                          successMsg: 'Presensi ditutup & Alfa otomatis diterapkan.',
                        })
                      }
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Tutup Sesi
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="softSuccess"
                      onClick={() =>
                        mutate('attendance_reopen', { session_id: selected.id }).then(() =>
                          toast.success('Sesi presensi dibuka kembali.')
                        )
                      }
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Buka Kembali
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="softDanger"
                    onClick={() =>
                      setConfirmState({
                        action: 'attendance_delete_session',
                        payload: { session_id: selected.id },
                        title: 'Hapus Sesi Presensi?',
                        message: 'Seluruh catatan kehadiran pada sesi ini akan dihapus.',
                        confirmText: 'Hapus',
                        successMsg: 'Sesi presensi dihapus.',
                      })
                    }
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              {/* 5 Summary Pills */}
              <div className="grid grid-cols-5 gap-2.5">
                {[
                  { label: 'Hadir', count: counts.present, cls: 'bg-emerald-50 text-emerald-700' },
                  { label: 'Izin', count: counts.permission, cls: 'bg-blue-50 text-blue-700' },
                  { label: 'Sakit', count: counts.sick, cls: 'bg-amber-50 text-amber-700' },
                  { label: 'Alfa', count: counts.alpha, cls: 'bg-rose-50 text-rose-700' },
                  { label: 'Belum', count: counts.none, cls: 'bg-slate-100 text-slate-700' },
                ].map((box) => (
                  <div key={box.label} className={`p-3 rounded-xl text-center ${box.cls}`}>
                    <div className="text-lg font-extrabold">{box.count}</div>
                    <div className="text-[11px] font-semibold">{box.label}</div>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400">
                      <th className="py-2.5 pr-3">Mahasiswa</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Lokasi GPS</th>
                      <th className="py-2.5 pl-3 text-right">Koreksi Cepat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {participantRows.map((row) => {
                      const att = row.att;
                      const hasLoc = att?.latitude !== null && att?.latitude !== undefined && att?.longitude !== null;
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="py-3 pr-3">
                            <div className="font-bold text-slate-800">{row.name}</div>
                            <div className="text-[11px] text-slate-500">{row.student_no || row.username}</div>
                          </td>
                          <td className="py-3 px-3">
                            {att ? (
                              <Badge
                                tone={
                                  att.status === 'present'
                                    ? 'emerald'
                                    : att.status === 'alpha'
                                      ? 'rose'
                                      : 'amber'
                                }
                              >
                                {attendanceLabel(att.status)}
                              </Badge>
                            ) : (
                              <Badge tone="slate">Belum</Badge>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs">
                            {hasLoc ? (
                              <a
                                href={`https://www.google.com/maps?q=${att.latitude},${att.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
                              >
                                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                                Peta {att.distance_m !== null && `(${Math.round(att.distance_m)}m)`}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3 pl-3">
                            <div className="flex items-center justify-end gap-1">
                              {[
                                { k: 'present', lbl: 'H', cls: 'hover:bg-emerald-100 text-emerald-700' },
                                { k: 'permission', lbl: 'I', cls: 'hover:bg-blue-100 text-blue-700' },
                                { k: 'sick', lbl: 'S', cls: 'hover:bg-amber-100 text-amber-700' },
                                { k: 'alpha', lbl: 'A', cls: 'hover:bg-rose-100 text-rose-700' },
                              ].map((btn) => (
                                <button
                                  key={btn.k}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => mark(row.id, btn.k)}
                                  className={`w-7 h-7 rounded-lg text-xs font-bold border transition-colors ${
                                    att?.status === btn.k
                                      ? 'bg-blue-600 text-white border-blue-600'
                                      : `bg-white border-slate-200 ${btn.cls}`
                                  }`}
                                >
                                  {btn.lbl}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={editModal}
        onClose={() => setEditModal(false)}
        title="Pengaturan Sesi Presensi"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditModal(false)}>
              Batal
            </Button>
            <Button
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await mutate('attendance_update_session', editForm);
                  toast.success('Sesi presensi diperbarui.');
                  setEditModal(false);
                } catch (err) {
                  toast.error(err.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Judul Sesi</label>
            <input
              value={editForm.title || ''}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mode</label>
              <select
                value={editForm.mode || 'student'}
                onChange={(e) => setEditForm({ ...editForm, mode: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="student">Manual Student</option>
                <option value="teacher">Manual Teacher</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Buka</label>
              <input
                type="datetime-local"
                value={editForm.open_at || ''}
                onChange={(e) => setEditForm({ ...editForm, open_at: e.target.value })}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tutup</label>
              <input
                type="datetime-local"
                value={editForm.close_at || ''}
                onChange={(e) => setEditForm({ ...editForm, close_at: e.target.value })}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>
        </div>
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

function StudentAttendanceView({ visibleSessions, attendances, mutate, toast }) {
  const [cols, setCols] = useLayoutCols('student_attendance', 3);
  const [fillModal, setFillModal] = useState(null);
  const [status, setStatus] = useState('present');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const attMap = useMemo(
    () => new Map(attendances.map((a) => [Number(a.session_id), a])),
    [attendances]
  );

  const submitStudentAttendance = (e) => {
    e.preventDefault();
    if (!navigator.geolocation) {
      toast.error('Browser tidak mendukung geolocation.');
      return;
    }
    setSubmitting(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await mutate('attendance_student_submit', {
            session_id: fillModal.id,
            status,
            note,
            latitude: Number(pos.coords.latitude.toFixed(7)),
            longitude: Number(pos.coords.longitude.toFixed(7)),
          });
          toast.success('Presensi berhasil disimpan!');
          setFillModal(null);
        } catch (err) {
          toast.error(err.message);
        } finally {
          setSubmitting(false);
        }
      },
      (err) => {
        setSubmitting(false);
        toast.error(`Izin lokasi diperlukan untuk presensi: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">Presensi Kuliah</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Isi presensi selama sesi aktif. Koordinat lokasi direkam otomatis saat mengirim.
          </p>
        </div>
        <LayoutSwitcher value={cols} onChange={setCols} />
      </div>

      {visibleSessions.length === 0 ? (
        <EmptyState icon={CalendarCheck2} title="Belum ada sesi presensi" description="Sesi presensi akan tampil saat dosen mengaktifkannya." />
      ) : (
        <div className={getGridColsClass(cols, { gap: 'gap-5' })}>
          {visibleSessions.map((s) => {
            const myAtt = attMap.get(Number(s.id));
            const canFill = s.runtime === 'active' && s.mode === 'student' && !myAtt;
            return (
              <Card key={s.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-emerald-600">{s.className}</div>
                      <h3 className="text-base font-extrabold text-slate-800 mt-0.5">{s.title}</h3>
                    </div>
                    <Badge tone={s.runtime === 'active' ? 'emerald' : 'slate'}>
                      {s.runtime === 'active' ? 'AKTIF' : 'SELESAI'}
                    </Badge>
                  </div>
                  <div className="text-xs text-slate-500 mt-2">
                    {formatDateTime(s.open_at)} – {formatDateTime(s.close_at)}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <span className="text-xs text-slate-500">Status Anda:</span>
                    {myAtt ? (
                      <Badge tone={myAtt.status === 'alpha' ? 'rose' : 'emerald'}>
                        {attendanceLabel(myAtt.status)}
                      </Badge>
                    ) : (
                      <Badge tone="slate">Belum Tercatat</Badge>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                  {canFill ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setStatus('present');
                        setNote('');
                        setFillModal(s);
                      }}
                    >
                      <Check className="w-4 h-4" />
                      Isi Presensi Sekarang
                    </Button>
                  ) : myAtt ? (
                    <span className="text-xs font-semibold text-slate-400 inline-flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5" /> Presensi terkunci
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">
                      {s.mode === 'teacher' ? 'Diisi oleh dosen' : 'Sesi tidak aktif'}
                    </span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(fillModal)}
        onClose={() => setFillModal(null)}
        title="Isi Presensi"
        subtitle={fillModal?.title}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFillModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="studentAttForm" loading={submitting}>
              Kirim Presensi + GPS
            </Button>
          </>
        }
      >
        <form id="studentAttForm" onSubmit={submitStudentAttendance} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'present', label: 'Hadir' },
              { id: 'permission', label: 'Izin' },
              { id: 'sick', label: 'Sakit' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatus(opt.id)}
                className={`py-2.5 rounded-xl border text-xs font-bold transition-all ${
                  status === opt.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Keterangan (opsional)</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl flex items-start gap-2">
            <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              {Number(fillModal?.require_location) === 1
                ? `Browser akan mengecek lokasi Anda dalam radius ${fillModal?.radius_m} m.`
                : 'Browser akan merekam koordinat lokasi Anda sebagai bukti kehadiran.'}
            </span>
          </div>
        </form>
      </Modal>
    </div>
  );
}
