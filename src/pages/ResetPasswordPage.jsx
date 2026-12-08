import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Mail, KeyRound, Lock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiCall } from '../utils/api';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/ToastProvider';

export function ResetPasswordPage({ onNavigateAuth }) {
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [previewInfo, setPreviewInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiCall('auth_request_reset', { email: email.trim() }, { token: '' });
      setPreviewInfo(res);
      setStep(2);
      toast.success(`Kode OTP dikirim ke Akun Google ${res.email}`);
    } catch (err) {
      setError(err.message || 'Akun Google tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiCall(
        'auth_confirm_reset',
        { email: email.trim(), otp: otp.trim(), new_password: newPassword },
        { token: '' }
      );
      toast.success(`Password akun ${res.username} berhasil direset! Silakan login.`);
      onNavigateAuth('login');
    } catch (err) {
      setError(err.message || 'Gagal mereset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={() => onNavigateAuth('login')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-emerald-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Halaman Masuk
        </button>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-white/90 shadow-soft p-7 sm:p-8"
        >
          <div className="mb-5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 text-amber-700 text-[11px] font-bold mb-2">
              <KeyRound className="w-3.5 h-3.5" />
              Pemulihan Akun Google
            </span>
            <h1 className="text-xl font-extrabold text-slate-800">Reset Password LMS</h1>
            <p className="text-xs text-slate-500 mt-1">
              Masukkan alamat Akun Google yang terdaftar di LMS untuk menerima kode verifikasi reset password.
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email Akun Google Terdaftar</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contoh: nama@gmail.com"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
              <Button type="submit" size="lg" loading={loading} className="w-full">
                Kirim Kode Verifikasi
              </Button>
            </form>
          ) : (
            <form onSubmit={handleConfirmReset} className="space-y-4">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Akun ditemukan: {previewInfo?.userName} (@{previewInfo?.username})
                </div>
                {previewInfo?.previewOtp && (
                  <div className="mt-1.5 p-2 rounded-lg bg-white border border-emerald-200 font-mono text-xs">
                    Mode Preview Lokal — Kode OTP Anda: <b>{previewInfo.previewOtp}</b>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Kode OTP (6 digit)</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Masukkan 6 digit kode OTP"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl tracking-widest font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password Baru (min. 8 karakter)</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setStep(1)} className="w-1/3">
                  Ganti Email
                </Button>
                <Button type="submit" loading={loading} className="w-2/3">
                  Simpan Password Baru
                </Button>
              </div>
            </form>
          )}
        </motion.div>
      </div>
    </div>
  );
}
