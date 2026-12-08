# Timeline Pengerjaan To-Do List DTP (Murni Menu Eksisting)

Dokumen ini **hanya** memuat fitur berstatus **Parsial (🟡)** dan **Belum Tersedia (❌)** yang murni berada di lingkup menu eksisting (seluruh fitur yang bersangkutan atau bergantung pada **Menu Baru** telah dikeluarkan dan tidak akan dikerjakan di fase ini).

**Keterangan Status:**
- `[ ]` Belum dikerjakan
- `[x]` Selesai dikerjakan & terverifikasi

---

## Fase 1 — Sinkronisasi Lintas Hari (Rabu ↔ Kamis) & Kelengkapan Tampilan Eksisting
> Fokus: Melengkapi tampilan informasi yang datanya sudah tersedia di menu masing-masing tanpa menyentuh Menu Baru.

### 1.1 Materi Pembelajaran (`/materials`)
- [x] **Akses Lintas Hari dalam Satu Bidang** (`src/app/materials/page.tsx`): Buka akses bagi Guru Internal dan Mentor Industri untuk melihat materi partner dalam 1 bidang yang sama (tambah kontrol ubah filter Internal/Industri).
- [x] **Pengaturan Teori/Praktik & Video/File Praktik** (`MaterialFormDrawer.tsx`, `materials/[id]/page.tsx`): Tambah label materi **Teori vs Praktik**, tipe khusus **Video Pembelajaran**, dan perluas format upload untuk file praktik umum (`.zip`, `.sql`, `.pkt`, `.mp4`, dll.).
- [x] **Monitoring Akses Siswa & Arsip Semester** (`materials/[id]/page.tsx`, `materials/page.tsx`): Tampilkan daftar siswa per nama yang sudah/belum mengakses materi, serta tambahkan filter riwayat materi **per semester**.

### 1.2 Jadwal Mengajar & Jadwal Saya (`/schedule`)
- [x] **Jadwal Partner Lintas Hari** (`src/app/schedule/page.tsx`): Izinkan Pengajar dan Siswa melihat jadwal partner lintas hari (**Rabu & Kamis**) dalam satu bidang.
- [x] **Shortcut Jurnal & Hitungan Pertemuan** (`src/app/schedule/page.tsx`): Teruskan parameter tanggal (`/jurnal?date=YYYY-MM-DD`) pada shortcut jurnal untuk semua slot jadwal, dan tampilkan hitungan pertemuan **Belum Terlaksana** secara terpisah.
- [x] **Informasi Perubahan Jadwal Reguler** (`src/app/schedule/page.tsx`): Tambahkan dukungan status/catatan penyesuaian atau perubahan jadwal kelas reguler.

### 1.3 Dashboard Eksisting (Non-Menu Baru)
- [x] **Dashboard Siswa** (`src/components/dashboard/StudentDashboard.tsx`): Filter *Radar Kompetisi* agar sesuai bidang keahlian siswa.
- [x] **Dashboard Siswa**: Tampilkan ringkasan **Prestasi Siswa** (selain portofolio) serta tampilkan catatan **Rekomendasi Pengembangan** yang diinput pembimbing di `/students/[id]`.
- [x] **Dashboard Pengajar** (`InternalMentorDashboard.tsx` & `IndustryMentorDashboard.tsx`): Tambahkan ringkasan agregat presensi kelas (bukan hanya sesi terakhir) serta daftar **To Do List Pengajar** (mis. pengingat jurnal belum diisi & koreksi presensi menunggu).
- [x] **Dashboard Admin** (`AdminDashboard.tsx`): Filter jumlah siswa aktif menggunakan `status` akun aktif (mengecualikan `inactive`/`nonaktif`), serta tambahkan filter global **Bidang** di bilah filter atas agar memengaruhi KPI & To Do List.

---

## Fase 2 — Penguatan Jurnal, Logbook, Presensi, & Pantauan Siswa
> Fokus: Melengkapi form, komparasi rencana vs realisasi, filter periode, dan deteksi kelengkapan data.

### 2.1 Jurnal Mengajar (`/jurnal`) & Riwayat Jurnal (`/jurnal/history`)
- [x] **Form Jurnal Mengajar** (`JurnalQuickFormTab.tsx`, `jurnal/page.tsx`): Tampilkan nama pengajar otomatis di form aktif dan tampilkan badge status validasi jurnal admin langsung di `/jurnal`.
- [x] **Field Terstruktur Jurnal**: Pisahkan input **Aktivitas Teori vs Praktik** dan **Kendala Pembelajaran** (ringkas, tanpa field *Output* atau *Materi Penguatan* yang bergantung pada Menu Baru).
- [x] **Deteksi Kelengkapan & Reminder Jurnal** (`src/app/jurnal/history/page.tsx`): Deteksi pertemuan terjadwal yang belum memiliki jurnal (persentase kelengkapan) dan tambahkan **Reminder pengajar** in-app yang belum mengisi jurnal.
- [x] **Kendala & Tindak Lanjut Jurnal** (`jurnal/history/page.tsx`, `[id]/page.tsx`): Tambahkan ringkasan agregat kendala tiap bidang dan status terstruktur **Catatan Tindak Lanjut**.
- [x] **Filter & Rekap Agregat Jurnal**: Tambahkan filter **tanggal spesifik / rentang tanggal** dan tabel rekap agregat bulanan/semester di `/jurnal/history`.

### 2.2 Logbook Harian Siswa (`/logbook`)
- [x] **Pemisahan Solusi & Refleksi** (`LogbookActiveSession.tsx`): Pisahkan field **Solusi yang Dilakukan** dan **Refleksi Pembelajaran** dari kolom kendala (tetap ringkas agar tidak membebani siswa).
- [x] **Upload File Praktik & Filter Semester** (`LogbookActiveSession.tsx`, `LogbookTimelineSection.tsx`): Dukung unggahan dokumen/file praktik umum (`.pdf`, `.zip`, `.docx`) dan tambahkan filter riwayat logbook **per semester**.

### 2.3 Presensi (`/attendance`) & Pantauan Siswa (`/students/[id]`)
- [x] **Rekap Semester Presensi Siswa** (`AttendanceStudentView.tsx`, `attendance/page.tsx`): Tambahkan switcher/filter **per semester** beserta rincian `H / I / S / A` semester.
- [x] **Input Presensi Pengajar & Rekap Pengajar** (`attendance/page.tsx`, `AdminDashboard.tsx`): Tambahkan opsi input cepat presensi sesuai jadwal (bila perlu) serta rekap **Presensi Guru Internal & Mentor Eksternal** yang terhubung langsung ke perhitungan honor (`/payroll`) dan Dashboard Admin.
- [x] **Riwayat Perkembangan per Semester** (`src/app/students/[id]/page.tsx`): Tambahkan arsip/filter riwayat perkembangan & pemetaan siswa **per semester**.

---

## Fase 3 — Master Data Bidang, Pengguna, Filter Periode, & Ekspor Excel
> Fokus: Kelengkapan master data admin, riwayat semester, dan format berkas Excel.

### 3.1 Kelola Bidang (`/planner`)
- [x] **Standarisasi 9 Bidang DTP** (`src/app/planner/page.tsx`): Gunakan daftar/preset baku 9 nama bidang DTP.
- [x] **Pengaturan Siswa & Kuota per Bidang**: Tambahkan pengaturan jumlah kuota dan daftar siswa langsung dari menu Kelola Bidang.
- [x] **Profil Bidang & Riwayat Semester**: Lengkapi tampilan profil bidang serta tambahkan riwayat pengelolaan bidang **per semester**.

### 3.2 Kelola Pengguna & Master Data (`/users`)
- [x] **Master Perusahaan / Mitra Industri** (`src/app/users/page.tsx`): Buat master data perusahaan/mitra industri tersendiri yang terhubung ke data mentor eksternal.
- [x] **Tampilan Mapping Terpadu**: Tambahkan tampilan pemetaan per bidang yang menyatukan daftar **Siswa + Guru Internal + Mentor Eksternal** dalam 1 bidang.
- [x] **Impor & Ekspor Excel (`.xlsx`)**: Tambahkan dukungan format `.xlsx`/`.xls` (selain `.csv`) pada fitur ekspor/impor di menu Pengguna, Presensi, Laporan, Prestasi, dan Riwayat Jurnal.
- [x] **Audit Log & Pengaturan Hak Akses**: Tambahkan riwayat perubahan data pengguna serta UI pengaturan hak akses per role.

### 3.3 Filter Tahun Ajaran Global
- [x] **Filter Tahun Ajaran & Semester** (`AdminDashboard.tsx`, `InternalMentorDashboard.tsx`, `IndustryMentorDashboard.tsx`): Tambahkan filter **Tahun Ajaran** di Dashboard Admin serta filter **Tahun Ajaran & Semester** di Dashboard Pengajar.
