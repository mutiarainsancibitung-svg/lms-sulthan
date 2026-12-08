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

function sanitizeUser_(u) {
  if (!u) return null;
  var rawActive = u.is_active === '' || u.is_active === null || u.is_active === undefined ? 1 : Number(u.is_active);
  var verStatus = rawActive === -1 || String(u.verification_status || '') === 'pending' ? 'pending' : 'verified';
  return {
    id: Number(u.id),
    username: String(u.username || ''),
    name: String(u.name || ''),
    email: String(u.email || ''),
    student_no: String(u.student_no || ''),
    role: String(u.role || 'student'),
    is_active: rawActive,
    verification_status: verStatus,
    created_at: String(u.created_at || '')
  };
}
