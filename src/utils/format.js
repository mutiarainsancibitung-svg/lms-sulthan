export function parseDate(value) {
  if (!value) return null;
  const s = String(value).trim();
  if (!s) return null;
  const iso = s.includes('T') ? s : s.replace(' ', 'T');
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDateTime(value) {
  const d = parseDate(value);
  if (!d) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(d)
    .replace(/\./g, ':');
}

export function formatDateOnly(value) {
  const d = parseDate(value);
  if (!d) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function toInputDateTime(value) {
  const d = parseDate(value);
  if (!d) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function getGreeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat Pagi';
  if (h < 15) return 'Selamat Siang';
  if (h < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function imageSourceUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/drive/') || trimmed.startsWith('data:')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('drive.google.com')) return trimmed;
    let id = '';
    const m = parsed.pathname.match(/\/file\/d\/([^/?#]+)/i);
    if (m) id = m[1];
    if (!id) id = parsed.searchParams.get('id') || '';
    if (!id) return trimmed;
    const params = new URLSearchParams({ id, sz: 'w1000' });
    const rk = parsed.searchParams.get('resourcekey');
    if (rk) params.set('resourcekey', rk);
    return `https://drive.google.com/thumbnail?${params.toString()}`;
  } catch {
    return trimmed;
  }
}

export function detectSourceMeta(url, typeHint = 'link', fileName = '') {
  const raw = String(url || '').trim();
  if (typeHint === 'file' || raw.startsWith('/api/drive/')) {
    const lowerName = (fileName || raw).toLowerCase();
    if (lowerName.endsWith('.pdf')) return { key: 'pdf', label: 'File PDF', tone: 'rose', host: fileName || 'Google Drive File' };
    if (/\.(png|jpe?g|webp|gif|svg)$/i.test(lowerName)) return { key: 'image', label: 'Gambar', tone: 'emerald', host: fileName || 'Google Drive Image' };
    if (/\.(doc|docx)$/i.test(lowerName)) return { key: 'word', label: 'Dokumen Word', tone: 'blue', host: fileName || 'Google Drive Doc' };
    if (/\.(ppt|pptx)$/i.test(lowerName)) return { key: 'ppt', label: 'Slide PPT', tone: 'amber', host: fileName || 'Google Drive Slide' };
    if (/\.(xls|xlsx)$/i.test(lowerName)) return { key: 'excel', label: 'Excel', tone: 'emerald', host: fileName || 'Google Drive Sheet' };
    return { key: 'file', label: 'File Drive', tone: 'blue', host: fileName || 'Google Drive' };
  }

  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      return { key: 'youtube', label: 'YouTube', tone: 'rose', host };
    }
    if (host.includes('drive.google.com') || host.includes('docs.google.com')) {
      return { key: 'gdrive', label: 'Google Drive', tone: 'blue', host };
    }
    if (host.includes('onedrive.live.com') || host.includes('1drv.ms') || host.includes('sharepoint.com')) {
      return { key: 'onedrive', label: 'OneDrive', tone: 'indigo', host };
    }
    if (host.includes('canva.')) return { key: 'canva', label: 'Canva', tone: 'violet', host };
    if (host.includes('z.ai') || host.includes('space-z.ai')) return { key: 'zai', label: 'Z.ai App', tone: 'violet', host };
    if (path.endsWith('.pdf')) return { key: 'pdf', label: 'PDF', tone: 'rose', host };
    if (/\.(ppt|pptx)$/.test(path)) return { key: 'ppt', label: 'PowerPoint', tone: 'amber', host };
    if (/\.(doc|docx)$/.test(path)) return { key: 'word', label: 'Word', tone: 'blue', host };
    if (/\.(xls|xlsx)$/.test(path)) return { key: 'excel', label: 'Excel', tone: 'emerald', host };
    if (/\.(png|jpe?g|webp|gif|svg)$/.test(path)) return { key: 'image', label: 'Gambar', tone: 'emerald', host };
    return { key: 'web', label: 'Web Link', tone: 'slate', host };
  } catch {
    return { key: 'invalid', label: 'Link Tidak Valid', tone: 'rose', host: raw.slice(0, 40) };
  }
}

export function getPreviewInfo(url, typeHint = 'link', fileName = '', mimeType = '') {
  const meta = detectSourceMeta(url, typeHint, fileName);
  const raw = String(url || '').trim();

  if (raw.startsWith('/api/drive/')) {
    const isImage = mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(fileName);
    const isPdf = mimeType === 'application/pdf' || /\.pdf$/i.test(fileName);
    const isVideo = mimeType.startsWith('video/') || /\.(mp4|webm)$/i.test(fileName);
    return {
      ...meta,
      embedUrl: raw,
      kind: isImage ? 'image' : isVideo ? 'video' : isPdf ? 'iframe' : 'download',
      note: isImage || isPdf || isVideo
        ? 'Preview file lokal dari simulasi Google Drive.'
        : 'Format file ini dapat diunduh langsung untuk dibuka di aplikasi terkait.',
    };
  }

  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    if (meta.key === 'youtube') {
      const m = raw.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
      return {
        ...meta,
        embedUrl: m ? `https://www.youtube.com/embed/${m[1]}?rel=0` : raw,
        kind: 'iframe',
        note: 'Video YouTube diputar langsung di dalam LMS.',
      };
    }

    if (meta.key === 'gdrive') {
      const fileMatch = raw.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
      if (fileMatch) {
        return {
          ...meta,
          embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(fileMatch[1])}/preview`,
          kind: 'iframe',
          note: 'Preview Google Drive aktif. Jika tidak tampil, pastikan akses berbagi diset ke Siapa saja yang memiliki link.',
        };
      }
      const qId = parsed.searchParams.get('id');
      if (host.includes('drive.google.com') && qId) {
        return {
          ...meta,
          embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(qId)}/preview`,
          kind: 'iframe',
          note: 'Preview Google Drive aktif.',
        };
      }
      const docsMatch = raw.match(/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([^/?#]+)/i);
      if (docsMatch) {
        return {
          ...meta,
          embedUrl: `https://docs.google.com/${docsMatch[1]}/d/${encodeURIComponent(docsMatch[2])}/preview`,
          kind: 'iframe',
          note: 'Preview Google Docs/Sheets/Slides aktif.',
        };
      }
    }

    if (/\.(ppt|pptx|doc|docx|xls|xlsx)$/i.test(path)) {
      return {
        ...meta,
        embedUrl: `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(raw)}`,
        kind: 'iframe',
        note: 'Dokumen Office dibuka melalui Microsoft Office Web Viewer.',
      };
    }

    if (/\.(png|jpe?g|webp|gif|svg)$/i.test(path)) {
      return { ...meta, embedUrl: raw, kind: 'image', note: 'Gambar ditampilkan langsung.' };
    }

    return {
      ...meta,
      embedUrl: raw,
      kind: 'iframe',
      note: 'Tampilan preview bergantung pada izin embed (X-Frame-Options) dari situs sumber. Gunakan tombol Buka di Tab Baru jika kosong.',
    };
  } catch {
    return { ...meta, embedUrl: '', kind: 'download', note: 'URL sumber tidak valid.' };
  }
}

export function attendanceRuntimeState(session) {
  if (!session) return 'none';
  if (session.status === 'closed') return 'closed';
  const now = Date.now();
  const openTs = parseDate(session.open_at)?.getTime() || 0;
  const closeTs = parseDate(session.close_at)?.getTime() || 0;
  if (openTs && now < openTs) return 'scheduled';
  if (closeTs && now > closeTs) return 'expired';
  return 'active';
}

export function attendanceLabel(status) {
  return (
    {
      present: 'Hadir',
      permission: 'Izin',
      sick: 'Sakit',
      alpha: 'Alfa',
    }[status] || 'Belum'
  );
}

export function meetingTypeLabel(type) {
  return (
    {
      offline: 'Tatap Muka',
      online: 'Online',
      hybrid: 'Hybrid',
    }[type] || 'Pertemuan'
  );
}

export function gradeToLetter(score) {
  if (score === null || score === undefined || score === '') return null;
  const n = Number(score);
  if (Number.isNaN(n)) return null;
  if (n >= 85) return { letter: 'A', tone: 'emerald', bucket: 'excellent' };
  if (n >= 80) return { letter: 'A-', tone: 'emerald', bucket: 'excellent' };
  if (n >= 75) return { letter: 'B+', tone: 'blue', bucket: 'good' };
  if (n >= 70) return { letter: 'B', tone: 'blue', bucket: 'good' };
  if (n >= 60) return { letter: 'C', tone: 'amber', bucket: 'average' };
  return { letter: 'D', tone: 'rose', bucket: 'needs' };
}
