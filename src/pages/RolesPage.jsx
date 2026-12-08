import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  GraduationCap,
  Users,
  Clock,
  Plus,
  Search,
  Pencil,
  KeyRound,
  Power,
  Trash2,
  UserCog,
  BookOpen,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { PasswordInput } from '../components/ui/PasswordInput';
import { ClassMultiSelect } from '../components/ui/ClassMultiSelect';
import { useToast } from '../components/ui/ToastProvider';
import { isSuperAdmin, roleLabel } from '../utils/auth';

const ROLE_OPTIONS = [
  { id: 'all', label: 'Semua Peran' },
  { id: 'admin', label: 'Super Admin' },
  { id: 'teacher', label: 'Guru / Dosen' },
  { id: 'student', label: 'Mahasiswa' },
];

export function RolesPage() {
  const { user, data, mutate } = useLms();
  const toast = useToast();

  const managedUsers = data?.managed_users || [];
  const classes = data?.classes || [];
  const classTeachers = data?.class_teachers || [];
  const classMembers = data?.class_members || [];
  const classMap = useMemo(() => new Map(classes.map((c) => [Number(c.id), c])), [classes]);

  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    username: '',
    email: '',
    student_no: '',
    role: 'teacher',
    password: '',
    class_ids: [],
  });

  const [editModal, setEditModal] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    student_no: '',
    role: 'teacher',
    is_active: 1,
    class_ids: [],
  });

  const [mapModal, setMapModal] = useState(null);
  const [mapClassIds, setMapClassIds] = useState([]);
  const [resetModal, setResetModal] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const scopeMaps = useMemo(() => {
    const classIdsByTeacher = new Map();
    for (const c of classes) {
      const tid = Number(c.teacher_id);
      if (!classIdsByTeacher.has(tid)) classIdsByTeacher.set(tid, new Set());
      classIdsByTeacher.get(tid).add(Number(c.id));
    }
    for (const ct of classTeachers) {
      const tid = Number(ct.teacher_id);
      const cid = Number(ct.class_id);
      if (!classMap.has(cid)) continue;
      if (!classIdsByTeacher.has(tid)) classIdsByTeacher.set(tid, new Set());
      classIdsByTeacher.get(tid).add(cid);
    }

    const studentsByClass = new Map();
    const classCountByStudent = new Map();
    for (const cm of classMembers) {
      const cid = Number(cm.class_id);
      const sid = Number(cm.student_id);
      if (!studentsByClass.has(cid)) studentsByClass.set(cid, new Set());
      studentsByClass.get(cid).add(sid);
      classCountByStudent.set(sid, (classCountByStudent.get(sid) || 0) + 1);
    }

    const teacherScope = new Map();
    for (const [tid, cids] of classIdsByTeacher.entries()) {
      const distinctStudents = new Set();
      const classCodes = [];
      for (const cid of cids) {
        const clsObj = classMap.get(cid);
        if (clsObj?.code) classCodes.push(clsObj.code);
        for (const sid of studentsByClass.get(cid) || []) {
          distinctStudents.add(sid);
        }
      }
      teacherScope.set(tid, {
        classCount: cids.size,
        studentCount: distinctStudents.size,
        classIds: Array.from(cids),
        classCodes,
      });
    }

    return { teacherScope, classCountByStudent };
  }, [classes, classTeachers, classMembers, classMap]);

  const counts = useMemo(() => {
    let admin = 0;
    let teacher = 0;
    let studentActive = 0;
    let pending = 0;
    for (const u of managedUsers) {
      if (isSuperAdmin(u)) admin++;
      else if (u.role === 'teacher') teacher++;
      else if (u.verification_status === 'pending' || Number(u.is_active) === -1) pending++;
      else studentActive++;
    }
    return {
      all: managedUsers.length,
      admin,
      teacher,
      student: studentActive + pending,
      studentActive,
      pending,
    };
  }, [managedUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return managedUsers
      .filter((u) => {
        if (roleFilter === 'admin' && !isSuperAdmin(u)) return false;
        if (roleFilter === 'teacher' && (isSuperAdmin(u) || u.role !== 'teacher')) return false;
        if (roleFilter === 'student' && u.role !== 'student') return false;
        if (!q) return true;
        return (
          (u.name || '').toLowerCase().includes(q) ||
          (u.username || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.student_no || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rank = (u) => (isSuperAdmin(u) ? 0 : u.role === 'teacher' ? 1 : 2);
        const rDiff = rank(a) - rank(b);
        if (rDiff !== 0) return rDiff;
        return (a.name || '').localeCompare(b.name || '');
      });
  }, [managedUsers, roleFilter, search]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (createForm.password && createForm.password.trim().length < 8) {
      toast.error('Jika diisi manual, password minimal 8 karakter.');
      return;
    }
    setBusy(true);
    try {
      const res = await mutate('user_role_create', createForm);
      toast.success(`Akun ${createForm.name} (${roleLabel(createForm.role)}) dibuat! Password: ${res.createdPassword}`);
      setCreateOpen(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editModal) return;
    setBusy(true);
    try {
      await mutate('user_role_save', { user_id: editModal.id, ...editForm });
      toast.success(`Peran & data ${editForm.name} diperbarui.`);
      setEditModal(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveClassMapping = async (e) => {
    e.preventDefault();
    if (!mapModal) return;
    setBusy(true);
    try {
      await mutate('user_role_save', {
        user_id: mapModal.id,
        role: isSuperAdmin(mapModal) ? 'admin' : mapModal.role,
        class_ids: mapClassIds,
      });
      toast.success(`Pemetaan kelas untuk ${mapModal.name} diperbarui.`);
      setMapModal(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetModal) return;
    if (newPassword && newPassword.trim().length < 8) {
      toast.error('Password minimal 8 karakter.');
      return;
    }
    setBusy(true);
    try {
      const res = await mutate('user_role_reset_password', {
        user_id: resetModal.id,
        new_password: newPassword.trim(),
      });
      toast.success(`Password baru ${resetModal.name}: ${res.newPassword}`);
      setResetModal(null);
      setNewPassword('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (targetUser) => {
    setBusy(true);
    try {
      const nextActive = Number(targetUser.is_active) === 1 ? 0 : 1;
      await mutate('user_role_save', {
        user_id: targetUser.id,
        role: isSuperAdmin(targetUser) ? 'admin' : targetUser.role,
        is_active: nextActive,
      });
      toast.success(`Status ${targetUser.name} diubah menjadi ${nextActive === 1 ? 'Aktif' : 'Nonaktif'}.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await mutate('user_role_delete', { user_id: deleteTarget.id });
      toast.success(`Akun ${deleteTarget.name} dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const isProtectedPrimary = (u) =>
    String(u?.username || '').toLowerCase() === 'admin' || Number(u?.id) === Number(user?.id);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">Peran &amp; Pengguna LMS</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Kelola hak akses Super Admin, Guru / Dosen, dan Mahasiswa dalam satu portal terpadu.
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => {
            setCreateForm({
              name: '',
              username: '',
              email: '',
              student_no: '',
              role: 'teacher',
              password: '',
              class_ids: [],
            });
            setCreateOpen(true);
          }}
        >
          <Plus className="w-4 h-4" />
          Tambah Guru / Admin
        </Button>
      </div>

      {/* Role Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold text-slate-800">{counts.admin}</div>
            <div className="text-xs font-semibold text-slate-500 truncate">Super Admin</div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold text-slate-800">{counts.teacher}</div>
            <div className="text-xs font-semibold text-slate-500 truncate">Guru / Dosen</div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold text-slate-800">{counts.studentActive}</div>
            <div className="text-xs font-semibold text-slate-500 truncate">Mahasiswa Aktif</div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold text-slate-800">{counts.pending}</div>
            <div className="text-xs font-semibold text-slate-500 truncate">Menunggu Verifikasi</div>
          </div>
        </Card>
      </div>

      {/* Info Banner: Perbedaan Super Admin vs Guru */}
      <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/70 text-xs text-emerald-900 flex items-start gap-2.5">
        <UserCog className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Catatan Hak Akses:</span>{' '}
          <strong>Super Admin</strong> melihat seluruh kelas, mahasiswa, materi, dan pengaturan global LMS.{' '}
          <strong>Guru / Dosen</strong> mengelola kelas yang dipetakan oleh Admin maupun kelas yang dibuatnya sendiri, beserta mahasiswa di dalamnya.
        </div>
      </div>

      {/* Filter Pills + Search + Table */}
      <Card className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {ROLE_OPTIONS.map((opt) => {
              const active = roleFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRoleFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    active
                      ? 'bg-[#2EC985] text-white shadow-sm'
                      : 'bg-slate-50 border border-slate-200 text-slate-600 hover:border-emerald-300'
                  }`}
                >
                  {opt.label} ({counts[opt.id] ?? 0})
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, username, email, NIP/NIM..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500"
            />
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="Tidak ada pengguna yang sesuai"
            subtitle="Ubah filter peran atau kata kunci pencarian."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-2.5 pr-3">Pengguna</th>
                  <th className="py-2.5 px-3">Peran</th>
                  <th className="py-2.5 px-3">Cakupan Data</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.slice(0, 150).map((u) => {
                  const superAdmin = isSuperAdmin(u);
                  const protectedAccount = isProtectedPrimary(u);
                  const tScope = scopeMaps.teacherScope.get(Number(u.id)) || {
                    classCount: 0,
                    studentCount: 0,
                    classIds: [],
                    classCodes: [],
                  };
                  const sClasses = scopeMaps.classCountByStudent.get(Number(u.id)) || 0;
                  const roleTone = superAdmin ? 'violet' : u.role === 'teacher' ? 'emerald' : 'blue';
                  const isPending = u.verification_status === 'pending' || Number(u.is_active) === -1;

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <div className="font-bold text-slate-800">{u.name}</div>
                        <div className="text-[11px] text-slate-500">
                          @{u.username} {u.student_no ? `· ${u.student_no}` : ''} {u.email ? `· ${u.email}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={roleTone}>{roleLabel(u)}</Badge>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {superAdmin ? (
                          <span className="font-semibold text-violet-700">Akses Penuh ({classes.length} Kelas)</span>
                        ) : u.role === 'teacher' ? (
                          <div className="space-y-1">
                            <div>
                              {tScope.classCount} Kelas · {tScope.studentCount} Mahasiswa
                            </div>
                            {tScope.classCodes.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {tScope.classCodes.slice(0, 3).map((code) => (
                                  <Badge key={code} tone="emerald">
                                    {code}
                                  </Badge>
                                ))}
                                {tScope.classCodes.length > 3 && (
                                  <span className="text-[11px] text-slate-400 font-semibold">
                                    +{tScope.classCodes.length - 3}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-amber-700">Belum dipetakan ke kelas</span>
                            )}
                          </div>
                        ) : (
                          <span>{sClasses} Kelas Diikuti</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={isPending ? 'amber' : Number(u.is_active) === 1 ? 'emerald' : 'slate'}>
                          {isPending ? 'Menunggu Verifikasi' : Number(u.is_active) === 1 ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                      <td className="py-3 pl-3">
                        <div className="flex items-center justify-end gap-1">
                          {!superAdmin && u.role === 'teacher' && (
                            <Button
                              size="xs"
                              variant="softPrimary"
                              title="Petakan kelas untuk guru ini"
                              onClick={() => {
                                setMapModal(u);
                                setMapClassIds(tScope.classIds || []);
                              }}
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          <Button
                            size="xs"
                            variant="outline"
                            title="Ubah peran / data pengguna"
                            onClick={() => {
                              setEditModal(u);
                              setEditForm({
                                name: u.name || '',
                                email: u.email || '',
                                student_no: u.student_no || '',
                                role: superAdmin ? 'admin' : u.role === 'teacher' ? 'teacher' : 'student',
                                is_active: Number(u.is_active) === 1 ? 1 : 0,
                                class_ids: tScope.classIds || [],
                              });
                            }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="xs"
                            variant="softWarning"
                            title="Reset password"
                            onClick={() => {
                              setResetModal(u);
                              setNewPassword('');
                            }}
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="xs"
                            variant="secondary"
                            disabled={protectedAccount || busy}
                            title={protectedAccount ? 'Akun utama tidak bisa dinonaktifkan' : 'Aktif / Nonaktifkan'}
                            onClick={() => handleToggleActive(u)}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="xs"
                            variant="softDanger"
                            disabled={protectedAccount || busy}
                            title={protectedAccount ? 'Akun utama tidak bisa dihapus' : 'Hapus pengguna'}
                            onClick={() => setDeleteTarget(u)}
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
            {filteredUsers.length > 150 && (
              <div className="text-center text-xs text-slate-400 py-3">
                Menampilkan 150 pengguna teratas. Gunakan filter peran atau pencarian untuk hasil spesifik.
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Modal Tambah Guru / Admin / Mahasiswa */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tambah Pengguna Baru"
        subtitle="Tambahkan akun Guru / Dosen baru, Super Admin, atau Mahasiswa"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="createRoleForm" loading={busy}>
              Buat Akun
            </Button>
          </>
        }
      >
        <form id="createRoleForm" onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Peran / Role</label>
            <select
              value={createForm.role}
              onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
            >
              <option value="teacher">Guru / Dosen (Kelola kelas &amp; siswa sendiri)</option>
              <option value="admin">Super Admin (Akses penuh seluruh LMS)</option>
              <option value="student">Mahasiswa</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label>
            <input
              required
              value={createForm.name}
              onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
              placeholder="Contoh: Dr. Ahmad Fauzi, M.Pd."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Username</label>
              <input
                required
                value={createForm.username}
                onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                placeholder="ahmadfauzi"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {createForm.role === 'student' ? 'NIM / NIS' : 'NIP / NIDN'}
              </label>
              <input
                value={createForm.student_no}
                onChange={(e) => setCreateForm({ ...createForm, student_no: e.target.value })}
                placeholder="Opsional"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
              placeholder="dosen@kampus.ac.id"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Password Awal</label>
            <PasswordInput
              showLeftLock={false}
              autoComplete="new-password"
              value={createForm.password}
              onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
              placeholder="Kosongkan untuk auto-generate, min. 8 karakter"
              inputClassName="bg-white py-2"
            />
          </div>
          {createForm.role === 'teacher' && classes.length > 0 && (
            <ClassMultiSelect
              classes={classes}
              selectedIds={createForm.class_ids}
              onChange={(ids) => setCreateForm({ ...createForm, class_ids: ids })}
              label="Petakan ke Kelas yang Sudah Ada (opsional)"
            />
          )}
        </form>
      </Modal>

      {/* Modal Edit Peran & Data */}
      <Modal
        open={Boolean(editModal)}
        onClose={() => setEditModal(null)}
        title={`Edit Pengguna: ${editModal?.name || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="editRoleForm" loading={busy}>
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form id="editRoleForm" onSubmit={handleSaveEdit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Peran / Hak Akses</label>
            <select
              disabled={isProtectedPrimary(editModal)}
              value={editForm.role}
              onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white disabled:bg-slate-100"
            >
              <option value="admin">Super Admin</option>
              <option value="teacher">Guru / Dosen</option>
              <option value="student">Mahasiswa</option>
            </select>
            {isProtectedPrimary(editModal) && (
              <p className="text-[11px] text-amber-700 mt-1">
                Peran Super Admin utama atau akun yang sedang aktif login tidak dapat diturunkan.
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label>
            <input
              required
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">NIM / NIP / NIDN</label>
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
                required
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
          {!isProtectedPrimary(editModal) && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Status Akun</label>
              <select
                value={editForm.is_active}
                onChange={(e) => setEditForm({ ...editForm, is_active: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value={1}>Aktif</option>
                <option value={0}>Nonaktif</option>
              </select>
            </div>
          )}
          {editForm.role === 'teacher' && classes.length > 0 && (
            <ClassMultiSelect
              classes={classes}
              selectedIds={editForm.class_ids}
              onChange={(ids) => setEditForm({ ...editForm, class_ids: ids })}
              label="Kelas yang Diampu / Dipetakan"
            />
          )}
        </form>
      </Modal>

      {/* Modal Pemetaan Kelas Guru */}
      <Modal
        open={Boolean(mapModal)}
        onClose={() => setMapModal(null)}
        title={`Petakan Kelas: ${mapModal?.name || ''}`}
        subtitle="Pilih kelas yang sudah ada agar dapat diakses & dikelola oleh guru ini"
        footer={
          <>
            <Button variant="secondary" onClick={() => setMapModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="mapGuruClassForm" loading={busy}>
              Simpan Pemetaan Kelas
            </Button>
          </>
        }
      >
        <form id="mapGuruClassForm" onSubmit={handleSaveClassMapping} className="space-y-3">
          <ClassMultiSelect
            classes={classes}
            selectedIds={mapClassIds}
            onChange={setMapClassIds}
            label={`Pilih Kelas (${mapClassIds.length} dipilih)`}
          />
          <p className="text-[11px] text-slate-500">
            Selain kelas yang dipetakan di sini, Guru tetap dapat membuat kelas baru secara mandiri lewat menu Kelas Saya.
          </p>
        </form>
      </Modal>

      {/* Modal Reset Password */}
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
            <Button type="submit" form="resetRolePwdForm" loading={busy}>
              Reset Sekarang
            </Button>
          </>
        }
      >
        <form id="resetRolePwdForm" onSubmit={handleResetPassword} className="space-y-3">
          <PasswordInput
            showLeftLock={false}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Kosongkan untuk auto-generate, min. 8 karakter"
            inputClassName="bg-white py-2"
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={busy}
        title="Hapus Pengguna?"
        message={`Akun "${deleteTarget?.name}" (@${deleteTarget?.username}) akan dihapus permanen dari database LMS.`}
        confirmText="Ya, Hapus"
      />
    </div>
  );
}
