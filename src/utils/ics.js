import { parseDate } from './format';

function icsEscape(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
    .replace(/\r?\n/g, '\\n');
}

function icsUtc(dtStr) {
  const d = parseDate(dtStr) || new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

export function downloadMeetingIcs(meeting, appName = 'LMS SULTHAN', className = '') {
  const method = meeting.status === 'cancelled' ? 'CANCEL' : 'REQUEST';
  const status = meeting.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED';
  const descParts = [className ? `Kelas: ${className}` : '', meeting.description || '', meeting.meeting_url ? `Link: ${meeting.meeting_url}` : ''].filter(Boolean);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${icsEscape(appName)}//LMS Calendar//ID`,
    'CALSCALE:GREGORIAN',
    `METHOD:${method}`,
    'BEGIN:VEVENT',
    `UID:${icsEscape(meeting.calendar_uid || `meeting-${meeting.id}@lmssulthan`)}`,
    `DTSTAMP:${icsUtc(new Date().toISOString())}`,
    `DTSTART:${icsUtc(meeting.start_at)}`,
    `DTEND:${icsUtc(meeting.end_at)}`,
    `SEQUENCE:${Number(meeting.calendar_sequence || 0)}`,
    `STATUS:${status}`,
    `SUMMARY:${icsEscape((meeting.meeting_number ? `P${meeting.meeting_number} - ` : '') + meeting.title)}`,
    `DESCRIPTION:${icsEscape(descParts.join('\n'))}`,
  ];
  if (meeting.location) lines.push(`LOCATION:${icsEscape(meeting.location)}`);
  if (meeting.meeting_url) lines.push(`URL:${icsEscape(meeting.meeting_url)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Pertemuan_${meeting.meeting_number || meeting.id}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
