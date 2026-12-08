/**
 * Implementasi seluruh API endpoint LMS SULTHAN di Google Apps Script + Google Sheets + Google Drive.
 */
function getSettingsMap_() {
  var rows = readTable_('settings');
  var out = {
    app_name: 'LMS SULTHAN',
    institution_name: 'PGMI - UIN Syarif Hidayatullah Jakarta',
    logo_url: ''
  };
  for (var i = 0; i < rows.length; i++) {
    out[rows[i].key] = rows[i].value || '';
  }
  return out;
}

function setSettingRow_(key, value) {
  var rows = readTable_('settings');
  var found = false;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].key === key) {
      rows[i].value = String(value);
      found = true;
      break;
    }
  }
  if (!found) rows.push({ key: key, value: String(value) });
  writeTable_('settings', rows);
}

function addNotification_(notifs, userId, eventKey, title, message, actionUrl, dedupeKey) {
  if (dedupeKey) {
    for (var i = 0; i < notifs.length; i++) {
      if (Number(notifs[i].user_id) === Number(userId) && notifs[i].dedupe_key === dedupeKey) {
        return false;
      }
    }
  }
  notifs.push({
    id: nextId_(notifs),
    user_id: Number(userId),
    event_key: eventKey,
    dedupe_key: dedupeKey || null,
    title: title,
    message: message,
    action_url: actionUrl || '',
    is_read: 0,
    created_at: nowSql_()
  });
  return true;
}

function notifyClassStudents_(classIds, eventKey, title, message, actionUrl, dedupePrefix) {
  var classMembers = readTable_('class_members');
  var users = readTable_('users');
  var notifs = readTable_('notifications');
  var classSet = {};
  for (var i = 0; i < classIds.length; i++) classSet[Number(classIds[i])] = true;

  var studentIds = {};
  for (var j = 0; j < classMembers.length; j++) {
    if (classSet[Number(classMembers[j].class_id)]) {
      studentIds[Number(classMembers[j].student_id)] = true;
    }
  }
  var count = 0;
  for (var k = 0; k < users.length; k++) {
    var u = users[k];
    if (studentIds[Number(u.id)] && u.role === 'student' && Number(u.is_active) === 1) {
      var dkey = dedupePrefix ? dedupePrefix + ':' + u.id : null;
      if (addNotification_(notifs, u.id, eventKey, title, message, actionUrl, dkey)) count++;
    }
  }
  writeTable_('notifications', notifs);
  return count;
}

function haversineM_(lat1, lon1, lat2, lon2) {
  var R = 6371000;
  var rad = function(v) { return (v * Math.PI) / 180; };
  var p1 = rad(lat1), p2 = rad(lat2);
  var dp = rad(lat2 - lat1), dl = rad(lon2 - lon1);
  var a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function finalizeExpiredAttendance_() {
  var sessions = readTable_('attendance_sessions');
  var classMembers = readTable_('class_members');
  var users = readTable_('users');
  var attendances = readTable_('attendances');
  var now = Date.now();
  var sessChanged = false;
  var attChanged = false;

  for (var i = 0; i < sessions.length; i++) {
    var s = sessions[i];
    if (s.status === 'active' && parseTs_(s.close_at) > 0 && now > parseTs_(s.close_at)) {
      for (var m = 0; m < classMembers.length; m++) {
        if (Number(classMembers[m].class_id) !== Number(s.class_id)) continue;
        var sid = Number(classMembers[m].student_id);
        var activeStudent = users.some(function(u) {
          return Number(u.id) === sid && u.role === 'student' && Number(u.is_active) === 1;
        });
        if (!activeStudent) continue;
        var hasAtt = attendances.some(function(a) {
          return Number(a.session_id) === Number(s.id) && Number(a.student_id) === sid;
        });
        if (!hasAtt) {
          attendances.push({
            id: nextId_(attendances),
            session_id: Number(s.id),
            student_id: sid,
            status: 'alpha',
            latitude: null,
            longitude: null,
            distance_m: null,
            note: 'Tidak mengisi presensi sampai sesi ditutup',
            source: 'system',
            marked_by: null,
            marked_at: nowSql_()
          });
          attChanged = true;
        }
      }
      s.status = 'closed';
      s.closed_at = s.closed_at || nowSql_();
      sessChanged = true;
    }
  }
  if (attChanged) writeTable_('attendances', attendances);
  if (sessChanged) writeTable_('attendance_sessions', sessions);
}

function buildBootstrapData_(user) {
  finalizeExpiredAttendance_();
  var uid = Number(user.id);
  var settings = getSettingsMap_();
  var allClasses = readTable_('classes');
  var allClassTeachers = readTable_('class_teachers');
  var allMembers = readTable_('class_members');
  var allUsers = readTable_('users');
  var allAnns = readTable_('announcements');
  var allAnnCls = readTable_('announcement_classes');
  var allMats = readTable_('materials');
  var allMatCls = readTable_('material_classes');
  var allAssigns = readTable_('assignments');
  var allAssignCls = readTable_('assignment_classes');
  var allSubs = readTable_('submissions');
  var allReturns = readTable_('assignment_returns');
  var allTpls = readTable_('meeting_templates');
  var allMeetings = readTable_('meetings');
  var allSessions = readTable_('attendance_sessions');
  var allAtts = readTable_('attendances');
  var allNotifs = readTable_('notifications');
  var allDisc = readTable_('discussions');

  var notifs = allNotifs
    .filter(function(n) { return Number(n.user_id) === uid; })
    .sort(function(a, b) { return parseTs_(b.created_at) - parseTs_(a.created_at); })
    .slice(0, 200);

  if (isStaffRole_(user)) {
    var superAdmin = isSuperAdmin_(user);
    var classIds = getManagedClassIdMap_(user, allClasses, allClassTeachers);
    var classes = superAdmin
      ? allClasses
      : allClasses.filter(function(c) { return classIds[Number(c.id)]; });
    var class_teachers = superAdmin
      ? allClassTeachers
      : allClassTeachers.filter(function(ct) { return classIds[Number(ct.class_id)] || Number(ct.teacher_id) === uid; });

    var myMemberStudentIds = {};
    allMembers.forEach(function(cm) {
      if (classIds[Number(cm.class_id)]) myMemberStudentIds[Number(cm.student_id)] = true;
    });

    var allStuSanitized = allUsers.filter(function(u) { return u.role === 'student'; }).map(sanitizeUser_);
    var pendingIds = {};
    var pending_students = [];
    var students = [];
    allStuSanitized.forEach(function(s) {
      var sidNum = Number(s.id);
      var reqCids = allMembers
        .filter(function(cm) { return Number(cm.student_id) === sidNum; })
        .map(function(cm) { return Number(cm.class_id); });
      if (s.verification_status === 'pending') {
        pendingIds[sidNum] = true;
        var canSeePending = superAdmin || Number(s.created_by) === uid || reqCids.some(function(rcid) { return classIds[rcid]; });
        if (canSeePending) {
          s.requested_class_ids = reqCids;
          pending_students.push(s);
        }
      } else {
        var canSeeActive = superAdmin || myMemberStudentIds[sidNum] || Number(s.created_by) === uid;
        if (canSeeActive) students.push(s);
      }
    });
    var class_members = allMembers.filter(function(cm) { return classIds[Number(cm.class_id)] && !pendingIds[Number(cm.student_id)]; });

    var linkedAnnIds = {};
    allAnnCls.forEach(function(ac) {
      if (classIds[Number(ac.class_id)]) linkedAnnIds[Number(ac.announcement_id)] = true;
    });
    var announcements = superAdmin
      ? allAnns
      : allAnns.filter(function(a) { return Number(a.teacher_id) === uid || linkedAnnIds[Number(a.id)]; });
    var annIds = {};
    announcements.forEach(function(a) { annIds[Number(a.id)] = true; });
    var announcement_classes = superAdmin ? allAnnCls : allAnnCls.filter(function(ac) { return annIds[Number(ac.announcement_id)]; });

    var linkedMatIds = {};
    allMatCls.forEach(function(mc) {
      if (classIds[Number(mc.class_id)]) linkedMatIds[Number(mc.material_id)] = true;
    });
    var materials = superAdmin
      ? allMats
      : allMats.filter(function(m) { return Number(m.teacher_id) === uid || linkedMatIds[Number(m.id)]; });
    var matIds = {};
    materials.forEach(function(m) { matIds[Number(m.id)] = true; });
    var material_classes = superAdmin ? allMatCls : allMatCls.filter(function(mc) { return matIds[Number(mc.material_id)]; });

    var linkedAssignIds = {};
    allAssignCls.forEach(function(ac) {
      if (classIds[Number(ac.class_id)]) linkedAssignIds[Number(ac.assignment_id)] = true;
    });
    var assignments = superAdmin
      ? allAssigns
      : allAssigns.filter(function(a) { return Number(a.teacher_id) === uid || linkedAssignIds[Number(a.id)]; });
    var assignIds = {};
    assignments.forEach(function(a) { assignIds[Number(a.id)] = true; });
    var assignment_classes = superAdmin ? allAssignCls : allAssignCls.filter(function(ac) { return assignIds[Number(ac.assignment_id)]; });
    var submissions = superAdmin ? allSubs : allSubs.filter(function(s) { return assignIds[Number(s.assignment_id)]; });
    var assignment_returns = superAdmin ? allReturns : allReturns.filter(function(r) { return assignIds[Number(r.assignment_id)]; });

    var meeting_templates = superAdmin ? allTpls : allTpls.filter(function(t) { return Number(t.teacher_id) === uid; });
    var meetings = superAdmin
      ? allMeetings
      : allMeetings.filter(function(m) { return Number(m.teacher_id) === uid || classIds[Number(m.class_id)]; });
    var attendance_sessions = superAdmin
      ? allSessions
      : allSessions.filter(function(s) { return Number(s.teacher_id) === uid || classIds[Number(s.class_id)]; });
    var sessIds = {};
    attendance_sessions.forEach(function(s) { sessIds[Number(s.id)] = true; });
    var attendances = superAdmin ? allAtts : allAtts.filter(function(a) { return sessIds[Number(a.session_id)]; });
    var discussions = superAdmin
      ? allDisc
      : allDisc.filter(function(d) { return classIds[Number(d.class_id)] || Number(d.sender_id) === uid || Number(d.recipient_id) === uid; });
    var managed_users = superAdmin ? allUsers.map(sanitizeUser_) : [];
    var teachers = superAdmin ? allUsers.filter(isStaffRole_).map(sanitizeUser_) : [];

    return {
      user: sanitizeUser_(user),
      settings: settings,
      classes: classes,
      class_teachers: class_teachers,
      class_members: class_members,
      students: students,
      pending_students: pending_students,
      participants: students,
      managed_users: managed_users,
      teachers: teachers,
      announcements: announcements,
      announcement_classes: announcement_classes,
      materials: materials,
      material_classes: material_classes,
      assignments: assignments,
      assignment_classes: assignment_classes,
      submissions: submissions,
      assignment_returns: assignment_returns,
      meeting_templates: meeting_templates,
      meetings: meetings,
      attendance_sessions: attendance_sessions,
      attendances: attendances,
      notifications: notifs,
      discussions: discussions
    };
  }

  // Student scoped
  var myClassIds = {};
  allMembers.forEach(function(cm) {
    if (Number(cm.student_id) === uid) myClassIds[Number(cm.class_id)] = true;
  });
  var classesS = allClasses.filter(function(c) { return myClassIds[Number(c.id)]; });
  var class_membersS = allMembers.filter(function(cm) { return myClassIds[Number(cm.class_id)]; });

  var announcement_classesS = allAnnCls.filter(function(ac) { return myClassIds[Number(ac.class_id)]; });
  var annIdsS = {};
  announcement_classesS.forEach(function(ac) { annIdsS[Number(ac.announcement_id)] = true; });
  var announcementsS = allAnns.filter(function(a) { return annIdsS[Number(a.id)]; });

  var material_classesS = allMatCls.filter(function(mc) { return myClassIds[Number(mc.class_id)]; });
  var matIdsS = {};
  material_classesS.forEach(function(mc) { matIdsS[Number(mc.material_id)] = true; });
  var materialsS = allMats.filter(function(m) { return matIdsS[Number(m.id)]; });

  var assignment_classesS = allAssignCls.filter(function(ac) { return myClassIds[Number(ac.class_id)]; });
  var assignIdsS = {};
  assignment_classesS.forEach(function(ac) { assignIdsS[Number(ac.assignment_id)] = true; });
  var assignmentsS = allAssigns.filter(function(a) { return assignIdsS[Number(a.id)]; });
  var submissionsS = allSubs.filter(function(s) { return Number(s.student_id) === uid && assignIdsS[Number(s.assignment_id)]; });
  var assignment_returnsS = allReturns.filter(function(r) { return Number(r.student_id) === uid && assignIdsS[Number(r.assignment_id)]; });

  var meetingsS = allMeetings.filter(function(m) { return myClassIds[Number(m.class_id)] && m.status === 'released'; });
  var meetIdsS = {};
  meetingsS.forEach(function(m) { meetIdsS[Number(m.id)] = true; });
  var attendance_sessionsS = allSessions.filter(function(s) { return myClassIds[Number(s.class_id)] && meetIdsS[Number(s.meeting_id)]; });
  var sessIdsS = {};
  attendance_sessionsS.forEach(function(s) { sessIdsS[Number(s.id)] = true; });
  var attendancesS = allAtts.filter(function(a) { return Number(a.student_id) === uid && sessIdsS[Number(a.session_id)]; });
  var peerIdsS = {};
  classesS.forEach(function(c) { peerIdsS[Number(c.teacher_id)] = true; });
  class_membersS.forEach(function(cm) { peerIdsS[Number(cm.student_id)] = true; });
  var participantsS = allUsers.filter(function(u) { return peerIdsS[Number(u.id)] && Number(u.is_active === '' ? 1 : u.is_active) === 1; }).map(function(u) {
    return { id: Number(u.id), name: String(u.name || ''), role: String(u.role || 'student'), student_no: String(u.student_no || '') };
  });
  var discussionsS = allDisc.filter(function(d) { return myClassIds[Number(d.class_id)] || Number(d.sender_id) === uid || Number(d.recipient_id) === uid; });

  return {
    user: sanitizeUser_(user),
    settings: settings,
    classes: classesS,
    class_members: class_membersS,
    students: participantsS,
    participants: participantsS,
    announcements: announcementsS,
    announcement_classes: announcement_classesS,
    materials: materialsS,
    material_classes: material_classesS,
    assignments: assignmentsS,
    assignment_classes: assignment_classesS,
    submissions: submissionsS,
    assignment_returns: assignment_returnsS,
    meeting_templates: [],
    meetings: meetingsS,
    attendance_sessions: attendance_sessionsS,
    attendances: attendancesS,
    notifications: notifs,
    discussions: discussionsS
  };
}

function dispatchAction_(action, body) {
  var payload = (body && body.payload) || {};

  if (action === 'health') {
    return { ok: true, data: { mode: 'google-apps-script', status: 'healthy', timestamp: nowSql_() } };
  }

  if (action === 'landing_stats') {
    var pubClasses = readTable_('classes');
    var pubUsers = readTable_('users');
    return {
      ok: true,
      data: {
        settings: getSettingsMap_(),
        stats: {
          classes: pubClasses.length,
          students: pubUsers.filter(function(u) { return u.role === 'student' && Number(u.is_active === '' ? 1 : u.is_active) === 1; }).length,
          materials: readTable_('materials').length,
          assignments: readTable_('assignments').length
        },
        featuredClasses: pubClasses.slice(0, 4).map(function(c) {
          return { id: Number(c.id), name: c.name, code: c.code };
        }),
        classes: pubClasses.map(function(c) {
          return { id: Number(c.id), name: c.name, code: c.code };
        })
      }
    };
  }

  if (action === 'auth_register' || action === 'auth_google_signin') {
    var gEmail = String(payload.email || payload.google_email || '').trim().toLowerCase();
    var gName = String(payload.name || payload.google_name || '').trim();
    var gNo = String(payload.student_no || '').trim();
    var gClassId = Number(payload.class_id || 0);
    var gCode = String(payload.class_code || '').trim().toUpperCase();
    var gPass = String(payload.password || '').trim();
    if (!gEmail || gEmail.indexOf('@') < 1) return { ok: false, error: 'Masukkan alamat email yang valid.' };
    if (!gName) return { ok: false, error: 'Nama lengkap wajib diisi.' };
    if (gPass.length < 8) return { ok: false, error: 'Password minimal 8 karakter.' };

    var gUsers = readTable_('users');
    var existingEmailUser = gUsers.find(function(u) { return String(u.email || '').toLowerCase() === gEmail; });
    if (existingEmailUser) {
      if (Number(existingEmailUser.is_active) === -1 || String(existingEmailUser.verification_status || '') === 'pending') {
        return { ok: false, error: 'Email ini sudah mendaftar dan sedang menunggu verifikasi Dosen/Admin.' };
      }
      return { ok: false, error: 'Email sudah terdaftar di LMS. Silakan masuk atau gunakan Lupa Password.' };
    }

    var allRegClasses = readTable_('classes');
    var targetGCls = null;
    if (gClassId > 0) {
      targetGCls = allRegClasses.find(function(c) { return Number(c.id) === gClassId; });
      if (!targetGCls) return { ok: false, error: 'Kelas yang dipilih tidak ditemukan.' };
    } else if (gCode) {
      targetGCls = allRegClasses.find(function(c) { return String(c.code).toUpperCase() === gCode; });
      if (!targetGCls) return { ok: false, error: 'Kode kelas "' + gCode + '" tidak ditemukan.' };
    }

    var baseUname = gEmail.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '') || ('user' + Date.now());
    if (gUsers.some(function(u) { return String(u.username).toLowerCase() === baseUname.toLowerCase(); })) {
      baseUname = baseUname + '_' + Math.floor(100 + Math.random() * 899);
    }
    var newGId = nextId_(gUsers);
    var newRegUser = {
      id: newGId, username: baseUname, password_hash: '', auth_v2_hash: hashPasswordV2_(gPass),
      initial_password: null, name: gName, email: gEmail, student_no: gNo, role: 'student',
      is_active: -1, verification_status: 'pending', created_at: nowSql_()
    };
    gUsers.push(newRegUser);
    writeTable_('users', gUsers);

    if (targetGCls) {
      var cmsG = readTable_('class_members');
      cmsG.push({ class_id: Number(targetGCls.id), student_id: newGId, joined_at: nowSql_() });
      writeTable_('class_members', cmsG);
    }

    var notifyTeacherRow = targetGCls
      ? gUsers.find(function(u) { return Number(u.id) === Number(targetGCls.teacher_id); })
      : gUsers.find(function(u) { return u.role === 'teacher'; });
    if (notifyTeacherRow) {
      var regNotifs = readTable_('notifications');
      var regClsInfo = targetGCls ? ('Memilih kelas ' + targetGCls.code + ' - ' + targetGCls.name) : 'Belum memilih kelas';
      addNotification_(regNotifs, notifyTeacherRow.id, 'student.registered', 'Pendaftar Baru Menunggu Verifikasi: ' + gName, regClsInfo + '. Verifikasi di menu Mahasiswa.', '/students');
      writeTable_('notifications', regNotifs);
    }

    return {
      ok: true,
      data: {
        pendingVerification: true,
        username: baseUname,
        email: gEmail,
        name: gName,
        className: targetGCls ? (targetGCls.code + ' · ' + targetGCls.name) : ''
      }
    };
  }

  if (action === 'auth_request_reset') {
    var rEmail = String(payload.email || '').trim().toLowerCase();
    if (!rEmail) return { ok: false, error: 'Masukkan alamat Akun Google yang terdaftar.' };
    var rUsers = readTable_('users');
    var rUser = rUsers.find(function(u) { return String(u.email || '').toLowerCase() === rEmail && Number(u.is_active === '' ? 1 : u.is_active) === 1; });
    if (!rUser) return { ok: false, error: 'Akun Google tersebut tidak terdaftar di LMS.' };
    var otp = String(Math.floor(100000 + Math.random() * 899999));
    var exp = Utilities.formatDate(new Date(Date.now() + 15 * 60000), LMS_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
    var resets = readTable_('password_resets');
    resets.push({ id: nextId_(resets), user_id: Number(rUser.id), email: rEmail, otp: otp, expires_at: exp, used: 0, created_at: nowSql_() });
    writeTable_('password_resets', resets);
    MailApp.sendEmail({
      to: rUser.email,
      subject: 'Kode Reset Password — ' + (getSettingsMap_().app_name || 'LMS SULTHAN'),
      body: 'Halo ' + rUser.name + ',\n\nKode OTP reset password Anda adalah: ' + otp + '\nBerlaku selama 15 menit.\n\nUsername Anda: ' + rUser.username
    });
    return { ok: true, data: { sent: true, userName: rUser.name, username: rUser.username, email: rEmail } };
  }

  if (action === 'auth_confirm_reset') {
    var cEmail = String(payload.email || '').trim().toLowerCase();
    var cOtp = String(payload.otp || '').trim();
    var cPass = String(payload.new_password || '');
    if (payload.id_token) {
      var tokC = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(payload.id_token), { muteHttpExceptions: true });
      if (tokC.getResponseCode() !== 200) return { ok: false, error: 'Token Google tidak valid.' };
      var tokCInfo = JSON.parse(tokC.getContentText());
      cEmail = String(tokCInfo.email || '').toLowerCase();
    }
    if (!cEmail || cPass.length < 8) return { ok: false, error: 'Email Google dan password baru min 8 karakter wajib diisi.' };
    var cUsers = readTable_('users');
    var cUser = cUsers.find(function(u) { return String(u.email || '').toLowerCase() === cEmail && Number(u.is_active === '' ? 1 : u.is_active) === 1; });
    if (!cUser) return { ok: false, error: 'Akun tidak ditemukan.' };
    if (!payload.id_token) {
      var cResets = readTable_('password_resets');
      var foundReset = null;
      for (var ri = cResets.length - 1; ri >= 0; ri--) {
        if (cResets[ri].email === cEmail && cResets[ri].otp === cOtp && Number(cResets[ri].used) === 0) {
          foundReset = cResets[ri];
          break;
        }
      }
      if (!foundReset) return { ok: false, error: 'Kode OTP salah atau sudah digunakan.' };
      if (parseTs_(foundReset.expires_at) < Date.now()) return { ok: false, error: 'Kode OTP sudah kedaluwarsa.' };
      foundReset.used = 1;
      writeTable_('password_resets', cResets);
    }
    cUser.auth_v2_hash = hashPasswordV2_(cPass);
    if (cUser.role === 'student') cUser.initial_password = null;
    writeTable_('users', cUsers);
    return { ok: true, data: { message: 'Password berhasil direset!', username: cUser.username } };
  }

  if (action === 'auth_preview_accounts') {
    return { ok: true, data: { isLocalPreview: false, settings: getSettingsMap_() } };
  }

  if (action === 'auth_login') {
    var username = String(payload.username || '').trim().toLowerCase();
    var password = String(payload.password || '');
    var users = readTable_('users');
    var user = null;
    for (var i = 0; i < users.length; i++) {
      if (String(users[i].username || '').toLowerCase() === username) {
        user = users[i];
        break;
      }
    }
    if (!user && username.indexOf('@') > 0) {
      for (var j = 0; j < users.length; j++) {
        if (String(users[j].email || '').toLowerCase() === username) {
          user = users[j];
          break;
        }
      }
    }
    if (!user || !verifyPassword_(password, user)) {
      return { ok: false, error: 'Username atau password salah.' };
    }
    if (Number(user.is_active) === -1 || String(user.verification_status || '') === 'pending') {
      return { ok: false, error: 'Akun Anda sedang menunggu verifikasi Dosen/Admin.' };
    }
    if (Number(user.is_active === '' ? 1 : user.is_active) !== 1) {
      return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh admin.' };
    }
    if (!user.auth_v2_hash) {
      user.auth_v2_hash = hashPasswordV2_(password);
      writeTable_('users', users);
    }
    var token = signToken_(user);
    var boot = buildBootstrapData_(user);
    boot.token = token;
    return { ok: true, data: boot };
  }

  var claims = verifyToken_(body && body.token);
  if (!claims) {
    return { ok: false, status: 401, error: 'Sesi berakhir atau token tidak valid. Silakan login kembali.' };
  }

  var allUsers = readTable_('users');
  var currentUser = null;
  for (var uIdx = 0; uIdx < allUsers.length; uIdx++) {
    if (Number(allUsers[uIdx].id) === Number(claims.uid) && Number(allUsers[uIdx].is_active === '' ? 1 : allUsers[uIdx].is_active) === 1) {
      currentUser = allUsers[uIdx];
      break;
    }
  }
  if (!currentUser) return { ok: false, status: 401, error: 'Akun tidak ditemukan atau nonaktif.' };

  var requireTeacher = function() {
    if (!isStaffRole_(currentUser)) throw new Error('Akses khusus guru/admin.');
  };
  var requireSuperAdmin = function() {
    if (!isSuperAdmin_(currentUser)) throw new Error('Akses khusus Super Admin.');
  };

  if (action === 'bootstrap_data' || action === 'auth_me') {
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'profile_update') {
    var name = String(payload.name || '').trim();
    var email = String(payload.email || '').trim().toLowerCase();
    var student_no = String(payload.student_no || '').trim();
    if (!name || email.indexOf('@') < 1) throw new Error('Nama lengkap dan format email valid wajib diisi.');
    for (var p = 0; p < allUsers.length; p++) {
      if (String(allUsers[p].email || '').toLowerCase() === email && Number(allUsers[p].id) !== Number(currentUser.id)) {
        throw new Error('Email sudah digunakan akun lain.');
      }
    }
    currentUser.name = name;
    currentUser.email = email;
    currentUser.student_no = student_no;
    writeTable_('users', allUsers);
    return { ok: true, data: { user: sanitizeUser_(currentUser) } };
  }

  if (action === 'password_change') {
    var oldPass = String(payload.old_password || '');
    var newPass = String(payload.new_password || '');
    if (!verifyPassword_(oldPass, currentUser)) throw new Error('Password lama salah.');
    if (newPass.length < 8) throw new Error('Password baru minimal 8 karakter.');
    currentUser.auth_v2_hash = hashPasswordV2_(newPass);
    if (currentUser.role === 'student') currentUser.initial_password = null;
    writeTable_('users', allUsers);
    return { ok: true, data: { message: 'Password berhasil diperbarui.' } };
  }

  if (action === 'notifications_mark_read') {
    var notifs = readTable_('notifications');
    for (var ni = 0; ni < notifs.length; ni++) {
      if (Number(notifs[ni].user_id) === Number(currentUser.id)) {
        if (payload.all || Number(notifs[ni].id) === Number(payload.id)) {
          notifs[ni].is_read = 1;
        }
      }
    }
    writeTable_('notifications', notifs);
    return { ok: true, data: { notifications: buildBootstrapData_(currentUser).notifications } };
  }

  if (action === 'settings_update') {
    requireSuperAdmin();
    var appName = String(payload.app_name || '').trim();
    var instName = String(payload.institution_name || '').trim();
    var logoUrl = String(payload.logo_url || '').trim();
    if (payload.logoFile) {
      logoUrl = uploadFileToDrive_(payload.logoFile, ['Pengaturan LMS', 'Logo Aplikasi']).url;
    }
    if (!appName || !instName) throw new Error('Nama aplikasi dan instansi wajib.');
    setSettingRow_('app_name', appName);
    setSettingRow_('institution_name', instName);
    if (logoUrl) setSettingRow_('logo_url', logoUrl);
    return { ok: true, data: { settings: getSettingsMap_() } };
  }

  if (action === 'settings_reset_identity') {
    requireSuperAdmin();
    setSettingRow_('app_name', 'LMS SULTHAN');
    setSettingRow_('institution_name', 'PGMI - UIN Syarif Hidayatullah Jakarta');
    setSettingRow_('logo_url', 'https://drive.google.com/file/d/1Iw4pWQppS-EAzGsstrWSGmOykBzi-bzr/view?usp=sharing');
    return { ok: true, data: { settings: getSettingsMap_() } };
  }

  if (action === 'class_save') {
    requireTeacher();
    var classes = readTable_('classes');
    var cid = payload.id ? Number(payload.id) : 0;
    var cname = String(payload.name || '').trim();
    var ccode = String(payload.code || '').trim().toUpperCase();
    var cdesc = String(payload.description || '').trim();
    var ccolor = String(payload.theme_color || '#2563eb').trim();
    var clogo = String(payload.logo_url || '').trim();
    var cbg = String(payload.background_url || '').trim();
    if (!cname || !ccode) throw new Error('Nama dan kode kelas wajib diisi.');
    var clsFolderName = formatClassFolderName_({ code: ccode, name: cname }, ccode);
    if (payload.logoFile) clogo = uploadFileToDrive_(payload.logoFile, [clsFolderName, 'Branding Kelas', 'Logo']).url;
    if (payload.backgroundFile) cbg = uploadFileToDrive_(payload.backgroundFile, [clsFolderName, 'Branding Kelas', 'Banner']).url;

    for (var ci = 0; ci < classes.length; ci++) {
      if (String(classes[ci].code).toUpperCase() === ccode && Number(classes[ci].id) !== cid) {
        throw new Error('Kode kelas sudah digunakan.');
      }
    }
    var reqOwnerId = isSuperAdmin_(currentUser) && payload.teacher_id ? Number(payload.teacher_id) : Number(currentUser.id);
    if (cid) {
      var clsTListSave = readTable_('class_teachers');
      var foundCls = null;
      for (var cj = 0; cj < classes.length; cj++) {
        if (Number(classes[cj].id) === cid && canManageClass_(currentUser, classes[cj], clsTListSave)) {
          foundCls = classes[cj];
          break;
        }
      }
      if (!foundCls) throw new Error('Kelas tidak ditemukan atau Anda tidak memiliki akses.');
      foundCls.name = cname; foundCls.code = ccode; foundCls.description = cdesc;
      foundCls.theme_color = ccolor; foundCls.logo_url = clogo; foundCls.background_url = cbg;
      if (isSuperAdmin_(currentUser) && payload.teacher_id) foundCls.teacher_id = reqOwnerId;
    } else {
      classes.push({
        id: nextId_(classes),
        teacher_id: reqOwnerId,
        name: cname,
        code: ccode,
        description: cdesc,
        theme_color: ccolor,
        logo_url: clogo,
        background_url: cbg,
        created_at: nowSql_()
      });
    }
    writeTable_('classes', classes);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'class_delete') {
    requireTeacher();
    var delCid = Number(payload.id);
    var classesD = readTable_('classes');
    var clsTListDel = readTable_('class_teachers');
    var targetCls = classesD.find(function(c) { return Number(c.id) === delCid && canManageClass_(currentUser, c, clsTListDel); });
    if (!targetCls) throw new Error('Kelas tidak ditemukan atau Anda tidak memiliki akses.');
    notifyClassStudents_([delCid], 'class.deleted', 'Kelas dihapus: ' + targetCls.name, 'Pengajar telah menghapus kelas ini dari LMS.', '/classes');
    writeTable_('classes', classesD.filter(function(c) { return Number(c.id) !== delCid; }));
    writeTable_('class_teachers', clsTListDel.filter(function(ct) { return Number(ct.class_id) !== delCid; }));
    writeTable_('class_members', readTable_('class_members').filter(function(cm) { return Number(cm.class_id) !== delCid; }));
    writeTable_('announcement_classes', readTable_('announcement_classes').filter(function(ac) { return Number(ac.class_id) !== delCid; }));
    writeTable_('material_classes', readTable_('material_classes').filter(function(mc) { return Number(mc.class_id) !== delCid; }));
    writeTable_('assignment_classes', readTable_('assignment_classes').filter(function(ac) { return Number(ac.class_id) !== delCid; }));
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'class_add_member') {
    requireTeacher();
    var cidA = Number(payload.class_id);
    var sidA = Number(payload.student_id);
    var clsTAdd = readTable_('class_teachers');
    var clsAddTarget = readTable_('classes').find(function(c) { return Number(c.id) === cidA && canManageClass_(currentUser, c, clsTAdd); });
    if (!clsAddTarget) throw new Error('Kelas tidak ditemukan atau Anda tidak memiliki akses.');
    var membersA = readTable_('class_members');
    if (!membersA.some(function(cm) { return Number(cm.class_id) === cidA && Number(cm.student_id) === sidA; })) {
      membersA.push({ class_id: cidA, student_id: sidA, joined_at: nowSql_() });
      writeTable_('class_members', membersA);
    }
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'class_remove_member') {
    requireTeacher();
    var cidR = Number(payload.class_id);
    var sidR = Number(payload.student_id);
    var clsTRem = readTable_('class_teachers');
    var clsRemTarget = readTable_('classes').find(function(c) { return Number(c.id) === cidR && canManageClass_(currentUser, c, clsTRem); });
    if (!clsRemTarget) throw new Error('Kelas tidak ditemukan atau Anda tidak memiliki akses.');
    writeTable_('class_members', readTable_('class_members').filter(function(cm) {
      return !(Number(cm.class_id) === cidR && Number(cm.student_id) === sidR);
    }));
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'student_create') {
    requireTeacher();
    var sName = String(payload.name || '').trim();
    var sUser = String(payload.username || '').trim();
    var sMail = String(payload.email || '').trim().toLowerCase();
    var sNo = String(payload.student_no || '').trim();
    var sClass = Number(payload.class_id || 0);
    var sPass = String(payload.password || '').trim() || ('Mhs@' + Math.floor(100000 + Math.random() * 899999));
    if (!sName || !sUser || !sMail || !sClass) throw new Error('Nama, username, email, dan kelas wajib.');
    var sClsT = readTable_('class_teachers');
    var sTargetCls = readTable_('classes').find(function(c) { return Number(c.id) === sClass && canManageClass_(currentUser, c, sClsT); });
    if (!sTargetCls) throw new Error('Kelas tidak ditemukan atau Anda tidak memiliki akses.');
    if (allUsers.some(function(u) { return String(u.username).toLowerCase() === sUser.toLowerCase() || String(u.email || '').toLowerCase() === sMail; })) {
      throw new Error('Username atau email sudah digunakan.');
    }
    var newUid = nextId_(allUsers);
    allUsers.push({
      id: newUid, username: sUser, password_hash: '', auth_v2_hash: hashPasswordV2_(sPass),
      initial_password: sPass, name: sName, email: sMail, student_no: sNo,
      role: 'student', is_active: 1, verification_status: 'verified', created_by: Number(currentUser.id), created_at: nowSql_()
    });
    writeTable_('users', allUsers);
    var cms = readTable_('class_members');
    cms.push({ class_id: sClass, student_id: newUid, joined_at: nowSql_() });
    writeTable_('class_members', cms);
    var resStu = buildBootstrapData_(currentUser);
    resStu.createdPassword = sPass;
    return { ok: true, data: resStu };
  }

  if (action === 'student_import') {
    requireTeacher();
    var importRows = payload.rows || [];
    var impClsT = readTable_('class_teachers');
    var clsList = readTable_('classes').filter(function(c) { return canManageClass_(currentUser, c, impClsT); });
    var clsByCode = {};
    clsList.forEach(function(c) { clsByCode[String(c.code).toUpperCase()] = c; });
    var cmList = readTable_('class_members');
    var okCount = 0, skipCount = 0;

    for (var ir = 0; ir < importRows.length; ir++) {
      var r = importRows[ir];
      var rName = String(r.name || '').trim();
      var rUser = String(r.username || '').trim();
      var rMail = String(r.email || '').trim().toLowerCase();
      var rCode = String(r.class_code || '').trim().toUpperCase();
      var rCls = clsByCode[rCode];
      if (!rName || !rUser || !rMail || !rCls) { skipCount++; continue; }
      var exU = allUsers.find(function(u) { return String(u.username).toLowerCase() === rUser.toLowerCase() || String(u.email || '').toLowerCase() === rMail; });
      if (exU) {
        if (!cmList.some(function(cm) { return Number(cm.class_id) === Number(rCls.id) && Number(cm.student_id) === Number(exU.id); })) {
          cmList.push({ class_id: Number(rCls.id), student_id: Number(exU.id), joined_at: nowSql_() });
          okCount++;
        } else skipCount++;
        continue;
      }
      var rPass = String(r.password || '').trim() || 'student123';
      var rId = nextId_(allUsers);
      allUsers.push({
        id: rId, username: rUser, password_hash: '', auth_v2_hash: hashPasswordV2_(rPass),
        initial_password: rPass, name: rName, email: rMail, student_no: String(r.student_no || '').trim(),
        role: 'student', is_active: 1, verification_status: 'verified', created_by: Number(currentUser.id), created_at: nowSql_()
      });
      cmList.push({ class_id: Number(rCls.id), student_id: rId, joined_at: nowSql_() });
      okCount++;
    }
    writeTable_('users', allUsers);
    writeTable_('class_members', cmList);
    var impBoot = buildBootstrapData_(currentUser);
    impBoot.okCount = okCount;
    impBoot.skipCount = skipCount;
    return { ok: true, data: impBoot };
  }

  if (action === 'student_update') {
    requireTeacher();
    var targetStu = allUsers.find(function(u) { return Number(u.id) === Number(payload.student_id) && u.role === 'student'; });
    if (!targetStu || !canManageStudent_(currentUser, targetStu, readTable_('classes'), readTable_('class_members'), readTable_('class_teachers'))) {
      throw new Error('Peserta tidak ditemukan atau bukan peserta kelas Anda.');
    }
    if (payload.name) targetStu.name = String(payload.name).trim();
    if (payload.student_no !== undefined) targetStu.student_no = String(payload.student_no).trim();
    if (payload.email) targetStu.email = String(payload.email).trim().toLowerCase();
    writeTable_('users', allUsers);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'student_reset_password') {
    requireTeacher();
    var rstStu = allUsers.find(function(u) { return Number(u.id) === Number(payload.student_id) && u.role === 'student'; });
    if (!rstStu || !canManageStudent_(currentUser, rstStu, readTable_('classes'), readTable_('class_members'), readTable_('class_teachers'))) {
      throw new Error('Peserta tidak ditemukan atau bukan peserta kelas Anda.');
    }
    var np = String(payload.new_password || '').trim() || ('Reset@' + Math.floor(100000 + Math.random() * 899999));
    if (np.length < 8) throw new Error('Password minimal 8 karakter.');
    rstStu.auth_v2_hash = hashPasswordV2_(np);
    rstStu.initial_password = np;
    writeTable_('users', allUsers);
    var rBoot = buildBootstrapData_(currentUser);
    rBoot.newPassword = np;
    return { ok: true, data: rBoot };
  }

  if (action === 'student_verify') {
    requireTeacher();
    var verIds = (payload.student_ids || (payload.student_id ? [payload.student_id] : [])).map(Number).filter(Boolean);
    if (!verIds.length) throw new Error('Pilih minimal satu pendaftar untuk diverifikasi.');
    var targetClsId = Number(payload.target_class_id || 0);
    var allVerClasses = readTable_('classes');
    var allVerClassTeachers = readTable_('class_teachers');
    var verClsMap = {};
    allVerClasses.forEach(function(c) { verClsMap[Number(c.id)] = c; });
    if (targetClsId > 0) {
      if (!verClsMap[targetClsId] || !canManageClass_(currentUser, verClsMap[targetClsId], allVerClassTeachers)) {
        throw new Error('Kelas tujuan tidak ditemukan atau Anda tidak memiliki akses.');
      }
    }

    var verMembers = readTable_('class_members');
    var missingNames = [];
    var matchedStudents = [];
    verIds.forEach(function(sid) {
      var s = allUsers.find(function(u) { return Number(u.id) === sid && u.role === 'student'; });
      if (!s || !canManageStudent_(currentUser, s, allVerClasses, verMembers, allVerClassTeachers)) return;
      matchedStudents.push(s);
      if (targetClsId === 0) {
        var hasClass = verMembers.some(function(cm) { return Number(cm.student_id) === sid; });
        if (!hasClass) missingNames.push(s.name);
      }
    });
    if (!matchedStudents.length) throw new Error('Pendaftar tidak ditemukan atau di luar wewenang kelas Anda.');
    if (missingNames.length) {
      throw new Error('Pendaftar berikut belum memiliki kelas: ' + missingNames.join(', ') + '. Pilih kelas tujuan terlebih dahulu.');
    }

    var verNotifs = readTable_('notifications');
    matchedStudents.forEach(function(s) {
      var sid = Number(s.id);
      if (targetClsId > 0) {
        verMembers = verMembers.filter(function(cm) { return Number(cm.student_id) !== sid; });
        verMembers.push({ class_id: targetClsId, student_id: sid, joined_at: nowSql_() });
      }
      s.is_active = 1;
      s.verification_status = 'verified';
      var stuClsNames = verMembers
        .filter(function(cm) { return Number(cm.student_id) === sid; })
        .map(function(cm) { return verClsMap[Number(cm.class_id)] ? verClsMap[Number(cm.class_id)].name : ''; })
        .filter(Boolean);
      addNotification_(verNotifs, sid, 'account.verified', 'Akun Terverifikasi!', 'Akun Anda telah disetujui dan masuk kelas: ' + (stuClsNames.join(', ') || '-'), '/classes');
    });
    writeTable_('users', allUsers);
    writeTable_('class_members', verMembers);
    writeTable_('notifications', verNotifs);
    var vBoot = buildBootstrapData_(currentUser);
    vBoot.verifiedCount = matchedStudents.length;
    return { ok: true, data: vBoot };
  }

  if (action === 'student_reject') {
    requireTeacher();
    var rejIds = (payload.student_ids || (payload.student_id ? [payload.student_id] : [])).map(Number).filter(Boolean);
    if (!rejIds.length) throw new Error('Pilih minimal satu pendaftar untuk ditolak.');
    var rejClsList = readTable_('classes');
    var rejClsT = readTable_('class_teachers');
    var rejCmList = readTable_('class_members');
    var rejSet = {};
    rejIds.forEach(function(rid) {
      var stuObj = allUsers.find(function(u) { return Number(u.id) === rid && u.role === 'student'; });
      if (stuObj && canManageStudent_(currentUser, stuObj, rejClsList, rejCmList, rejClsT)) {
        rejSet[rid] = true;
      }
    });
    writeTable_('users', allUsers.filter(function(u) { return !(rejSet[Number(u.id)] && u.role === 'student'); }));
    writeTable_('class_members', rejCmList.filter(function(cm) { return !rejSet[Number(cm.student_id)]; }));
    writeTable_('notifications', readTable_('notifications').filter(function(n) { return !rejSet[Number(n.user_id)]; }));
    var rejBoot = buildBootstrapData_(currentUser);
    rejBoot.rejectedCount = Object.keys(rejSet).length;
    return { ok: true, data: rejBoot };
  }

  if (action === 'student_toggle_active') {
    requireTeacher();
    var togStu = allUsers.find(function(u) { return Number(u.id) === Number(payload.student_id) && u.role === 'student'; });
    if (!togStu || !canManageStudent_(currentUser, togStu, readTable_('classes'), readTable_('class_members'), readTable_('class_teachers'))) {
      throw new Error('Peserta tidak ditemukan atau bukan peserta kelas Anda.');
    }
    togStu.is_active = Number(togStu.is_active) === 1 ? 0 : 1;
    togStu.verification_status = 'verified';
    writeTable_('users', allUsers);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'student_delete') {
    requireTeacher();
    var delSid = Number(payload.student_id);
    var delStu = allUsers.find(function(u) { return Number(u.id) === delSid && u.role === 'student'; });
    if (!delStu || !canManageStudent_(currentUser, delStu, readTable_('classes'), readTable_('class_members'), readTable_('class_teachers'))) {
      throw new Error('Peserta tidak ditemukan atau bukan peserta kelas Anda.');
    }
    writeTable_('users', allUsers.filter(function(u) { return !(Number(u.id) === delSid && u.role === 'student'); }));
    writeTable_('class_members', readTable_('class_members').filter(function(cm) { return Number(cm.student_id) !== delSid; }));
    writeTable_('submissions', readTable_('submissions').filter(function(s) { return Number(s.student_id) !== delSid; }));
    writeTable_('assignment_returns', readTable_('assignment_returns').filter(function(r) { return Number(r.student_id) !== delSid; }));
    writeTable_('attendances', readTable_('attendances').filter(function(a) { return Number(a.student_id) !== delSid; }));
    writeTable_('notifications', readTable_('notifications').filter(function(n) { return Number(n.user_id) !== delSid; }));
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'student_export_passwords') {
    requireTeacher();
    var expClasses = readTable_('classes');
    var expClassTeachers = readTable_('class_teachers');
    var expMembers = readTable_('class_members');
    var rowsExp = allUsers.filter(function(u) {
      return u.role === 'student' && canManageStudent_(currentUser, u, expClasses, expMembers, expClassTeachers);
    }).map(function(s) {
      var stLabel = Number(s.is_active) === -1 || String(s.verification_status || '') === 'pending'
        ? 'Menunggu Verifikasi'
        : Number(s.is_active) === 1
          ? 'Aktif'
          : 'Nonaktif';
      return {
        name: s.name, username: s.username, email: s.email || '',
        student_no: s.student_no || '', initial_password: s.initial_password || '(Sudah diganti peserta)',
        status: stLabel
      };
    });
    return { ok: true, data: { rows: rowsExp } };
  }

  if (action === 'announcement_save') {
    requireTeacher();
    var anns = readTable_('announcements');
    var annCls = readTable_('announcement_classes');
    var aid = payload.id ? Number(payload.id) : 0;
    var aTitle = String(payload.title || '').trim();
    var aBody = String(payload.body || '').trim();
    var aLink = String(payload.link || '').trim();
    var aCids = (payload.class_ids || []).map(Number).filter(Boolean);
    if (!aTitle || !aBody || !aCids.length) throw new Error('Judul, isi, dan minimal satu kelas wajib.');

    if (aid) {
      var aManagedMap = getManagedClassIdMap_(currentUser, readTable_('classes'), readTable_('class_teachers'));
      var exAnn = anns.find(function(a) {
        return Number(a.id) === aid && (canManageOwned_(currentUser, a.teacher_id) || annCls.some(function(ac) { return Number(ac.announcement_id) === aid && aManagedMap[Number(ac.class_id)]; }));
      });
      if (!exAnn) throw new Error('Pengumuman tidak ditemukan.');
      exAnn.title = aTitle; exAnn.body = aBody; exAnn.link = aLink;
      annCls = annCls.filter(function(ac) { return Number(ac.announcement_id) !== aid; });
      aCids.forEach(function(cid) { annCls.push({ announcement_id: aid, class_id: cid }); });
      writeTable_('announcements', anns);
      writeTable_('announcement_classes', annCls);
      notifyClassStudents_(aCids, 'announcement.updated', 'Pengumuman diperbarui: ' + aTitle, aBody, '/announcements');
    } else {
      var newAid = nextId_(anns);
      anns.push({ id: newAid, teacher_id: Number(currentUser.id), title: aTitle, body: aBody, link: aLink, created_at: nowSql_() });
      aCids.forEach(function(cid) { annCls.push({ announcement_id: newAid, class_id: cid }); });
      writeTable_('announcements', anns);
      writeTable_('announcement_classes', annCls);
      notifyClassStudents_(aCids, 'announcement.published', 'Pengumuman baru: ' + aTitle, aBody, '/announcements', 'announcement-' + newAid);
    }
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'announcement_delete') {
    requireTeacher();
    var delAid = Number(payload.id);
    writeTable_('announcements', readTable_('announcements').filter(function(a) { return Number(a.id) !== delAid; }));
    writeTable_('announcement_classes', readTable_('announcement_classes').filter(function(ac) { return Number(ac.announcement_id) !== delAid; }));
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'material_save') {
    requireTeacher();
    var mats = readTable_('materials');
    var matCls = readTable_('material_classes');
    var mid = payload.id ? Number(payload.id) : 0;
    var mTitle = String(payload.title || '').trim();
    var mDesc = String(payload.description || '').trim();
    var mCids = (payload.class_ids || []).map(Number).filter(Boolean);
    var mType = payload.material_type === 'file' ? 'file' : 'link';
    var mUrl = String(payload.url || '').trim();
    var mDriveId = String(payload.drive_file_id || '');
    var mFileName = String(payload.file_name || '');
    var mFileMime = String(payload.file_mime || '');
    var mFileSize = Number(payload.file_size || 0);

    if (!mTitle || !mCids.length || (!payload.file && !mUrl)) {
      throw new Error('Judul, sumber materi, dan minimal satu kelas wajib.');
    }
    if (payload.file) {
      var matClsRows = readTable_('classes');
      var matClsMap = {};
      matClsRows.forEach(function(c) { matClsMap[Number(c.id)] = c; });
      var matTitleSeg = sanitizeDriveSegment_(mTitle, 80);
      var matPaths = mCids.map(function(cidItem) {
        return [formatClassFolderName_(matClsMap[cidItem], 'Kelas ' + cidItem), 'Materi', matTitleSeg];
      });
      var upMat = uploadFileToDrive_(payload.file, matPaths[0], matPaths.slice(1));
      mType = 'file';
      mUrl = upMat.url;
      mDriveId = upMat.drive_file_id;
      mFileName = upMat.file_name;
      mFileMime = upMat.file_mime;
      mFileSize = upMat.file_size;
    }

    if (mid) {
      var mManagedMap = getManagedClassIdMap_(currentUser, readTable_('classes'), readTable_('class_teachers'));
      var exMat = mats.find(function(m) {
        return Number(m.id) === mid && (canManageOwned_(currentUser, m.teacher_id) || matCls.some(function(mc) { return Number(mc.material_id) === mid && mManagedMap[Number(mc.class_id)]; }));
      });
      if (!exMat) throw new Error('Materi tidak ditemukan.');
      exMat.title = mTitle; exMat.description = mDesc; exMat.url = mUrl; exMat.material_type = mType;
      exMat.drive_file_id = mDriveId; exMat.file_name = mFileName; exMat.file_mime = mFileMime; exMat.file_size = mFileSize;
      matCls = matCls.filter(function(mc) { return Number(mc.material_id) !== mid; });
      mCids.forEach(function(cid) { matCls.push({ material_id: mid, class_id: cid }); });
      writeTable_('materials', mats);
      writeTable_('material_classes', matCls);
      notifyClassStudents_(mCids, 'material.updated', 'Materi diperbarui: ' + mTitle, mDesc || 'Materi diperbarui.', '/materials');
    } else {
      var newMid = nextId_(mats);
      mats.push({
        id: newMid, teacher_id: Number(currentUser.id), title: mTitle, description: mDesc, url: mUrl,
        created_at: nowSql_(), material_type: mType, drive_file_id: mDriveId,
        file_name: mFileName, file_mime: mFileMime, file_size: mFileSize
      });
      mCids.forEach(function(cid) { matCls.push({ material_id: newMid, class_id: cid }); });
      writeTable_('materials', mats);
      writeTable_('material_classes', matCls);
      notifyClassStudents_(mCids, 'material.published', 'Materi baru: ' + mTitle, mDesc || 'Materi baru tersedia di LMS.', '/materials', 'material-' + newMid);
    }
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'material_delete') {
    requireTeacher();
    var delMid = Number(payload.id);
    writeTable_('materials', readTable_('materials').filter(function(m) { return Number(m.id) !== delMid; }));
    writeTable_('material_classes', readTable_('material_classes').filter(function(mc) { return Number(mc.material_id) !== delMid; }));
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'assignment_save') {
    requireTeacher();
    var assigns = readTable_('assignments');
    var assignCls = readTable_('assignment_classes');
    var asId = payload.id ? Number(payload.id) : 0;
    var asTitle = String(payload.title || '').trim();
    var asDesc = String(payload.description || '').trim();
    var asDue = String(payload.due_at || '').replace('T', ' ').slice(0, 19);
    if (asDue.length === 16) asDue += ':00';
    var asLate = payload.allow_late ? 1 : 0;
    var asSubModeRaw = String(payload.submission_mode || 'both').toLowerCase();
    var asSubMode = asSubModeRaw === 'file' || asSubModeRaw === 'link' ? asSubModeRaw : 'both';
    var asMaxMbNum = Number(payload.max_file_mb);
    var asMaxMb = !isNaN(asMaxMbNum) && asMaxMbNum > 0 ? Math.min(50, Math.max(1, Math.round(asMaxMbNum))) : 15;
    var asCids = (payload.class_ids || []).map(Number).filter(Boolean);
    if (!asTitle || !asDue || !asCids.length) throw new Error('Judul, tenggat, dan minimal satu kelas wajib.');

    if (asId) {
      var asManagedMap = getManagedClassIdMap_(currentUser, readTable_('classes'), readTable_('class_teachers'));
      var exAs = assigns.find(function(a) {
        return Number(a.id) === asId && (canManageOwned_(currentUser, a.teacher_id) || assignCls.some(function(ac) { return Number(ac.assignment_id) === asId && asManagedMap[Number(ac.class_id)]; }));
      });
      if (!exAs) throw new Error('Tugas tidak ditemukan.');
      exAs.title = asTitle; exAs.description = asDesc; exAs.due_at = asDue; exAs.allow_late = asLate;
      exAs.submission_mode = asSubMode; exAs.max_file_mb = asMaxMb;
      assignCls = assignCls.filter(function(ac) { return Number(ac.assignment_id) !== asId; });
      asCids.forEach(function(cid) { assignCls.push({ assignment_id: asId, class_id: cid }); });
      writeTable_('assignments', assigns);
      writeTable_('assignment_classes', assignCls);
      notifyClassStudents_(asCids, 'assignment.updated', 'Tugas diperbarui: ' + asTitle, 'Tenggat: ' + asDue, '/assignments');
    } else {
      var newAsId = nextId_(assigns);
      assigns.push({
        id: newAsId, teacher_id: Number(currentUser.id), title: asTitle, description: asDesc,
        due_at: asDue, allow_late: asLate, created_at: nowSql_(),
        submission_mode: asSubMode, max_file_mb: asMaxMb
      });
      asCids.forEach(function(cid) { assignCls.push({ assignment_id: newAsId, class_id: cid }); });
      writeTable_('assignments', assigns);
      writeTable_('assignment_classes', assignCls);
      notifyClassStudents_(asCids, 'assignment.published', 'Tugas baru: ' + asTitle, 'Tenggat: ' + asDue, '/assignments', 'assignment-' + newAsId);
    }
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'assignment_delete') {
    requireTeacher();
    var delAsId = Number(payload.id);
    writeTable_('assignments', readTable_('assignments').filter(function(a) { return Number(a.id) !== delAsId; }));
    writeTable_('assignment_classes', readTable_('assignment_classes').filter(function(ac) { return Number(ac.assignment_id) !== delAsId; }));
    writeTable_('submissions', readTable_('submissions').filter(function(s) { return Number(s.assignment_id) !== delAsId; }));
    writeTable_('assignment_returns', readTable_('assignment_returns').filter(function(r) { return Number(r.assignment_id) !== delAsId; }));
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'submission_submit') {
    if (currentUser.role !== 'student') throw new Error('Khusus mahasiswa.');
    var subAid = Number(payload.assignment_id);
    var targetAssign = readTable_('assignments').find(function(a) { return Number(a.id) === subAid; });
    if (!targetAssign) throw new Error('Tugas tidak ditemukan.');

    var subs = readTable_('submissions');
    var rets = readTable_('assignment_returns');
    var exSub = subs.find(function(s) { return Number(s.assignment_id) === subAid && Number(s.student_id) === Number(currentUser.id); });
    if (exSub && exSub.grade !== null && exSub.grade !== undefined && exSub.grade !== '') {
      throw new Error('Tugas sudah dinilai. Hubungi pengajar jika perlu revisi.');
    }
    var ret = rets.find(function(r) { return Number(r.assignment_id) === subAid && Number(r.student_id) === Number(currentUser.id); });
    var hasPersonalDue = Boolean(ret);
    var effDue = hasPersonalDue ? ret.special_due_at : targetAssign.due_at;
    if (parseTs_(effDue) < Date.now() && (hasPersonalDue || Number(targetAssign.allow_late) !== 1)) {
      throw new Error(hasPersonalDue ? 'Deadline khusus telah berakhir.' : 'Tenggat tugas sudah berakhir.');
    }

    var subModeRule = String(targetAssign.submission_mode || 'both').toLowerCase();
    var subMaxMb = Number(targetAssign.max_file_mb) > 0 ? Number(targetAssign.max_file_mb) : 15;
    var subType = payload.submission_type === 'file' ? 'file' : 'link';
    if (subModeRule === 'link' && (payload.file || subType === 'file')) {
      throw new Error('Tugas ini hanya menerima pengumpulan melalui Link / URL.');
    }
    if (subModeRule === 'file' && !payload.file && subType === 'link') {
      throw new Error('Tugas ini hanya menerima pengumpulan melalui Upload File.');
    }
    var subUrl = String(payload.submission_url || '').trim();
    var subDriveId = exSub ? (exSub.drive_file_id || '') : '';
    var subFileName = exSub ? (exSub.file_name || '') : '';
    var subFileMime = exSub ? (exSub.file_mime || '') : '';
    var subFileSize = exSub ? Number(exSub.file_size || 0) : 0;

    if (payload.file) {
      if (Number(payload.file.size || 0) > subMaxMb * 1024 * 1024) {
        throw new Error('Ukuran file melebihi batas maksimal (' + subMaxMb + ' MB) untuk tugas ini.');
      }
      var allClsSub = readTable_('classes');
      var clsSubMap = {};
      allClsSub.forEach(function(c) { clsSubMap[Number(c.id)] = c; });
      var assignCids = readTable_('assignment_classes')
        .filter(function(ac) { return Number(ac.assignment_id) === subAid; })
        .map(function(ac) { return Number(ac.class_id); });
      var myMemberCids = readTable_('class_members')
        .filter(function(cm) { return Number(cm.student_id) === Number(currentUser.id); })
        .map(function(cm) { return Number(cm.class_id); });
      var targetSubCids = assignCids.filter(function(cidItem) { return myMemberCids.indexOf(cidItem) >= 0; });
      if (!targetSubCids.length) targetSubCids = assignCids;
      var stuFolderSeg = sanitizeDriveSegment_((currentUser.student_no ? currentUser.student_no + ' - ' : '') + (currentUser.name || currentUser.username), 70);
      var assignTitleSeg = sanitizeDriveSegment_(targetAssign.title, 80);
      var subPaths = targetSubCids.length
        ? targetSubCids.map(function(cidItem) {
            return [formatClassFolderName_(clsSubMap[cidItem], 'Kelas ' + cidItem), 'Tugas', assignTitleSeg, stuFolderSeg];
          })
        : [['Tugas Umum', assignTitleSeg, stuFolderSeg]];
      var filePayloadWithLimit = Object.assign({}, payload.file, { maxBytes: subMaxMb * 1024 * 1024 });
      var upSub = uploadFileToDrive_(filePayloadWithLimit, subPaths[0], subPaths.slice(1));
      subType = 'file';
      subUrl = upSub.url;
      subDriveId = upSub.drive_file_id;
      subFileName = upSub.file_name;
      subFileMime = upSub.file_mime;
      subFileSize = upSub.file_size;
    } else if (subType === 'link') {
      if (!/^https?:\/\/.+/i.test(subUrl)) throw new Error('Link harus diawali http:// atau https://');
      subDriveId = ''; subFileName = ''; subFileMime = ''; subFileSize = 0;
    }

    var stuNote = String(payload.student_note || '').trim();
    if (exSub) {
      exSub.submission_url = subUrl; exSub.submission_type = subType;
      exSub.drive_file_id = subDriveId; exSub.file_name = subFileName;
      exSub.file_mime = subFileMime; exSub.file_size = subFileSize;
      exSub.student_note = stuNote; exSub.submitted_at = nowSql_();
      exSub.grade = null; exSub.teacher_comment = null; exSub.graded_at = null;
    } else {
      subs.push({
        id: nextId_(subs), assignment_id: subAid, student_id: Number(currentUser.id),
        submission_url: subUrl, student_note: stuNote, submitted_at: nowSql_(),
        grade: null, teacher_comment: null, graded_at: null,
        submission_type: subType, drive_file_id: subDriveId,
        file_name: subFileName, file_mime: subFileMime, file_size: subFileSize
      });
    }
    writeTable_('submissions', subs);

    if (ret) {
      var wasPending = ret.status === 'pending';
      ret.status = 'resubmitted';
      ret.resubmitted_at = nowSql_();
      writeTable_('assignment_returns', rets);
      if (wasPending) {
        var notifsS = readTable_('notifications');
        addNotification_(notifsS, targetAssign.teacher_id, 'assignment.resubmitted', 'Tugas dikumpulkan ulang: ' + targetAssign.title, currentUser.name + ' telah mengumpulkan ulang tugas.', '/assignments');
        writeTable_('notifications', notifsS);
      }
    }
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'submission_grade') {
    requireTeacher();
    var subsG = readTable_('submissions');
    var subG = subsG.find(function(s) { return Number(s.assignment_id) === Number(payload.assignment_id) && Number(s.student_id) === Number(payload.student_id); });
    var assignG = readTable_('assignments').find(function(a) { return Number(a.id) === Number(payload.assignment_id); });
    if (!subG || !assignG) throw new Error('Pengumpulan tidak ditemukan.');
    subG.grade = payload.grade === '' || payload.grade === null ? null : Number(payload.grade);
    subG.teacher_comment = String(payload.teacher_comment || '').trim();
    subG.graded_at = nowSql_();
    writeTable_('submissions', subsG);
    var notifsG = readTable_('notifications');
    addNotification_(notifsG, payload.student_id, 'assignment.graded', 'Nilai tersedia: ' + assignG.title, 'Nilai: ' + (subG.grade === null ? '-' : subG.grade), '/assignments');
    writeTable_('notifications', notifsG);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'submission_clear_grade') {
    requireTeacher();
    var subsCG = readTable_('submissions');
    var subCG = subsCG.find(function(s) { return Number(s.assignment_id) === Number(payload.assignment_id) && Number(s.student_id) === Number(payload.student_id); });
    if (subCG) {
      subCG.grade = null; subCG.teacher_comment = null; subCG.graded_at = null;
      writeTable_('submissions', subsCG);
    }
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'submission_return') {
    requireTeacher();
    var rAid = Number(payload.assignment_id);
    var rSids = (payload.student_ids || []).map(Number).filter(Boolean);
    var rReason = String(payload.reason || '').trim();
    var rDue = String(payload.special_due_at || '').replace('T', ' ');
    if (rDue.length === 16) rDue += ':00';
    var rAssign = readTable_('assignments').find(function(a) { return Number(a.id) === rAid; });
    if (!rAssign || !rSids.length || !rReason || parseTs_(rDue) <= Date.now()) {
      throw new Error('Pilih siswa, alasan, dan deadline khusus di masa depan.');
    }
    var subsR = readTable_('submissions');
    var retsR = readTable_('assignment_returns');
    var notifsR = readTable_('notifications');

    rSids.forEach(function(sid) {
      var s = subsR.find(function(x) { return Number(x.assignment_id) === rAid && Number(x.student_id) === sid; });
      if (s) { s.grade = null; s.teacher_comment = null; s.graded_at = null; }
      var er = retsR.find(function(x) { return Number(x.assignment_id) === rAid && Number(x.student_id) === sid; });
      if (er) {
        er.returned_by = Number(currentUser.id); er.reason = rReason; er.special_due_at = rDue;
        er.status = 'pending'; er.returned_at = nowSql_(); er.resubmitted_at = null;
      } else {
        retsR.push({
          assignment_id: rAid, student_id: sid, returned_by: Number(currentUser.id),
          reason: rReason, special_due_at: rDue, status: 'pending', returned_at: nowSql_(), resubmitted_at: null
        });
      }
      addNotification_(notifsR, sid, 'assignment.returned', 'Tugas dikembalikan: ' + rAssign.title, 'Alasan: ' + rReason + '\nDeadline khusus: ' + rDue, '/assignments');
    });
    writeTable_('submissions', subsR);
    writeTable_('assignment_returns', retsR);
    writeTable_('notifications', notifsR);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'submission_reset') {
    requireTeacher();
    var rsAid = Number(payload.assignment_id), rsSid = Number(payload.student_id);
    writeTable_('assignment_returns', readTable_('assignment_returns').filter(function(r) { return !(Number(r.assignment_id) === rsAid && Number(r.student_id) === rsSid); }));
    writeTable_('submissions', readTable_('submissions').filter(function(s) { return !(Number(s.assignment_id) === rsAid && Number(s.student_id) === rsSid); }));
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'template_save') {
    requireTeacher();
    var tpls = readTable_('meeting_templates');
    var tid = payload.id ? Number(payload.id) : 0;
    var tObj = {
      teacher_id: Number(currentUser.id), name: String(payload.name || '').trim(),
      duration_minutes: Number(payload.duration_minutes || 100), meeting_type: payload.meeting_type || 'offline',
      location: String(payload.location || ''), meeting_url: String(payload.meeting_url || ''),
      description: String(payload.description || ''), default_attendance_mode: payload.default_attendance_mode || 'student',
      attendance_open_before_minutes: Number(payload.attendance_open_before_minutes || 10),
      attendance_close_after_minutes: Number(payload.attendance_close_after_minutes || 15),
      require_location: payload.require_location ? 1 : 0, radius_m: Number(payload.radius_m || 100),
      reminder_24h: payload.reminder_24h ? 1 : 0, reminder_1h: payload.reminder_1h ? 1 : 0, updated_at: nowSql_()
    };
    if (tid) {
      var exT = tpls.find(function(t) { return Number(t.id) === tid; });
      if (exT) Object.assign(exT, tObj);
    } else {
      tObj.id = nextId_(tpls); tObj.created_at = nowSql_();
      tpls.push(tObj);
    }
    writeTable_('meeting_templates', tpls);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'template_delete') {
    requireTeacher();
    writeTable_('meeting_templates', readTable_('meeting_templates').filter(function(t) { return Number(t.id) !== Number(payload.id); }));
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'meeting_save') {
    requireTeacher();
    var meets = readTable_('meetings');
    var mtId = payload.id ? Number(payload.id) : 0;
    var mtStart = String(payload.start_at || '').replace('T', ' '); if (mtStart.length === 16) mtStart += ':00';
    var mtEnd = String(payload.end_at || '').replace('T', ' '); if (mtEnd.length === 16) mtEnd += ':00';
    var mtCid = Number(payload.class_id);
    var mtTitle = String(payload.title || '').trim();
    if (!mtCid || !mtTitle || parseTs_(mtEnd) <= parseTs_(mtStart)) throw new Error('Data jadwal tidak valid.');

    var baseM = {
      class_id: mtCid, teacher_id: Number(currentUser.id), template_id: payload.template_id ? Number(payload.template_id) : null,
      meeting_number: payload.meeting_number ? Number(payload.meeting_number) : null, title: mtTitle,
      description: String(payload.description || ''), meeting_type: payload.meeting_type || 'offline',
      start_at: mtStart, end_at: mtEnd, location: String(payload.location || ''), meeting_url: String(payload.meeting_url || ''),
      attendance_mode_default: payload.attendance_mode_default || 'student',
      attendance_open_before_minutes: Number(payload.attendance_open_before_minutes || 10),
      attendance_close_after_minutes: Number(payload.attendance_close_after_minutes || 15),
      attendance_require_location: payload.attendance_require_location ? 1 : 0,
      attendance_radius_m: Number(payload.attendance_radius_m || 100),
      reminder_24h: payload.reminder_24h ? 1 : 0, reminder_1h: payload.reminder_1h ? 1 : 0, updated_at: nowSql_()
    };
    if (mtId) {
      var exM = meets.find(function(m) { return Number(m.id) === mtId; });
      if (exM) Object.assign(exM, baseM);
    } else {
      var pub = Boolean(payload.publish_now);
      var newMtId = nextId_(meets);
      baseM.id = newMtId; baseM.status = pub ? 'released' : 'draft';
      baseM.calendar_uid = 'meeting-' + Utilities.getUuid() + '@lmssulthan';
      baseM.calendar_sequence = pub ? 1 : 0; baseM.released_at = pub ? nowSql_() : null; baseM.created_at = nowSql_();
      meets.push(baseM);
      if (pub) notifyClassStudents_([mtCid], 'meeting.released', 'Jadwal pertemuan dirilis: ' + mtTitle, 'Mulai: ' + mtStart, '/meetings', 'meeting-' + newMtId);
    }
    writeTable_('meetings', meets);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'meeting_import') {
    requireTeacher();
    var mRows = payload.rows || [];
    var mImpClsT = readTable_('class_teachers');
    var allC = readTable_('classes').filter(function(c) { return canManageClass_(currentUser, c, mImpClsT); });
    var cByCode = {}; allC.forEach(function(c) { cByCode[String(c.code).toUpperCase()] = c; });
    var meetsI = readTable_('meetings');
    var mOk = 0, mSkip = 0;
    for (var mi = 0; mi < mRows.length; mi++) {
      var mr = mRows[mi];
      var codeStr = String(mr.class_code || '').split('|')[0].trim().toUpperCase();
      var mc = cByCode[codeStr];
      if (!mc || !mr.title || !mr.start_at || !mr.end_at || parseTs_(mr.end_at) <= parseTs_(mr.start_at)) { mSkip++; continue; }
      meetsI.push({
        id: nextId_(meetsI), class_id: Number(mc.id), teacher_id: Number(currentUser.id), template_id: null,
        meeting_number: mr.meeting_number ? Number(mr.meeting_number) : null, title: String(mr.title).trim(),
        description: String(mr.description || ''), meeting_type: mr.meeting_type || 'offline',
        start_at: mr.start_at, end_at: mr.end_at, location: String(mr.location || ''), meeting_url: String(mr.meeting_url || ''),
        status: 'draft', calendar_uid: 'meeting-' + Utilities.getUuid() + '@lmssulthan', calendar_sequence: 0,
        released_at: null, attendance_mode_default: mr.attendance_mode_default || 'student',
        attendance_open_before_minutes: Number(mr.attendance_open_before_minutes || 10),
        attendance_close_after_minutes: Number(mr.attendance_close_after_minutes || 15),
        attendance_require_location: mr.attendance_require_location ? 1 : 0, attendance_radius_m: Number(mr.attendance_radius_m || 100),
        reminder_24h: 1, reminder_1h: 1, created_at: nowSql_(), updated_at: nowSql_()
      });
      mOk++;
    }
    writeTable_('meetings', meetsI);
    var mImpBoot = buildBootstrapData_(currentUser);
    mImpBoot.okCount = mOk; mImpBoot.skipCount = mSkip;
    return { ok: true, data: mImpBoot };
  }

  if (action === 'meeting_release' || action === 'meeting_cancel' || action === 'meeting_delete') {
    requireTeacher();
    var mList = readTable_('meetings');
    var targetM = mList.find(function(m) { return Number(m.id) === Number(payload.id); });
    if (!targetM) throw new Error('Pertemuan tidak ditemukan.');
    if (action === 'meeting_release') {
      targetM.status = 'released'; targetM.calendar_sequence = Number(targetM.calendar_sequence || 0) + 1;
      targetM.released_at = targetM.released_at || nowSql_();
      writeTable_('meetings', mList);
      notifyClassStudents_([targetM.class_id], 'meeting.released', 'Jadwal dirilis: ' + targetM.title, 'Mulai: ' + targetM.start_at, '/meetings');
    } else if (action === 'meeting_cancel') {
      targetM.status = 'cancelled'; targetM.calendar_sequence = Number(targetM.calendar_sequence || 0) + 1;
      writeTable_('meetings', mList);
      notifyClassStudents_([targetM.class_id], 'meeting.cancelled', 'Pertemuan dibatalkan: ' + targetM.title, 'Jadwal dibatalkan.', '/meetings');
    } else {
      writeTable_('meetings', mList.filter(function(m) { return Number(m.id) !== Number(payload.id); }));
    }
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'attendance_activate') {
    requireTeacher();
    var mAct = readTable_('meetings').find(function(m) { return Number(m.id) === Number(payload.meeting_id); });
    if (!mAct || mAct.status !== 'released') throw new Error('Pertemuan belum dirilis.');
    var sessList = readTable_('attendance_sessions');
    var openStr = String(payload.open_at || '').replace('T', ' '); if (openStr.length === 16) openStr += ':00';
    var closeStr = String(payload.close_at || '').replace('T', ' '); if (closeStr.length === 16) closeStr += ':00';
    var aMode = payload.mode === 'teacher' ? 'teacher' : 'student';
    var reqLoc = aMode === 'student' && payload.require_location ? 1 : 0;
    var newSid = nextId_(sessList);
    sessList.push({
      id: newSid, meeting_id: Number(mAct.id), class_id: Number(mAct.class_id), teacher_id: Number(currentUser.id),
      title: 'Presensi - ' + mAct.title, attendance_date: mAct.start_at.slice(0, 10), open_at: openStr, close_at: closeStr,
      mode: aMode, status: 'active', require_location: reqLoc,
      latitude: reqLoc && payload.latitude ? Number(payload.latitude) : null,
      longitude: reqLoc && payload.longitude ? Number(payload.longitude) : null,
      radius_m: reqLoc ? Number(payload.radius_m || 100) : null,
      closed_at: null, created_at: nowSql_(), updated_at: nowSql_()
    });
    writeTable_('attendance_sessions', sessList);
    notifyClassStudents_([mAct.class_id], 'attendance.activated', 'Presensi diaktifkan: ' + mAct.title, 'Silakan isi presensi.', '/attendance', 'att-' + newSid);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'attendance_update_session' || action === 'attendance_close' || action === 'attendance_reopen' || action === 'attendance_delete_session') {
    requireTeacher();
    var sArr = readTable_('attendance_sessions');
    var sTarget = sArr.find(function(s) { return Number(s.id) === Number(payload.session_id); });
    if (!sTarget) throw new Error('Sesi tidak ditemukan.');
    if (action === 'attendance_delete_session') {
      writeTable_('attendance_sessions', sArr.filter(function(s) { return Number(s.id) !== Number(payload.session_id); }));
      writeTable_('attendances', readTable_('attendances').filter(function(a) { return Number(a.session_id) !== Number(payload.session_id); }));
    } else if (action === 'attendance_close') {
      sTarget.close_at = nowSql_();
      writeTable_('attendance_sessions', sArr);
      finalizeExpiredAttendance_();
    } else if (action === 'attendance_reopen') {
      writeTable_('attendances', readTable_('attendances').filter(function(a) { return !(Number(a.session_id) === Number(sTarget.id) && a.source === 'system' && a.status === 'alpha'); }));
      sTarget.status = 'active'; sTarget.closed_at = null;
      writeTable_('attendance_sessions', sArr);
    } else {
      sTarget.title = payload.title || sTarget.title;
      sTarget.mode = payload.mode || sTarget.mode;
      writeTable_('attendance_sessions', sArr);
    }
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'attendance_manual_mark') {
    requireTeacher();
    var atts = readTable_('attendances');
    var exAtt = atts.find(function(a) { return Number(a.session_id) === Number(payload.session_id) && Number(a.student_id) === Number(payload.student_id); });
    if (exAtt) {
      exAtt.status = payload.status; exAtt.note = String(payload.note || ''); exAtt.source = 'teacher'; exAtt.marked_by = Number(currentUser.id); exAtt.marked_at = nowSql_();
    } else {
      atts.push({
        id: nextId_(atts), session_id: Number(payload.session_id), student_id: Number(payload.student_id),
        status: payload.status, latitude: null, longitude: null, distance_m: null,
        note: String(payload.note || ''), source: 'teacher', marked_by: Number(currentUser.id), marked_at: nowSql_()
      });
    }
    writeTable_('attendances', atts);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'attendance_student_submit') {
    if (currentUser.role !== 'student') throw new Error('Khusus mahasiswa.');
    var sessS = readTable_('attendance_sessions').find(function(s) { return Number(s.id) === Number(payload.session_id); });
    if (!sessS || sessS.status !== 'active' || sessS.mode !== 'student') throw new Error('Sesi presensi tidak tersedia.');
    var attsS = readTable_('attendances');
    if (attsS.some(function(a) { return Number(a.session_id) === Number(sessS.id) && Number(a.student_id) === Number(currentUser.id); })) {
      throw new Error('Presensi sudah disubmit dan tidak dapat diubah.');
    }
    var lat = Number(payload.latitude), lng = Number(payload.longitude);
    if (isNaN(lat) || isNaN(lng)) throw new Error('Koordinat lokasi diperlukan.');
    var dist = null;
    if (Number(sessS.require_location) === 1 && sessS.latitude !== null && sessS.longitude !== null) {
      dist = Math.round(haversineM_(Number(sessS.latitude), Number(sessS.longitude), lat, lng) * 100) / 100;
      if (dist > Number(sessS.radius_m || 100)) throw new Error('Anda di luar radius (' + Math.round(dist) + ' m).');
    }
    attsS.push({
      id: nextId_(attsS), session_id: Number(sessS.id), student_id: Number(currentUser.id),
      status: payload.status || 'present', latitude: lat, longitude: lng, distance_m: dist,
      note: String(payload.note || ''), source: 'student', marked_by: null, marked_at: nowSql_()
    });
    writeTable_('attendances', attsS);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'backup_export') {
    requireSuperAdmin();
    var allTables = {};
    Object.keys(TABLE_SCHEMAS).forEach(function(t) { allTables[t] = readTable_(t); });
    return { ok: true, data: { app: 'lms_sulthan_v2', exported_at: nowSql_(), tables: allTables } };
  }

  if (action === 'backup_restore') {
    requireSuperAdmin();
    var tData = payload.tables;
    if (!tData || !tData.users) throw new Error('Format backup tidak valid.');
    Object.keys(TABLE_SCHEMAS).forEach(function(t) { writeTable_(t, tData[t] || []); });
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'user_role_create') {
    requireSuperAdmin();
    var urName = String(payload.name || '').trim();
    var urUser = String(payload.username || '').trim();
    var urMail = String(payload.email || '').trim().toLowerCase();
    var urNo = String(payload.student_no || '').trim();
    var urRoleRaw = String(payload.role || 'teacher').toLowerCase();
    var urRole = urRoleRaw === 'admin' ? 'admin' : (urRoleRaw === 'student' ? 'student' : 'teacher');
    var urPass = String(payload.password || '').trim() || ('Lms@' + Math.floor(100000 + Math.random() * 899999));
    if (!urName || !urUser || urMail.indexOf('@') < 1) throw new Error('Nama, username, dan email valid wajib diisi.');
    if (urPass.length < 8) throw new Error('Password minimal 8 karakter.');
    if (allUsers.some(function(u) { return String(u.username || '').toLowerCase() === urUser.toLowerCase() || String(u.email || '').toLowerCase() === urMail; })) {
      throw new Error('Username atau email sudah terdaftar.');
    }
    var newUrId = nextId_(allUsers);
    allUsers.push({
      id: newUrId, username: urUser, password_hash: '', auth_v2_hash: hashPasswordV2_(urPass),
      initial_password: urRole === 'student' ? urPass : null, name: urName, email: urMail,
      student_no: urNo, role: urRole, is_active: 1, verification_status: 'verified',
      created_by: Number(currentUser.id), created_at: nowSql_()
    });
    writeTable_('users', allUsers);
    if ((urRole === 'teacher' || urRole === 'admin') && Array.isArray(payload.class_ids) && payload.class_ids.length) {
      var validUrCls = {};
      readTable_('classes').forEach(function(c) { validUrCls[Number(c.id)] = true; });
      var ctListCreate = readTable_('class_teachers');
      var seenUrCls = {};
      payload.class_ids.forEach(function(cidRaw) {
        var cidNum = Number(cidRaw);
        if (validUrCls[cidNum] && !seenUrCls[cidNum]) {
          seenUrCls[cidNum] = true;
          ctListCreate.push({ class_id: cidNum, teacher_id: newUrId, assigned_at: nowSql_() });
        }
      });
      writeTable_('class_teachers', ctListCreate);
    }
    var urCreateBoot = buildBootstrapData_(currentUser);
    urCreateBoot.createdPassword = urPass;
    return { ok: true, data: urCreateBoot };
  }

  if (action === 'user_role_save') {
    requireSuperAdmin();
    var targetUId = Number(payload.user_id);
    var targetU = allUsers.find(function(u) { return Number(u.id) === targetUId; });
    if (!targetU) throw new Error('Pengguna tidak ditemukan.');
    var nextRoleRaw = String(payload.role || targetU.role || 'teacher').toLowerCase();
    var nextRole = nextRoleRaw === 'admin' ? 'admin' : (nextRoleRaw === 'student' ? 'student' : 'teacher');
    var isPrimaryAdmin = String(targetU.username || '').toLowerCase() === 'admin' || Number(targetU.id) === Number(currentUser.id);
    if (isPrimaryAdmin && nextRole !== 'admin') {
      throw new Error('Akun Super Admin utama atau akun yang sedang login tidak dapat diturunkan perannya.');
    }
    if (payload.is_active !== undefined && isPrimaryAdmin && Number(payload.is_active) !== 1) {
      throw new Error('Akun Super Admin utama tidak dapat dinonaktifkan.');
    }
    if (payload.name) targetU.name = String(payload.name).trim();
    if (payload.student_no !== undefined) targetU.student_no = String(payload.student_no).trim();
    if (payload.email) {
      var nxtMail = String(payload.email).trim().toLowerCase();
      if (allUsers.some(function(u) { return String(u.email || '').toLowerCase() === nxtMail && Number(u.id) !== targetUId; })) {
        throw new Error('Email sudah dipakai oleh pengguna lain.');
      }
      targetU.email = nxtMail;
    }
    targetU.role = nextRole;
    if (payload.is_active !== undefined) {
      targetU.is_active = Number(payload.is_active) === 1 ? 1 : 0;
      targetU.verification_status = 'verified';
    }
    writeTable_('users', allUsers);

    if (Array.isArray(payload.class_ids)) {
      var allClsSave = readTable_('classes');
      var validSaveCls = {};
      allClsSave.forEach(function(c) { validSaveCls[Number(c.id)] = true; });
      var chosenClsMap = {};
      payload.class_ids.forEach(function(cidRaw) {
        var cidNum = Number(cidRaw);
        if (validSaveCls[cidNum]) chosenClsMap[cidNum] = true;
      });
      var nextCt = readTable_('class_teachers').filter(function(ct) {
        return Number(ct.teacher_id) !== targetUId;
      });
      if (nextRole === 'teacher' || nextRole === 'admin') {
        Object.keys(chosenClsMap).forEach(function(cidStr) {
          nextCt.push({ class_id: Number(cidStr), teacher_id: targetUId, assigned_at: nowSql_() });
        });
      }
      writeTable_('class_teachers', nextCt);
      var ownerChanged = false;
      allClsSave.forEach(function(c) {
        if (Number(c.teacher_id) === targetUId && !chosenClsMap[Number(c.id)] && Number(currentUser.id) !== targetUId) {
          c.teacher_id = Number(currentUser.id);
          ownerChanged = true;
        }
      });
      if (ownerChanged) writeTable_('classes', allClsSave);
    }
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'user_role_reset_password') {
    requireSuperAdmin();
    var rUId = Number(payload.user_id);
    var rTarget = allUsers.find(function(u) { return Number(u.id) === rUId; });
    if (!rTarget) throw new Error('Pengguna tidak ditemukan.');
    var nextPwd = String(payload.new_password || '').trim() || ('Reset@' + Math.floor(100000 + Math.random() * 899999));
    if (nextPwd.length < 8) throw new Error('Password minimal 8 karakter.');
    rTarget.auth_v2_hash = hashPasswordV2_(nextPwd);
    if (rTarget.role === 'student') rTarget.initial_password = nextPwd;
    writeTable_('users', allUsers);
    var rUBoot = buildBootstrapData_(currentUser);
    rUBoot.newPassword = nextPwd;
    return { ok: true, data: rUBoot };
  }

  if (action === 'user_role_delete') {
    requireSuperAdmin();
    var dUId = Number(payload.user_id);
    var dTarget = allUsers.find(function(u) { return Number(u.id) === dUId; });
    if (!dTarget) throw new Error('Pengguna tidak ditemukan.');
    if (Number(dTarget.id) === Number(currentUser.id) || String(dTarget.username || '').toLowerCase() === 'admin') {
      throw new Error('Akun Super Admin utama atau akun yang sedang login tidak dapat dihapus.');
    }
    writeTable_('users', allUsers.filter(function(u) { return Number(u.id) !== dUId; }));
    writeTable_('class_teachers', readTable_('class_teachers').filter(function(ct) { return Number(ct.teacher_id) !== dUId; }));
    var clsReassignDel = readTable_('classes');
    var clsReDelChanged = false;
    clsReassignDel.forEach(function(c) {
      if (Number(c.teacher_id) === dUId) {
        c.teacher_id = Number(currentUser.id);
        clsReDelChanged = true;
      }
    });
    if (clsReDelChanged) writeTable_('classes', clsReassignDel);
    writeTable_('class_members', readTable_('class_members').filter(function(cm) { return Number(cm.student_id) !== dUId; }));
    writeTable_('notifications', readTable_('notifications').filter(function(n) { return Number(n.user_id) !== dUId; }));
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  if (action === 'class_join_by_code') {
    var joinCode = String(payload.code || '').trim().toUpperCase();
    if (!joinCode) throw new Error('Masukkan kode kelas terlebih dahulu.');
    var joinCls = readTable_('classes').find(function(c) { return String(c.code).toUpperCase() === joinCode; });
    if (!joinCls) throw new Error('Kelas dengan kode "' + joinCode + '" tidak ditemukan.');
    var cmArr = readTable_('class_members');
    if (!cmArr.some(function(cm) { return Number(cm.class_id) === Number(joinCls.id) && Number(cm.student_id) === Number(currentUser.id); })) {
      cmArr.push({ class_id: Number(joinCls.id), student_id: Number(currentUser.id), joined_at: nowSql_() });
      writeTable_('class_members', cmArr);
    }
    var joinBoot = buildBootstrapData_(currentUser);
    joinBoot.joinedClass = joinCls;
    return { ok: true, data: joinBoot };
  }

  if (action === 'discussions_post') {
    var dCid = Number(payload.class_id || 0);
    var dRec = payload.recipient_id ? Number(payload.recipient_id) : null;
    var dKind = payload.kind === 'direct' ? 'direct' : 'stream';
    var dMsg = String(payload.message || '').trim();
    if (!dMsg) throw new Error('Pesan tidak boleh kosong.');
    var discList = readTable_('discussions');
    discList.push({
      id: nextId_(discList), class_id: dCid, sender_id: Number(currentUser.id),
      recipient_id: dRec, kind: dKind, message: dMsg, created_at: nowSql_()
    });
    writeTable_('discussions', discList);
    return { ok: true, data: buildBootstrapData_(currentUser) };
  }

  throw new Error('Action tidak dikenal: ' + action);
}
