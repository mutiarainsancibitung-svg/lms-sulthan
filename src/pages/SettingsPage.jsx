import React, { useState } from 'react';
import {
  Palette,
  KeyRound,
  UserCircle,
  Database,
  Download,
  Upload,
  CloudCog,
  CheckCircle2,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { FileDropzone } from '../components/ui/FileDropzone';
import { PasswordInput } from '../components/ui/PasswordInput';
import { useToast } from '../components/ui/ToastProvider';
import {
  getApiEndpoint,
  getGasUrlOverride,
  setGasUrlOverride,
} from '../utils/api';
import { isSuperAdmin, isTeacherRole, roleLabel } from '../utils/auth';

export function SettingsPage() {
  const { user, settings, data, mutate, refresh } = useLms();
  const toast = useToast();
  const isTeacher = isTeacherRole(user);
  const isAdmin = isSuperAdmin(user);
  const classCount = (data?.classes || []).length;
  const subCount = (data?.submissions || []).length;

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    student_no: user?.student_no || '',
    email: user?.email || '',
  });
  const [passForm, setPassForm] = useState({ old_password: '', new_password: '' });
  const [brandForm, setBrandForm] = useState({
    app_name: settings?.app_name || 'LMS SULTHAN',
    institution_name: settings?.institution_name || '',
    logo_url: settings?.logo_url || '',
    logoFile: null,
  });
  const [gasUrl, setGasUrl] = useState(getGasUrlOverride());
  const [busy, setBusy] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await mutate('profile_update', profileForm);
      toast.success('Profil Anda berhasil diperbarui.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await mutate('password_change', passForm);
      setPassForm({ old_password: '', new_password: '' });
      toast.success('Password berhasil diganti.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const saveBranding = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await mutate('settings_update', brandForm);
      toast.success('Identitas LMS diperbarui.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const exportBackupJson = async () => {
    setBusy(true);
    try {
      const backup = await mutate('backup_export', {});
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lms-sulthan-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Backup JSON lengkap (17 tabel) diunduh.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreJson = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const parsed = JSON.parse(await file.text());
      await mutate('backup_restore', { tables: parsed.tables || parsed });
      toast.success('Restore database berhasil!');
    } catch (err) {
      toast.error(err.message || 'Format backup tidak valid.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-800">
          {isAdmin
            ? 'Pengaturan & Integrasi Backend'
            : isTeacher
              ? 'Profil Guru / Dosen & Keamanan Akun'
              : 'Profil & Keamanan Akun'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          {isAdmin
            ? 'Atur identitas aplikasi, password, koneksi Google Apps Script, dan backup database.'
            : 'Perbarui data diri, nomor induk, kontak email, dan ganti password akun Anda.'}
        </p>
      </div>

      {/* Estudy Image 6 Profile Summary Strip */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2EC985] to-indigo-500 text-white text-xl font-extrabold flex items-center justify-center shadow-sm shrink-0">
            {(user?.name || 'U').charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-extrabold text-slate-800">{user?.name}</h2>
              <Badge tone="emerald">{roleLabel(user)}</Badge>
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              @{user?.username} · {user?.email || 'Email Google belum diatur'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-indigo-50 text-center">
            <div className="text-base font-extrabold text-indigo-700">{classCount}</div>
            <div className="text-[11px] font-semibold text-indigo-500">Kelas</div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-emerald-50 text-center">
            <div className="text-base font-extrabold text-emerald-700">{subCount}</div>
            <div className="text-[11px] font-semibold text-emerald-600">Pengumpulan</div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-5">
          {!isAdmin ? (
            <Card>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <UserCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">
                    {isTeacher ? 'Data Diri Guru / Dosen' : 'Data Diri Mahasiswa'}
                  </h3>
                  <p className="text-xs text-slate-500">Username ({user?.username}) dikelola oleh Super Admin.</p>
                </div>
              </div>
              <form onSubmit={saveProfile} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label>
                  <input
                    required
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isTeacher ? 'NIP / NIDN' : 'NIM / NIS'}
                    </label>
                    <input
                      value={profileForm.student_no}
                      onChange={(e) => setProfileForm({ ...profileForm, student_no: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Email Kontak</label>
                    <input
                      type="email"
                      required
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>
                <Button type="submit" loading={busy}>
                  Simpan Perubahan Profil
                </Button>
              </form>
            </Card>
          ) : (
            <Card>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">Identitas Aplikasi LMS</h3>
                  <p className="text-xs text-slate-500">Sesuaikan nama portal, instansi, dan logo.</p>
                </div>
              </div>
              <form onSubmit={saveBranding} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nama Aplikasi</label>
                  <input
                    required
                    value={brandForm.app_name}
                    onChange={(e) => setBrandForm({ ...brandForm, app_name: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nama Instansi / Prodi</label>
                  <input
                    required
                    value={brandForm.institution_name}
                    onChange={(e) => setBrandForm({ ...brandForm, institution_name: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">URL Logo (opsional)</label>
                  <input
                    type="url"
                    value={brandForm.logo_url}
                    onChange={(e) => setBrandForm({ ...brandForm, logo_url: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <FileDropzone
                  accept=".png,.jpg,.jpeg,.webp,.svg"
                  maxMb={4}
                  label="Atau Upload Logo Baru ke Drive"
                  helper="PNG/JPG/SVG (maks 4 MB)"
                  file={brandForm.logoFile}
                  onSelect={(f) => setBrandForm({ ...brandForm, logoFile: f })}
                  onClear={() => setBrandForm({ ...brandForm, logoFile: null })}
                />
                <div className="flex gap-2">
                  <Button type="submit" loading={busy}>
                    Simpan Identitas
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => mutate('settings_reset_identity').then(() => toast.success('Identitas direset.'))}
                  >
                    Reset Default
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {isAdmin && (
            <Card>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <CloudCog className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-800">Backend Google Apps Script</h3>
                    <p className="text-xs text-slate-500">Endpoint aktif: {getApiEndpoint()}</p>
                  </div>
                </div>
                <Badge tone={getApiEndpoint().startsWith('http') ? 'emerald' : 'blue'}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {getApiEndpoint().startsWith('http') ? 'Live GAS' : 'Local / Worker Proxy'}
                </Badge>
              </div>
              <div className="space-y-3">
                <input
                  type="url"
                  value={gasUrl}
                  onChange={(e) => setGasUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec (kosongkan untuk /api proxy)"
                  className="w-full px-3.5 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setGasUrlOverride(gasUrl);
                      toast.success('Endpoint backend disimpan. Memuat ulang data...');
                      refresh();
                    }}
                  >
                    Simpan &amp; Uji Koneksi
                  </Button>
                  {gasUrl && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setGasUrl('');
                        setGasUrlOverride('');
                        toast.info('Kembali ke endpoint default (/api).');
                      }}
                    >
                      Gunakan Default (/api)
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-5">
          <Card>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">Ganti Password</h3>
                <p className="text-xs text-slate-500">Minimal 8 karakter.</p>
              </div>
            </div>
            <form onSubmit={savePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password Lama</label>
                <PasswordInput
                  required
                  showLeftLock={false}
                  autoComplete="current-password"
                  value={passForm.old_password}
                  onChange={(e) => setPassForm({ ...passForm, old_password: e.target.value })}
                  placeholder="Masukkan password saat ini"
                  inputClassName="bg-white py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password Baru</label>
                <PasswordInput
                  minLength={8}
                  required
                  showLeftLock={false}
                  autoComplete="new-password"
                  value={passForm.new_password}
                  onChange={(e) => setPassForm({ ...passForm, new_password: e.target.value })}
                  placeholder="Minimal 8 karakter"
                  inputClassName="bg-white py-2"
                />
              </div>
              <Button type="submit" variant="primary" className="w-full" loading={busy}>
                Perbarui Password
              </Button>
            </form>
          </Card>

          {isAdmin && (
            <Card>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">Backup &amp; Restore Database</h3>
                  <p className="text-xs text-slate-500">Mencakup seluruh 17 tabel termasuk pengembalian tugas.</p>
                </div>
              </div>
              <div className="space-y-2.5">
                <Button variant="softPrimary" className="w-full" onClick={exportBackupJson} loading={busy}>
                  <Download className="w-4 h-4" />
                  Unduh Backup Lengkap (.json)
                </Button>
                <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-semibold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>Restore dari Backup JSON</span>
                  <input type="file" accept=".json" className="hidden" onChange={handleRestoreJson} />
                </label>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
