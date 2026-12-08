export function isSuperAdmin(user) {
  if (!user) return false;
  if (user.is_super_admin) return true;
  const role = String(user.role || '').toLowerCase();
  return (
    role === 'admin' ||
    role === 'super_admin' ||
    (role === 'teacher' && String(user.username || '').toLowerCase() === 'admin')
  );
}

export function isTeacherRole(user) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  return isSuperAdmin(user) || role === 'teacher';
}

export function roleLabel(userOrRole) {
  if (!userOrRole) return 'Mahasiswa';
  if (typeof userOrRole === 'object') {
    if (isSuperAdmin(userOrRole)) return 'Super Admin';
    return String(userOrRole.role || '').toLowerCase() === 'teacher' ? 'Guru / Dosen' : 'Mahasiswa';
  }
  const r = String(userOrRole).toLowerCase();
  if (r === 'admin' || r === 'super_admin') return 'Super Admin';
  if (r === 'teacher') return 'Guru / Dosen';
  return 'Mahasiswa';
}
