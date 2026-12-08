import React, { useMemo, useState } from 'react';
import { Megaphone, Plus, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ClassMultiSelect } from '../components/ui/ClassMultiSelect';
import { LayoutSwitcher, getGridColsClass, useLayoutCols } from '../components/ui/LayoutSwitcher';
import { useToast } from '../components/ui/ToastProvider';
import { formatDateTime, parseDate } from '../utils/format';
import { isTeacherRole } from '../utils/auth';

export function AnnouncementsPage() {
  const { user, data, activeClassId, mutate } = useLms();
  const toast = useToast();
  const isTeacher = isTeacherRole(user);

  const classes = data?.classes || [];
  const announcements = data?.announcements || [];
  const annClasses = data?.announcement_classes || [];
  const classMap = useMemo(() => new Map(classes.map((c) => [Number(c.id), c])), [classes]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ title: '', body: '', link: '', class_ids: [] });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [cols, setCols] = useLayoutCols('announcements', 3);

  const visible = useMemo(() => {
    const allowedIds = activeClassId
      ? new Set(
          annClasses.filter((ac) => Number(ac.class_id) === Number(activeClassId)).map((ac) => Number(ac.announcement_id))
        )
      : null;

    return announcements
      .filter((a) => !allowedIds || allowedIds.has(Number(a.id)))
      .map((a) => {
        const cids = annClasses
          .filter((ac) => Number(ac.announcement_id) === Number(a.id))
          .map((ac) => Number(ac.class_id));
        return {
          ...a,
          classIds: cids,
          classNames: cids.map((cid) => classMap.get(cid)?.name).filter(Boolean),
        };
      })
      .sort((a, b) => (parseDate(b.created_at)?.getTime() || 0) - (parseDate(a.created_at)?.getTime() || 0));
  }, [announcements, annClasses, activeClassId, classMap]);

  const openCreate = () => {
    setEditing(null);
    setForm({ title: '', body: '', link: '', class_ids: activeClassId ? [Number(activeClassId)] : [] });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({ title: item.title, body: item.body, link: item.link || '', class_ids: item.classIds || [] });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (form.class_ids.length === 0) {
      toast.error('Pilih minimal satu kelas.');
      return;
    }
    setSaving(true);
    try {
      await mutate('announcement_save', { id: editing?.id, ...form });
      toast.success(editing ? 'Pengumuman diperbarui.' : 'Pengumuman dipublikasikan & notifikasi dikirim.');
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
      await mutate('announcement_delete', { id: deleteTarget.id });
      toast.success('Pengumuman dihapus.');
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
          <h1 className="text-xl font-extrabold text-slate-800">Papan Pengumuman</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Informasi kelas, rekaman perkuliahan, dan pengingat penting untuk peserta.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LayoutSwitcher value={cols} onChange={setCols} />
          {isTeacher && (
            <Button onClick={openCreate}>
              <Plus className="w-4 h-4" />
              Buat Pengumuman
            </Button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={Megaphone} title="Belum ada pengumuman" description="Pengumuman kelas akan muncul di sini." />
      ) : (
        <div className={getGridColsClass(cols, { gap: 'gap-5' })}>
          {visible.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-800 line-clamp-2">{item.title}</h3>
                    <div className="text-[11px] text-slate-400 mt-0.5">{formatDateTime(item.created_at)}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {item.classNames.map((cn) => (
                    <Badge key={cn} tone="emerald">
                      {cn}
                    </Badge>
                  ))}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 mt-3 whitespace-pre-line">{item.body}</p>
              </div>
              {(item.link || isTeacher) && (
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    {item.link && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Buka Tautan
                      </a>
                    )}
                  </div>
                  {isTeacher && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Pengumuman' : 'Buat Pengumuman Baru'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="annForm" loading={saving}>
              Publikasikan
            </Button>
          </>
        }
      >
        <form id="annForm" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Judul Pengumuman</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Isi Pengumuman</label>
            <textarea
              rows={4}
              required
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Link Terkait (opsional)</label>
            <input
              type="url"
              value={form.link}
              onChange={(e) => setForm({ ...form, link: e.target.value })}
              placeholder="https://..."
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <ClassMultiSelect
            classes={classes}
            selectedIds={form.class_ids}
            onChange={(ids) => setForm({ ...form, class_ids: ids })}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Hapus Pengumuman?"
        message={`Hapus pengumuman "${deleteTarget?.title}"?`}
        confirmText="Hapus"
      />
    </div>
  );
}
