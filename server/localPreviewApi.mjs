import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const ROOT_DIR = process.cwd();
const SEED_PATH = path.join(ROOT_DIR, 'migration', 'lms-seed-data.json');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'local-db.json');
const DRIVE_DIR = path.join(DATA_DIR, 'local-drive');
const DRIVE_META_PATH = path.join(DATA_DIR, 'local-drive-meta.json');
const TOKEN_SECRET = 'lms-sulthan-local-preview-secret-key-v2';

function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DRIVE_DIR)) fs.mkdirSync(DRIVE_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    const seedRaw = fs.readFileSync(SEED_PATH, 'utf-8');
    const seed = JSON.parse(seedRaw);
    fs.writeFileSync(DB_PATH, JSON.stringify(seed.tables, null, 2), 'utf-8');
  }
  if (!fs.existsSync(DRIVE_META_PATH)) {
    fs.writeFileSync(DRIVE_META_PATH, JSON.stringify({}, null, 2), 'utf-8');
  }
}

function ensureDbDefaults(tables) {
  tables.discussions = tables.discussions || [];
  tables.password_resets = tables.password_resets || [];
  tables.class_teachers = tables.class_teachers || [];
  return tables;
}

function readDb() {
  ensureStorage();
  return ensureDbDefaults(JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')));
}

function writeDb(tables) {
  ensureStorage();
  fs.writeFileSync(DB_PATH, JSON.stringify(tables, null, 2), 'utf-8');
}

function readDriveMeta() {
  ensureStorage();
  return JSON.parse(fs.readFileSync(DRIVE_META_PATH, 'utf-8'));
}

function writeDriveMeta(meta) {
  fs.writeFileSync(DRIVE_META_PATH, JSON.stringify(meta, null, 2), 'utf-8');
}

function nowSql(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function nextId(rows) {
  if (!rows || rows.length === 0) return 1;
  return Math.max(...rows.map((r) => Number(r.id) || 0)) + 1;
}

function parseTs(str) {
  if (!str) return 0;
  const iso = str.includes('T') ? str : str.replace(' ', 'T');
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (v) => (v * Math.PI) / 180;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dp = toRad(lat2 - lat1);
  const dl = toRad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function signToken(user) {
  const payload = {
    uid: Number(user.id),
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [b64, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(b64).digest('base64url');
  if (sig !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf-8'));
    if (!payload.uid || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function verifyPassword(plain, user) {
  if (!plain) return false;
  if (user.auth_v2_hash && user.auth_v2_hash.startsWith('$sha256$')) {
    const [, , salt, digest] = user.auth_v2_hash.split('$');
    const calc = crypto.createHmac('sha256', salt).update(plain).digest('hex');
    return calc === digest;
  }
  if (user.password_hash) {
    const normalized = user.password_hash.replace(/^\$2y\$/, '$2a$');
    try {
      return bcrypt.compareSync(plain, normalized);
    } catch {
      return false;
    }
  }
  return false;
}

function hashPasswordV2(plain) {
  const salt = crypto.randomBytes(12).toString('hex');
  const digest = crypto.createHmac('sha256', salt).update(plain).digest('hex');
  return `$sha256$${salt}$${digest}`;
}

function isSuperAdminUser(u) {
  if (!u) return false;
  const r = String(u.role || '').toLowerCase();
  return r === 'admin' || r === 'super_admin' || (r === 'teacher' && String(u.username || '').toLowerCase() === 'admin');
}

function isStaffUser(u) {
  if (!u) return false;
  const r = String(u.role || '').toLowerCase();
  return r === 'admin' || r === 'super_admin' || r === 'teacher';
}

function canManageOwned(user, ownerId) {
  return isSuperAdminUser(user) || Number(ownerId) === Number(user?.id);
}

function getManagedClassIds(user, allClasses, allClassTeachers) {
  const set = new Set();
  if (!user) return set;
  const uid = Number(user.id);
  const superAdmin = isSuperAdminUser(user);
  for (const c of allClasses || []) {
    if (superAdmin || Number(c.teacher_id) === uid) set.add(Number(c.id));
  }
  if (!superAdmin) {
    for (const ct of allClassTeachers || []) {
      if (Number(ct.teacher_id) === uid) set.add(Number(ct.class_id));
    }
  }
  return set;
}

function canManageClass(user, cls, allClassTeachers) {
  if (!user || !cls) return false;
  if (isSuperAdminUser(user)) return true;
  const uid = Number(user.id);
  if (Number(cls.teacher_id) === uid) return true;
  return (allClassTeachers || []).some(
    (ct) => Number(ct.class_id) === Number(cls.id) && Number(ct.teacher_id) === uid
  );
}

function canManageStudent(user, stu, allClasses, allMembers, allClassTeachers) {
  if (!user || !stu) return false;
  if (isSuperAdminUser(user)) return true;
  const uid = Number(user.id);
  if (Number(stu.created_by) === uid) return true;
  const myClassIds = getManagedClassIds(user, allClasses, allClassTeachers);
  return (allMembers || []).some(
    (cm) => Number(cm.student_id) === Number(stu.id) && myClassIds.has(Number(cm.class_id))
  );
}

function sanitizeUser(u) {
  if (!u) return null;
  const rawActive = u.is_active === '' || u.is_active === null || u.is_active === undefined ? 1 : Number(u.is_active);
  const verification_status = rawActive === -1 || u.verification_status === 'pending' ? 'pending' : 'verified';
  const superAdmin = isSuperAdminUser(u);
  const rawRole = String(u.role || 'student').toLowerCase();
  const normRole = superAdmin ? 'admin' : rawRole === 'teacher' ? 'teacher' : 'student';
  return {
    id: Number(u.id),
    username: u.username,
    name: u.name,
    email: u.email || '',
    student_no: u.student_no || '',
    role: normRole,
    is_super_admin: superAdmin,
    is_active: rawActive,
    verification_status,
    created_by: u.created_by ? Number(u.created_by) : null,
    created_at: u.created_at || '',
  };
}

function settingsMap(db) {
  const out = {
    app_name: 'LMS SULTHAN',
    institution_name: 'PGMI - UIN Syarif Hidayatullah Jakarta',
    logo_url: '',
  };
  for (const row of db.settings || []) {
    if (row.key && !String(row.key).startsWith('_')) {
      out[row.key] = row.value ?? '';
    }
  }
  return out;
}

function setSetting(db, key, value) {
  const existing = db.settings.find((s) => s.key === key);
  if (existing) existing.value = String(value);
  else db.settings.push({ key, value: String(value) });
}

function sanitizeSegment(text, maxLen = 90) {
  const clean = String(text || '')
    .replace(/[\\/:*?"<>|#%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Umum';
  return clean.length > maxLen ? clean.slice(0, maxLen).trim() : clean;
}

function formatClassFolderName(cls, fallbackCode = 'Kelas Umum') {
  if (cls && (cls.code || cls.name)) {
    const code = String(cls.code || '').trim();
    const name = String(cls.name || '').trim();
    if (code && name) {
      if (name.toUpperCase().startsWith(code.toUpperCase())) {
        return sanitizeSegment(name, 90);
      }
      return sanitizeSegment(`${code} - ${name}`, 90);
    }
    return sanitizeSegment(name || code, 90);
  }
  return sanitizeSegment(fallbackCode, 90);
}

function saveLocalDriveFile(fileObj, pathOrHint = ['uploads'], extraPaths = []) {
  if (!fileObj || !fileObj.base64 || !fileObj.name) {
    throw new Error('Data file upload tidak lengkap.');
  }
  const cleanBase64 = fileObj.base64.includes(',') ? fileObj.base64.split(',')[1] : fileObj.base64;
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length > 20 * 1024 * 1024) {
    throw new Error('Ukuran file maksimal 20 MB.');
  }
  const rawSegments = Array.isArray(pathOrHint)
    ? pathOrHint
    : String(pathOrHint || 'uploads').split('/');
  const cleanSegments = rawSegments.map((s) => sanitizeSegment(s, 90)).filter(Boolean);
  if (cleanSegments.length === 0) cleanSegments.push('Umum');

  const targetDir = path.join(DRIVE_DIR, ...cleanSegments);
  fs.mkdirSync(targetDir, { recursive: true });

  const fileId = `local_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
  const safeName = fileObj.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storedName = `${fileId}_${safeName}`;
  const relPath = [...cleanSegments, storedName].join('/');
  fs.writeFileSync(path.join(targetDir, storedName), buffer);

  if (Array.isArray(extraPaths) && extraPaths.length > 0) {
    for (const altSegs of extraPaths) {
      if (!Array.isArray(altSegs) || altSegs.length === 0) continue;
      const altClean = altSegs.map((s) => sanitizeSegment(s, 90)).filter(Boolean);
      const altDir = path.join(DRIVE_DIR, ...altClean);
      fs.mkdirSync(altDir, { recursive: true });
      fs.writeFileSync(path.join(altDir, storedName), buffer);
    }
  }

  const meta = readDriveMeta();
  meta[fileId] = {
    id: fileId,
    storedName,
    relPath,
    name: fileObj.name,
    mimeType: fileObj.mimeType || 'application/octet-stream',
    size: buffer.length,
    folder: cleanSegments.join(' / '),
    uploadedAt: nowSql(),
  };
  writeDriveMeta(meta);

  return {
    drive_file_id: fileId,
    file_name: fileObj.name,
    file_mime: fileObj.mimeType || 'application/octet-stream',
    file_size: buffer.length,
    folder_path: cleanSegments.join(' / '),
    url: `/api/drive/${fileId}`,
  };
}

function addNotification(db, { user_id, event_key, title, message, action_url = '', dedupe_key = null }) {
  if (dedupe_key) {
    const dup = db.notifications.find(
      (n) => Number(n.user_id) === Number(user_id) && n.dedupe_key === dedupe_key
    );
    if (dup) return false;
  }
  db.notifications.push({
    id: nextId(db.notifications),
    user_id: Number(user_id),
    event_key,
    dedupe_key,
    title,
    message,
    action_url,
    is_read: 0,
    created_at: nowSql(),
  });
  return true;
}

function notifyClassStudents(db, classIds, event_key, title, message, action_url = '', dedupePrefix = null) {
  const classSet = new Set(classIds.map(Number));
  const studentIds = new Set(
    db.class_members
      .filter((cm) => classSet.has(Number(cm.class_id)))
      .map((cm) => Number(cm.student_id))
  );
  let count = 0;
  for (const sid of studentIds) {
    const student = db.users.find((u) => Number(u.id) === sid && u.role === 'student' && Number(u.is_active) === 1);
    if (!student) continue;
    const dkey = dedupePrefix ? `${dedupePrefix}:${sid}` : null;
    if (addNotification(db, { user_id: sid, event_key, title, message, action_url, dedupe_key: dkey })) {
      count += 1;
    }
  }
  return count;
}

function autoFinalizeExpiredSessions(db) {
  const now = Date.now();
  let changed = false;
  for (const session of db.attendance_sessions) {
    if (session.status === 'active' && parseTs(session.close_at) > 0 && now > parseTs(session.close_at)) {
      const members = db.class_members.filter((cm) => Number(cm.class_id) === Number(session.class_id));
      for (const m of members) {
        const student = db.users.find(
          (u) => Number(u.id) === Number(m.student_id) && u.role === 'student' && Number(u.is_active) === 1
        );
        if (!student) continue;
        const hasAtt = db.attendances.some(
          (a) => Number(a.session_id) === Number(session.id) && Number(a.student_id) === Number(student.id)
        );
        if (!hasAtt) {
          db.attendances.push({
            id: nextId(db.attendances),
            session_id: Number(session.id),
            student_id: Number(student.id),
            status: 'alpha',
            latitude: null,
            longitude: null,
            distance_m: null,
            note: 'Tidak mengisi presensi sampai sesi ditutup',
            source: 'system',
            marked_by: null,
            marked_at: nowSql(),
          });
        }
      }
      session.status = 'closed';
      session.closed_at = session.closed_at || nowSql();
      changed = true;
    }
  }
  if (changed) writeDb(db);
}

function buildBootstrap(db, user) {
  autoFinalizeExpiredSessions(db);
  const uid = Number(user.id);
  const settings = settingsMap(db);

  if (isStaffUser(user)) {
    const superAdmin = isSuperAdminUser(user);
    const classIds = getManagedClassIds(user, db.classes, db.class_teachers);
    const classes = superAdmin ? db.classes : db.classes.filter((c) => classIds.has(Number(c.id)));
    const class_teachers = superAdmin
      ? db.class_teachers || []
      : (db.class_teachers || []).filter((ct) => classIds.has(Number(ct.class_id)) || Number(ct.teacher_id) === uid);
    const myMemberStudentIds = new Set(
      db.class_members.filter((cm) => classIds.has(Number(cm.class_id))).map((cm) => Number(cm.student_id))
    );
    const allStuSanitized = db.users.filter((u) => u.role === 'student').map(sanitizeUser);
    const pendingIds = new Set();
    const pending_students = [];
    const students = [];
    for (const s of allStuSanitized) {
      const sidNum = Number(s.id);
      const reqCids = db.class_members
        .filter((cm) => Number(cm.student_id) === sidNum)
        .map((cm) => Number(cm.class_id));
      if (s.verification_status === 'pending') {
        pendingIds.add(sidNum);
        const canSeePending =
          superAdmin || Number(s.created_by) === uid || reqCids.some((rcid) => classIds.has(rcid));
        if (canSeePending) {
          s.requested_class_ids = reqCids;
          pending_students.push(s);
        }
      } else {
        const canSeeActive = superAdmin || myMemberStudentIds.has(sidNum) || Number(s.created_by) === uid;
        if (canSeeActive) {
          students.push(s);
        }
      }
    }
    const class_members = db.class_members.filter(
      (cm) => classIds.has(Number(cm.class_id)) && !pendingIds.has(Number(cm.student_id))
    );

    const linkedAnnIds = new Set(
      db.announcement_classes.filter((ac) => classIds.has(Number(ac.class_id))).map((ac) => Number(ac.announcement_id))
    );
    const announcements = superAdmin
      ? db.announcements
      : db.announcements.filter((a) => Number(a.teacher_id) === uid || linkedAnnIds.has(Number(a.id)));
    const annIds = new Set(announcements.map((a) => Number(a.id)));
    const announcement_classes = superAdmin
      ? db.announcement_classes
      : db.announcement_classes.filter((ac) => annIds.has(Number(ac.announcement_id)));

    const linkedMatIds = new Set(
      db.material_classes.filter((mc) => classIds.has(Number(mc.class_id))).map((mc) => Number(mc.material_id))
    );
    const materials = superAdmin
      ? db.materials
      : db.materials.filter((m) => Number(m.teacher_id) === uid || linkedMatIds.has(Number(m.id)));
    const matIds = new Set(materials.map((m) => Number(m.id)));
    const material_classes = superAdmin
      ? db.material_classes
      : db.material_classes.filter((mc) => matIds.has(Number(mc.material_id)));

    const linkedAssignIds = new Set(
      db.assignment_classes.filter((ac) => classIds.has(Number(ac.class_id))).map((ac) => Number(ac.assignment_id))
    );
    const assignments = superAdmin
      ? db.assignments
      : db.assignments.filter((a) => Number(a.teacher_id) === uid || linkedAssignIds.has(Number(a.id)));
    const assignIds = new Set(assignments.map((a) => Number(a.id)));
    const assignment_classes = superAdmin
      ? db.assignment_classes
      : db.assignment_classes.filter((ac) => assignIds.has(Number(ac.assignment_id)));
    const submissions = superAdmin
      ? db.submissions
      : db.submissions.filter((s) => assignIds.has(Number(s.assignment_id)));
    const assignment_returns = superAdmin
      ? db.assignment_returns
      : db.assignment_returns.filter((r) => assignIds.has(Number(r.assignment_id)));

    const meeting_templates = superAdmin
      ? db.meeting_templates
      : db.meeting_templates.filter((t) => Number(t.teacher_id) === uid);
    const meetings = superAdmin
      ? db.meetings
      : db.meetings.filter((m) => Number(m.teacher_id) === uid || classIds.has(Number(m.class_id)));
    const attendance_sessions = superAdmin
      ? db.attendance_sessions
      : db.attendance_sessions.filter((s) => Number(s.teacher_id) === uid || classIds.has(Number(s.class_id)));
    const sessionIds = new Set(attendance_sessions.map((s) => Number(s.id)));
    const attendances = superAdmin
      ? db.attendances
      : db.attendances.filter((a) => sessionIds.has(Number(a.session_id)));
    const notifications = db.notifications
      .filter((n) => Number(n.user_id) === uid)
      .sort((a, b) => parseTs(b.created_at) - parseTs(a.created_at))
      .slice(0, 200);
    const discussions = superAdmin
      ? db.discussions || []
      : (db.discussions || []).filter(
          (d) => classIds.has(Number(d.class_id)) || Number(d.sender_id) === uid || Number(d.recipient_id) === uid
        );
    const managed_users = superAdmin ? db.users.map(sanitizeUser) : [];
    const teachers = superAdmin ? db.users.filter(isStaffUser).map(sanitizeUser) : [];

    return {
      user: sanitizeUser(user),
      settings,
      classes,
      class_teachers,
      class_members,
      students,
      pending_students,
      participants: students,
      managed_users,
      teachers,
      announcements,
      announcement_classes,
      materials,
      material_classes,
      assignments,
      assignment_classes,
      submissions,
      assignment_returns,
      meeting_templates,
      meetings,
      attendance_sessions,
      attendances,
      notifications,
      discussions,
    };
  }

  // Student scoped data
  const myMemberships = db.class_members.filter((cm) => Number(cm.student_id) === uid);
  const myClassIds = new Set(myMemberships.map((cm) => Number(cm.class_id)));
  const classes = db.classes.filter((c) => myClassIds.has(Number(c.id)));
  const class_members = db.class_members.filter((cm) => myClassIds.has(Number(cm.class_id)));

  const announcement_classes = db.announcement_classes.filter((ac) => myClassIds.has(Number(ac.class_id)));
  const annIds = new Set(announcement_classes.map((ac) => Number(ac.announcement_id)));
  const announcements = db.announcements.filter((a) => annIds.has(Number(a.id)));

  const material_classes = db.material_classes.filter((mc) => myClassIds.has(Number(mc.class_id)));
  const matIds = new Set(material_classes.map((mc) => Number(mc.material_id)));
  const materials = db.materials.filter((m) => matIds.has(Number(m.id)));

  const assignment_classes = db.assignment_classes.filter((ac) => myClassIds.has(Number(ac.class_id)));
  const assignIds = new Set(assignment_classes.map((ac) => Number(ac.assignment_id)));
  const assignments = db.assignments.filter((a) => assignIds.has(Number(a.id)));
  const submissions = db.submissions.filter(
    (s) => Number(s.student_id) === uid && assignIds.has(Number(s.assignment_id))
  );
  const assignment_returns = db.assignment_returns.filter(
    (r) => Number(r.student_id) === uid && assignIds.has(Number(r.assignment_id))
  );

  const meetings = db.meetings.filter((m) => myClassIds.has(Number(m.class_id)) && m.status === 'released');
  const meetingIds = new Set(meetings.map((m) => Number(m.id)));
  const attendance_sessions = db.attendance_sessions.filter(
    (s) => myClassIds.has(Number(s.class_id)) && meetingIds.has(Number(s.meeting_id))
  );
  const sessionIds = new Set(attendance_sessions.map((s) => Number(s.id)));
  const attendances = db.attendances.filter(
    (a) => Number(a.student_id) === uid && sessionIds.has(Number(a.session_id))
  );
  const notifications = db.notifications
    .filter((n) => Number(n.user_id) === uid)
    .sort((a, b) => parseTs(b.created_at) - parseTs(a.created_at))
    .slice(0, 200);

  // Include teacher & classmate display profiles without exposing passwords/secrets
  const peerIds = new Set([
    ...classes.map((c) => Number(c.teacher_id)),
    ...class_members.map((cm) => Number(cm.student_id)),
  ]);
  const participants = db.users
    .filter((u) => peerIds.has(Number(u.id)) && Number(u.is_active ?? 1) === 1)
    .map((u) => ({
      id: Number(u.id),
      name: u.name,
      role: isSuperAdminUser(u) ? 'admin' : u.role,
      student_no: u.student_no || '',
    }));
  const discussions = (db.discussions || []).filter(
    (d) => myClassIds.has(Number(d.class_id)) || Number(d.sender_id) === uid || Number(d.recipient_id) === uid
  );

  return {
    user: sanitizeUser(user),
    settings,
    classes,
    class_members,
    students: participants,
    participants,
    announcements,
    announcement_classes,
    materials,
    material_classes,
    assignments,
    assignment_classes,
    submissions,
    assignment_returns,
    meeting_templates: [],
    meetings,
    attendance_sessions,
    attendances,
    notifications,
    discussions,
  };
}

function handleAction(action, body) {
  const db = readDb();
  const payload = body?.payload || {};

  if (action === 'health') {
    return { ok: true, data: { mode: 'local-preview', status: 'healthy', timestamp: nowSql() } };
  }

  if (action === 'landing_stats') {
    return {
      ok: true,
      data: {
        settings: settingsMap(db),
        stats: {
          classes: db.classes.length,
          students: db.users.filter((u) => u.role === 'student' && Number(u.is_active ?? 1) === 1).length,
          materials: db.materials.length,
          assignments: db.assignments.length,
        },
        featuredClasses: db.classes.slice(0, 4).map((c) => ({
          id: Number(c.id),
          name: c.name,
          code: c.code,
        })),
        classes: db.classes.map((c) => ({
          id: Number(c.id),
          name: c.name,
          code: c.code,
        })),
      },
    };
  }

  if (action === 'auth_register' || action === 'auth_google_signin') {
    const email = String(payload.email || payload.google_email || '').trim().toLowerCase();
    const name = String(payload.name || payload.google_name || '').trim();
    const studentNo = String(payload.student_no || '').trim();
    const classId = Number(payload.class_id || 0);
    const classCode = String(payload.class_code || '').trim().toUpperCase();
    const password = String(payload.password || '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: 'Masukkan alamat email yang valid.' };
    }
    if (!name) {
      return { ok: false, error: 'Nama lengkap wajib diisi.' };
    }
    if (password.length < 8) {
      return { ok: false, error: 'Password minimal 8 karakter.' };
    }

    const existingUser = db.users.find((u) => String(u.email || '').toLowerCase() === email);
    if (existingUser) {
      if (Number(existingUser.is_active) === -1 || existingUser.verification_status === 'pending') {
        return { ok: false, error: 'Email ini sudah mendaftar dan sedang menunggu verifikasi Dosen/Admin.' };
      }
      return { ok: false, error: 'Email sudah terdaftar di LMS. Silakan masuk atau gunakan Lupa Password.' };
    }

    let targetCls = null;
    if (classId > 0) {
      targetCls = db.classes.find((c) => Number(c.id) === classId);
      if (!targetCls) return { ok: false, error: 'Kelas yang dipilih tidak ditemukan.' };
    } else if (classCode) {
      targetCls = db.classes.find((c) => c.code.toUpperCase() === classCode);
      if (!targetCls) {
        return { ok: false, error: `Kode kelas "${classCode}" tidak ditemukan. Kosongkan atau periksa kembali.` };
      }
    }

    const rawUsername = email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '');
    let username = rawUsername || `user${Date.now()}`;
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      username = `${username}_${Math.floor(100 + Math.random() * 899)}`;
    }
    const newId = nextId(db.users);
    const newUser = {
      id: newId,
      username,
      password_hash: bcrypt.hashSync(password, 10),
      auth_v2_hash: hashPasswordV2(password),
      initial_password: null,
      name,
      email,
      student_no: studentNo,
      role: 'student',
      is_active: -1,
      verification_status: 'pending',
      created_at: nowSql(),
    };
    db.users.push(newUser);

    if (targetCls) {
      db.class_members.push({ class_id: Number(targetCls.id), student_id: newId, joined_at: nowSql() });
    }

    const teacherRow = targetCls
      ? db.users.find((u) => Number(u.id) === Number(targetCls.teacher_id))
      : db.users.find((u) => isSuperAdminUser(u) || isStaffUser(u));
    if (teacherRow) {
      const clsInfo = targetCls ? `Memilih kelas ${targetCls.code} - ${targetCls.name}` : 'Belum memilih kelas';
      addNotification(db, {
        user_id: Number(teacherRow.id),
        event_key: 'student.registered',
        title: `Pendaftar Baru Menunggu Verifikasi: ${name}`,
        message: `${clsInfo}. Verifikasi melalui menu Mahasiswa.`,
        action_url: '/students',
      });
    }

    writeDb(db);
    return {
      ok: true,
      data: {
        pendingVerification: true,
        username,
        email,
        name,
        className: targetCls ? `${targetCls.code} · ${targetCls.name}` : '',
      },
    };
  }

  if (action === 'auth_request_reset') {
    const email = String(payload.email || '').trim().toLowerCase();
    if (!email) return { ok: false, error: 'Masukkan alamat Akun Google yang terdaftar.' };
    const user = db.users.find((u) => String(u.email || '').toLowerCase() === email && Number(u.is_active ?? 1) === 1);
    if (!user) {
      return { ok: false, error: 'Akun Google tersebut tidak ditemukan di database LMS.' };
    }
    const otp = String(Math.floor(100000 + Math.random() * 899999));
    const expires = nowSql(new Date(Date.now() + 15 * 60 * 1000));
    db.password_resets.push({
      id: nextId(db.password_resets),
      user_id: Number(user.id),
      email,
      otp,
      expires_at: expires,
      used: 0,
      created_at: nowSql(),
    });
    writeDb(db);
    return {
      ok: true,
      data: {
        sent: true,
        userName: user.name,
        username: user.username,
        email,
        previewOtp: otp, // Local preview only
      },
    };
  }

  if (action === 'auth_confirm_reset') {
    const email = String(payload.email || '').trim().toLowerCase();
    const otp = String(payload.otp || '').trim();
    const newPass = String(payload.new_password || '');
    const googleBypass = Boolean(payload.google_verified);
    if (!email || newPass.length < 8) {
      return { ok: false, error: 'Email Google valid dan password baru minimal 8 karakter wajib diisi.' };
    }
    const user = db.users.find((u) => String(u.email || '').toLowerCase() === email && Number(u.is_active ?? 1) === 1);
    if (!user) return { ok: false, error: 'Akun tidak ditemukan.' };

    if (!googleBypass) {
      const resetRow = [...(db.password_resets || [])]
        .reverse()
        .find((r) => r.email === email && r.otp === otp && Number(r.used) === 0);
      if (!resetRow) return { ok: false, error: 'Kode OTP tidak valid atau sudah digunakan.' };
      if (parseTs(resetRow.expires_at) < Date.now()) {
        return { ok: false, error: 'Kode OTP sudah kedaluwarsa. Minta kode baru.' };
      }
      resetRow.used = 1;
    }

    user.auth_v2_hash = hashPasswordV2(newPass);
    user.password_hash = bcrypt.hashSync(newPass, 10);
    if (user.role === 'student') user.initial_password = null;
    writeDb(db);
    return { ok: true, data: { message: 'Password berhasil direset! Silakan login dengan password baru Anda.', username: user.username } };
  }

  if (action === 'auth_preview_accounts') {
    const teacher = db.users.find((u) => isSuperAdminUser(u)) || db.users.find((u) => isStaffUser(u));
    const sampleStudents = db.users
      .filter((u) => u.role === 'student' && Number(u.is_active) === 1 && u.initial_password)
      .slice(0, 5)
      .map((u) => {
        const clsIds = db.class_members.filter((cm) => Number(cm.student_id) === Number(u.id)).map((cm) => Number(cm.class_id));
        const clsNames = db.classes.filter((c) => clsIds.includes(Number(c.id))).map((c) => c.code);
        return {
          id: Number(u.id),
          name: u.name,
          username: u.username,
          student_no: u.student_no,
          password: u.initial_password,
          classes: clsNames.join(', '),
        };
      });
    return {
      ok: true,
      data: {
        isLocalPreview: true,
        settings: settingsMap(db),
        teacher: teacher ? { username: teacher.username, name: teacher.name, hint: 'admin123 (default)' } : null,
        sampleStudents,
      },
    };
  }

  if (action === 'auth_login') {
    const username = String(payload.username || '').trim().toLowerCase();
    const password = String(payload.password || '');
    let user = db.users.find((u) => String(u.username || '').toLowerCase() === username);
    if (!user && username.includes('@')) {
      user = db.users.find((u) => String(u.email || '').toLowerCase() === username);
    }
    if (!user || !verifyPassword(password, user)) {
      return { ok: false, error: 'Username atau password salah.' };
    }
    if (Number(user.is_active) === -1 || user.verification_status === 'pending') {
      return { ok: false, error: 'Akun Anda sedang menunggu verifikasi Dosen/Admin.' };
    }
    if (Number(user.is_active ?? 1) !== 1) {
      return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh admin.' };
    }
    if (!user.auth_v2_hash) {
      user.auth_v2_hash = hashPasswordV2(password);
      writeDb(db);
    }
    const token = signToken(user);
    return { ok: true, data: { token, ...buildBootstrap(db, user) } };
  }

  // Protected routes
  const claims = verifyToken(body?.token);
  if (!claims) {
    return { ok: false, status: 401, error: 'Sesi berakhir atau token tidak valid. Silakan login kembali.' };
  }
  const currentUser = db.users.find((u) => Number(u.id) === Number(claims.uid) && Number(u.is_active ?? 1) === 1);
  if (!currentUser) {
    return { ok: false, status: 401, error: 'Akun tidak aktif atau tidak ditemukan.' };
  }

  const requireTeacher = () => {
    if (!isStaffUser(currentUser)) throw new Error('Akses khusus dosen/admin.');
  };

  const requireSuperAdmin = () => {
    if (!isSuperAdminUser(currentUser)) throw new Error('Akses khusus Super Admin.');
  };

  const myManagedClassIds = getManagedClassIds(currentUser, db.classes, db.class_teachers);
  const canAccessAssignment = (aid, ownerId) =>
    canManageOwned(currentUser, ownerId) ||
    db.assignment_classes.some(
      (ac) => Number(ac.assignment_id) === Number(aid) && myManagedClassIds.has(Number(ac.class_id))
    );
  const canAccessMaterial = (mid, ownerId) =>
    canManageOwned(currentUser, ownerId) ||
    db.material_classes.some(
      (mc) => Number(mc.material_id) === Number(mid) && myManagedClassIds.has(Number(mc.class_id))
    );
  const canAccessAnnouncement = (aid, ownerId) =>
    canManageOwned(currentUser, ownerId) ||
    db.announcement_classes.some(
      (ac) => Number(ac.announcement_id) === Number(aid) && myManagedClassIds.has(Number(ac.class_id))
    );
  const canAccessClassItem = (cid, ownerId) =>
    canManageOwned(currentUser, ownerId) || myManagedClassIds.has(Number(cid));

  if (action === 'bootstrap_data' || action === 'auth_me') {
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'profile_update') {
    const name = String(payload.name || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const student_no = String(payload.student_no || '').trim();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Nama lengkap dan format email valid wajib diisi.');
    }
    const dup = db.users.find((u) => u.email?.toLowerCase() === email && Number(u.id) !== Number(currentUser.id));
    if (dup) throw new Error('Email sudah digunakan oleh akun lain.');
    currentUser.name = name;
    currentUser.email = email;
    currentUser.student_no = student_no;
    writeDb(db);
    return { ok: true, data: { user: sanitizeUser(currentUser) } };
  }

  if (action === 'password_change') {
    const oldPass = String(payload.old_password || '');
    const newPass = String(payload.new_password || '');
    if (!verifyPassword(oldPass, currentUser)) throw new Error('Password lama salah.');
    if (newPass.length < 8) throw new Error('Password baru minimal 8 karakter.');
    currentUser.auth_v2_hash = hashPasswordV2(newPass);
    currentUser.password_hash = bcrypt.hashSync(newPass, 10);
    if (currentUser.role === 'student') currentUser.initial_password = null;
    writeDb(db);
    return { ok: true, data: { message: 'Password berhasil diperbarui.' } };
  }

  if (action === 'notifications_mark_read') {
    if (payload.all) {
      db.notifications.forEach((n) => {
        if (Number(n.user_id) === Number(currentUser.id)) n.is_read = 1;
      });
    } else if (payload.id) {
      const n = db.notifications.find(
        (item) => Number(item.id) === Number(payload.id) && Number(item.user_id) === Number(currentUser.id)
      );
      if (n) n.is_read = 1;
    }
    writeDb(db);
    return { ok: true, data: { notifications: buildBootstrap(db, currentUser).notifications } };
  }

  if (action === 'settings_update') {
    requireSuperAdmin();
    const appName = String(payload.app_name || '').trim();
    const instName = String(payload.institution_name || '').trim();
    let logoUrl = String(payload.logo_url || '').trim();
    if (payload.logoFile) {
      const saved = saveLocalDriveFile(payload.logoFile, ['Pengaturan LMS', 'Logo Aplikasi']);
      logoUrl = saved.url;
    }
    if (!appName || !instName) throw new Error('Nama aplikasi dan instansi wajib diisi.');
    setSetting(db, 'app_name', appName);
    setSetting(db, 'institution_name', instName);
    if (logoUrl) setSetting(db, 'logo_url', logoUrl);
    writeDb(db);
    return { ok: true, data: { settings: settingsMap(db) } };
  }

  if (action === 'settings_reset_identity') {
    requireSuperAdmin();
    setSetting(db, 'app_name', 'LMS SULTHAN');
    setSetting(db, 'institution_name', 'PGMI - UIN Syarif Hidayatullah Jakarta');
    setSetting(db, 'logo_url', 'https://drive.google.com/file/d/1Iw4pWQppS-EAzGsstrWSGmOykBzi-bzr/view?usp=sharing');
    writeDb(db);
    return { ok: true, data: { settings: settingsMap(db) } };
  }

  if (action === 'class_save') {
    requireTeacher();
    const id = payload.id ? Number(payload.id) : 0;
    const name = String(payload.name || '').trim();
    const code = String(payload.code || '').trim().toUpperCase();
    const description = String(payload.description || '').trim();
    const theme_color = String(payload.theme_color || '#2563eb').trim();
    let logo_url = String(payload.logo_url || '').trim();
    let background_url = String(payload.background_url || '').trim();
    if (!name || !code) throw new Error('Nama dan kode kelas wajib diisi.');
    const classFolder = formatClassFolderName({ code, name }, code);
    if (payload.logoFile) logo_url = saveLocalDriveFile(payload.logoFile, [classFolder, 'Branding Kelas', 'Logo']).url;
    if (payload.backgroundFile) background_url = saveLocalDriveFile(payload.backgroundFile, [classFolder, 'Branding Kelas', 'Banner']).url;

    const dupCode = db.classes.find((c) => c.code.toUpperCase() === code && Number(c.id) !== id);
    if (dupCode) throw new Error('Kode kelas sudah digunakan.');

    const requestedTeacherId =
      isSuperAdminUser(currentUser) && payload.teacher_id ? Number(payload.teacher_id) : Number(currentUser.id);
    if (id) {
      const cls = db.classes.find((c) => Number(c.id) === id && canManageClass(currentUser, c, db.class_teachers));
      if (!cls) throw new Error('Kelas tidak ditemukan atau Anda tidak memiliki akses.');
      Object.assign(cls, { name, code, description, theme_color, logo_url, background_url });
      if (isSuperAdminUser(currentUser) && payload.teacher_id) cls.teacher_id = requestedTeacherId;
    } else {
      db.classes.push({
        id: nextId(db.classes),
        teacher_id: requestedTeacherId,
        name,
        code,
        description,
        theme_color,
        logo_url,
        background_url,
        created_at: nowSql(),
      });
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'class_delete') {
    requireTeacher();
    const cid = Number(payload.id);
    const cls = db.classes.find((c) => Number(c.id) === cid && canManageClass(currentUser, c, db.class_teachers));
    if (!cls) throw new Error('Kelas tidak ditemukan atau Anda tidak memiliki akses.');
    notifyClassStudents(
      db,
      [cid],
      'class.deleted',
      `Kelas dihapus: ${cls.name}`,
      'Pengajar telah menghapus kelas ini dari LMS.',
      '/classes'
    );
    db.classes = db.classes.filter((c) => Number(c.id) !== cid);
    db.class_teachers = (db.class_teachers || []).filter((ct) => Number(ct.class_id) !== cid);
    db.class_members = db.class_members.filter((cm) => Number(cm.class_id) !== cid);
    db.announcement_classes = db.announcement_classes.filter((ac) => Number(ac.class_id) !== cid);
    db.material_classes = db.material_classes.filter((mc) => Number(mc.class_id) !== cid);
    db.assignment_classes = db.assignment_classes.filter((ac) => Number(ac.class_id) !== cid);
    const removedMeetings = new Set(db.meetings.filter((m) => Number(m.class_id) === cid).map((m) => Number(m.id)));
    db.meetings = db.meetings.filter((m) => Number(m.class_id) !== cid);
    const removedSessions = new Set(
      db.attendance_sessions.filter((s) => Number(s.class_id) === cid || removedMeetings.has(Number(s.meeting_id))).map((s) => Number(s.id))
    );
    db.attendance_sessions = db.attendance_sessions.filter((s) => !removedSessions.has(Number(s.id)));
    db.attendances = db.attendances.filter((a) => !removedSessions.has(Number(a.session_id)));
    // Clean orphaned announcements/materials/assignments
    const usedAnn = new Set(db.announcement_classes.map((ac) => Number(ac.announcement_id)));
    db.announcements = db.announcements.filter((a) => usedAnn.has(Number(a.id)));
    const usedMat = new Set(db.material_classes.map((mc) => Number(mc.material_id)));
    db.materials = db.materials.filter((m) => usedMat.has(Number(m.id)));
    const usedAss = new Set(db.assignment_classes.map((ac) => Number(ac.assignment_id)));
    db.assignments = db.assignments.filter((a) => usedAss.has(Number(a.id)));
    db.submissions = db.submissions.filter((s) => usedAss.has(Number(s.assignment_id)));
    db.assignment_returns = db.assignment_returns.filter((r) => usedAss.has(Number(r.assignment_id)));
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'class_add_member') {
    requireTeacher();
    const cid = Number(payload.class_id);
    const sid = Number(payload.student_id);
    const cls = db.classes.find((c) => Number(c.id) === cid && canManageClass(currentUser, c, db.class_teachers));
    const st = db.users.find((u) => Number(u.id) === sid && u.role === 'student');
    if (!cls || !st) throw new Error('Kelas atau peserta tidak ditemukan.');
    const exists = db.class_members.some((cm) => Number(cm.class_id) === cid && Number(cm.student_id) === sid);
    if (!exists) {
      db.class_members.push({ class_id: cid, student_id: sid, joined_at: nowSql() });
      addNotification(db, {
        user_id: sid,
        event_key: 'class.joined',
        title: `Ditambahkan ke kelas ${cls.name}`,
        message: `Anda telah ditambahkan ke kelas ${cls.name} (${cls.code}).`,
        action_url: `/classes/${cid}`,
      });
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'class_remove_member') {
    requireTeacher();
    const cid = Number(payload.class_id);
    const sid = Number(payload.student_id);
    const cls = db.classes.find((c) => Number(c.id) === cid && canManageClass(currentUser, c, db.class_teachers));
    if (!cls) throw new Error('Kelas tidak ditemukan.');
    db.class_members = db.class_members.filter((cm) => !(Number(cm.class_id) === cid && Number(cm.student_id) === sid));
    addNotification(db, {
      user_id: sid,
      event_key: 'class.removed',
      title: `Dikeluarkan dari kelas: ${cls.name}`,
      message: 'Pengajar telah mengeluarkan Anda dari kelas ini.',
      action_url: '/classes',
    });
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'student_create') {
    requireTeacher();
    const name = String(payload.name || '').trim();
    const username = String(payload.username || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const student_no = String(payload.student_no || '').trim();
    const class_id = Number(payload.class_id || 0);
    const password = String(payload.password || '').trim() || `Mhs@${Math.floor(100000 + Math.random() * 899999)}`;
    if (!name || !username || !email || !class_id) throw new Error('Nama, username, email, dan kelas wajib diisi.');
    const targetCls = db.classes.find((c) => Number(c.id) === class_id && canManageClass(currentUser, c, db.class_teachers));
    if (!targetCls) throw new Error('Kelas tidak ditemukan atau Anda tidak memiliki akses.');
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase() || (u.email || '').toLowerCase() === email)) {
      throw new Error('Username atau email sudah digunakan.');
    }
    const newId = nextId(db.users);
    db.users.push({
      id: newId,
      username,
      password_hash: bcrypt.hashSync(password, 10),
      auth_v2_hash: hashPasswordV2(password),
      initial_password: password,
      name,
      email,
      student_no,
      role: 'student',
      is_active: 1,
      verification_status: 'verified',
      created_by: Number(currentUser.id),
      created_at: nowSql(),
    });
    db.class_members.push({ class_id, student_id: newId, joined_at: nowSql() });
    writeDb(db);
    return { ok: true, data: { createdPassword: password, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'student_import') {
    requireTeacher();
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    let okCount = 0;
    let skipCount = 0;
    const classByCode = new Map(
      db.classes
        .filter((c) => canManageClass(currentUser, c, db.class_teachers))
        .map((c) => [c.code.toUpperCase(), c])
    );
    for (const r of rows) {
      const name = String(r.name || '').trim();
      const username = String(r.username || '').trim();
      const email = String(r.email || '').trim().toLowerCase();
      const code = String(r.class_code || '').trim().toUpperCase();
      const cls = classByCode.get(code);
      if (!name || !username || !email || !cls) {
        skipCount += 1;
        continue;
      }
      const existing = db.users.find(
        (u) => u.username.toLowerCase() === username.toLowerCase() || (u.email || '').toLowerCase() === email
      );
      if (existing) {
        // Also enroll into class if not already member
        if (!db.class_members.some((cm) => Number(cm.class_id) === Number(cls.id) && Number(cm.student_id) === Number(existing.id))) {
          db.class_members.push({ class_id: Number(cls.id), student_id: Number(existing.id), joined_at: nowSql() });
          okCount += 1;
        } else {
          skipCount += 1;
        }
        continue;
      }
      const pass = String(r.password || '').trim() || 'student123';
      const newId = nextId(db.users);
      db.users.push({
        id: newId,
        username,
        password_hash: bcrypt.hashSync(pass, 10),
        auth_v2_hash: hashPasswordV2(pass),
        initial_password: pass,
        name,
        email,
        student_no: String(r.student_no || '').trim(),
        role: 'student',
        is_active: 1,
        verification_status: 'verified',
        created_by: Number(currentUser.id),
        created_at: nowSql(),
      });
      db.class_members.push({ class_id: Number(cls.id), student_id: newId, joined_at: nowSql() });
      okCount += 1;
    }
    writeDb(db);
    return { ok: true, data: { okCount, skipCount, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'student_update') {
    requireTeacher();
    const sid = Number(payload.student_id);
    const st = db.users.find((u) => Number(u.id) === sid && u.role === 'student');
    if (!st || !canManageStudent(currentUser, st, db.classes, db.class_members, db.class_teachers)) {
      throw new Error('Peserta tidak ditemukan atau bukan peserta kelas Anda.');
    }
    const email = String(payload.email || st.email || '').trim().toLowerCase();
    if (db.users.some((u) => (u.email || '').toLowerCase() === email && Number(u.id) !== sid)) {
      throw new Error('Email sudah dipakai akun lain.');
    }
    if (payload.name) st.name = String(payload.name).trim();
    if (payload.student_no !== undefined) st.student_no = String(payload.student_no).trim();
    st.email = email;
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'student_reset_password') {
    requireTeacher();
    const sid = Number(payload.student_id);
    const st = db.users.find((u) => Number(u.id) === sid && u.role === 'student');
    if (!st || !canManageStudent(currentUser, st, db.classes, db.class_members, db.class_teachers)) {
      throw new Error('Peserta tidak ditemukan atau bukan peserta kelas Anda.');
    }
    const newPass = String(payload.new_password || '').trim() || `Reset@${Math.floor(100000 + Math.random() * 899999)}`;
    if (newPass.length < 8) throw new Error('Password minimal 8 karakter.');
    st.password_hash = bcrypt.hashSync(newPass, 10);
    st.auth_v2_hash = hashPasswordV2(newPass);
    st.initial_password = newPass;
    writeDb(db);
    return { ok: true, data: { newPassword: newPass, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'student_verify') {
    requireTeacher();
    const verIds = (payload.student_ids || (payload.student_id ? [payload.student_id] : [])).map(Number).filter(Boolean);
    if (!verIds.length) throw new Error('Pilih minimal satu pendaftar untuk diverifikasi.');
    const targetClsId = Number(payload.target_class_id || 0);
    const clsMap = new Map(db.classes.map((c) => [Number(c.id), c]));
    if (targetClsId > 0) {
      const targetClsObj = clsMap.get(targetClsId);
      if (!targetClsObj || !canManageClass(currentUser, targetClsObj, db.class_teachers)) {
        throw new Error('Kelas tujuan tidak ditemukan atau Anda tidak memiliki akses.');
      }
    }

    const missingNames = [];
    const matchedStudents = [];
    for (const sid of verIds) {
      const s = db.users.find((u) => Number(u.id) === sid && u.role === 'student');
      if (!s || !canManageStudent(currentUser, s, db.classes, db.class_members, db.class_teachers)) continue;
      matchedStudents.push(s);
      if (targetClsId === 0) {
        const hasCls = db.class_members.some((cm) => Number(cm.student_id) === sid);
        if (!hasCls) missingNames.push(s.name);
      }
    }
    if (!matchedStudents.length) throw new Error('Pendaftar tidak ditemukan atau di luar wewenang kelas Anda.');
    if (missingNames.length > 0) {
      throw new Error(`Pendaftar berikut belum memiliki kelas: ${missingNames.join(', ')}. Pilih kelas tujuan terlebih dahulu.`);
    }

    for (const s of matchedStudents) {
      const sid = Number(s.id);
      if (targetClsId > 0) {
        db.class_members = db.class_members.filter((cm) => Number(cm.student_id) !== sid);
        db.class_members.push({ class_id: targetClsId, student_id: sid, joined_at: nowSql() });
      }
      s.is_active = 1;
      s.verification_status = 'verified';
      const stuClsNames = db.class_members
        .filter((cm) => Number(cm.student_id) === sid)
        .map((cm) => clsMap.get(Number(cm.class_id))?.name)
        .filter(Boolean);
      addNotification(db, {
        user_id: sid,
        event_key: 'account.verified',
        title: 'Akun Terverifikasi!',
        message: `Akun Anda telah disetujui dan masuk kelas: ${stuClsNames.join(', ') || '-'}.`,
        action_url: '/classes',
      });
    }
    writeDb(db);
    return { ok: true, data: { verifiedCount: matchedStudents.length, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'student_reject') {
    requireTeacher();
    const rejIds = (payload.student_ids || (payload.student_id ? [payload.student_id] : [])).map(Number).filter(Boolean);
    if (!rejIds.length) throw new Error('Pilih minimal satu pendaftar untuk ditolak.');
    const allowedRejIds = rejIds.filter((rid) => {
      const stu = db.users.find((u) => Number(u.id) === rid && u.role === 'student');
      return stu && canManageStudent(currentUser, stu, db.classes, db.class_members, db.class_teachers);
    });
    if (!allowedRejIds.length) throw new Error('Pendaftar tidak ditemukan atau di luar wewenang kelas Anda.');
    const rejSet = new Set(allowedRejIds);
    db.users = db.users.filter((u) => !(rejSet.has(Number(u.id)) && u.role === 'student'));
    db.class_members = db.class_members.filter((cm) => !rejSet.has(Number(cm.student_id)));
    db.notifications = db.notifications.filter((n) => !rejSet.has(Number(n.user_id)));
    writeDb(db);
    return { ok: true, data: { rejectedCount: allowedRejIds.length, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'student_toggle_active') {
    requireTeacher();
    const sid = Number(payload.student_id);
    const st = db.users.find((u) => Number(u.id) === sid && u.role === 'student');
    if (!st || !canManageStudent(currentUser, st, db.classes, db.class_members, db.class_teachers)) {
      throw new Error('Peserta tidak ditemukan atau bukan peserta kelas Anda.');
    }
    st.is_active = Number(st.is_active) === 1 ? 0 : 1;
    st.verification_status = 'verified';
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'student_delete') {
    requireTeacher();
    const sid = Number(payload.student_id);
    const st = db.users.find((u) => Number(u.id) === sid && u.role === 'student');
    if (!st || !canManageStudent(currentUser, st, db.classes, db.class_members, db.class_teachers)) {
      throw new Error('Peserta tidak ditemukan atau bukan peserta kelas Anda.');
    }
    db.users = db.users.filter((u) => !(Number(u.id) === sid && u.role === 'student'));
    db.class_members = db.class_members.filter((cm) => Number(cm.student_id) !== sid);
    db.submissions = db.submissions.filter((s) => Number(s.student_id) !== sid);
    db.assignment_returns = db.assignment_returns.filter((r) => Number(r.student_id) !== sid);
    db.attendances = db.attendances.filter((a) => Number(a.student_id) !== sid);
    db.notifications = db.notifications.filter((n) => Number(n.user_id) !== sid);
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'student_export_passwords') {
    requireTeacher();
    const rows = db.users
      .filter((u) => u.role === 'student' && canManageStudent(currentUser, u, db.classes, db.class_members, db.class_teachers))
      .map((s) => ({
        name: s.name,
        username: s.username,
        email: s.email || '',
        student_no: s.student_no || '',
        initial_password: s.initial_password || '(Sudah diganti peserta)',
        status:
          Number(s.is_active) === -1 || s.verification_status === 'pending'
            ? 'Menunggu Verifikasi'
            : Number(s.is_active) === 1
              ? 'Aktif'
              : 'Nonaktif',
      }));
    return { ok: true, data: { rows } };
  }

  if (action === 'announcement_save') {
    requireTeacher();
    const id = payload.id ? Number(payload.id) : 0;
    const title = String(payload.title || '').trim();
    const bodyText = String(payload.body || '').trim();
    const link = String(payload.link || '').trim();
    const classIds = (payload.class_ids || []).map(Number).filter(Boolean);
    if (!title || !bodyText || classIds.length === 0) throw new Error('Judul, isi, dan minimal satu kelas wajib.');

    if (id) {
      const ann = db.announcements.find((a) => Number(a.id) === id && canAccessAnnouncement(id, a.teacher_id));
      if (!ann) throw new Error('Pengumuman tidak ditemukan.');
      Object.assign(ann, { title, body: bodyText, link });
      db.announcement_classes = db.announcement_classes.filter((ac) => Number(ac.announcement_id) !== id);
      classIds.forEach((cid) => db.announcement_classes.push({ announcement_id: id, class_id: cid }));
      notifyClassStudents(db, classIds, 'announcement.updated', `Pengumuman diperbarui: ${title}`, bodyText, '/announcements');
    } else {
      const newId = nextId(db.announcements);
      db.announcements.push({
        id: newId,
        teacher_id: Number(currentUser.id),
        title,
        body: bodyText,
        link,
        created_at: nowSql(),
      });
      classIds.forEach((cid) => db.announcement_classes.push({ announcement_id: newId, class_id: cid }));
      notifyClassStudents(db, classIds, 'announcement.published', `Pengumuman baru: ${title}`, bodyText, '/announcements', `announcement-${newId}`);
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'announcement_delete') {
    requireTeacher();
    const id = Number(payload.id);
    const ann = db.announcements.find((a) => Number(a.id) === id && canAccessAnnouncement(id, a.teacher_id));
    if (!ann) throw new Error('Pengumuman tidak ditemukan.');
    const classIds = db.announcement_classes.filter((ac) => Number(ac.announcement_id) === id).map((ac) => ac.class_id);
    notifyClassStudents(db, classIds, 'announcement.deleted', `Pengumuman dihapus: ${ann.title}`, 'Pengajar menghapus pengumuman ini.', '/announcements');
    db.announcements = db.announcements.filter((a) => Number(a.id) !== id);
    db.announcement_classes = db.announcement_classes.filter((ac) => Number(ac.announcement_id) !== id);
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'material_save') {
    requireTeacher();
    const id = payload.id ? Number(payload.id) : 0;
    const title = String(payload.title || '').trim();
    const description = String(payload.description || '').trim();
    const classIds = (payload.class_ids || []).map(Number).filter(Boolean);
    let material_type = payload.material_type === 'file' ? 'file' : 'link';
    let url = String(payload.url || '').trim();
    let drive_file_id = String(payload.drive_file_id || '');
    let file_name = String(payload.file_name || '');
    let file_mime = String(payload.file_mime || '');
    let file_size = Number(payload.file_size || 0);

    if (!title || classIds.length === 0 || (!payload.file && !url)) {
      throw new Error('Judul, sumber link atau file, dan minimal satu kelas wajib diisi.');
    }

    if (payload.file) {
      const classLookup = new Map(db.classes.map((c) => [Number(c.id), c]));
      const matSeg = sanitizeSegment(title, 80);
      const matPaths = classIds.map((cid) => [formatClassFolderName(classLookup.get(cid), `Kelas ${cid}`), 'Materi', matSeg]);
      const uploaded = saveLocalDriveFile(payload.file, matPaths[0], matPaths.slice(1));
      material_type = 'file';
      url = uploaded.url;
      drive_file_id = uploaded.drive_file_id;
      file_name = uploaded.file_name;
      file_mime = uploaded.file_mime;
      file_size = uploaded.file_size;
    }

    if (id) {
      const mat = db.materials.find((m) => Number(m.id) === id && canAccessMaterial(id, m.teacher_id));
      if (!mat) throw new Error('Materi tidak ditemukan.');
      Object.assign(mat, { title, description, url, material_type, drive_file_id, file_name, file_mime, file_size });
      db.material_classes = db.material_classes.filter((mc) => Number(mc.material_id) !== id);
      classIds.forEach((cid) => db.material_classes.push({ material_id: id, class_id: cid }));
      notifyClassStudents(db, classIds, 'material.updated', `Materi diperbarui: ${title}`, description || 'Materi diperbarui oleh pengajar.', '/materials');
    } else {
      const newId = nextId(db.materials);
      db.materials.push({
        id: newId,
        teacher_id: Number(currentUser.id),
        title,
        description,
        url,
        material_type,
        drive_file_id,
        file_name,
        file_mime,
        file_size,
        created_at: nowSql(),
      });
      classIds.forEach((cid) => db.material_classes.push({ material_id: newId, class_id: cid }));
      notifyClassStudents(db, classIds, 'material.published', `Materi baru: ${title}`, description || 'Materi baru tersedia di LMS.', '/materials', `material-${newId}`);
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'material_delete') {
    requireTeacher();
    const id = Number(payload.id);
    const mat = db.materials.find((m) => Number(m.id) === id && canAccessMaterial(id, m.teacher_id));
    if (!mat) throw new Error('Materi tidak ditemukan.');
    const classIds = db.material_classes.filter((mc) => Number(mc.material_id) === id).map((mc) => mc.class_id);
    notifyClassStudents(db, classIds, 'material.deleted', `Materi dihapus: ${mat.title}`, 'Materi dihapus oleh pengajar.', '/materials');
    db.materials = db.materials.filter((m) => Number(m.id) !== id);
    db.material_classes = db.material_classes.filter((mc) => Number(mc.material_id) !== id);
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'assignment_save') {
    requireTeacher();
    const id = payload.id ? Number(payload.id) : 0;
    const title = String(payload.title || '').trim();
    const description = String(payload.description || '').trim();
    const due_at = String(payload.due_at || '').replace('T', ' ').slice(0, 19);
    const allow_late = payload.allow_late ? 1 : 0;
    const rawSubMode = String(payload.submission_mode || 'both').toLowerCase();
    const submission_mode = rawSubMode === 'file' || rawSubMode === 'link' ? rawSubMode : 'both';
    const maxMbRaw = Number(payload.max_file_mb);
    const max_file_mb = !Number.isNaN(maxMbRaw) && maxMbRaw > 0 ? Math.min(50, Math.max(1, Math.round(maxMbRaw))) : 15;
    const classIds = (payload.class_ids || []).map(Number).filter(Boolean);
    if (!title || !due_at || classIds.length === 0) throw new Error('Judul, tenggat, dan minimal satu kelas wajib diisi.');

    const fullDue = due_at.length === 16 ? `${due_at}:00` : due_at;
    if (id) {
      const a = db.assignments.find((x) => Number(x.id) === id && canAccessAssignment(id, x.teacher_id));
      if (!a) throw new Error('Tugas tidak ditemukan.');
      Object.assign(a, { title, description, due_at: fullDue, allow_late, submission_mode, max_file_mb });
      db.assignment_classes = db.assignment_classes.filter((ac) => Number(ac.assignment_id) !== id);
      classIds.forEach((cid) => db.assignment_classes.push({ assignment_id: id, class_id: cid }));
      notifyClassStudents(db, classIds, 'assignment.updated', `Tugas diperbarui: ${title}`, `Tenggat: ${fullDue}\n${description}`, '/assignments');
    } else {
      const newId = nextId(db.assignments);
      db.assignments.push({
        id: newId,
        teacher_id: Number(currentUser.id),
        title,
        description,
        due_at: fullDue,
        allow_late,
        submission_mode,
        max_file_mb,
        created_at: nowSql(),
      });
      classIds.forEach((cid) => db.assignment_classes.push({ assignment_id: newId, class_id: cid }));
      notifyClassStudents(db, classIds, 'assignment.published', `Tugas baru: ${title}`, `Tenggat: ${fullDue}\n${description}`, '/assignments', `assignment-${newId}`);
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'assignment_delete') {
    requireTeacher();
    const id = Number(payload.id);
    const a = db.assignments.find((x) => Number(x.id) === id && canAccessAssignment(id, x.teacher_id));
    if (!a) throw new Error('Tugas tidak ditemukan.');
    const classIds = db.assignment_classes.filter((ac) => Number(ac.assignment_id) === id).map((ac) => ac.class_id);
    notifyClassStudents(db, classIds, 'assignment.deleted', `Tugas dihapus: ${a.title}`, 'Pengajar menghapus tugas ini.', '/assignments');
    db.assignments = db.assignments.filter((x) => Number(x.id) !== id);
    db.assignment_classes = db.assignment_classes.filter((ac) => Number(ac.assignment_id) !== id);
    db.submissions = db.submissions.filter((s) => Number(s.assignment_id) !== id);
    db.assignment_returns = db.assignment_returns.filter((r) => Number(r.assignment_id) !== id);
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'submission_submit') {
    if (currentUser.role !== 'student') throw new Error('Hanya mahasiswa yang dapat mengumpulkan tugas.');
    const aid = Number(payload.assignment_id);
    const assignment = db.assignments.find((a) => Number(a.id) === aid);
    if (!assignment) throw new Error('Tugas tidak ditemukan.');
    const myClasses = new Set(
      db.class_members.filter((cm) => Number(cm.student_id) === Number(currentUser.id)).map((cm) => Number(cm.class_id))
    );
    const allowed = db.assignment_classes.some((ac) => Number(ac.assignment_id) === aid && myClasses.has(Number(ac.class_id)));
    if (!allowed) throw new Error('Anda tidak terdaftar pada kelas tugas ini.');

    const existingSub = db.submissions.find(
      (s) => Number(s.assignment_id) === aid && Number(s.student_id) === Number(currentUser.id)
    );
    if (existingSub && existingSub.grade !== null && existingSub.grade !== undefined && existingSub.grade !== '') {
      throw new Error('Tugas sudah dinilai. Hubungi pengajar jika perlu revisi.');
    }

    const ret = db.assignment_returns.find(
      (r) => Number(r.assignment_id) === aid && Number(r.student_id) === Number(currentUser.id)
    );
    const hasPersonalDue = Boolean(ret);
    const effectiveDue = hasPersonalDue ? ret.special_due_at : assignment.due_at;
    if (parseTs(effectiveDue) < Date.now() && (hasPersonalDue || Number(assignment.allow_late) !== 1)) {
      throw new Error(
        hasPersonalDue
          ? 'Deadline khusus pengumpulan ulang sudah berakhir.'
          : 'Tenggat tugas sudah berakhir dan pengumpulan terlambat tidak diperbolehkan.'
      );
    }

    const allowedMode = String(assignment.submission_mode || 'both').toLowerCase();
    const maxFileMb = Number(assignment.max_file_mb) > 0 ? Number(assignment.max_file_mb) : 15;
    let submission_type = payload.submission_type === 'file' ? 'file' : 'link';
    if (allowedMode === 'link' && (payload.file || submission_type === 'file')) {
      throw new Error('Tugas ini hanya menerima pengumpulan via Link / URL.');
    }
    if (allowedMode === 'file' && !payload.file && submission_type === 'link') {
      throw new Error('Tugas ini hanya menerima pengumpulan via Upload File.');
    }
    let submission_url = String(payload.submission_url || '').trim();
    let drive_file_id = existingSub?.drive_file_id || '';
    let file_name = existingSub?.file_name || '';
    let file_mime = existingSub?.file_mime || '';
    let file_size = Number(existingSub?.file_size || 0);

    if (payload.file) {
      if (Number(payload.file.size || 0) > maxFileMb * 1024 * 1024) {
        throw new Error(`Ukuran file melebihi batas maksimal (${maxFileMb} MB) yang ditetapkan dosen.`);
      }
      const classLookup = new Map(db.classes.map((c) => [Number(c.id), c]));
      const assignClassIds = db.assignment_classes
        .filter((ac) => Number(ac.assignment_id) === aid)
        .map((ac) => Number(ac.class_id));
      const matchedCids = assignClassIds.filter((cid) => myClasses.has(cid));
      const targetSubCids = matchedCids.length > 0 ? matchedCids : assignClassIds;
      const stuSeg = sanitizeSegment(
        `${currentUser.student_no ? `${currentUser.student_no} - ` : ''}${currentUser.name || currentUser.username}`,
        70
      );
      const assignSeg = sanitizeSegment(assignment.title, 80);
      const subPaths =
        targetSubCids.length > 0
          ? targetSubCids.map((cid) => [formatClassFolderName(classLookup.get(cid), `Kelas ${cid}`), 'Tugas', assignSeg, stuSeg])
          : [['Tugas Umum', assignSeg, stuSeg]];
      const uploaded = saveLocalDriveFile(payload.file, subPaths[0], subPaths.slice(1));
      submission_type = 'file';
      submission_url = uploaded.url;
      drive_file_id = uploaded.drive_file_id;
      file_name = uploaded.file_name;
      file_mime = uploaded.file_mime;
      file_size = uploaded.file_size;
    } else if (submission_type === 'link') {
      try {
        new URL(submission_url);
      } catch {
        throw new Error('Link pengumpulan harus berupa URL yang valid (contoh: https://...).');
      }
      drive_file_id = '';
      file_name = '';
      file_mime = '';
      file_size = 0;
    } else if (!submission_url) {
      throw new Error('Pilih file untuk diunggah atau masukkan link pengumpulan.');
    }

    const student_note = String(payload.student_note || '').trim();
    if (existingSub) {
      Object.assign(existingSub, {
        submission_url,
        submission_type,
        drive_file_id,
        file_name,
        file_mime,
        file_size,
        student_note,
        submitted_at: nowSql(),
        grade: null,
        teacher_comment: null,
        graded_at: null,
      });
    } else {
      db.submissions.push({
        id: nextId(db.submissions),
        assignment_id: aid,
        student_id: Number(currentUser.id),
        submission_url,
        submission_type,
        drive_file_id,
        file_name,
        file_mime,
        file_size,
        student_note,
        submitted_at: nowSql(),
        grade: null,
        teacher_comment: null,
        graded_at: null,
      });
    }

    if (ret) {
      const wasPending = ret.status === 'pending';
      ret.status = 'resubmitted';
      ret.resubmitted_at = nowSql();
      if (wasPending) {
        addNotification(db, {
          user_id: Number(assignment.teacher_id),
          event_key: 'assignment.resubmitted',
          title: `Tugas dikumpulkan ulang: ${assignment.title}`,
          message: `${currentUser.name} telah mengumpulkan ulang tugas (${submission_type === 'file' ? file_name : 'tautan diperbarui'}).`,
          action_url: '/assignments',
        });
      }
    }

    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'submission_grade') {
    requireTeacher();
    const aid = Number(payload.assignment_id);
    const sid = Number(payload.student_id);
    const grade = payload.grade === '' || payload.grade === null || payload.grade === undefined ? null : Number(payload.grade);
    const comment = String(payload.teacher_comment || '').trim();
    const assignment = db.assignments.find((a) => Number(a.id) === aid && canAccessAssignment(aid, a.teacher_id));
    sub.grade = grade;
    sub.teacher_comment = comment;
    sub.graded_at = nowSql();
    addNotification(db, {
      user_id: sid,
      event_key: 'assignment.graded',
      title: `Nilai tersedia: ${assignment.title}`,
      message: `Nilai: ${grade ?? '-'}${comment ? `\nKomentar: ${comment}` : ''}`,
      action_url: '/assignments',
    });
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'submission_clear_grade') {
    requireTeacher();
    const aid = Number(payload.assignment_id);
    const sid = Number(payload.student_id);
    const assignment = db.assignments.find((a) => Number(a.id) === aid && canAccessAssignment(aid, a.teacher_id));
    const sub = db.submissions.find((s) => Number(s.assignment_id) === aid && Number(s.student_id) === sid);
    if (!assignment || !sub) throw new Error('Data tidak ditemukan.');
    sub.grade = null;
    sub.teacher_comment = null;
    sub.graded_at = null;
    addNotification(db, {
      user_id: sid,
      event_key: 'assignment.grade_deleted',
      title: `Penilaian dihapus: ${assignment.title}`,
      message: 'Pengajar telah menghapus nilai dan komentar sebelumnya.',
      action_url: '/assignments',
    });
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'submission_return') {
    requireTeacher();
    const aid = Number(payload.assignment_id);
    const studentIds = Array.from(new Set((payload.student_ids || []).map(Number).filter(Boolean)));
    const reason = String(payload.reason || '').trim();
    const specialDueRaw = String(payload.special_due_at || '').replace('T', ' ');
    const specialDue = specialDueRaw.length === 16 ? `${specialDueRaw}:00` : specialDueRaw;
    if (!studentIds.length || !reason || !specialDue || parseTs(specialDue) <= Date.now()) {
      throw new Error('Pilih siswa, isi alasan, dan tentukan deadline khusus di masa depan.');
    }
    const assignment = db.assignments.find((a) => Number(a.id) === aid && canAccessAssignment(aid, a.teacher_id));
    if (!assignment) throw new Error('Tugas tidak ditemukan.');

    for (const sid of studentIds) {
      const sub = db.submissions.find((s) => Number(s.assignment_id) === aid && Number(s.student_id) === sid);
      if (sub) {
        sub.grade = null;
        sub.teacher_comment = null;
        sub.graded_at = null;
      }
      const existingRet = db.assignment_returns.find((r) => Number(r.assignment_id) === aid && Number(r.student_id) === sid);
      if (existingRet) {
        Object.assign(existingRet, {
          returned_by: Number(currentUser.id),
          reason,
          special_due_at: specialDue,
          status: 'pending',
          returned_at: nowSql(),
          resubmitted_at: null,
        });
      } else {
        db.assignment_returns.push({
          assignment_id: aid,
          student_id: sid,
          returned_by: Number(currentUser.id),
          reason,
          special_due_at: specialDue,
          status: 'pending',
          returned_at: nowSql(),
          resubmitted_at: null,
        });
      }
      addNotification(db, {
        user_id: sid,
        event_key: 'assignment.returned',
        title: `${sub ? 'Tugas dikembalikan' : 'Kesempatan pengumpulan khusus'}: ${assignment.title}`,
        message: `Alasan/instruksi: ${reason}\nDeadline khusus: ${specialDue}`,
        action_url: '/assignments',
      });
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'submission_reset') {
    requireTeacher();
    const aid = Number(payload.assignment_id);
    const sid = Number(payload.student_id);
    const assignment = db.assignments.find((a) => Number(a.id) === aid && canAccessAssignment(aid, a.teacher_id));
    if (!assignment) throw new Error('Tugas tidak ditemukan.');
    db.assignment_returns = db.assignment_returns.filter((r) => !(Number(r.assignment_id) === aid && Number(r.student_id) === sid));
    db.submissions = db.submissions.filter((s) => !(Number(s.assignment_id) === aid && Number(s.student_id) === sid));
    addNotification(db, {
      user_id: sid,
      event_key: 'assignment.reset',
      title: `Pengumpulan tugas direset: ${assignment.title}`,
      message: 'Pengajar mereset pengumpulan atau tenggat khusus Anda.',
      action_url: '/assignments',
    });
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'template_save') {
    requireTeacher();
    const id = payload.id ? Number(payload.id) : 0;
    const name = String(payload.name || '').trim();
    if (!name) throw new Error('Nama template wajib diisi.');
    const obj = {
      teacher_id: Number(currentUser.id),
      name,
      duration_minutes: Math.max(15, Number(payload.duration_minutes || 100)),
      meeting_type: payload.meeting_type || 'offline',
      location: String(payload.location || '').trim(),
      meeting_url: String(payload.meeting_url || '').trim(),
      description: String(payload.description || '').trim(),
      default_attendance_mode: payload.default_attendance_mode || 'student',
      attendance_open_before_minutes: Number(payload.attendance_open_before_minutes ?? 10),
      attendance_close_after_minutes: Number(payload.attendance_close_after_minutes ?? 15),
      require_location: payload.require_location ? 1 : 0,
      radius_m: Math.max(1, Number(payload.radius_m || 100)),
      reminder_24h: payload.reminder_24h ? 1 : 0,
      reminder_1h: payload.reminder_1h ? 1 : 0,
      updated_at: nowSql(),
    };
    if (id) {
      const tpl = db.meeting_templates.find((t) => Number(t.id) === id && canManageOwned(currentUser, t.teacher_id));
      if (!tpl) throw new Error('Template tidak ditemukan.');
      Object.assign(tpl, obj, { teacher_id: tpl.teacher_id });
    } else {
      db.meeting_templates.push({ id: nextId(db.meeting_templates), ...obj, created_at: nowSql() });
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'template_delete') {
    requireTeacher();
    const id = Number(payload.id);
    db.meeting_templates = db.meeting_templates.filter((t) => !(Number(t.id) === id && canManageOwned(currentUser, t.teacher_id)));
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'meeting_save') {
    requireTeacher();
    const id = payload.id ? Number(payload.id) : 0;
    const class_id = Number(payload.class_id);
    const title = String(payload.title || '').trim();
    const start_at = String(payload.start_at || '').replace('T', ' ');
    const end_at = String(payload.end_at || '').replace('T', ' ');
    const fullStart = start_at.length === 16 ? `${start_at}:00` : start_at;
    const fullEnd = end_at.length === 16 ? `${end_at}:00` : end_at;
    if (!class_id || !title || parseTs(fullEnd) <= parseTs(fullStart)) {
      throw new Error('Kelas, judul, serta waktu mulai & selesai wajib valid.');
    }

    const baseObj = {
      class_id,
      teacher_id: Number(currentUser.id),
      template_id: payload.template_id ? Number(payload.template_id) : null,
      meeting_number: payload.meeting_number ? Number(payload.meeting_number) : null,
      title,
      description: String(payload.description || '').trim(),
      meeting_type: payload.meeting_type || 'offline',
      start_at: fullStart,
      end_at: fullEnd,
      location: String(payload.location || '').trim(),
      meeting_url: String(payload.meeting_url || '').trim(),
      attendance_mode_default: payload.attendance_mode_default || 'student',
      attendance_open_before_minutes: Number(payload.attendance_open_before_minutes ?? 10),
      attendance_close_after_minutes: Number(payload.attendance_close_after_minutes ?? 15),
      attendance_require_location: payload.attendance_require_location ? 1 : 0,
      attendance_radius_m: Math.max(1, Number(payload.attendance_radius_m || 100)),
      reminder_24h: payload.reminder_24h ? 1 : 0,
      reminder_1h: payload.reminder_1h ? 1 : 0,
      updated_at: nowSql(),
    };

    if (id) {
      const m = db.meetings.find((x) => Number(x.id) === id && canAccessClassItem(x.class_id, x.teacher_id));
      if (!m) throw new Error('Jadwal tidak ditemukan.');
      Object.assign(m, baseObj, { teacher_id: m.teacher_id });
      if (m.status === 'released') {
        m.calendar_sequence = Number(m.calendar_sequence || 0) + 1;
        notifyClassStudents(db, [class_id], 'meeting.updated', `Jadwal diperbarui: ${title}`, `Mulai: ${fullStart}`, '/meetings');
      }
    } else {
      const publishNow = Boolean(payload.publish_now);
      const newId = nextId(db.meetings);
      const newMeeting = {
        id: newId,
        ...baseObj,
        status: publishNow ? 'released' : 'draft',
        calendar_uid: `meeting-${crypto.randomBytes(8).toString('hex')}@lmssulthan.local`,
        calendar_sequence: publishNow ? 1 : 0,
        released_at: publishNow ? nowSql() : null,
        created_at: nowSql(),
      };
      db.meetings.push(newMeeting);
      if (publishNow) {
        notifyClassStudents(db, [class_id], 'meeting.released', `Jadwal pertemuan dirilis: ${title}`, `Mulai: ${fullStart}`, '/meetings', `meeting-${newId}`);
      }
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'meeting_import') {
    requireTeacher();
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    let okCount = 0;
    let skipCount = 0;
    const classByCode = new Map(
      db.classes.filter((c) => canManageClass(currentUser, c, db.class_teachers)).map((c) => [c.code.toUpperCase(), c])
    );
    for (const r of rows) {
      const code = String(r.class_code || '').split('|')[0].trim().toUpperCase();
      const cls =
        classByCode.get(code) ||
        db.classes.find(
          (c) =>
            canManageClass(currentUser, c, db.class_teachers) &&
            c.name.toLowerCase() === String(r.class_code || '').trim().toLowerCase()
        );
      const title = String(r.title || '').trim();
      const start_at = String(r.start_at || '').trim();
      const end_at = String(r.end_at || '').trim();
      if (!cls || !title || !start_at || !end_at || parseTs(end_at) <= parseTs(start_at)) {
        skipCount += 1;
        continue;
      }
      db.meetings.push({
        id: nextId(db.meetings),
        class_id: Number(cls.id),
        teacher_id: Number(currentUser.id),
        template_id: null,
        meeting_number: r.meeting_number ? Number(r.meeting_number) : null,
        title,
        description: String(r.description || ''),
        meeting_type: r.meeting_type || 'offline',
        start_at,
        end_at,
        location: String(r.location || ''),
        meeting_url: String(r.meeting_url || ''),
        status: 'draft',
        calendar_uid: `meeting-${crypto.randomBytes(8).toString('hex')}@lmssulthan.local`,
        calendar_sequence: 0,
        released_at: null,
        attendance_mode_default: r.attendance_mode_default || 'student',
        attendance_open_before_minutes: Number(r.attendance_open_before_minutes ?? 10),
        attendance_close_after_minutes: Number(r.attendance_close_after_minutes ?? 15),
        attendance_require_location: r.attendance_require_location ? 1 : 0,
        attendance_radius_m: Number(r.attendance_radius_m || 100),
        reminder_24h: 1,
        reminder_1h: 1,
        created_at: nowSql(),
        updated_at: nowSql(),
      });
      okCount += 1;
    }
    writeDb(db);
    return { ok: true, data: { okCount, skipCount, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'meeting_release') {
    requireTeacher();
    const m = db.meetings.find((x) => Number(x.id) === Number(payload.id) && canAccessClassItem(x.class_id, x.teacher_id));
    if (!m) throw new Error('Pertemuan tidak ditemukan.');
    m.status = 'released';
    m.calendar_sequence = Number(m.calendar_sequence || 0) + 1;
    m.released_at = m.released_at || nowSql();
    notifyClassStudents(db, [m.class_id], 'meeting.released', `Jadwal pertemuan dirilis: ${m.title}`, `Mulai: ${m.start_at}`, '/meetings');
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'meeting_cancel') {
    requireTeacher();
    const m = db.meetings.find((x) => Number(x.id) === Number(payload.id) && canAccessClassItem(x.class_id, x.teacher_id));
    if (!m) throw new Error('Pertemuan tidak ditemukan.');
    m.status = 'cancelled';
    m.calendar_sequence = Number(m.calendar_sequence || 0) + 1;
    db.attendance_sessions.forEach((s) => {
      if (Number(s.meeting_id) === Number(m.id) && s.status === 'active') {
        s.status = 'closed';
        s.closed_at = nowSql();
      }
    });
    notifyClassStudents(db, [m.class_id], 'meeting.cancelled', `Pertemuan dibatalkan: ${m.title}`, 'Jadwal pertemuan ini dibatalkan oleh pengajar.', '/meetings');
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'meeting_delete') {
    requireTeacher();
    const mid = Number(payload.id);
    const mTarget = db.meetings.find((m) => Number(m.id) === mid && canAccessClassItem(m.class_id, m.teacher_id));
    if (!mTarget) throw new Error('Pertemuan tidak ditemukan.');
    const sids = new Set(db.attendance_sessions.filter((s) => Number(s.meeting_id) === mid).map((s) => Number(s.id)));
    db.meetings = db.meetings.filter((m) => Number(m.id) !== mid);
    db.attendance_sessions = db.attendance_sessions.filter((s) => !sids.has(Number(s.id)));
    db.attendances = db.attendances.filter((a) => !sids.has(Number(a.session_id)));
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'attendance_activate') {
    requireTeacher();
    const mid = Number(payload.meeting_id);
    const m = db.meetings.find((x) => Number(x.id) === mid && canAccessClassItem(x.class_id, x.teacher_id));
    if (!m || m.status !== 'released') throw new Error('Presensi hanya dapat diaktifkan pada pertemuan berstatus Released.');
    if (db.attendance_sessions.some((s) => Number(s.meeting_id) === mid)) {
      throw new Error('Pertemuan ini sudah memiliki sesi presensi.');
    }
    const mode = payload.mode === 'teacher' ? 'teacher' : 'student';
    const open_at = String(payload.open_at || '').replace('T', ' ');
    const close_at = String(payload.close_at || '').replace('T', ' ');
    const fullOpen = open_at.length === 16 ? `${open_at}:00` : open_at;
    const fullClose = close_at.length === 16 ? `${close_at}:00` : close_at;
    if (parseTs(fullClose) <= parseTs(fullOpen)) throw new Error('Waktu tutup harus setelah waktu buka.');
    const require_location = mode === 'student' && payload.require_location ? 1 : 0;
    const latitude = require_location && payload.latitude !== '' && payload.latitude !== null ? Number(payload.latitude) : null;
    const longitude = require_location && payload.longitude !== '' && payload.longitude !== null ? Number(payload.longitude) : null;
    const radius_m = require_location ? Math.max(1, Number(payload.radius_m || 100)) : null;
    if (require_location && (latitude === null || longitude === null)) {
      throw new Error('Ambil koordinat titik pusat kelas terlebih dahulu.');
    }
    const sid = nextId(db.attendance_sessions);
    db.attendance_sessions.push({
      id: sid,
      meeting_id: mid,
      class_id: Number(m.class_id),
      teacher_id: Number(currentUser.id),
      title: `Presensi${m.meeting_number ? ` Pertemuan ${m.meeting_number}` : ''} - ${m.title}`,
      attendance_date: m.start_at.slice(0, 10),
      open_at: fullOpen,
      close_at: fullClose,
      mode,
      status: 'active',
      require_location,
      latitude,
      longitude,
      radius_m,
      closed_at: null,
      created_at: nowSql(),
      updated_at: nowSql(),
    });
    notifyClassStudents(
      db,
      [m.class_id],
      'attendance.activated',
      `Presensi diaktifkan: ${m.title}`,
      `Mode: ${mode === 'teacher' ? 'Manual Teacher' : 'Manual Student'}\nBuka: ${fullOpen}\nTutup: ${fullClose}`,
      '/attendance',
      `attendance-activate-${sid}`
    );
    writeDb(db);
    return { ok: true, data: { sessionId: sid, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'attendance_update_session') {
    requireTeacher();
    const sid = Number(payload.session_id);
    const s = db.attendance_sessions.find((x) => Number(x.id) === sid && canAccessClassItem(x.class_id, x.teacher_id));
    if (!s) throw new Error('Sesi tidak ditemukan.');
    const open_at = String(payload.open_at || s.open_at).replace('T', ' ');
    const close_at = String(payload.close_at || s.close_at).replace('T', ' ');
    const fullOpen = open_at.length === 16 ? `${open_at}:00` : open_at;
    const fullClose = close_at.length === 16 ? `${close_at}:00` : close_at;
    const mode = payload.mode === 'teacher' ? 'teacher' : 'student';
    const require_location = mode === 'student' && payload.require_location ? 1 : 0;
    s.title = String(payload.title || s.title).trim();
    s.mode = mode;
    s.open_at = fullOpen;
    s.close_at = fullClose;
    s.require_location = require_location;
    s.latitude = require_location && payload.latitude ? Number(payload.latitude) : null;
    s.longitude = require_location && payload.longitude ? Number(payload.longitude) : null;
    s.radius_m = require_location ? Math.max(1, Number(payload.radius_m || 100)) : null;
    s.updated_at = nowSql();
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'attendance_close') {
    requireTeacher();
    const sid = Number(payload.session_id);
    const s = db.attendance_sessions.find((x) => Number(x.id) === sid && canAccessClassItem(x.class_id, x.teacher_id));
    if (!s) throw new Error('Sesi presensi tidak ditemukan.');
    if (s.status !== 'closed') {
      const members = db.class_members.filter((cm) => Number(cm.class_id) === Number(s.class_id));
      for (const m of members) {
        const stu = db.users.find((u) => Number(u.id) === Number(m.student_id) && u.role === 'student' && Number(u.is_active) === 1);
        if (!stu) continue;
        if (!db.attendances.some((a) => Number(a.session_id) === sid && Number(a.student_id) === Number(stu.id))) {
          db.attendances.push({
            id: nextId(db.attendances),
            session_id: sid,
            student_id: Number(stu.id),
            status: 'alpha',
            latitude: null,
            longitude: null,
            distance_m: null,
            note: 'Tidak mengisi presensi sampai sesi ditutup',
            source: 'system',
            marked_by: null,
            marked_at: nowSql(),
          });
        }
      }
      s.status = 'closed';
      s.closed_at = nowSql();
      writeDb(db);
    }
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'attendance_reopen') {
    requireTeacher();
    const sid = Number(payload.session_id);
    const s = db.attendance_sessions.find((x) => Number(x.id) === sid && canAccessClassItem(x.class_id, x.teacher_id));
    if (!s) throw new Error('Sesi tidak ditemukan.');
    db.attendances = db.attendances.filter(
      (a) => !(Number(a.session_id) === sid && a.source === 'system' && a.status === 'alpha')
    );
    s.status = 'active';
    s.closed_at = null;
    if (parseTs(s.close_at) <= Date.now()) {
      const d = new Date(Date.now() + 20 * 60000);
      const p = (n) => String(n).padStart(2, '0');
      s.close_at = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:00`;
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'attendance_delete_session') {
    requireTeacher();
    const sid = Number(payload.session_id);
    const sTarget = db.attendance_sessions.find((x) => Number(x.id) === sid && canAccessClassItem(x.class_id, x.teacher_id));
    if (!sTarget) throw new Error('Sesi tidak ditemukan.');
    db.attendance_sessions = db.attendance_sessions.filter((x) => Number(x.id) !== sid);
    db.attendances = db.attendances.filter((a) => Number(a.session_id) !== sid);
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'attendance_manual_mark') {
    requireTeacher();
    const sid = Number(payload.session_id);
    const sess = db.attendance_sessions.find((x) => Number(x.id) === sid && canAccessClassItem(x.class_id, x.teacher_id));
    if (!sess) throw new Error('Sesi tidak ditemukan.');
    const student_id = Number(payload.student_id);
    const status = ['present', 'permission', 'sick', 'alpha'].includes(payload.status) ? payload.status : 'alpha';
    const note = String(payload.note || '').trim();
    const existing = db.attendances.find((a) => Number(a.session_id) === sid && Number(a.student_id) === student_id);
    if (existing) {
      existing.status = status;
      existing.note = note;
      existing.source = 'teacher';
      existing.marked_by = Number(currentUser.id);
      existing.marked_at = nowSql();
    } else {
      db.attendances.push({
        id: nextId(db.attendances),
        session_id: sid,
        student_id,
        status,
        latitude: null,
        longitude: null,
        distance_m: null,
        note,
        source: 'teacher',
        marked_by: Number(currentUser.id),
        marked_at: nowSql(),
      });
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'attendance_delete_mark') {
    requireTeacher();
    const sid = Number(payload.session_id);
    const sess = db.attendance_sessions.find((x) => Number(x.id) === sid && canAccessClassItem(x.class_id, x.teacher_id));
    if (!sess) throw new Error('Sesi tidak ditemukan.');
    const student_id = Number(payload.student_id);
    db.attendances = db.attendances.filter((a) => !(Number(a.session_id) === sid && Number(a.student_id) === student_id));
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'attendance_student_submit') {
    if (currentUser.role !== 'student') throw new Error('Khusus mahasiswa.');
    const sid = Number(payload.session_id);
    const s = db.attendance_sessions.find((x) => Number(x.id) === sid);
    if (!s || s.status !== 'active' || s.mode !== 'student') {
      throw new Error('Sesi presensi ini tidak tersedia untuk pengisian mahasiswa.');
    }
    const existing = db.attendances.find(
      (a) => Number(a.session_id) === sid && Number(a.student_id) === Number(currentUser.id)
    );
    if (existing) throw new Error('Presensi sudah disubmit dan tidak dapat diubah.');
    const now = Date.now();
    if (now < parseTs(s.open_at)) throw new Error('Sesi presensi belum dibuka.');
    if (now > parseTs(s.close_at)) throw new Error('Sesi presensi sudah ditutup.');

    const lat = payload.latitude !== undefined && payload.latitude !== null ? Number(payload.latitude) : null;
    const lng = payload.longitude !== undefined && payload.longitude !== null ? Number(payload.longitude) : null;
    if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) {
      throw new Error('Lokasi koordinat wajib diizinkan untuk mengisi presensi.');
    }
    let dist = null;
    if (Number(s.require_location) === 1 && s.latitude !== null && s.longitude !== null) {
      dist = Math.round(haversineM(Number(s.latitude), Number(s.longitude), lat, lng) * 100) / 100;
      if (dist > Number(s.radius_m || 100)) {
        throw new Error(`Anda berada di luar radius (${Math.round(dist)} m > batas ${s.radius_m} m).`);
      }
    }
    const status = ['present', 'permission', 'sick'].includes(payload.status) ? payload.status : 'present';
    db.attendances.push({
      id: nextId(db.attendances),
      session_id: sid,
      student_id: Number(currentUser.id),
      status,
      latitude: lat,
      longitude: lng,
      distance_m: dist,
      note: String(payload.note || '').trim(),
      source: 'student',
      marked_by: null,
      marked_at: nowSql(),
    });
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'backup_export') {
    requireSuperAdmin();
    return {
      ok: true,
      data: {
        app: 'lms_sulthan_v2',
        exported_at: nowSql(),
        tables: db,
      },
    };
  }

  if (action === 'backup_restore') {
    requireSuperAdmin();
    const tables = payload.tables;
    if (!tables || !tables.users || !tables.classes) throw new Error('Format file backup tidak valid.');
    writeDb(ensureDbDefaults(tables));
    return { ok: true, data: buildBootstrap(ensureDbDefaults(tables), currentUser) };
  }

  if (action === 'user_role_create') {
    requireSuperAdmin();
    const name = String(payload.name || '').trim();
    const username = String(payload.username || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const student_no = String(payload.student_no || '').trim();
    const rawRole = String(payload.role || 'teacher').toLowerCase();
    const role = rawRole === 'admin' ? 'admin' : rawRole === 'student' ? 'student' : 'teacher';
    const password = String(payload.password || '').trim() || `Lms@${Math.floor(100000 + Math.random() * 899999)}`;
    if (!name || !username || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Nama, username, dan email valid wajib diisi.');
    }
    if (password.length < 8) throw new Error('Password minimal 8 karakter.');
    if (
      db.users.some(
        (u) =>
          String(u.username || '').toLowerCase() === username.toLowerCase() ||
          String(u.email || '').toLowerCase() === email
      )
    ) {
      throw new Error('Username atau email sudah terdaftar.');
    }
    const newId = nextId(db.users);
    db.users.push({
      id: newId,
      username,
      password_hash: bcrypt.hashSync(password, 10),
      auth_v2_hash: hashPasswordV2(password),
      initial_password: role === 'student' ? password : null,
      name,
      email,
      student_no,
      role,
      is_active: 1,
      verification_status: 'verified',
      created_by: Number(currentUser.id),
      created_at: nowSql(),
    });
    if ((role === 'teacher' || role === 'admin') && Array.isArray(payload.class_ids) && payload.class_ids.length > 0) {
      const validClsSet = new Set(db.classes.map((c) => Number(c.id)));
      const uniqueCids = Array.from(new Set(payload.class_ids.map(Number).filter((cid) => validClsSet.has(cid))));
      uniqueCids.forEach((cid) => {
        db.class_teachers.push({ class_id: cid, teacher_id: newId, assigned_at: nowSql() });
      });
    }
    writeDb(db);
    return { ok: true, data: { createdPassword: password, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'user_role_save') {
    requireSuperAdmin();
    const targetId = Number(payload.user_id);
    const target = db.users.find((u) => Number(u.id) === targetId);
    if (!target) throw new Error('Pengguna tidak ditemukan.');
    const rawRole = String(payload.role || target.role || 'teacher').toLowerCase();
    const nextRole = rawRole === 'admin' ? 'admin' : rawRole === 'student' ? 'student' : 'teacher';
    const isPrimary =
      String(target.username || '').toLowerCase() === 'admin' || Number(target.id) === Number(currentUser.id);
    if (isPrimary && nextRole !== 'admin') {
      throw new Error('Akun Super Admin utama atau akun yang sedang login tidak dapat diturunkan perannya.');
    }
    if (payload.is_active !== undefined && isPrimary && Number(payload.is_active) !== 1) {
      throw new Error('Akun Super Admin utama tidak dapat dinonaktifkan.');
    }
    if (payload.name) target.name = String(payload.name).trim();
    if (payload.student_no !== undefined) target.student_no = String(payload.student_no).trim();
    if (payload.email) {
      const nextEmail = String(payload.email).trim().toLowerCase();
      if (
        db.users.some((u) => String(u.email || '').toLowerCase() === nextEmail && Number(u.id) !== targetId)
      ) {
        throw new Error('Email sudah dipakai oleh pengguna lain.');
      }
      target.email = nextEmail;
    }
    target.role = nextRole;
    if (payload.is_active !== undefined) {
      target.is_active = Number(payload.is_active) === 1 ? 1 : 0;
      target.verification_status = 'verified';
    }
    if (Array.isArray(payload.class_ids)) {
      const validClsSet = new Set(db.classes.map((c) => Number(c.id)));
      const uniqueCids = Array.from(new Set(payload.class_ids.map(Number).filter((cid) => validClsSet.has(cid))));
      const chosenSet = new Set(uniqueCids);
      db.class_teachers = (db.class_teachers || []).filter((ct) => Number(ct.teacher_id) !== targetId);
      if (nextRole === 'teacher' || nextRole === 'admin') {
        uniqueCids.forEach((cid) => {
          db.class_teachers.push({ class_id: cid, teacher_id: targetId, assigned_at: nowSql() });
        });
      }
      db.classes.forEach((c) => {
        if (Number(c.teacher_id) === targetId && !chosenSet.has(Number(c.id)) && Number(currentUser.id) !== targetId) {
          c.teacher_id = Number(currentUser.id);
        }
      });
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'user_role_reset_password') {
    requireSuperAdmin();
    const targetId = Number(payload.user_id);
    const target = db.users.find((u) => Number(u.id) === targetId);
    if (!target) throw new Error('Pengguna tidak ditemukan.');
    const nextPass = String(payload.new_password || '').trim() || `Reset@${Math.floor(100000 + Math.random() * 899999)}`;
    if (nextPass.length < 8) throw new Error('Password minimal 8 karakter.');
    target.password_hash = bcrypt.hashSync(nextPass, 10);
    target.auth_v2_hash = hashPasswordV2(nextPass);
    if (target.role === 'student') target.initial_password = nextPass;
    writeDb(db);
    return { ok: true, data: { newPassword: nextPass, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'user_role_delete') {
    requireSuperAdmin();
    const targetId = Number(payload.user_id);
    const target = db.users.find((u) => Number(u.id) === targetId);
    if (!target) throw new Error('Pengguna tidak ditemukan.');
    if (Number(target.id) === Number(currentUser.id) || String(target.username || '').toLowerCase() === 'admin') {
      throw new Error('Akun Super Admin utama atau akun yang sedang login tidak dapat dihapus.');
    }
    db.users = db.users.filter((u) => Number(u.id) !== targetId);
    db.class_teachers = (db.class_teachers || []).filter((ct) => Number(ct.teacher_id) !== targetId);
    db.classes.forEach((c) => {
      if (Number(c.teacher_id) === targetId) {
        c.teacher_id = Number(currentUser.id);
      }
    });
    db.class_members = db.class_members.filter((cm) => Number(cm.student_id) !== targetId);
    db.notifications = db.notifications.filter((n) => Number(n.user_id) !== targetId);
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  if (action === 'class_join_by_code') {
    const code = String(payload.code || '').trim().toUpperCase();
    if (!code) throw new Error('Masukkan kode kelas terlebih dahulu.');
    const cls = db.classes.find((c) => String(c.code).toUpperCase() === code);
    if (!cls) throw new Error(`Kelas dengan kode "${code}" tidak ditemukan.`);
    const exists = db.class_members.some(
      (cm) => Number(cm.class_id) === Number(cls.id) && Number(cm.student_id) === Number(currentUser.id)
    );
    if (!exists && !canManageClass(currentUser, cls, db.class_teachers)) {
      db.class_members.push({ class_id: Number(cls.id), student_id: Number(currentUser.id), joined_at: nowSql() });
      addNotification(db, {
        user_id: Number(currentUser.id),
        event_key: 'class.joined',
        title: `Berhasil bergabung: ${cls.name}`,
        message: `Anda telah bergabung ke kelas ${cls.name} (${cls.code}).`,
        action_url: `/class/${cls.id}`,
      });
      writeDb(db);
    }
    return { ok: true, data: { joinedClass: cls, ...buildBootstrap(db, currentUser) } };
  }

  if (action === 'discussions_post') {
    const class_id = Number(payload.class_id || 0);
    const recipient_id = payload.recipient_id ? Number(payload.recipient_id) : null;
    const kind = payload.kind === 'direct' ? 'direct' : 'stream';
    const message = String(payload.message || '').trim();
    if (!message) throw new Error('Pesan tidak boleh kosong.');
    if (kind === 'stream' && !class_id) throw new Error('Pilih kelas untuk diskusi.');

    const entry = {
      id: nextId(db.discussions),
      class_id,
      sender_id: Number(currentUser.id),
      recipient_id,
      kind,
      message,
      created_at: nowSql(),
    };
    db.discussions.push(entry);
    if (kind === 'direct' && recipient_id && recipient_id !== Number(currentUser.id)) {
      addNotification(db, {
        user_id: recipient_id,
        event_key: 'discussion.direct',
        title: `Pesan baru dari ${currentUser.name}`,
        message: message.slice(0, 120),
        action_url: '/chat',
      });
    }
    writeDb(db);
    return { ok: true, data: buildBootstrap(db, currentUser) };
  }

  throw new Error(`Action tidak dikenal: ${action}`);
}

export function localPreviewMiddleware() {
  return async (req, res, next) => {
    const reqUrl = new URL(req.url, 'http://localhost');

    if (reqUrl.pathname.startsWith('/api/drive/')) {
      const fileId = reqUrl.pathname.replace('/api/drive/', '').trim();
      const meta = readDriveMeta();
      const info = meta[fileId];
      if (!info) {
        res.statusCode = 404;
        res.end('File tidak ditemukan');
        return;
      }
      const fullPath = info.relPath
        ? path.join(DRIVE_DIR, ...info.relPath.split('/'))
        : path.join(DRIVE_DIR, info.storedName);
      if (!fs.existsSync(fullPath)) {
        res.statusCode = 404;
        res.end('File fisik tidak ditemukan');
        return;
      }
      res.setHeader('Content-Type', info.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `inline; filename="${info.name}"`);
      fs.createReadStream(fullPath).pipe(res);
      return;
    }

    if (reqUrl.pathname !== '/api' && !reqUrl.pathname.startsWith('/api/')) {
      return next();
    }

    if (req.method === 'GET') {
      const action = reqUrl.searchParams.get('action') || 'health';
      const result = handleAction(action, { payload: {} });
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(result));
      return;
    }

    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const body = raw ? JSON.parse(raw) : {};
        const action = reqUrl.searchParams.get('action') || body.action || '';
        const result = handleAction(action, body);
        if (result.status) res.statusCode = result.status;
        res.end(JSON.stringify(result));
      } catch (err) {
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: err.message || 'Permintaan gagal diproses.' }));
      }
    });
  };
}
