import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Mail, User, IdCard, BookOpen, KeyRound, AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { apiCall } from '../utils/api';
import { Button } from '../components/ui/Button';
import { PasswordInput } from '../components/ui/PasswordInput';
import { useToast } from '../components/ui/ToastProvider';

export function RegisterGooglePage({ onNavigateAuth, prefillEmail = '' }) {
  const toast = useToast();

  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState({
    email: prefillEmail,
    name: '',
    student_no: '',
    class_id: '',
    class_code: '',
    password: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [submittedInfo, setSubmittedInfo] = useState(null);

  useEffect(() => {
    apiCall('landing_stats', {}, { token: '' })
      .then((res) => {
        if (Array.isArray(res?.classes)) setClasses(res.classes);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiCall(
        'auth_register',
        {
          email: form.email.trim(),
          name: form.name.trim(),
          student_no: form.student_no.trim(),
          class_id: form.class_id ? Number(form.class_id) : 0,
          class_code: form.class_id ? '' : form.class_code.trim().toUpperCase(),
          password: form.password,
        },
        { token: '' }
      );
      setSubmittedInfo(res);
      toast.success('Pendaftaran terkirim! Akun menunggu verifikasi Dosen/Admin.');
    } catch (err) {
      setError(err.message || 'Pendaftaran gagal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={() => onNavigateAuth('landing')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-emerald-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Beranda
        </button>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-white/90 shadow-soft p-7 sm:p-8"
        >
          {submittedInfo ? (
            <div className="text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#2EC985] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-800">Pendaftaran Terkirim!</h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Akun Anda sedang menunggu persetujuan dan penempatan kelas oleh Dosen/Admin.
                </p>
              </div>

              <div className="text-left p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Nama</span>
                  <span className="font-bold text-slate-800 text-right">{submittedInfo.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Username</span>
                  <span className="font-bold text-emerald-700">@{submittedInfo.username}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Email</span>
                  <span className="font-semibold text-slate-700 truncate">{submittedInfo.email}</span>
                </div>
                <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                  <span className="text-slate-500">Pilihan Kelas</span>
                  <span className="font-bold text-slate-800 text-right">
                    {submittedInfo.className || 'Belum memilih kelas (menunggu pemetaan Admin)'}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-start gap-2 text-left">
                <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Setelah Dosen/Admin memverifikasi akun Anda di menu <b>Mahasiswa -&gt; Verifikasi</b>, Anda dapat login
                  memakai username <b>@{submittedInfo.username}</b> atau email.
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <Button variant="secondary" className="w-full" onClick={() => onNavigateAuth('landing')}>
                  Kembali ke Beranda
                </Button>
                <Button variant="primary" className="w-full" onClick={() => onNavigateAuth('login')}>
                  Ke Halaman Masuk
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 text-[11px] font-bold mb-2">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Tautan Pendaftaran Khusus Mahasiswa
                </span>
                <h1 className="text-xl font-extrabold text-slate-800">Pendaftaran Akun LMS</h1>
                <p className="text-xs text-slate-500 mt-1">
                  Lengkapi biodata berikut. Akun akan aktif setelah diverifikasi oleh Dosen/Admin.
                </p>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Sesuai daftar hadir / KTM"
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Email Aktif (Google)</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="nama@gmail.com"
                        className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">NIM / NIS</label>
                    <div className="relative">
                      <IdCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={form.student_no}
                        onChange={(e) => setForm({ ...form, student_no: e.target.value })}
                        placeholder="Opsional"
                        className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {classes.length > 0 ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Pilih Kelas (opsional)</label>
                    <div className="relative">
                      <BookOpen className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={form.class_id}
                        onChange={(e) => setForm({ ...form, class_id: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="">-- Belum memilih kelas (Diatur oleh Admin) --</option>
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code} · {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Kode Kelas (opsional)</label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={form.class_code}
                        onChange={(e) => setForm({ ...form, class_code: e.target.value.toUpperCase() })}
                        placeholder="Kosongkan jika belum tahu kode kelas"
                        className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl uppercase focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Buat Password (min. 8 karakter)</label>
                  <PasswordInput
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Minimal 8 karakter"
                  />
                </div>

                <Button type="submit" size="lg" loading={saving} className="w-full">
                  Kirim Pendaftaran
                </Button>
              </form>

              <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
                Sudah punya akun yang aktif?{' '}
                <button
                  type="button"
                  onClick={() => onNavigateAuth('login')}
                  className="font-bold text-emerald-600 hover:underline"
                >
                  Masuk di sini
                </button>
              </div>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}
