# LMS SULTHAN v2.0

LMS modern berbasis **React.js (JSX)** + **Tailwind CSS v3** + **Framer Motion** + **Lucide React**, dengan backend **Google Apps Script**, database **Google Sheets**, penyimpanan file upload **Google Drive**, repositori **GitHub**, dan deployment **Cloudflare Workers**.

---

## Ringkasan Perombakan & Fitur Baru

1. **Desain Modern & Responsif**:
   - Layout sidebar Royal Blue + panel putih `rounded-2xl`, hero banner, 5 kartu KPI, tabel hasil/pengumpulan terbaru, papan pengumuman, kalender akademik interaktif, akses cepat, dan grafik donat ringkasan performa.
2. **Upload File Langsung ke Google Drive + Link Eksternal**:
   - Mahasiswa dapat mengumpulkan tugas via **Upload File** (PDF, DOCX, PPTX, Gambar, ZIP — tersimpan otomatis per folder tugas di Google Drive) **atau** menempelkan **Link Eksternal** (Canva, Z.ai, Google Drive, YouTube, dll).
   - Dosen juga dapat mengunggah file materi dan logo/background kelas langsung ke Google Drive.
3. **Database Aman Tanpa Kehilangan Data (`u496471747_lms.sql`)**:
   - Seluruh **17 tabel** dan data produksi lama (**235 akun**, **7 kelas**, **234 keanggotaan**, **19 tugas**, **632 pengumpulan**, **8 materi**, **2 pengumuman**, **1 pengembalian tugas**, **2.915 notifikasi**, **3 pengaturan**) telah dimigrasikan ke:
     - `migration/lms-seed-data.json` (seed lokal & backup)
     - `migration/LMS_Database_Google_Sheets.xlsx` (siap dibuka langsung di Google Sheets!)
   - Kompatibilitas penuh verifikasi hash password lama PHP (`$2y$10$` / `$2y$12$`) lewat `gas-backend/Bcrypt.gs`.
4. **Penyederhanaan Workflow**:
   - Navigasi persisten tanpa sidebar terputus saat masuk kelas + **Filter Kelas Aktif** di topbar.
   - Pembuatan jadwal mendukung opsi **Langsung Rilis**, preset template, impor/ekspor `.xlsx`, unduh `.ics`, dan aktivasi presensi GPS.
   - Perbaikan bug legacy (ekspor password peserta, checklist `allow_late` saat edit tugas, dan penyertaan tabel `assignment_returns` dalam backup/restore).

---

## Menjalankan Preview Lokal

1. Pastikan dependensi terpasang:
   ```bash
   npm install
   ```
2. Jalankan server preview lokal (Vite + Local Preview API middleware dengan data real `migration/lms-seed-data.json`):
   ```bash
   npm run dev
   ```
3. Buka `http://localhost:5180`.
   - File upload di preview lokal disimpan sementara di `data/local-drive/` dan database di `data/local-db.json` (keduanya di-ignore Git).

---

## Setup Backend Google Apps Script, Google Sheets & Google Drive

1. **Siapkan Database Google Sheets**:
   - Buka Google Drive, upload `migration/LMS_Database_Google_Sheets.xlsx`, lalu buka dengan **Google Sheets** dan pilih **File -> Simpan sebagai Google Spreadsheet** (`File -> Save as Google Sheets`).
   - Salin **Spreadsheet ID** dari URL (`https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`).
2. **Siapkan Folder Google Drive**:
   - Buat folder baru di Google Drive (misal `LMS SULTHAN Storage`), lalu salin **Folder ID** dari URL (`https://drive.google.com/drive/folders/<FOLDER_ID>`).
3. **Deploy Google Apps Script**:
   - Dari Google Spreadsheet tersebut, buka **Extensions -> Apps Script** (atau buat project baru di `script.google.com`).
   - Salin seluruh file di folder `gas-backend/` (`appsscript.json`, `Code.gs`, `Config.gs`, `Database.gs`, `DriveService.gs`, `Auth.gs`, `Bcrypt.gs`, `Handlers.gs`, `CronTriggers.gs`).
   - Jalankan fungsi `setupProperties('<SPREADSHEET_ID>', '<FOLDER_ID>')` satu kali dari editor Apps Script dan berikan izin akses Sheets & Drive.
   - Jalankan `installCronTrigger()` satu kali untuk mengaktifkan auto-close presensi & reminder otomatis setiap 5 menit.
   - Klik **Deploy -> New deployment -> Web app**:
     - *Execute as*: **Me**
     - *Who has access*: **Anyone**
   - Salin **Web App URL** (`https://script.google.com/macros/s/.../exec`).

---

## Push ke GitHub & Deploy ke Cloudflare (Pages atau Workers)

### Opsi A: Cloudflare Pages (`*.pages.dev`, terhubung ke GitHub)
1. Hubungkan repositori GitHub di **Cloudflare Dashboard -> Workers & Pages -> Create -> Pages**.
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
2. Folder `functions/api.js` dan `functions/api/[[path]].js` otomatis menangani rute `/api` di Cloudflare Pages.
3. Buka **Settings -> Variables and Secrets**, tambahkan **`GAS_WEBAPP_URL`** berisi Web App URL (`/exec`) hasil deploy Google Apps Script, lalu lakukan **Retry deployment** (atau push commit baru).

### Opsi B: Cloudflare Workers (`wrangler deploy`)
1. Build aplikasi produksi:
   ```bash
   npm run build
   ```
2. Set secret `GAS_WEBAPP_URL` di Cloudflare Worker agar `/api/*` di-proxy melalui `worker/index.js`:
   ```bash
   npx wrangler secret put GAS_WEBAPP_URL
   ```
3. Deploy ke Cloudflare Workers:
   ```bash
   npm run cf:deploy
   ```
