/**
 * Autentikasi token stateless HMAC-SHA256 + verifikasi password legacy bcrypt & SHA-256.
 */
function bytesToHex_(bytes) {
  return bytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function hashPasswordV2_(plain) {
  var salt = Utilities.getUuid().replace(/-/g, '').slice(0, 24);
  var sig = Utilities.computeHmacSha256Signature(plain, salt);
  return '$sha256$' + salt + '$' + bytesToHex_(sig);
}

function verifyPassword_(plain, user) {
  if (!plain || !user) return false;
  var v2 = user.auth_v2_hash ? String(user.auth_v2_hash) : '';
  if (v2.indexOf('$sha256$') === 0) {
    var parts = v2.split('$');
    if (parts.length === 4) {
      var salt = parts[2];
      var expected = parts[3];
      var sig = bytesToHex_(Utilities.computeHmacSha256Signature(String(plain), salt));
      return sig === expected;
    }
  }
  if (user.password_hash) {
    return verifyBcryptLegacy_(plain, user.password_hash);
  }
  return false;
}

function signToken_(user) {
  var payload = {
    uid: Number(user.id),
    role: String(user.role),
    exp: Date.now() + LMS_CONFIG.TOKEN_TTL_MS
  };
  var jsonStr = JSON.stringify(payload);
  var b64 = Utilities.base64EncodeWebSafe(jsonStr).replace(/=+$/, '');
  var sigBytes = Utilities.computeHmacSha256Signature(b64, getTokenSecret_());
  var sig = Utilities.base64EncodeWebSafe(sigBytes).replace(/=+$/, '');
  return b64 + '.' + sig;
}

function verifyToken_(token) {
  if (!token || typeof token !== 'string' || token.indexOf('.') < 0) return null;
  var parts = token.split('.');
  var b64 = parts[0];
  var sig = parts[1];
  var expected = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(b64, getTokenSecret_())
  ).replace(/=+$/, '');
  if (sig !== expected) return null;
  try {
    var padLen = (4 - (b64.length % 4)) % 4;
    var padded = b64 + new Array(padLen + 1).join('=');
    var decoded = Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString('UTF-8');
    var payload = JSON.parse(decoded);
    if (!payload.uid || Date.now() > payload.exp) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

function isSuperAdmin_(u) {
  if (!u) return false;
  var r = String(u.role || '').toLowerCase();
  return r === 'admin' || r === 'super_admin' || (r === 'teacher' && String(u.username || '').toLowerCase() === 'admin');
}

function isStaffRole_(u) {
  if (!u) return false;
  var r = String(u.role || '').toLowerCase();
  return r === 'admin' || r === 'super_admin' || r === 'teacher';
}

function canManageOwned_(user, ownerId) {
  return isSuperAdmin_(user) || Number(ownerId) === Number(user && user.id);
}

function getManagedClassIdMap_(user, allClasses, allClassTeachers) {
  var map = {};
  if (!user) return map;
  var uid = Number(user.id);
  var superAdmin = isSuperAdmin_(user);
  (allClasses || []).forEach(function(c) {
    if (superAdmin || Number(c.teacher_id) === uid) map[Number(c.id)] = true;
  });
  if (!superAdmin) {
    (allClassTeachers || []).forEach(function(ct) {
      if (Number(ct.teacher_id) === uid) map[Number(ct.class_id)] = true;
    });
  }
  return map;
}

function canManageClass_(user, cls, allClassTeachers) {
  if (!user || !cls) return false;
  if (isSuperAdmin_(user)) return true;
  var uid = Number(user.id);
  if (Number(cls.teacher_id) === uid) return true;
  return (allClassTeachers || []).some(function(ct) {
    return Number(ct.class_id) === Number(cls.id) && Number(ct.teacher_id) === uid;
  });
}

function canManageStudent_(user, stu, allClasses, allMembers, allClassTeachers) {
  if (!user || !stu) return false;
  if (isSuperAdmin_(user)) return true;
  var uid = Number(user.id);
  if (Number(stu.created_by) === uid) return true;
  var myClassIds = getManagedClassIdMap_(user, allClasses, allClassTeachers);
  for (var j = 0; j < (allMembers || []).length; j++) {
    if (Number(allMembers[j].student_id) === Number(stu.id) && myClassIds[Number(allMembers[j].class_id)]) {
      return true;
    }
  }
  return false;
}

function sanitizeUser_(u) {
  if (!u) return null;
  var rawActive = u.is_active === '' || u.is_active === null || u.is_active === undefined ? 1 : Number(u.is_active);
  var verStatus = rawActive === -1 || String(u.verification_status || '') === 'pending' ? 'pending' : 'verified';
  var superAdmin = isSuperAdmin_(u);
  var rawRole = String(u.role || 'student').toLowerCase();
  var normRole = superAdmin ? 'admin' : (rawRole === 'teacher' ? 'teacher' : 'student');
  return {
    id: Number(u.id),
    username: String(u.username || ''),
    name: String(u.name || ''),
    email: String(u.email || ''),
    student_no: String(u.student_no || ''),
    role: normRole,
    is_super_admin: superAdmin,
    is_active: rawActive,
    verification_status: verStatus,
    created_by: u.created_by ? Number(u.created_by) : null,
    created_at: String(u.created_at || '')
  };
}
