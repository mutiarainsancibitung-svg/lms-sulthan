import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Plus,
  Users,
  CheckCircle2,
  Pencil,
  Trash2,
  KeyRound,
  Copy,
  FileText,
  ClipboardList,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { FileDropzone } from '../components/ui/FileDropzone';
import { LayoutSwitcher, getGridColsClass, useLayoutCols } from '../components/ui/LayoutSwitcher';
import { useToast } from '../components/ui/ToastProvider';
import { DESIGNER_THEMES, getCourseTheme } from '../utils/courseTheme';
import { isSuperAdmin, isTeacherRole } from '../utils/auth';

export function ClassesPage({ onNavigate }) {
  const { user, data, mutate } = useLms();
  const toast = useToast();
  const isTeacher = isTeacherRole(user);
  const isAdmin = isSuperAdmin(user);
  const classes = data?.classes || [];
  const classTeachers = data?.class_teachers || [];
  const teachers = data?.teachers || [];
  const teacherMap = useMemo(
    () => new Map(teachers.map((t) => [Number(t.id), t])),
    [teachers]
  );
  const classAssignedTeachersMap = useMemo(() => {
    const map = new Map();
    for (const c of classes) {
      const cid = Number(c.id);
      const list = [];
      const owner = teacherMap.get(Number(c.teacher_id));
      if (owner) list.push(owner);
      map.set(cid, list);
    }
    for (const ct of classTeachers) {
      const cid = Number(ct.class_id);
      const t = teacherMap.get(Number(ct.teacher_id));
      if (!t || !map.has(cid)) continue;
      const arr = map.get(cid);
      if (!arr.some((x) => Number(x.id) === Number(t.id))) arr.push(t);
    }
    return map;
  }, [classes, classTeachers, teacherMap]);
  const members = data?.class_members || [];
  const materials = data?.material_classes || [];
  const assignmentClasses = data?.assignment_classes || [];
  const submissions = data?.submissions || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [sortBy, setSortBy] = useState('name');
  const [cols, setCols] = useLayoutCols('classes', 3, [1, 2, 3, 4]);

  const [form, setForm] = useState({
    name: '',
    code: '',
    description: '',
    teacher_id: '',
    theme_color: DESIGNER_THEMES[0].hex,
    logo_url: '',
    background_url: '',
    logoFile: null,
    backgroundFile: null,
  });

  const statsMap = useMemo(() => {
    const map = new Map();
    for (const c of classes) {
      map.set(Number(c.id), { members: 0, materials: 0, assignments: 0, completed: 0 });
    }
    for (const m of members) {
      const s = map.get(Number(m.class_id));
      if (s) s.members++;
    }
    for (const m of materials) {
      const s = map.get(Number(m.class_id));
      if (s) s.materials++;
    }
    const subSet = new Set(submissions.map((s) => Number(s.assignment_id)));
    for (const a of assignmentClasses) {
      const s = map.get(Number(a.class_id));
      if (s) {
        s.assignments++;
        if (subSet.has(Number(a.assignment_id))) s.completed++;
      }
    }
    return map;
  }, [classes, members, materials, assignmentClasses, submissions]);

  const sortedClasses = useMemo(() => {
    const arr = [...classes];
    if (sortBy === 'code') arr.sort((a, b) => a.code.localeCompare(b.code));
    else arr.sort((a, b) => a.name.localeCompare(b.name));
    return arr;
  }, [classes, sortBy]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      code: '',
      description: '',
      teacher_id: String(user?.id || ''),
      theme_color: DESIGNER_THEMES[classes.length % DESIGNER_THEMES.length].hex,
      logo_url: '',
      background_url: '',
      logoFile: null,
      backgroundFile: null,
    });
    setModalOpen(true);
  };

  const openEdit = (cls, e) => {
    e.stopPropagation();
    const curated = getCourseTheme(cls);
    setEditing(cls);
    setForm({
      name: cls.name,
      code: cls.code,
      description: cls.description || '',
      teacher_id: String(cls.teacher_id || user?.id || ''),
      theme_color: curated.hex,
      logo_url: cls.logo_url || '',
      background_url: cls.background_url || '',
      logoFile: null,
      backgroundFile: null,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await mutate('class_save', { id: editing?.id, ...form });
      toast.success(editing ? 'Kelas berhasil diperbarui.' : 'Kelas baru berhasil dibuat.');
      setModalOpen(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await mutate('class_join_by_code', { code: joinCode.trim().toUpperCase() });
      toast.success(`Berhasil bergabung ke kelas ${res.joinedClass?.name || joinCode}!`);
      setJoinOpen(false);
      setJoinCode('');
      if (res.joinedClass?.id) onNavigate('class', { classId: Number(res.joinedClass.id) });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await mutate('class_delete', { id: deleteTarget.id });
      toast.success('Kelas dan data terkait berhasil dihapus.');
      setDeleteTarget(null);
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
          <h1 className="text-xl font-extrabold text-slate-800">Kelas Perkuliahan</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {isTeacher
              ? 'Bagikan kode kelas kepada mahasiswa agar langsung bergabung seperti Google Classroom.'
              : 'Pilih kelas untuk membuka Forum, Materi, Tugas, Jadwal, dan Presensi.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LayoutSwitcher value={cols} onChange={setCols} options={[1, 2, 3, 4]} />

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl text-slate-600"
          >
            <option value="name">Urutkan: Nama Kelas</option>
            <option value="code">Urutkan: Kode Kelas</option>
          </select>

          {isTeacher ? (
            <Button onClick={openCreate}>
              <Plus className="w-4 h-4" />
              Buat Kelas Baru
            </Button>
          ) : (
            <Button onClick={() => setJoinOpen(true)}>
              <KeyRound className="w-4 h-4" />
              Gabung Kode Kelas
            </Button>
          )}
        </div>
      </div>

      {sortedClasses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Belum ada kelas"
          description={
            isTeacher
              ? 'Buat kelas pertama Anda dan bagikan kodenya kepada mahasiswa.'
              : 'Klik Gabung Kode Kelas untuk masuk ke kelas menggunakan kode dari dosen.'
          }
        />
      ) : (
        /* Estudy Image 2 Clean Course Grid / List */
        <div className={getGridColsClass(cols, { gap: 'gap-5' })}>
          {sortedClasses.map((cls, idx) => {
            const theme = getCourseTheme(cls, idx);
            const IconComp = theme.Icon;
            const st = statsMap.get(Number(cls.id)) || { members: 0, materials: 0, assignments: 0, completed: 0 };
            const pct =
              st.assignments === 0
                ? 100
                : isTeacher
                  ? 100
                  : Math.min(100, Math.round((st.completed / st.assignments) * 100));
            const isList = cols === 1;

            return (
              <Card
                key={cls.id}
                hover
                className={`flex flex-col justify-between cursor-pointer group ${
                  isList ? 'md:flex-row md:items-center md:gap-6' : ''
                }`}
                onClick={() => onNavigate('class', { classId: Number(cls.id) })}
              >
                <div className="min-w-0 flex-1">
                  <div className={`flex items-start justify-between gap-2 ${isList ? 'mb-2.5' : 'mb-4'}`}>
                    <div
                      className={`w-12 h-12 rounded-2xl ${theme.iconBg} text-white flex items-center justify-center shadow-sm shrink-0`}
                    >
                      <IconComp className="w-6 h-6" />
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard?.writeText(cls.code);
                          toast.success(`Kode kelas ${cls.code} disalin!`);
                        }}
                        title="Salin kode kelas"
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border ${theme.softBg}`}
                      >
                        <span>{cls.code}</span>
                        <Copy className="w-3 h-3" />
                      </button>

                      {isTeacher && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => openEdit(cls, e)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(cls);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <h3 className="text-base font-extrabold text-slate-800 leading-snug line-clamp-2 group-hover:text-emerald-700 transition-colors">
                    {cls.name}
                  </h3>
                  {isAdmin && (classAssignedTeachersMap.get(Number(cls.id)) || []).length > 0 && (
                    <p className="text-[11px] font-semibold text-emerald-700 mt-1 truncate">
                      Pengampu: {classAssignedTeachersMap.get(Number(cls.id)).map((t) => t.name).join(', ')}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-400 mt-3">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {st.members} Peserta
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" />
                      {st.materials} Materi
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ClipboardList className="w-3.5 h-3.5" />
                      {st.assignments} Tugas
                    </span>
                  </div>
                </div>

                {/* Progress Indicator like Image 2 */}
                <div
                  className={
                    isList
                      ? 'mt-4 md:mt-0 md:w-52 shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100'
                      : 'mt-5 pt-3 border-t border-slate-100'
                  }
                >
                  {pct >= 100 && !isTeacher ? (
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Semua Tugas Selesai</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-1.5 rounded-xl bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-xl ${theme.bar}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[11px] font-bold text-slate-500">
                        {isTeacher ? 'Aktif' : `${pct}%`}
                      </span>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Join Class Modal */}
      <Modal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Gabung Kelas via Kode"
        subtitle="Masukkan kode kelas yang dibagikan dosen Anda"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setJoinOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="joinPageForm" loading={saving}>
              Gabung Sekarang
            </Button>
          </>
        }
      >
        <form id="joinPageForm" onSubmit={handleJoin} className="space-y-3">
          <input
            required
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Contoh: IPS-1A"
            className="w-full px-4 py-2.5 text-sm font-bold tracking-wider uppercase border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
          />
        </form>
      </Modal>

      {/* Create / Edit Class Modal with Curated Designer Palette */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Kelas: ${editing.code}` : 'Buat Kelas Baru'}
        subtitle="Pilih tema desain modern untuk ruang kelas Anda"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="classForm" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Buat Kelas'}
            </Button>
          </>
        }
      >
        <form id="classForm" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Nama Kelas</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: 1A-Konsep Dasar IPS"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Kode Kelas</label>
              <input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="IPS-1A"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl uppercase focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {isAdmin && teachers.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Dosen / Guru Pengampu</label>
              <select
                value={form.teacher_id}
                onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-500"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (@{t.username})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Deskripsi / Referensi Mata Kuliah</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Deskripsi atau link silabus/Google Sites..."
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">Palet Desain Kelas</label>
            <div className="flex flex-wrap gap-2">
              {DESIGNER_THEMES.map((t) => {
                const selected = form.theme_color.toLowerCase() === t.hex.toLowerCase();
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setForm({ ...form, theme_color: t.hex })}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      selected
                        ? 'border-slate-800 bg-slate-800 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-md ${t.iconBg}`} />
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FileDropzone
              accept=".png,.jpg,.jpeg,.webp,.svg"
              maxMb={5}
              label="Upload Logo Kelas (opsional)"
              helper="Maks 5 MB"
              file={form.logoFile}
              onSelect={(f) => setForm({ ...form, logoFile: f })}
              onClear={() => setForm({ ...form, logoFile: null })}
            />
            <FileDropzone
              accept=".png,.jpg,.jpeg,.webp"
              maxMb={5}
              label="Upload Cover Kelas (opsional)"
              helper="Maks 5 MB"
              file={form.backgroundFile}
              onSelect={(f) => setForm({ ...form, backgroundFile: f })}
              onClear={() => setForm({ ...form, backgroundFile: null })}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Hapus Kelas?"
        message={`Kelas "${deleteTarget?.name}" beserta data terkait akan dihapus permanen.`}
        confirmText="Ya, Hapus Kelas"
      />
    </div>
  );
}
