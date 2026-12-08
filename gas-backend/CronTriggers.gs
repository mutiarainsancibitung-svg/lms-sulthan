/**
 * Time-driven Cron Jobs di Google Apps Script (pengganti cron/run.php).
 * Jalankan installCronTrigger() sekali dari editor Apps Script untuk menjadwalkan setiap 5 menit.
 */
function runScheduledJobs() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    finalizeExpiredAttendance_();

    var nowMs = Date.now();
    var meetings = readTable_('meetings');
    var assignments = readTable_('assignments');
    var assignClasses = readTable_('assignment_classes');
    var subs = readTable_('submissions');
    var returns = readTable_('assignment_returns');
    var classMembers = readTable_('class_members');
    var users = readTable_('users');
    var notifs = readTable_('notifications');
    var notifChanged = false;

    // 1. Reminder Pertemuan H-24 & H-1
    meetings.forEach(function(m) {
      if (m.status !== 'released') return;
      var diffH = (parseTs_(m.start_at) - nowMs) / 3600000;
      var reminders = [];
      if (Number(m.reminder_24h) === 1 && diffH >= 23 && diffH <= 25) reminders.push(24);
      if (Number(m.reminder_1h) === 1 && diffH >= 0 && diffH <= 2) reminders.push(1);
      if (!reminders.length) return;

      classMembers.forEach(function(cm) {
        if (Number(cm.class_id) !== Number(m.class_id)) return;
        reminders.forEach(function(h) {
          var key = 'meeting-' + m.id + '-' + h + 'h-' + cm.student_id;
          if (addNotification_(notifs, cm.student_id, 'meeting.reminder', 'Pengingat ' + h + ' jam: ' + m.title, 'Mulai: ' + m.start_at, '/meetings', key)) {
            notifChanged = true;
          }
        });
      });
    });

    // 2. Reminder Tugas H-24
    assignments.forEach(function(a) {
      var diffH = (parseTs_(a.due_at) - nowMs) / 3600000;
      if (diffH < 23 || diffH > 25) return;
      var cids = assignClasses.filter(function(ac) { return Number(ac.assignment_id) === Number(a.id); }).map(function(ac) { return Number(ac.class_id); });
      var sids = {};
      classMembers.forEach(function(cm) {
        if (cids.indexOf(Number(cm.class_id)) >= 0) sids[Number(cm.student_id)] = true;
      });
      Object.keys(sids).forEach(function(sidStr) {
        var sid = Number(sidStr);
        var hasSub = subs.some(function(s) { return Number(s.assignment_id) === Number(a.id) && Number(s.student_id) === sid; });
        if (hasSub) return;
        var key = 'assignment-' + a.id + '-24h-' + sid;
        if (addNotification_(notifs, sid, 'assignment.reminder', 'Tugas akan jatuh tempo: ' + a.title, 'Tenggat: ' + a.due_at, '/assignments', key)) {
          notifChanged = true;
        }
      });
    });

    // 3. Reminder Tugas Dikembalikan (Special Due Date H-24)
    returns.forEach(function(r) {
      if (r.status !== 'pending') return;
      var diffH = (parseTs_(r.special_due_at) - nowMs) / 3600000;
      if (diffH < 23 || diffH > 25) return;
      var activeStu = users.some(function(u) { return Number(u.id) === Number(r.student_id) && Number(u.is_active) === 1; });
      if (!activeStu) return;
      var a = assignments.find(function(x) { return Number(x.id) === Number(r.assignment_id); });
      if (!a) return;
      var key = 'assignment-return-24h-' + r.assignment_id + '-' + r.student_id;
      if (addNotification_(notifs, r.student_id, 'assignment.return_reminder', 'Pengingat pengumpulan ulang: ' + a.title, 'Deadline khusus: ' + r.special_due_at, '/assignments', key)) {
        notifChanged = true;
      }
    });

    if (notifChanged) writeTable_('notifications', notifs);
  } finally {
    lock.releaseLock();
  }
}

function installCronTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function(t) {
    if (t.getHandlerFunction() === 'runScheduledJobs') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('runScheduledJobs').timeBased().everyMinutes(5).create();
  Logger.log('Cron trigger setiap 5 menit berhasil dipasang.');
}
