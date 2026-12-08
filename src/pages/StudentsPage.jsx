import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Download,
  Upload,
  KeyRound,
  Pencil,
  Trash2,
  Search,
  Power,
  UserCheck,
  Link2,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/ToastProvider';
import { formatDateTime } from '../utils/format';
import { downloadStudentTemplateXlsx, downloadWorkbook, parseXlsxFile } from '../utils/exportXlsx';

export function StudentsPage() {
  const { data, activeClassId, setActiveClassId, mutate } = useLms();
  const toast = useToast();

  const classes = data?.classes || [];
  const students = data?.students || [];
  const pendingStudents = data?.pending_students || [];
  const classMembers = data?.class_members || [];

  const [tab, setTab] = useState('students'); // 'students' | 'verification'
  const [search, setSearch] = useState('');
  const [showAllRows, setShowAllRows] = useState(false);
  const [verSearch, setVerSearch] = useState('');
  const [verFilter, setVerFilter] = useState('all'); // 'all' | 'no_class' | 'has_class' | class:<id>
  const [selectedPendingIds, setSelectedPendingIds] = useState([]);
  const [bulkClassId, setBulkClassId] = useState('');
  const [rowTargetClass, setRowTargetClass] = useState({});
  const [rejectIdsTarget, setRejectIdsTarget] = useState(null);
  const [addModal, setAddModal] = useState(false);
  const [editModal, setEditModal] = useState(null);
  const [resetModal, setResetModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const [addForm, setAddForm] = useState({
    name: '',
    username: '',
    email: '',
    student_no: '',
    class_id: '',
    password: '',
  });
  const [editForm, setEditForm] = useState({ name: '', email: '', student_no: '' });
  const [newPassword, setNewPassword] = useState('');

  const classMap = useMemo(() => new Map(classes.map((c) => [Number(c.id), c])), [classes]);

  const studentClassMap = useMemo(() => {
    const map = new Map();
    for (const cm of classMembers) {
      const sid = Number(cm.student_id);
      const cls = classMap.get(Number(cm.class_id));
      if (!cls) continue;
      if (!map.has(sid)) map.set(sid, []);
      map.get(sid).push(cls);
    }
    return map;
  }, [classMembers, classMap]);

  const classStudentCounts = useMemo(() => {
    const activeIds = new Set(students.map((s) => Number(s.id)));
    const counts = new Map();
    for (const cm of classMembers) {
      const cid = Number(cm.class_id);
      const sid = Number(cm.student_id);
      if (!activeIds.has(sid)) continue;
      if (!counts.has(cid)) counts.set(cid, new Set());
      counts.get(cid).add(sid);
    }
    const res = new Map();
    for (const [cid, idSet] of counts.entries()) {
      res.set(cid, idSet.size);
    }
    return res;
  }, [students, classMembers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        const clsList = studentClassMap.get(Number(s.id)) || [];
        if (activeClassId && !clsList.some((c) => Number(c.id) === Number(activeClassId))) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.username.toLowerCase().includes(q) ||
          (s.student_no || '').toLowerCase().includes(q) ||
          (s.email || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students, studentClassMap, activeClassId, search]);

  const enrichedPending = useMemo(() => {
    return pendingStudents
      .map((p) => {
        const reqClasses = (p.requested_class_ids || []).map((cid) => classMap.get(Number(cid))).filter(Boolean);
        return { ...p, reqClasses };
      })
      .sort((a, b) => Number(b.id) - Number(a.id));
  }, [pendingStudents, classMap]);

  const filteredPending = useMemo(() => {
    const q = verSearch.trim().toLowerCase();
    return enrichedPending.filter((p) => {
      if (verFilter === 'no_class' && p.reqClasses.length > 0) return false;
      if (verFilter === 'has_class' && p.reqClasses.length === 0) return false;
      if (verFilter.startsWith('class:')) {
        const cidTarget = Number(verFilter.slice(6));
        if (!p.reqClasses.some((c) => Number(c.id) === cidTarget)) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        (p.student_no || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedPending, verFilter, verSearch]);

  const pendingClassCounts = useMemo(() => {
    const counts = new Map();
    for (const p of enrichedPending) {
      for (const c of p.reqClasses) {
        counts.set(Number(c.id), (counts.get(Number(c.id)) || 0) + 1);
      }
    }
    return counts;
  }, [enrichedPending]);

  const noClassCount = enrichedPending.filter((p) => p.reqClasses.length === 0).length;
  const hasClassCount = enrichedPending.filter((p) => p.reqClasses.length > 0).length;

  const verifyStudents = async (ids, targetClassId = 0) => {
    const cleanIds = ids.map(Number).filter(Boolean);
    if (!cleanIds.length) return;
    const chosenCls = Number(targetClassId || 0);
    if (chosenCls === 0) {
      const missing = cleanIds
        .map((id) => enrichedPending.find((p) => Number(p.id) === id))
        .filter((p) => p && p.reqClasses.length === 0);
      if (missing.length > 0) {
        toast.error(
          `${missing.map((m) => m.name).slice(0, 2).join(', ')} belum memilih kelas. Pilih kelas tujuan terlebih dahulu.`
        );
        return;
      }
    }
    setBusy(true);
    try {
      const res = await mutate('student_verify', { student_ids: cleanIds, target_class_id: chosenCls });
      setSelectedPendingIds((prev) => prev.filter((id) => !cleanIds.includes(Number(id))));
      toast.success(`${res.verifiedCount || cleanIds.length} akun mahasiswa berhasil diverifikasi!`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await mutate('student_create', addForm);
      toast.success(`Akun ${addForm.name} dibuat! Password awal: ${res.createdPassword}`);
      setAddModal(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const aoa = await parseXlsxFile(file);
      if (aoa.length < 2) throw new Error('File Excel kosong.');
      const headers = aoa[0].map((h) => String(h || '').trim().toLowerCase());
      const idx = (k) => headers.indexOf(k);
      if (idx('name') < 0 || idx('username') < 0 || idx('email') < 0 || idx('class_code') < 0) {
        throw new Error('Kolom wajib: name, username, email, class_code.');
      }
      const rows = aoa.slice(1).map((r) => ({
        name: r[idx('name')] || '',
        username: r[idx('username')] || '',
        email: r[idx('email')] || '',
        class_code: r[idx('class_code')] || '',
        student_no: idx('student_no') >= 0 ? r[idx('student_no')] || '' : '',
        password: idx('password') >= 0 ? r[idx('password')] || '' : '',
      }));
      const res = await mutate('student_import', { rows });
      toast.success(`Import selesai: ${res.okCount} berhasil, ${res.skipCount} dilewati.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExportPasswords = async () => {
    setBusy(true);
    try {
      const res = await mutate('student_export_passwords', {});
      downloadWorkbook(`Akun_Mahasiswa_LMS_${new Date().toISOString().slice(0, 10)}.xlsx`, [
        {
          name: 'Akun_Peserta',
          headers: ['Nama', 'Username', 'Email', 'NIM/NIS', 'Password Awal', 'Status'],
          rows: (res.rows || []).map((r) => [r.name, r.username, r.email, r.student_no, r.initial_password, r.status]),
        },
      ]);
      toast.success('Data akun peserta berhasil diunduh (.xlsx).');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">Data Mahasiswa / Peserta</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {students.length} akun peserta tersimpan dari database LMS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const link = `${window.location.origin}/registration`;
              navigator.clipboard?.writeText(link);
              toast.success(`Link pendaftaran disalin: ${link}`);
            }}
          >
            <Link2 className="w-4 h-4" />
            Salin Link /registration
          </Button>
          <Button variant="outline" size="sm" onClick={() => downloadStudentTemplateXlsx(classes)}>
            <Download className="w-4 h-4" />
            Template XLSX
          </Button>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs sm:text-sm font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Import XLSX</span>
            <input type="file" accept=".xlsx" className="hidden" onChange={handleImport} />
          </label>
          <Button variant="softPrimary" size="sm" onClick={handleExportPasswords} loading={busy}>
            <Download className="w-4 h-4" />
            Unduh Password
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setAddForm({
                name: '',
                username: '',
                email: '',
                student_no: '',
                class_id: activeClassId ? String(activeClassId) : String(classes[0]?.id || ''),
                password: '',
              });
              setAddModal(true);
            }}
          >
            <Plus className="w-4 h-4" />
            Tambah Mahasiswa
          </Button>
        </div>
      </div>

      {/* Tabs Daftar vs Verification */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('students')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              tab === 'students'
                ? 'bg-[#2EC985] text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Daftar Mahasiswa ({students.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('verification')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              tab === 'verification'
                ? 'bg-[#2EC985] text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Verification</span>
            {pendingStudents.length > 0 && (
              <span
                className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold ${
                  tab === 'verification' ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingStudents.length}
              </span>
            )}
          </button>
        </div>

        {tab === 'students' && pendingStudents.length > 0 && (
          <button
            type="button"
            onClick={() => setTab('verification')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold transition-colors"
          >
            <Clock className="w-4 h-4 text-amber-600" />
            <span>{pendingStudents.length} pendaftar baru menunggu verifikasi</span>
          </button>
        )}
      </div>

      {tab === 'verification' ? (
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={verSearch}
                  onChange={(e) => setVerSearch(e.target.value)}
                  placeholder="Cari pendaftar (nama, NIM, email)..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: `Semua (${enrichedPending.length})` },
                  { id: 'no_class', label: `Belum Ada Kelas (${noClassCount})` },
                  { id: 'has_class', label: `Sudah Pilih Kelas (${hasClassCount})` },
                  ...classes
                    .filter((c) => (pendingClassCounts.get(Number(c.id)) || 0) > 0)
                    .map((c) => ({
                      id: `class:${c.id}`,
                      label: `${c.code} (${pendingClassCounts.get(Number(c.id))})`,
                    })),
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setVerFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      verFilter === f.id
                        ? 'bg-[#2EC985] text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-600 hover:border-emerald-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bulk Action Bar: verifikasi massal & pemetaan / pindah kelas */}
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="text-xs text-emerald-900">
                <div className="font-bold">
                  Verifikasi Massal ({selectedPendingIds.length} dipilih)
                </div>
                <div className="text-[11px] text-emerald-800/80 mt-0.5">
                  Pilih kelas tujuan untuk memasukkan pendaftar tanpa kelas atau memindahkan pendaftar yang sudah memilih kelas ke kelas baru.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkClassId}
                  onChange={(e) => setBulkClassId(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold bg-white border border-emerald-200 rounded-xl text-slate-700 max-w-xs"
                >
                  <option value="">Sesuai pilihan pendaftar (yang sudah ada kelas)</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Petakan / Pindah ke: {c.code} · {c.name}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  disabled={selectedPendingIds.length === 0}
                  loading={busy}
                  onClick={() => verifyStudents(selectedPendingIds, bulkClassId || 0)}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Setujui &amp; Verifikasi ({selectedPendingIds.length})
                </Button>
                <Button
                  size="sm"
                  variant="softDanger"
                  disabled={selectedPendingIds.length === 0}
                  loading={busy}
                  onClick={() => setRejectIdsTarget(selectedPendingIds)}
                >
                  <Trash2 className="w-4 h-4" />
                  Tolak
                </Button>
              </div>
            </div>

            {filteredPending.length === 0 ? (
              <EmptyState
                icon={UserCheck}
                title="Tidak ada pendaftar menunggu verifikasi"
                description="Bagikan link /registration kepada mahasiswa baru untuk mendaftar."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[820px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400">
                      <th className="py-2.5 pr-2 w-8">
                        <input
                          type="checkbox"
                          checked={
                            filteredPending.length > 0 &&
                            filteredPending.every((p) => selectedPendingIds.includes(Number(p.id)))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedPendingIds(filteredPending.map((p) => Number(p.id)));
                            } else {
                              setSelectedPendingIds([]);
                            }
                          }}
                          className="rounded border-slate-300 text-emerald-600"
                        />
                      </th>
                      <th className="py-2.5 pr-3">Pendaftar</th>
                      <th className="py-2.5 px-3">Email &amp; Daftar</th>
                      <th className="py-2.5 px-3">Kelas Pilihan</th>
                      <th className="py-2.5 pl-3 text-right">Pemetaan &amp; Aksi Individu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPending.map((p) => {
                      const sid = Number(p.id);
                      const checked = selectedPendingIds.includes(sid);
                      const rowChoice = rowTargetClass[sid] ?? '';
                      return (
                        <tr key={sid} className={checked ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'}>
                          <td className="py-3 pr-2 align-top">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedPendingIds((prev) => [...new Set([...prev, sid])]);
                                } else {
                                  setSelectedPendingIds((prev) => prev.filter((id) => id !== sid));
                                }
                              }}
                              className="mt-1 rounded border-slate-300 text-emerald-600"
                            />
                          </td>
                          <td className="py-3 pr-3 align-top">
                            <div className="font-bold text-slate-800">{p.name}</div>
                            <div className="text-[11px] text-slate-500">
                              @{p.username} {p.student_no ? `· ${p.student_no}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top">
                            <div className="text-xs text-slate-700">{p.email || '-'}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">{formatDateTime(p.created_at)}</div>
                          </td>
                          <td className="py-3 px-3 align-top">
                            {p.reqClasses.length === 0 ? (
                              <Badge tone="amber" className="whitespace-nowrap">
                                Belum ada kelas
                              </Badge>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {p.reqClasses.map((c) => (
                                  <Badge key={c.id} tone="emerald" className="whitespace-nowrap">
                                    {c.code} · {c.name}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pl-3 align-top">
                            <div className="flex items-center justify-end gap-1.5 flex-nowrap whitespace-nowrap">
                              <select
                                value={rowChoice}
                                onChange={(e) =>
                                  setRowTargetClass((prev) => ({ ...prev, [sid]: e.target.value }))
                                }
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 max-w-[190px]"
                              >
                                <option value="">
                                  {p.reqClasses.length > 0
                                    ? `Setujui (${p.reqClasses[0].code})`
                                    : '-- Pilih kelas --'}
                                </option>
                                {classes.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {p.reqClasses.length > 0 ? `Pindah ke ${c.code}` : `${c.code} · ${c.name}`}
                                  </option>
                                ))}
                              </select>
                              <Button
                                size="xs"
                                variant="success"
                                loading={busy}
                                onClick={() => verifyStudents([sid], rowChoice || 0)}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Setujui
                              </Button>
                              <Button
                                size="xs"
                                variant="softDanger"
                                title="Tolak & hapus pendaftar"
                                onClick={() => setRejectIdsTarget([sid])}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <Card>
          {classes.length > 0 && (
            <div className="mb-4 pb-3.5 border-b border-slate-100">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Filter Berdasarkan Kelas
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveClassId(0)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    !activeClassId
                      ? 'bg-[#2EC985] text-white shadow-sm'
                      : 'bg-slate-50 border border-slate-200 text-slate-600 hover:border-emerald-300'
                  }`}
                >
                  <span>Semua Kelas</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      !activeClassId ? 'bg-white/25 text-white' : 'bg-slate-200/70 text-slate-700'
                    }`}
                  >
                    {students.length}
                  </span>
                </button>
                {classes.map((c) => {
                  const selected = Number(activeClassId) === Number(c.id);
                  const count = classStudentCounts.get(Number(c.id)) || 0;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setActiveClassId(selected ? 0 : Number(c.id))}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        selected
                          ? 'bg-[#2EC985] text-white shadow-sm'
                          : 'bg-slate-50 border border-slate-200 text-slate-600 hover:border-emerald-300'
                      }`}
                    >
                      <span>
                        {c.code} · {c.name}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-lg text-[10px] font-extrabold ${
                          selected ? 'bg-white/25 text-white' : 'bg-emerald-100/80 text-emerald-700'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, NIM, username, atau email..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500"
              />
            </div>
            <div className="text-xs font-semibold text-slate-500">
              Menampilkan {filtered.length} dari {students.length} peserta
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-2.5 pr-3">Peserta</th>
                  <th className="py-2.5 px-3">Kelas</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(showAllRows ? filtered : filtered.slice(0, 120)).map((s) => {
                  const clsList = studentClassMap.get(Number(s.id)) || [];
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <div className="font-bold text-slate-800">{s.name}</div>
                        <div className="text-[11px] text-slate-500">
                          @{s.username} {s.student_no ? `· ${s.student_no}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {clsList.length === 0 ? (
                            <span className="text-xs text-slate-400">-</span>
                          ) : (
                            clsList.map((c) => (
                              <Badge key={c.id} tone="emerald">
                                {c.code}
                              </Badge>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">{s.email || '-'}</td>
                      <td className="py-3 px-3">
                        <Badge tone={Number(s.is_active) === 1 ? 'emerald' : 'slate'}>
                          {Number(s.is_active) === 1 ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                      <td className="py-3 pl-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="xs"
                            variant="outline"
                            title="Edit data"
                            onClick={() => {
                              setEditModal(s);
                              setEditForm({ name: s.name, email: s.email || '', student_no: s.student_no || '' });
                            }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="xs"
                            variant="softWarning"
                            title="Reset password"
                            onClick={() => {
                              setResetModal(s);
                              setNewPassword('');
                            }}
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="xs"
                            variant="secondary"
                            title="Aktif / Nonaktifkan"
                            onClick={() =>
                              mutate('student_toggle_active', { student_id: s.id }).then(() =>
                                toast.success('Status akun diperbarui.')
                              )
                            }
                          >
                            <Power className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="xs"
                            variant="softDanger"
                            title="Hapus akun"
                            onClick={() => setDeleteTarget(s)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filtered.length > 120 && (
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs text-slate-500 py-3">
                <span>
                  {showAllRows
                    ? `Menampilkan seluruh ${filtered.length} peserta.`
                    : `Menampilkan 120 dari ${filtered.length} peserta.`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllRows((v) => !v)}
                  className="font-bold text-emerald-600 hover:underline"
                >
                  {showAllRows ? 'Ringkas ke 120 baris' : `Tampilkan semua (${filtered.length})`}
                </button>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Add Student */}
      <Modal
        open={addModal}
        onClose={() => setAddModal(false)}
        title="Tambah Mahasiswa Baru"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddModal(false)}>
              Batal
            </Button>
            <Button type="submit" form="addStuForm" loading={busy}>
              Buat Akun
            </Button>
          </>
        }
      >
        <form id="addStuForm" onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label>
            <input
              required
              value={addForm.name}
              onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Username</label>
              <input
                required
                value={addForm.username}
                onChange={(e) => setAddForm({ ...addForm, username: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">NIM / NIS</label>
              <input
                value={addForm.student_no}
                onChange={(e) => setAddForm({ ...addForm, student_no: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={addForm.email}
                onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Password (opsional)</label>
              <input
                value={addForm.password}
                onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                placeholder="Auto-generate jika kosong"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Kelas Awal</label>
            <select
              required
              value={addForm.class_id}
              onChange={(e) => setAddForm({ ...addForm, class_id: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </form>
      </Modal>

      {/* Edit Student */}
      <Modal
        open={Boolean(editModal)}
        onClose={() => setEditModal(null)}
        title={`Edit Data: ${editModal?.name || ''}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditModal(null)}>
              Batal
            </Button>
            <Button
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await mutate('student_update', { student_id: editModal.id, ...editForm });
                  toast.success('Data peserta diperbarui.');
                  setEditModal(null);
                } catch (err) {
                  toast.error(err.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Simpan
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama</label>
            <input
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">NIM / NIS</label>
            <input
              value={editForm.student_no}
              onChange={(e) => setEditForm({ ...editForm, student_no: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </div>
      </Modal>

      {/* Reset Password */}
      <Modal
        open={Boolean(resetModal)}
        onClose={() => setResetModal(null)}
        title={`Reset Password: ${resetModal?.name || ''}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetModal(null)}>
              Batal
            </Button>
            <Button
              variant="warning"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await mutate('student_reset_password', {
                    student_id: resetModal.id,
                    new_password: newPassword,
                  });
                  toast.success(`Password baru: ${res.newPassword}`);
                  setResetModal(null);
                } catch (err) {
                  toast.error(err.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Reset Password
            </Button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Password Baru (kosongkan untuk acak otomatis, min 8 karakter)
          </label>
          <input
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Kosongkan untuk auto-generate"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          setBusy(true);
          try {
            await mutate('student_delete', { student_id: deleteTarget.id });
            toast.success('Akun peserta dihapus permanen.');
            setDeleteTarget(null);
          } catch (err) {
            toast.error(err.message);
          } finally {
            setBusy(false);
          }
        }}
        loading={busy}
        title="Hapus Akun Peserta?"
        message={`Hapus akun "${deleteTarget?.name}" beserta seluruh data pengumpulan tugas dan presensinya?`}
        confirmText="Hapus Akun"
      />

      <ConfirmDialog
        open={Boolean(rejectIdsTarget && rejectIdsTarget.length)}
        onClose={() => setRejectIdsTarget(null)}
        onConfirm={async () => {
          setBusy(true);
          try {
            const idsToReject = rejectIdsTarget || [];
            await mutate('student_reject', { student_ids: idsToReject });
            setSelectedPendingIds((prev) => prev.filter((id) => !idsToReject.includes(Number(id))));
            toast.success(`${idsToReject.length} pendaftar ditolak & dihapus.`);
            setRejectIdsTarget(null);
          } catch (err) {
            toast.error(err.message);
          } finally {
            setBusy(false);
          }
        }}
        loading={busy}
        title="Tolak Pendaftaran?"
        message={`Hapus ${rejectIdsTarget?.length || 0} pendaftaran yang menunggu verifikasi? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Tolak & Hapus"
      />
    </div>
  );
}
