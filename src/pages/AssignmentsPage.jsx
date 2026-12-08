import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Plus,
  FileSpreadsheet,
  Pencil,
  Trash2,
  RotateCcw,
  Eye,
  ExternalLink,
  UploadCloud,
  Link as LinkIcon,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Save,
  XCircle,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { FileDropzone } from '../components/ui/FileDropzone';
import { ClassMultiSelect } from '../components/ui/ClassMultiSelect';
import { ProviderBadge } from '../components/ui/ProviderBadge';
import { PreviewModal } from '../components/ui/PreviewModal';
import { LayoutSwitcher, getGridColsClass, useLayoutCols } from '../components/ui/LayoutSwitcher';
import { useToast } from '../components/ui/ToastProvider';
import { downloadWorkbook } from '../utils/exportXlsx';
import { formatBytes, formatDateTime, parseDate, toInputDateTime } from '../utils/format';
import { isTeacherRole } from '../utils/auth';

export function AssignmentsPage() {
  const { user, data, activeClassId, mutate } = useLms();
  const toast = useToast();
  const isTeacher = isTeacherRole(user);

  const classes = data?.classes || [];
  const assignments = data?.assignments || [];
  const assignmentClasses = data?.assignment_classes || [];
  const submissions = data?.submissions || [];
  const returns = data?.assignment_returns || [];
  const classMembers = data?.class_members || [];
  const students = data?.students || [];

  const classMap = useMemo(() => new Map(classes.map((c) => [Number(c.id), c])), [classes]);

  // Filter assignments by activeClassId
  const visibleAssignments = useMemo(() => {
    const allowedIds = activeClassId
      ? new Set(
          assignmentClasses
            .filter((ac) => Number(ac.class_id) === Number(activeClassId))
            .map((ac) => Number(ac.assignment_id))
        )
      : null;

    return assignments
      .filter((a) => !allowedIds || allowedIds.has(Number(a.id)))
      .map((a) => {
        const cids = assignmentClasses
          .filter((ac) => Number(ac.assignment_id) === Number(a.id))
          .map((ac) => Number(ac.class_id));
        const cNames = cids.map((cid) => classMap.get(cid)?.name).filter(Boolean);
        return { ...a, classIds: cids, classNames: cNames };
      })
      .sort((a, b) => (parseDate(b.due_at)?.getTime() || 0) - (parseDate(a.due_at)?.getTime() || 0));
  }, [assignments, assignmentClasses, activeClassId, classMap]);

  if (isTeacher) {
    return (
      <TeacherAssignmentsView
        classes={classes}
        visibleAssignments={visibleAssignments}
        submissions={submissions}
        returns={returns}
        classMembers={classMembers}
        students={students}
        activeClassId={activeClassId}
        mutate={mutate}
        toast={toast}
      />
    );
  }

  return (
    <StudentAssignmentsView
      visibleAssignments={visibleAssignments}
      submissions={submissions}
      returns={returns}
      mutate={mutate}
      toast={toast}
    />
  );
}

/* ========================= TEACHER VIEW ========================= */
function TeacherAssignmentsView({
  classes,
  visibleAssignments,
  submissions,
  returns,
  classMembers,
  students,
  activeClassId,
  mutate,
  toast,
}) {
  const [selectedId, setSelectedId] = useState(() => visibleAssignments[0]?.id || null);
  const selected = visibleAssignments.find((a) => Number(a.id) === Number(selectedId)) || visibleAssignments[0] || null;

  const [searchStudent, setSearchStudent] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [listCols, setListCols] = useLayoutCols('teacher_assignments', 3);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [assignForm, setAssignForm] = useState({
    title: '',
    description: '',
    due_at: '',
    allow_late: true,
    submission_mode: 'both',
    max_file_mb: 15,
    class_ids: [],
  });

  const [returnModal, setReturnModal] = useState({ open: false, studentIds: [], studentName: '' });
  const [returnForm, setReturnForm] = useState({
    special_due_at: '',
    reason: 'Silakan perbaiki atau unggah file tugas yang dapat diakses sebelum tenggat khusus.',
  });

  const [gradeModal, setGradeModal] = useState(null);
  const [gradeForm, setGradeForm] = useState({ grade: '', teacher_comment: '' });

  const [confirmState, setConfirmState] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [busy, setBusy] = useState(false);

  // Build student rows for selected assignment
  const studentRows = useMemo(() => {
    if (!selected) return [];
    const targetClassIds = activeClassId ? [Number(activeClassId)] : selected.classIds;
    const targetSet = new Set(targetClassIds);
    const enrolledIds = new Set(
      classMembers.filter((cm) => targetSet.has(Number(cm.class_id))).map((cm) => Number(cm.student_id))
    );
    const subMap = new Map(
      submissions
        .filter((s) => Number(s.assignment_id) === Number(selected.id))
        .map((s) => [Number(s.student_id), s])
    );
    const retMap = new Map(
      returns
        .filter((r) => Number(r.assignment_id) === Number(selected.id))
        .map((r) => [Number(r.student_id), r])
    );

    return students
      .filter((st) => enrolledIds.has(Number(st.id)))
      .map((st) => ({
        ...st,
        sub: subMap.get(Number(st.id)) || null,
        ret: retMap.get(Number(st.id)) || null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [selected, activeClassId, classMembers, students, submissions, returns]);

  const filteredRows = useMemo(() => {
    const q = searchStudent.trim().toLowerCase();
    return studentRows.filter((row) => {
      if (q && !row.name.toLowerCase().includes(q) && !(row.student_no || '').toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter === 'submitted') return Boolean(row.sub);
      if (statusFilter === 'ungraded') return Boolean(row.sub && (row.sub.grade === null || row.sub.grade === undefined || row.sub.grade === '') && row.ret?.status !== 'pending');
      if (statusFilter === 'returned') return row.ret?.status === 'pending';
      if (statusFilter === 'missing') return !row.sub;
      return true;
    });
  }, [studentRows, searchStudent, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    const nextWeek = new Date(Date.now() + 7 * 86400000);
    setAssignForm({
      title: '',
      description: '',
      due_at: toInputDateTime(nextWeek.toISOString()),
      allow_late: true,
      submission_mode: 'both',
      max_file_mb: 15,
      class_ids: activeClassId ? [Number(activeClassId)] : [],
    });
    setFormOpen(true);
  };

  const openEdit = (a) => {
    setEditing(a);
    setAssignForm({
      title: a.title,
      description: a.description || '',
      due_at: toInputDateTime(a.due_at),
      allow_late: Number(a.allow_late) === 1,
      submission_mode: a.submission_mode || 'both',
      max_file_mb: Number(a.max_file_mb) > 0 ? Number(a.max_file_mb) : 15,
      class_ids: a.classIds || [],
    });
    setFormOpen(true);
  };

  const saveAssignment = async (e) => {
    e.preventDefault();
    if (assignForm.class_ids.length === 0) {
      toast.error('Pilih minimal satu kelas.');
      return;
    }
    setBusy(true);
    try {
      await mutate('assignment_save', { id: editing?.id, ...assignForm });
      toast.success(editing ? 'Tugas berhasil diperbarui.' : 'Tugas baru dibuat & notifikasi dikirim.');
      setFormOpen(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openReturn = (ids, label = '') => {
    const plus2Days = new Date(Date.now() + 2 * 86400000);
    setReturnForm({
      special_due_at: toInputDateTime(plus2Days.toISOString()),
      reason: 'Silakan perbaiki atau unggah file tugas sesuai instruksi sebelum tenggat khusus.',
    });
    setReturnModal({ open: true, studentIds: ids, studentName: label });
  };

  const submitReturn = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await mutate('submission_return', {
        assignment_id: selected.id,
        student_ids: returnModal.studentIds,
        special_due_at: returnForm.special_due_at,
        reason: returnForm.reason,
      });
      toast.success(`Tenggat khusus dikirim ke ${returnModal.studentIds.length} mahasiswa.`);
      setReturnModal({ open: false, studentIds: [], studentName: '' });
      setSelectedStudentIds([]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openGrade = (row) => {
    setGradeModal(row);
    setGradeForm({
      grade: row.sub?.grade ?? '',
      teacher_comment: row.sub?.teacher_comment || '',
    });
  };

  const submitGrade = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await mutate('submission_grade', {
        assignment_id: selected.id,
        student_id: gradeModal.id,
        grade: gradeForm.grade,
        teacher_comment: gradeForm.teacher_comment,
      });
      toast.success(`Penilaian untuk ${gradeModal.name} disimpan.`);
      setGradeModal(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const exportExcel = () => {
    if (!selected) return;
    const headers = ['No', 'NIM/NIS', 'Nama Mahasiswa', 'Tipe', 'File / Link Pengumpulan', 'Waktu Kumpul', 'Nilai', 'Komentar'];
    const rows = studentRows.map((r, i) => [
      i + 1,
      r.student_no || '-',
      r.name,
      r.sub ? (r.sub.submission_type === 'file' ? 'File Upload' : 'Link') : 'Belum',
      r.sub ? (r.sub.file_name ? `${r.sub.file_name} (${r.sub.submission_url})` : r.sub.submission_url) : '-',
      r.sub ? formatDateTime(r.sub.submitted_at) : '-',
      r.sub?.grade ?? '-',
      r.sub?.teacher_comment || '-',
    ]);
    downloadWorkbook(`Rekap_${selected.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`, [
      { name: 'Nilai_Tugas', headers, rows },
    ]);
    toast.success('Rekap Excel (.xlsx) berhasil diunduh.');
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
          <h1 className="text-xl font-extrabold text-slate-800">Tugas &amp; Penilaian</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Pantau file &amp; link pengumpulan, kembalikan tugas untuk revisi, beri nilai, dan ekspor ke Excel.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="w-4 h-4" />
          Buat Tugas Baru
        </Button>
      </div>

      <div className="space-y-5">
        {/* Top Multi-Column Assignments Grid */}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <h3 className="text-sm font-bold text-slate-800">Daftar Tugas ({visibleAssignments.length})</h3>
            <LayoutSwitcher value={listCols} onChange={setListCols} compact />
          </div>
          {visibleAssignments.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Belum ada tugas" description="Klik Buat Tugas Baru untuk memulai." />
          ) : (
            <div className={`${getGridColsClass(listCols, { gap: 'gap-3', dense: true })} max-h-60 overflow-y-auto pr-1`}>
              {visibleAssignments.map((a) => {
                const isSel = Number(selected?.id) === Number(a.id);
                const subCount = submissions.filter((s) => Number(s.assignment_id) === Number(a.id)).length;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(a.id);
                      setSelectedStudentIds([]);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-all ${
                      isSel
                        ? 'bg-emerald-50/80 border-emerald-300 shadow-sm'
                        : 'bg-white border-slate-100 hover:border-emerald-200 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-2">{a.title}</div>
                    <div className="text-[11px] font-semibold text-emerald-600 mt-1 truncate">
                      {a.classNames.join(', ')}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mt-1.5">
                      <span className="truncate">{formatDateTime(a.due_at)}</span>
                      <span className="font-bold text-slate-700 shrink-0">{subCount}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        {/* Full-Width Detail & Submissions Table */}
        <Card>
          {!selected ? (
            <EmptyState icon={ClipboardList} title="Pilih tugas" description="Pilih tugas pada daftar di atas untuk melihat detail pengumpulan." />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <Badge tone="blue">{selected.classNames.join(', ')}</Badge>
                    <Badge tone="amber">Tenggat {formatDateTime(selected.due_at)}</Badge>
                    {Number(selected.allow_late) === 1 ? (
                      <Badge tone="emerald">Izinkan Terlambat</Badge>
                    ) : (
                      <Badge tone="rose">Kunci Saat Tenggat</Badge>
                    )}
                    {(selected.submission_mode || 'both') === 'link' ? (
                      <Badge tone="violet">Via Link Saja</Badge>
                    ) : (selected.submission_mode || 'both') === 'file' ? (
                      <Badge tone="indigo">
                        Via Upload File · Maks {Number(selected.max_file_mb) > 0 ? Number(selected.max_file_mb) : 15} MB
                      </Badge>
                    ) : (
                      <Badge tone="slate">
                        Upload (Maks {Number(selected.max_file_mb) > 0 ? Number(selected.max_file_mb) : 15} MB) / Link
                      </Badge>
                    )}
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-800">{selected.title}</h2>
                  {selected.description && (
                    <p className="text-xs sm:text-sm text-slate-600 mt-1.5 whitespace-pre-line">
                      {selected.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button size="sm" variant="softSuccess" onClick={exportExcel}>
                    <FileSpreadsheet className="w-4 h-4" />
                    Excel
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(selected)}>
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="softDanger"
                    onClick={() =>
                      setConfirmState({
                        action: 'assignment_delete',
                        payload: { id: selected.id },
                        title: 'Hapus Tugas?',
                        message: `Hapus tugas "${selected.title}" beserta seluruh pengumpulan dan nilainya?`,
                        confirmText: 'Hapus Tugas',
                        successMsg: 'Tugas berhasil dihapus.',
                      })
                    }
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              {/* Filter & Bulk Return Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchStudent}
                      onChange={(e) => setSearchStudent(e.target.value)}
                      placeholder="Cari nama / NIM..."
                      className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="all">Semua ({studentRows.length})</option>
                    <option value="submitted">Sudah Mengumpulkan</option>
                    <option value="ungraded">Belum Dinilai</option>
                    <option value="returned">Perlu Revisi</option>
                    <option value="missing">Belum Mengumpulkan</option>
                  </select>
                </div>

                {selectedStudentIds.length > 0 && (
                  <Button
                    size="sm"
                    variant="warning"
                    onClick={() => openReturn(selectedStudentIds, `${selectedStudentIds.length} mahasiswa terpilih`)}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Kembalikan Terpilih ({selectedStudentIds.length})
                  </Button>
                )}
              </div>

              {/* Table with balanced fixed columns so Nilai & Aksi never crowd or stack */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] table-fixed text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400">
                      <th className="py-2.5 pr-2 w-9">
                        <input
                          type="checkbox"
                          checked={filteredRows.length > 0 && selectedStudentIds.length === filteredRows.length}
                          onChange={(e) =>
                            setSelectedStudentIds(e.target.checked ? filteredRows.map((r) => Number(r.id)) : [])
                          }
                        />
                      </th>
                      <th className="py-2.5 pr-3 w-[22%]">Mahasiswa</th>
                      <th className="py-2.5 px-3 w-[30%]">Pengumpulan</th>
                      <th className="py-2.5 px-3 w-[14%]">Nilai</th>
                      <th className="py-2.5 pl-3 w-[30%] text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((row) => {
                      const sub = row.sub;
                      const ret = row.ret;
                      const checked = selectedStudentIds.includes(Number(row.id));
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/70 align-middle">
                          <td className="py-3 pr-2 align-top">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedStudentIds((prev) =>
                                  e.target.checked
                                    ? [...prev, Number(row.id)]
                                    : prev.filter((id) => id !== Number(row.id))
                                )
                              }
                            />
                          </td>
                          <td className="py-3 pr-3 align-top">
                            <div className="font-bold text-slate-800 line-clamp-2 leading-snug">{row.name}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5 truncate">{row.student_no || row.username}</div>
                          </td>
                          <td className="py-3 px-3 align-top">
                            {ret?.status === 'pending' && (
                              <div className="mb-1.5">
                                <Badge tone="amber" className="whitespace-nowrap">
                                  Revisi s/d {formatDateTime(ret.special_due_at)}
                                </Badge>
                              </div>
                            )}
                            {ret?.status === 'resubmitted' && (
                              <div className="mb-1.5">
                                <Badge tone="emerald" className="whitespace-nowrap">Sudah Dikumpulkan Ulang</Badge>
                              </div>
                            )}
                            {sub ? (
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <ProviderBadge
                                    url={sub.submission_url}
                                    type={sub.submission_type}
                                    fileName={sub.file_name}
                                  />
                                  {sub.file_size > 0 && (
                                    <span className="text-[11px] text-slate-400 whitespace-nowrap">
                                      {formatBytes(sub.file_size)}
                                    </span>
                                  )}
                                </div>
                                {sub.file_name && (
                                  <div className="text-xs font-semibold text-slate-700 truncate max-w-[220px]" title={sub.file_name}>
                                    {sub.file_name}
                                  </div>
                                )}
                                <div className="text-[11px] text-slate-400 whitespace-nowrap">
                                  {formatDateTime(sub.submitted_at)}
                                </div>
                                {sub.student_note && (
                                  <div
                                    title={sub.student_note}
                                    className="w-full max-w-[230px] text-[11px] text-slate-600 italic bg-slate-50 border border-slate-100 px-2.5 py-1.5 rounded-lg line-clamp-2"
                                  >
                                    "{sub.student_note}"
                                  </div>
                                )}
                              </div>
                            ) : (
                              <Badge tone="slate" className="whitespace-nowrap">Belum Mengumpulkan</Badge>
                            )}
                          </td>
                          <td className="py-3 px-3 align-top">
                            {sub?.grade !== null && sub?.grade !== undefined && sub?.grade !== '' ? (
                              <div className="space-y-1">
                                <Badge tone="emerald" className="whitespace-nowrap">{sub.grade} / 100</Badge>
                                {sub.teacher_comment && (
                                  <div
                                    title={sub.teacher_comment}
                                    className="text-[11px] text-slate-500 max-w-[135px] line-clamp-2"
                                  >
                                    {sub.teacher_comment}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3 pl-3 align-top">
                            <div className="flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap">
                              {sub && (
                                <>
                                  <Button
                                    size="xs"
                                    variant="softPrimary"
                                    onClick={() =>
                                      setPreviewData({
                                        title: `${row.name} — ${selected.title}`,
                                        url: sub.submission_url,
                                        type: sub.submission_type,
                                        fileName: sub.file_name,
                                        mimeType: sub.file_mime,
                                      })
                                    }
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    Preview
                                  </Button>
                                  {ret?.status !== 'pending' && (
                                    <Button size="xs" variant="primary" onClick={() => openGrade(row)}>
                                      <Save className="w-3.5 h-3.5" />
                                      Nilai
                                    </Button>
                                  )}
                                </>
                              )}
                              <Button
                                size="xs"
                                variant="softWarning"
                                onClick={() => openReturn([Number(row.id)], row.name)}
                                title="Kembalikan / Beri Deadline Khusus"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </Button>
                              {(sub || ret) && (
                                <Button
                                  size="xs"
                                  variant="softDanger"
                                  title="Reset pengumpulan"
                                  onClick={() =>
                                    setConfirmState({
                                      action: 'submission_reset',
                                      payload: { assignment_id: selected.id, student_id: row.id },
                                      title: 'Reset Pengumpulan?',
                                      message: `Hapus pengumpulan dan tenggat khusus milik ${row.name}?`,
                                      confirmText: 'Reset Permanen',
                                      successMsg: 'Pengumpulan mahasiswa direset.',
                                    })
                                  }
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </Button>
                              )}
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

      {/* Create / Edit Assignment Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Tugas' : 'Buat Tugas Baru'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="assignForm" loading={busy}>
              Simpan Tugas
            </Button>
          </>
        }
      >
        <form id="assignForm" onSubmit={saveAssignment} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Judul Tugas</label>
            <input
              required
              value={assignForm.title}
              onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Instruksi / Deskripsi</label>
            <textarea
              rows={4}
              value={assignForm.description}
              onChange={(e) => setAssignForm({ ...assignForm, description: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Tenggat Pengumpulan</label>
              <input
                type="datetime-local"
                required
                value={assignForm.due_at}
                onChange={(e) => setAssignForm({ ...assignForm, due_at: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={assignForm.allow_late}
                onChange={(e) => setAssignForm({ ...assignForm, allow_late: e.target.checked })}
                className="rounded text-blue-600"
              />
              Tetap terima pengumpulan setelah tenggat
            </label>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">Metode Pengumpulan Tugas</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'both', label: 'Keduanya', sub: 'Upload File & Link' },
                  { id: 'file', label: 'Via Upload File', sub: 'Hanya unggah ke Drive' },
                  { id: 'link', label: 'Via Link / URL', sub: 'Hanya kirim tautan' },
                ].map((opt) => {
                  const active = assignForm.submission_mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAssignForm({ ...assignForm, submission_mode: opt.id })}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-[11px] opacity-75">{opt.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {assignForm.submission_mode !== 'link' && (
              <div className="pt-2 border-t border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700">
                    Pengaturan Ukuran Maksimal Upload File
                  </label>
                  <Badge tone="emerald">Maks: {assignForm.max_file_mb || 15} MB</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[2, 5, 10, 15, 20, 25].map((mb) => {
                    const selectedSize = Number(assignForm.max_file_mb) === mb;
                    return (
                      <button
                        key={mb}
                        type="button"
                        onClick={() => setAssignForm({ ...assignForm, max_file_mb: mb })}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                          selectedSize
                            ? 'bg-[#2EC985] border-[#2EC985] text-white shadow-sm'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                        }`}
                      >
                        {mb} MB
                      </button>
                    );
                  })}
                  <div className="inline-flex items-center gap-1.5 ml-auto">
                    <span className="text-[11px] font-semibold text-slate-500">Custom:</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={assignForm.max_file_mb}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setAssignForm({
                          ...assignForm,
                          max_file_mb: Number.isNaN(val) ? 15 : Math.max(1, Math.min(50, val)),
                        });
                      }}
                      className="w-16 px-2.5 py-1 text-xs font-bold text-center border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-500"
                    />
                    <span className="text-xs font-bold text-slate-500">MB</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Mahasiswa tidak dapat mengunggah file melebihi {assignForm.max_file_mb || 15} MB (rekomendasi maks 25 MB untuk kestabilan Drive/GAS).
                </p>
              </div>
            )}
          </div>

          <ClassMultiSelect
            classes={classes}
            selectedIds={assignForm.class_ids}
            onChange={(ids) => setAssignForm({ ...assignForm, class_ids: ids })}
          />
        </form>
      </Modal>

      {/* Return / Special Deadline Modal */}
      <Modal
        open={returnModal.open}
        onClose={() => setReturnModal({ open: false, studentIds: [], studentName: '' })}
        title="Kembalikan / Tenggat Khusus"
        subtitle={`Berlaku khusus untuk: ${returnModal.studentName}`}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReturnModal({ open: false, studentIds: [], studentName: '' })}>
              Batal
            </Button>
            <Button type="submit" form="returnForm" variant="warning" loading={busy}>
              Kembalikan &amp; Kirim Notifikasi
            </Button>
          </>
        }
      >
        <form id="returnForm" onSubmit={submitReturn} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Deadline Khusus</label>
            <input
              type="datetime-local"
              required
              value={returnForm.special_due_at}
              onChange={(e) => setReturnForm({ ...returnForm, special_due_at: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Alasan / Instruksi Perbaikan</label>
            <textarea
              rows={3}
              required
              value={returnForm.reason}
              onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
        </form>
      </Modal>

      {/* Grade Modal */}
      <Modal
        open={Boolean(gradeModal)}
        onClose={() => setGradeModal(null)}
        title={`Nilai Tugas: ${gradeModal?.name}`}
        subtitle={selected?.title}
        size="sm"
        footer={
          <>
            {gradeModal?.sub?.grade !== null && gradeModal?.sub?.grade !== undefined && (
              <Button
                variant="softDanger"
                className="mr-auto"
                onClick={async () => {
                  setBusy(true);
                  try {
                    await mutate('submission_clear_grade', { assignment_id: selected.id, student_id: gradeModal.id });
                    toast.success('Penilaian dihapus.');
                    setGradeModal(null);
                  } catch (err) {
                    toast.error(err.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Hapus Nilai
              </Button>
            )}
            <Button variant="secondary" onClick={() => setGradeModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="gradeForm" loading={busy}>
              Simpan Nilai
            </Button>
          </>
        }
      >
        <form id="gradeForm" onSubmit={submitGrade} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Skor Nilai (0 - 100)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              required
              value={gradeForm.grade}
              onChange={(e) => setGradeForm({ ...gradeForm, grade: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Komentar / Masukan</label>
            <textarea
              rows={3}
              value={gradeForm.teacher_comment}
              onChange={(e) => setGradeForm({ ...gradeForm, teacher_comment: e.target.value })}
              placeholder="Bagus, pertahankan..."
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
        </form>
      </Modal>

      <PreviewModal
        open={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={previewData?.title}
        url={previewData?.url}
        type={previewData?.type}
        fileName={previewData?.fileName}
        mimeType={previewData?.mimeType}
      />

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

/* ========================= STUDENT VIEW ========================= */
function StudentAssignmentsView({ visibleAssignments, submissions, returns, mutate, toast }) {
  const [filter, setFilter] = useState('all');
  const [cols, setCols] = useLayoutCols('student_assignments', 3);
  const [submitModal, setSubmitModal] = useState(null);
  const [submitMode, setSubmitMode] = useState('file'); // 'file' | 'link'
  const [filePayload, setFilePayload] = useState(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [studentNote, setStudentNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewData, setPreviewData] = useState(null);

  const subMap = useMemo(
    () => new Map(submissions.map((s) => [Number(s.assignment_id), s])),
    [submissions]
  );
  const retMap = useMemo(
    () => new Map(returns.map((r) => [Number(r.assignment_id), r])),
    [returns]
  );

  const enriched = useMemo(() => {
    return visibleAssignments.map((a) => {
      const sub = subMap.get(Number(a.id)) || null;
      const ret = retMap.get(Number(a.id)) || null;
      const hasSpecialDue = Boolean(ret);
      const effectiveDue = hasSpecialDue ? ret.special_due_at : a.due_at;
      const expired = (parseDate(effectiveDue)?.getTime() || 0) < Date.now();
      const graded = sub && sub.grade !== null && sub.grade !== undefined && sub.grade !== '';
      const locked = graded || (expired && (hasSpecialDue || Number(a.allow_late) !== 1));
      return { ...a, sub, ret, hasSpecialDue, effectiveDue, expired, graded, locked };
    });
  }, [visibleAssignments, subMap, retMap]);

  const filtered = useMemo(() => {
    return enriched.filter((item) => {
      if (filter === 'pending') return !item.sub || item.ret?.status === 'pending';
      if (filter === 'returned') return item.ret?.status === 'pending';
      if (filter === 'graded') return item.graded;
      return true;
    });
  }, [enriched, filter]);

  const openSubmitModal = (item) => {
    const allowedMode = item.submission_mode || 'both';
    setSubmitModal(item);
    if (allowedMode === 'link') setSubmitMode('link');
    else if (allowedMode === 'file') setSubmitMode('file');
    else setSubmitMode(item.sub?.submission_type === 'link' ? 'link' : 'file');
    setFilePayload(null);
    setLinkUrl(item.sub?.submission_type === 'link' ? item.sub.submission_url : '');
    setStudentNote(item.sub?.student_note || '');
  };

  const modalAllowedMode = submitModal?.submission_mode || 'both';
  const modalMaxMb = Number(submitModal?.max_file_mb) > 0 ? Number(submitModal.max_file_mb) : 15;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const effectiveMode =
      modalAllowedMode === 'link' ? 'link' : modalAllowedMode === 'file' ? 'file' : submitMode;
    if (effectiveMode === 'file' && !filePayload) {
      toast.error('Pilih file untuk diunggah ke Google Drive terlebih dahulu.');
      return;
    }
    if (effectiveMode === 'file' && filePayload && filePayload.size > modalMaxMb * 1024 * 1024) {
      toast.error(`Ukuran file melebihi batas maksimal (${modalMaxMb} MB).`);
      return;
    }
    if (effectiveMode === 'link') {
      try {
        new URL(linkUrl.trim());
      } catch {
        toast.error('Masukkan tautan URL yang valid (diawali https:// atau http://).');
        return;
      }
    }

    setSaving(true);
    try {
      await mutate('submission_submit', {
        assignment_id: submitModal.id,
        submission_type: effectiveMode,
        submission_url: effectiveMode === 'link' ? linkUrl.trim() : '',
        file: effectiveMode === 'file' ? filePayload : null,
        student_note: studentNote,
      });
      toast.success(
        effectiveMode === 'file'
          ? 'File berhasil diunggah ke Google Drive & dikumpulkan!'
          : 'Link tugas berhasil dikumpulkan!'
      );
      setSubmitModal(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">Tugas &amp; Pengumpulan</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Sekarang Anda dapat langsung upload file (PDF, Word, PPT, Gambar, ZIP) ke Google Drive atau kirim link!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `Semua (${enriched.length})` },
              { id: 'pending', label: 'Belum / Revisi' },
              { id: 'graded', label: 'Sudah Dinilai' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  filter === t.id
                    ? 'bg-[#2EC985] text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <LayoutSwitcher value={cols} onChange={setCols} />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Tidak ada tugas"
          description="Belum ada tugas pada filter atau kelas yang dipilih."
        />
      ) : (
        <div className={getGridColsClass(cols, { gap: 'gap-5' })}>
          {filtered.map((item) => (
            <Card
              key={item.id}
              className={`flex flex-col justify-between ${
                item.ret?.status === 'pending' ? 'border-amber-300 ring-1 ring-amber-200' : ''
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-bold text-emerald-600 truncate max-w-[52%]">
                    {item.classNames.join(', ')}
                  </span>
                  <Badge tone={item.expired ? 'rose' : 'amber'} className="whitespace-nowrap shrink-0">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>
                      {item.hasSpecialDue ? 'Khusus: ' : ''}
                      {formatDateTime(item.effectiveDue)}
                    </span>
                  </Badge>
                </div>

                <h3 className="text-base font-extrabold text-slate-800 leading-snug line-clamp-2 min-h-[2.75rem]">
                  {item.title}
                </h3>

                <p className="text-xs sm:text-sm text-slate-600 mt-2 whitespace-pre-line line-clamp-2 min-h-[2.5rem]">
                  {item.description || 'Tidak ada catatan tambahan untuk tugas ini.'}
                </p>

                <div className="mt-2.5">
                  {(item.submission_mode || 'both') === 'link' ? (
                    <Badge tone="violet">Pengumpulan: Hanya Link</Badge>
                  ) : (item.submission_mode || 'both') === 'file' ? (
                    <Badge tone="indigo">
                      Pengumpulan: Upload File · Maks {Number(item.max_file_mb) > 0 ? Number(item.max_file_mb) : 15} MB
                    </Badge>
                  ) : (
                    <Badge tone="slate">
                      Upload (Maks {Number(item.max_file_mb) > 0 ? Number(item.max_file_mb) : 15} MB) / Link
                    </Badge>
                  )}
                </div>

                {item.ret?.status === 'pending' && (
                  <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      {item.sub ? 'Tugas dikembalikan untuk diperbaiki' : 'Kesempatan Pengumpulan Khusus'}
                    </div>
                    <p className="mt-1 line-clamp-2">{item.ret.reason}</p>
                  </div>
                )}
              </div>

              <div className="mt-auto pt-3 space-y-3">
                {item.sub && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <ProviderBadge
                        url={item.sub.submission_url}
                        type={item.sub.submission_type}
                        fileName={item.sub.file_name}
                      />
                      <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                        {formatDateTime(item.sub.submitted_at)}
                      </span>
                    </div>
                    {item.sub.file_name && (
                      <div className="text-xs font-semibold text-slate-700 truncate">
                        {item.sub.file_name}{' '}
                        {item.sub.file_size > 0 && (
                          <span className="text-slate-400">({formatBytes(item.sub.file_size)})</span>
                        )}
                      </div>
                    )}
                    {item.sub.student_note && (
                      <div
                        title={item.sub.student_note}
                        className="text-xs text-slate-500 line-clamp-2 bg-white border border-slate-100 px-2.5 py-1.5 rounded-lg"
                      >
                        Catatan: {item.sub.student_note}
                      </div>
                    )}
                  </div>
                )}

                {item.graded && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
                    <div className="font-extrabold text-sm flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Nilai: {item.sub.grade} / 100
                    </div>
                    {item.sub.teacher_comment && (
                      <div className="mt-1 line-clamp-2">Komentar Dosen: {item.sub.teacher_comment}</div>
                    )}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                {item.sub && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="softPrimary"
                      onClick={() =>
                        setPreviewData({
                          title: item.title,
                          url: item.sub.submission_url,
                          type: item.sub.submission_type,
                          fileName: item.sub.file_name,
                          mimeType: item.sub.file_mime,
                        })
                      }
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </Button>
                    <a
                      href={item.sub.submission_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-blue-600"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                )}

                {!item.locked ? (
                  <Button size="sm" className="ml-auto" onClick={() => openSubmitModal(item)}>
                    <UploadCloud className="w-4 h-4" />
                    {item.ret?.status === 'pending'
                      ? 'Kumpulkan Ulang'
                      : item.sub
                        ? 'Perbarui Pengumpulan'
                        : 'Kumpulkan Tugas'}
                  </Button>
                ) : (
                  <span className="text-xs font-semibold text-slate-400 ml-auto">
                    {item.graded ? 'Sudah dinilai · Terkunci' : 'Deadline telah berakhir'}
                  </span>
                )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Submit Assignment Modal: Upload File OR Link */}
      <Modal
        open={Boolean(submitModal)}
        onClose={() => setSubmitModal(null)}
        title={`Kumpulkan: ${submitModal?.title || ''}`}
        subtitle={
          modalAllowedMode === 'link'
            ? 'Pengumpulan khusus melalui tautan (URL) eksternal'
            : modalAllowedMode === 'file'
              ? `Pengumpulan khusus melalui Upload File ke Google Drive (maks ${modalMaxMb} MB)`
              : `Pilih upload file langsung ke Google Drive (maks ${modalMaxMb} MB) atau tempel link tugas Anda`
        }
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSubmitModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="studentSubmitForm" loading={saving}>
              Kirim Pengumpulan
            </Button>
          </>
        }
      >
        <form id="studentSubmitForm" onSubmit={handleSubmit} className="space-y-4">
          {modalAllowedMode === 'both' ? (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => setSubmitMode('file')}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${
                  submitMode === 'file' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
                }`}
              >
                <UploadCloud className="w-4 h-4" />
                Upload File (Drive)
              </button>
              <button
                type="button"
                onClick={() => setSubmitMode('link')}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${
                  submitMode === 'link' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
                }`}
              >
                <LinkIcon className="w-4 h-4" />
                Kirim Link Eksternal
              </button>
            </div>
          ) : (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              {modalAllowedMode === 'file' ? <UploadCloud className="w-4 h-4" /> : <LinkIcon className="w-4 h-4" />}
              <span>
                {modalAllowedMode === 'file'
                  ? `Dosen menetapkan pengumpulan khusus via Upload File (maks ${modalMaxMb} MB).`
                  : 'Dosen menetapkan pengumpulan khusus via Link Eksternal (URL).'}
              </span>
            </div>
          )}

          {(modalAllowedMode === 'file' || (modalAllowedMode === 'both' && submitMode === 'file')) ? (
            <FileDropzone
              file={filePayload}
              maxMb={modalMaxMb}
              onSelect={setFilePayload}
              onClear={() => setFilePayload(null)}
              label="Seret file ke sini atau klik untuk memilih"
              helper={`PDF, DOCX, PPTX, Gambar, ZIP — maks ${modalMaxMb} MB, tersimpan otomatis di folder Google Drive kelas`}
            />
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">URL / Link Tugas</label>
              <input
                type="url"
                required
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://drive.google.com/... atau https://canva.com/..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
              />
              {linkUrl && <ProviderBadge url={linkUrl} type="link" />}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Catatan untuk Dosen (opsional)</label>
            <textarea
              rows={2}
              value={studentNote}
              onChange={(e) => setStudentNote(e.target.value)}
              placeholder="Tambahkan keterangan jika diperlukan..."
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
        </form>
      </Modal>

      <PreviewModal
        open={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={previewData?.title}
        url={previewData?.url}
        type={previewData?.type}
        fileName={previewData?.fileName}
        mimeType={previewData?.mimeType}
      />
    </div>
  );
}
