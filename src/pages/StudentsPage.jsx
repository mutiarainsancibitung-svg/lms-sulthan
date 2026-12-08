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
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/ToastProvider';
import { downloadStudentTemplateXlsx, downloadWorkbook, parseXlsxFile } from '../utils/exportXlsx';

export function StudentsPage() {
  const { data, activeClassId, mutate } = useLms();
  const toast = useToast();

  const classes = data?.classes || [];
  const students = data?.students || [];
  const classMembers = data?.class_members || [];

  const [search, setSearch] = useState('');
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

      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIM, username, atau email..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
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
              {filtered.slice(0, 120).map((s) => {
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
                            <Badge key={c.id} tone="blue">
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
            <div className="text-center text-xs text-slate-400 py-3">
              Menampilkan 120 baris teratas. Gunakan kolom pencarian untuk menyaring nama/NIM tertentu.
            </div>
          )}
        </div>
      </Card>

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
    </div>
  );
}
