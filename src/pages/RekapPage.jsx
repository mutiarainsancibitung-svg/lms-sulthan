import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Download } from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/ToastProvider';
import { downloadWorkbook } from '../utils/exportXlsx';
import { attendanceLabel } from '../utils/format';

export function RekapPage() {
  const { data, activeClassId } = useLms();
  const toast = useToast();

  const classes = data?.classes || [];
  const [selectedClassId, setSelectedClassId] = useState(
    () => (activeClassId ? String(activeClassId) : String(classes[0]?.id || ''))
  );

  const cls = classes.find((c) => Number(c.id) === Number(selectedClassId));

  const classStudents = useMemo(() => {
    if (!cls) return [];
    const ids = new Set(
      (data?.class_members || [])
        .filter((cm) => Number(cm.class_id) === Number(cls.id))
        .map((cm) => Number(cm.student_id))
    );
    return (data?.students || [])
      .filter((s) => ids.has(Number(s.id)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [cls, data]);

  const classAssignments = useMemo(() => {
    if (!cls) return [];
    const aids = new Set(
      (data?.assignment_classes || [])
        .filter((ac) => Number(ac.class_id) === Number(cls.id))
        .map((ac) => Number(ac.assignment_id))
    );
    return (data?.assignments || []).filter((a) => aids.has(Number(a.id)));
  }, [cls, data]);

  const classSessions = useMemo(() => {
    if (!cls) return [];
    return (data?.attendance_sessions || []).filter((s) => Number(s.class_id) === Number(cls.id));
  }, [cls, data]);

  const subLookup = useMemo(() => {
    const map = new Map();
    for (const s of data?.submissions || []) {
      map.set(`${s.assignment_id}:${s.student_id}`, s);
    }
    return map;
  }, [data]);

  const attLookup = useMemo(() => {
    const map = new Map();
    for (const a of data?.attendances || []) {
      map.set(`${a.session_id}:${a.student_id}`, a);
    }
    return map;
  }, [data]);

  const exportTasks = () => {
    if (!cls) return;
    const headers = ['No', 'NIM', 'Nama Mahasiswa'];
    for (const a of classAssignments) {
      headers.push(`${a.title} (File/Link)`, `${a.title} (Nilai)`);
    }
    const rows = classStudents.map((st, idx) => {
      const row = [idx + 1, st.student_no || '-', st.name];
      for (const a of classAssignments) {
        const sub = subLookup.get(`${a.id}:${st.id}`);
        if (!sub) {
          row.push('Belum Mengumpulkan', '-');
        } else {
          row.push(sub.file_name ? `${sub.file_name} (${sub.submission_url})` : sub.submission_url);
          row.push(sub.grade ?? 'Belum Dinilai');
        }
      }
      return row;
    });
    downloadWorkbook(`Rekap_Tugas_${cls.code}.xlsx`, [{ name: 'Rekap_Tugas', headers, rows }]);
    toast.success(`Rekap Tugas ${cls.code} diunduh (.xlsx).`);
  };

  const exportAttendance = () => {
    if (!cls) return;
    const headers = ['No', 'NIM', 'Nama Mahasiswa', ...classSessions.map((s) => s.title)];
    const rows = classStudents.map((st, idx) => {
      const row = [idx + 1, st.student_no || '-', st.name];
      for (const sess of classSessions) {
        const att = attLookup.get(`${sess.id}:${st.id}`);
        row.push(att ? attendanceLabel(att.status) : 'Belum Presensi');
      }
      return row;
    });
    downloadWorkbook(`Rekap_Presensi_${cls.code}.xlsx`, [{ name: 'Rekap_Presensi', headers, rows }]);
    toast.success(`Rekap Presensi ${cls.code} diunduh (.xlsx).`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">Rekap Nilai &amp; Presensi Excel</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Pratinjau langsung rekap kelas dan ekspor ke format Excel (.xlsx) dalam satu klik.
          </p>
        </div>
      </div>

      <Card>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="w-full md:w-80">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Pilih Kelas</label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white font-semibold"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button onClick={exportTasks} disabled={!cls}>
              <Download className="w-4 h-4" />
              Export Rekap Tugas (.xlsx)
            </Button>
            <Button variant="success" onClick={exportAttendance} disabled={!cls}>
              <Download className="w-4 h-4" />
              Export Rekap Presensi (.xlsx)
            </Button>
          </div>
        </div>

        {!cls ? (
          <EmptyState icon={FileSpreadsheet} title="Pilih kelas" description="Pilih kelas untuk melihat pratinjau rekap." />
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-2.5 pr-3">Mahasiswa</th>
                  <th className="py-2.5 px-3">Tugas Terkumpul</th>
                  <th className="py-2.5 px-3">Rata-rata Nilai</th>
                  <th className="py-2.5 pl-3">Kehadiran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classStudents.map((st) => {
                  let submitted = 0;
                  let gradedSum = 0;
                  let gradedCount = 0;
                  for (const a of classAssignments) {
                    const sub = subLookup.get(`${a.id}:${st.id}`);
                    if (sub) {
                      submitted++;
                      if (sub.grade !== null && sub.grade !== undefined && sub.grade !== '') {
                        gradedSum += Number(sub.grade);
                        gradedCount++;
                      }
                    }
                  }
                  let presentCount = 0;
                  for (const sess of classSessions) {
                    if (attLookup.get(`${sess.id}:${st.id}`)?.status === 'present') presentCount++;
                  }
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <div className="font-bold text-slate-800">{st.name}</div>
                        <div className="text-[11px] text-slate-500">{st.student_no || st.username}</div>
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={submitted === classAssignments.length ? 'emerald' : 'blue'}>
                          {submitted} / {classAssignments.length}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-700">
                        {gradedCount > 0 ? (gradedSum / gradedCount).toFixed(1) : '-'}
                      </td>
                      <td className="py-3 pl-3">
                        <Badge tone="slate">
                          {presentCount} / {classSessions.length} Hadir
                        </Badge>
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
  );
}
