import React, { useMemo, useState } from 'react';
import {
  FolderOpen,
  Plus,
  UploadCloud,
  Link as LinkIcon,
  Eye,
  ExternalLink,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { FileDropzone } from '../components/ui/FileDropzone';
import { ClassMultiSelect } from '../components/ui/ClassMultiSelect';
import { ProviderBadge } from '../components/ui/ProviderBadge';
import { PreviewModal } from '../components/ui/PreviewModal';
import { LayoutSwitcher, getGridColsClass, useLayoutCols } from '../components/ui/LayoutSwitcher';
import { useToast } from '../components/ui/ToastProvider';
import { formatBytes, formatDateTime, parseDate } from '../utils/format';
import { isTeacherRole } from '../utils/auth';

export function MaterialsPage() {
  const { user, data, activeClassId, mutate } = useLms();
  const toast = useToast();
  const isTeacher = isTeacherRole(user);

  const classes = data?.classes || [];
  const materials = data?.materials || [];
  const materialClasses = data?.material_classes || [];
  const classMap = useMemo(() => new Map(classes.map((c) => [Number(c.id), c])), [classes]);

  const [modalOpen, setModalOpen] = useState(false);
  const [cols, setCols] = useLayoutCols('materials', 3);
  const [editing, setEditing] = useState(null);
  const [mode, setMode] = useState('link');
  const [filePayload, setFilePayload] = useState(null);
  const [form, setForm] = useState({ title: '', description: '', url: '', class_ids: [] });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);

  const visibleMaterials = useMemo(() => {
    const allowedIds = activeClassId
      ? new Set(
          materialClasses
            .filter((mc) => Number(mc.class_id) === Number(activeClassId))
            .map((mc) => Number(mc.material_id))
        )
      : null;

    return materials
      .filter((m) => !allowedIds || allowedIds.has(Number(m.id)))
      .map((m) => {
        const cids = materialClasses
          .filter((mc) => Number(mc.material_id) === Number(m.id))
          .map((mc) => Number(mc.class_id));
        const cNames = cids.map((cid) => classMap.get(cid)?.name).filter(Boolean);
        return { ...m, classIds: cids, classNames: cNames };
      })
      .sort((a, b) => (parseDate(b.created_at)?.getTime() || 0) - (parseDate(a.created_at)?.getTime() || 0));
  }, [materials, materialClasses, activeClassId, classMap]);

  const openCreate = () => {
    setEditing(null);
    setMode('file');
    setFilePayload(null);
    setForm({
      title: '',
      description: '',
      url: '',
      class_ids: activeClassId ? [Number(activeClassId)] : [],
    });
    setModalOpen(true);
  };

  const openEdit = (mat) => {
    setEditing(mat);
    setMode(mat.material_type === 'file' ? 'file' : 'link');
    setFilePayload(null);
    setForm({
      title: mat.title,
      description: mat.description || '',
      url: mat.url || '',
      class_ids: mat.classIds || [],
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (form.class_ids.length === 0) {
      toast.error('Pilih minimal satu kelas.');
      return;
    }
    if (mode === 'file' && !filePayload && !editing?.url) {
      toast.error('Pilih file untuk diunggah ke Google Drive.');
      return;
    }
    if (mode === 'link') {
      try {
        new URL(form.url.trim());
      } catch {
        toast.error('Masukkan link URL yang valid.');
        return;
      }
    }

    setSaving(true);
    try {
      await mutate('material_save', {
        id: editing?.id,
        title: form.title,
        description: form.description,
        material_type: mode,
        url: mode === 'link' ? form.url.trim() : editing?.url || '',
        drive_file_id: editing?.drive_file_id || '',
        file_name: editing?.file_name || '',
        file_mime: editing?.file_mime || '',
        file_size: editing?.file_size || 0,
        file: mode === 'file' ? filePayload : null,
        class_ids: form.class_ids,
      });
      toast.success(editing ? 'Materi diperbarui.' : 'Materi baru dibagikan ke kelas.');
      setModalOpen(false);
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
      await mutate('material_delete', { id: deleteTarget.id });
      toast.success('Materi dihapus.');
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
          <h1 className="text-xl font-extrabold text-slate-800">Materi &amp; Pustaka Belajar</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Bagikan atau pelajari file modul PDF, Slide, Google Drive, OneDrive, Sheets, maupun video YouTube.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LayoutSwitcher value={cols} onChange={setCols} />
          {isTeacher && (
            <Button onClick={openCreate}>
              <Plus className="w-4 h-4" />
              Tambah Materi
            </Button>
          )}
        </div>
      </div>

      {visibleMaterials.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="Belum ada materi"
          description={isTeacher ? 'Unggah file atau bagikan link materi pertama Anda.' : 'Belum ada materi pada kelas ini.'}
        />
      ) : (
        <div className={getGridColsClass(cols, { gap: 'gap-5' })}>
          {visibleMaterials.map((mat) => {
            const isList = cols === 1;
            return (
              <Card
                key={mat.id}
                hover
                className={
                  isList
                    ? 'flex flex-col md:flex-row md:items-center justify-between gap-4'
                    : 'flex flex-col justify-between'
                }
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <ProviderBadge url={mat.url} type={mat.material_type} fileName={mat.file_name} />
                    <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                      {formatDateTime(mat.created_at)}
                    </span>
                  </div>
                  <h3
                    className={`text-base font-extrabold text-slate-800 leading-snug line-clamp-2 ${
                      isList ? '' : 'min-h-[2.75rem]'
                    }`}
                  >
                    {mat.title}
                  </h3>
                  <div className="text-xs font-semibold text-emerald-600 mt-1 truncate">{mat.classNames.join(', ')}</div>
                  {mat.description && (
                    <p className="text-xs text-slate-500 mt-2 line-clamp-3">{mat.description}</p>
                  )}
                  {mat.file_name && (
                    <div className="mt-2 text-[11px] text-slate-500 font-medium truncate">
                      File: {mat.file_name} {mat.file_size > 0 && `(${formatBytes(mat.file_size)})`}
                    </div>
                  )}
                </div>

                <div
                  className={
                    isList
                      ? 'pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 flex items-center justify-between md:justify-end gap-2 shrink-0'
                      : 'mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2'
                  }
                >
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="primary" onClick={() => setPreviewItem(mat)}>
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </Button>
                    <a
                      href={mat.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50"
                      title="Buka di tab baru"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                  {isTeacher && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(mat)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(mat)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Materi' : 'Bagikan Materi Baru'}
        subtitle="Upload file langsung ke Google Drive atau tempel link materi"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="matForm" loading={saving}>
              Simpan Materi
            </Button>
          </>
        }
      >
        <form id="matForm" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setMode('file')}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${
                mode === 'file' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              <UploadCloud className="w-4 h-4" />
              Upload File ke Drive
            </button>
            <button
              type="button"
              onClick={() => setMode('link')}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${
                mode === 'link' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              <LinkIcon className="w-4 h-4" />
              Tempel Link
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Judul Materi</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Contoh: Modul Pertemuan 4 - Konsep IPS"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Deskripsi (opsional)</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>

          {mode === 'file' ? (
            <FileDropzone
              file={filePayload}
              onSelect={setFilePayload}
              onClear={() => setFilePayload(null)}
              label={editing?.file_name ? `Ganti file (${editing.file_name})` : 'Upload File Materi ke Drive'}
            />
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">URL Materi</label>
              <input
                type="url"
                required
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://drive.google.com/... atau https://youtube.com/..."
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
              />
              {form.url && <ProviderBadge url={form.url} type="link" />}
            </div>
          )}

          <ClassMultiSelect
            classes={classes}
            selectedIds={form.class_ids}
            onChange={(ids) => setForm({ ...form, class_ids: ids })}
          />
        </form>
      </Modal>

      <PreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title}
        url={previewItem?.url}
        type={previewItem?.material_type}
        fileName={previewItem?.file_name}
        mimeType={previewItem?.file_mime}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Hapus Materi?"
        message={`Materi "${deleteTarget?.title}" akan dihapus dari semua kelas terkait.`}
        confirmText="Hapus Materi"
      />
    </div>
  );
}
