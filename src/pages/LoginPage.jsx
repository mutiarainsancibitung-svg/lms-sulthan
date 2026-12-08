import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  GraduationCap,
  User,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  UserPlus,
  CloudCog,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { apiCall, getGasUrlOverride, setGasUrlOverride, testGasEndpoint } from '../utils/api';
import { imageSourceUrl } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { PasswordInput } from '../components/ui/PasswordInput';
import { useToast } from '../components/ui/ToastProvider';

export function LoginPage({ onNavigateAuth }) {
  const { login, settings } = useLms();
  const toast = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [backendError, setBackendError] = useState(false);
  const [previewInfo, setPreviewInfo] = useState(null);
  const [gasModal, setGasModal] = useState(false);
  const [gasInput, setGasInput] = useState(() => getGasUrlOverride());
  const [testingGas, setTestingGas] = useState(false);

  useEffect(() => {
    apiCall('auth_preview_accounts', {}, { token: '' })
      .then((res) => {
        if (res?.isLocalPreview) setPreviewInfo(res);
      })
      .catch(() => {});
  }, []);

  const activeSettings = previewInfo?.settings || settings;
  const logoSrc = imageSourceUrl(activeSettings?.logo_url);

  const isBackendIssue = (err) =>
    err?.code === 'BACKEND_NOT_CONFIGURED' ||
    String(err?.message || '').includes('GAS_WEBAPP_URL') ||
    String(err?.message || '').includes('Endpoint backend') ||
    String(err?.message || '').includes('Respon server');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBackendError(false);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setBackendError(isBackendIssue(err));
      setError(err.message || 'Username atau password salah.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveGasUrl = async (e) => {
    e.preventDefault();
    setTestingGas(true);
    try {
      await testGasEndpoint(gasInput);
      setGasUrlOverride(gasInput);
      setError('');
      setBackendError(false);
      setGasModal(false);
      toast.success('Koneksi Google Apps Script berhasil! Silakan login.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTestingGas(false);
    }
  };

  const quickLogin = async (u, p) => {
    setUsername(u);
    setPassword(p);
    setError('');
    setSubmitting(true);
    try {
      await login(u, p);
    } catch (err) {
      setError(err.message || 'Login cepat gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={() => onNavigateAuth('landing')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-emerald-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Beranda
        </button>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-white/90 shadow-soft p-7 sm:p-8"
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2EC985] to-teal-500 text-white flex items-center justify-center overflow-hidden shadow-sm">
              {logoSrc ? (
                <img
                  src={logoSrc}
                  alt="Logo"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    e.currentTarget.nextElementSibling.style.display = 'flex';
                  }}
                />
              ) : null}
              <div className={`${logoSrc ? 'hidden' : 'flex'} items-center justify-center w-full h-full`}>
                <GraduationCap className="w-6 h-6" />
              </div>
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-800 leading-tight">
                {activeSettings?.app_name || 'LMS SULTHAN'}
              </h1>
              <p className="text-xs text-slate-500">Masuk ke ruang belajar Anda</p>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {backendError && (
                <button
                  type="button"
                  onClick={() => setGasModal(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-100/60 font-bold text-[11px] transition-colors"
                >
                  <CloudCog className="w-3.5 h-3.5" />
                  Hubungkan URL Google Apps Script (/exec)
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Username atau Email</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username atau email"
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">Password</label>
                <button
                  type="button"
                  onClick={() => onNavigateAuth('reset')}
                  className="text-[11px] font-bold text-emerald-600 hover:underline inline-flex items-center gap-1"
                >
                  <KeyRound className="w-3 h-3" /> Lupa Password?
                </button>
              </div>
              <PasswordInput
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
              />
            </div>

            <Button type="submit" size="lg" loading={submitting} className="w-full">
              <span>Masuk</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 text-center">
            <span className="text-xs text-slate-500">Belum punya akun? </span>
            <button
              type="button"
              onClick={() => onNavigateAuth('register')}
              className="text-xs font-bold text-emerald-600 hover:underline inline-flex items-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5" /> Daftar via Akun Google
            </button>
          </div>

          {previewInfo?.isLocalPreview && (
            <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Quick Login Preview Lokal
              </div>
              <div className="grid grid-cols-2 gap-2">
                {previewInfo.teacher && (
                  <button
                    type="button"
                    onClick={() => quickLogin(previewInfo.teacher.username, 'admin123')}
                    className="p-2 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-left"
                  >
                    <div className="text-xs font-bold text-emerald-800">Dosen / Admin</div>
                    <div className="text-[10px] text-emerald-700 truncate">@{previewInfo.teacher.username}</div>
                  </button>
                )}
                {previewInfo.sampleStudents?.[0] && (
                  <button
                    type="button"
                    onClick={() =>
                      quickLogin(previewInfo.sampleStudents[0].username, previewInfo.sampleStudents[0].password)
                    }
                    className="p-2 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-left"
                  >
                    <div className="text-xs font-bold text-indigo-800">Mahasiswa</div>
                    <div className="text-[10px] text-indigo-700 truncate">{previewInfo.sampleStudents[0].name}</div>
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {/* Google Apps Script Backend Quick Connect Modal */}
      <Modal
        open={gasModal}
        onClose={() => setGasModal(false)}
        title="Hubungkan Backend Google Apps Script"
        subtitle="Tempel URL Web App (/exec) hasil deploy Google Apps Script Anda"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGasModal(false)}>
              Batal
            </Button>
            <Button type="submit" form="gasQuickForm" loading={testingGas}>
              Uji &amp; Simpan
            </Button>
          </>
        }
      >
        <form id="gasQuickForm" onSubmit={handleSaveGasUrl} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">URL Web App Google Apps Script</label>
            <input
              type="url"
              required
              value={gasInput}
              onChange={(e) => setGasInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 leading-relaxed">
            Untuk menghubungkan permanen bagi semua mahasiswa di Cloudflare Pages, tambahkan variabel{' '}
            <code className="font-bold">GAS_WEBAPP_URL</code> di <b>Cloudflare Pages -&gt; Settings -&gt; Variables and Secrets</b> lalu{' '}
            <b>Retry deployment</b>.
          </div>
        </form>
      </Modal>
    </div>
  );
}
