import * as XLSX from 'xlsx';

export function downloadWorkbook(filename, sheets) {
  const wb = XLSX.utils.book_new();
  for (const { name, headers, rows } of sheets) {
    const aoa = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Auto column widths
    const widths = headers.map((h, idx) => {
      const maxLen = Math.max(
        String(h || '').length,
        ...rows.map((r) => String(r[idx] ?? '').slice(0, 60).length)
      );
      return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
    });
    ws['!cols'] = widths;
    XLSX.utils.book_append_sheet(wb, ws, String(name).slice(0, 31));
  }
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function downloadMeetingTemplateXlsx(classes) {
  const headers = [
    'Kelas (Kode | Nama)',
    'Pertemuan Ke',
    'Judul Pertemuan',
    'Tanggal (YYYY-MM-DD)',
    'Jam Mulai (HH:MM)',
    'Jam Selesai (HH:MM)',
    'Jenis (Tatap Muka/Online/Hybrid)',
    'Lokasi / Ruangan',
    'Link Meeting',
    'Deskripsi',
    'Mode Presensi (Manual Student/Manual Teacher)',
    'Buka Sebelum (menit)',
    'Tutup Setelah (menit)',
    'Wajib Radius (Ya/Tidak)',
    'Radius (meter)',
  ];
  const sampleClass = classes[0] ? `${classes[0].code} | ${classes[0].name}` : 'KODE | Nama Kelas';
  const sampleRows = [
    [
      sampleClass,
      1,
      'Pengantar Perkuliahan & Kontrak Belajar',
      '2026-12-14',
      '08:00',
      '09:40',
      'Tatap Muka',
      'Ruang FITK 301',
      '',
      'Pembahasan RPS dan pembagian kelompok',
      'Manual Student',
      10,
      15,
      'Tidak',
      100,
    ],
  ];
  const refHeaders = ['Kode Kelas', 'Nama Kelas', 'Format Pilihan'];
  const refRows = classes.map((c) => [c.code, c.name, `${c.code} | ${c.name}`]);
  downloadWorkbook('Template_Jadwal_Pertemuan.xlsx', [
    { name: 'Jadwal_Pertemuan', headers, rows: sampleRows },
    { name: 'Daftar_Kelas', headers: refHeaders, rows: refRows },
  ]);
}

export function downloadStudentTemplateXlsx(classes) {
  const headers = ['name', 'username', 'email', 'class_code', 'student_no', 'password'];
  const sampleCode = classes[0]?.code || 'IPS-1A';
  const rows = [
    ['Siti Rahmawati', 'siti.rahma', 'siti.rahma@student.uinjkt.ac.id', sampleCode, '11260183000001', 'student123'],
  ];
  const refHeaders = ['class_code', 'class_name'];
  const refRows = classes.map((c) => [c.code, c.name]);
  downloadWorkbook('Template_Import_Peserta.xlsx', [
    { name: 'Peserta', headers, rows },
    { name: 'Kode_Kelas', headers: refHeaders, rows: refRows },
  ]);
}

export async function parseXlsxFile(file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const ws = wb.Sheets[firstSheet];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
}
