import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Mail, User, IdCard, KeyRound, Lock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/ToastProvider';

export function RegisterGooglePage({ onNavigateAuth, prefillEmail = '' }) {
  const { googleSignIn } = useLms();
  const toast = useToast();

  const [form, setForm] = useState({
    google_email: prefillEmail,
    google_name: '',
    student_no: '',
    class_code: '',
    password: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }
    setSaving(true);
    try {
      await googleSignIn(form);
      toast.success('Akun Google berhasil didaftarkan & Anda langsung masuk!');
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
          <div className="mb-5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 text-[11px] font-bold mb-2">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Registrasi via Akun Google
            </span>
            <h1 className="text-xl font-extrabold text-slate-800">Daftar Akun Mahasiswa</h1>
            <p className="text-xs text-slate-500 mt-1">
              Daftarkan Akun Google Anda agar dapat masuk, mengumpulkan tugas ke Drive, dan mereset password kapan saja.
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
              <label className="block text-xs font-bold text-slate-700 mb-1">Email Akun Google</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={form.google_email}
                  onChange={(e) => setForm({ ...form, google_email: e.target.value })}
                  placeholder="nama@gmail.com"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={form.google_name}
                  onChange={(e) => setForm({ ...form, google_name: e.target.value })}
                  placeholder="Sesuai daftar hadir / KTM"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Kode Kelas (opsional)</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={form.class_code}
                    onChange={(e) => setForm({ ...form, class_code: e.target.value.toUpperCase() })}
                    placeholder="Mis. IPS-1A"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl uppercase focus:bg-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Buat Password (min. 8 karakter)</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimal 8 karakter"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <Button type="submit" size="lg" loading={saving} className="w-full">
              Daftar &amp; Masuk Sekarang
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
            Sudah memiliki akun?{' '}
            <button
              type="button"
              onClick={() => onNavigateAuth('login')}
              className="font-bold text-emerald-600 hover:underline"
            >
              Masuk di sini
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
