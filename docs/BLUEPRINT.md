# BLUEPRINT - Webapp Firdaus Konveksi

> Dokumen serah-terima untuk AI/developer berikutnya. Baca ini dulu, lalu lanjutkan dari bagian **STATUS & TODO**.
> Bahasa UI: Indonesia sehari-hari. Pengguna utama: pemilik usaha (orang tua, tidak melek teknologi).

## 1. Konteks bisnis

Usaha konveksi (garmen) milik orang tua. Produk sangat beragam, produksi tinggi. Kebutuhan:

- Quotation, Invoice, Surat Jalan (PDF, kirim via WhatsApp)
- Keuangan sederhana: DP, Pelunasan, pengeluaran per project (belanja bahan, dll)
- Rekap bayaran tukang jahit (>10 orang). Sistem bayar **campur**: borongan per pcs untuk tukang jahit, harian untuk finishing/potong, sebagian campur
- Pencatatan QC/finishing per project per ukuran (size)
- Tukang potong pola butuh melihat gambar pola
- 1 project = banyak informasi yang jelas dalam satu tempat
- Multi akun dengan role
- **BUKAN** ERP ribet: tanpa kanban, HPP, neraca, BOM. Referensi (jangan di-fork): https://github.com/Devgabutinc/SAVZOFCERP (ambil ide alur quotation/DP/pelunasan & PDF saja)

## 2. Prinsip desain UI (WAJIB dijaga)

1. Satu pusat: **Project**. Semua (barang, gambar, dokumen, uang, produksi) ada di halaman project.
2. Menu bawah maksimal 5: Beranda, Project, Pekerja, Uang, Lainnya.
3. Tombol besar, huruf besar (html 17px), warna status konsisten (merah/kuning/hijau).
4. Bahasa sehari-hari: "Tagihan (Invoice)", "Setoran Jahit", "Bayar Tukang".
5. Input minimal: tombol +/-, pilihan chip, nilai otomatis. Nomor dokumen & total dihitung otomatis.
6. Tombol "Kirim WhatsApp" di dokumen. Jangan menambah fitur rumit (HPP, kanban, neraca).
7. Jangan memindahkan fitur ke menu tersembunyi; orang tua mudah lupa.

## 3. Stack

- Frontend: React 18 + TypeScript + Vite + Tailwind 3 + react-router-dom (HashRouter) + lucide-react
- PWA: manifest saja (TODO: service worker lewat vite-plugin-pwa)
- Data: **Supabase** (Postgres + Auth + Storage + RLS). Aplikasi tetap memegang satu objek `DB` di memori; `data/store.tsx` membaca dari Supabase dan menyimpan selisih perubahan (`data/sync.ts`). Gambar di Supabase Storage bucket `images` (privat), cache di memori (`lib/images.ts`).
- Auth: Supabase Auth (username + PIN, email palsu `username@firdaus.local`); peran dari tabel `profiles`.
- Cetak PDF: **jsPDF + jspdf-autotable** (open source) di `src/lib/pdf.ts`, dibuat langsung sebagai file A4 (TANPA `window.print()`), jadi bersih dari header/footer browser. Tampilan di `DocView` hanya pratinjau.

Jalankan: `npm install` lalu `npm run dev` (port 5173). Typecheck: `npm run typecheck`.

## 4. Struktur folder

```
src/
  main.tsx, App.tsx (Shell + nav bawah per role + routes), index.css (komponen .btn .card .input .chip + print CSS)
  types.ts                 <- KONTRAK DATA (sumber kebenaran model)
  data/store.tsx           <- DBProvider, useDB(), mutate() (optimistic + sinkron ke Supabase), whenSaved(), nextNo() (server), permsFor()
  data/sync.ts             <- loadDB (baca Supabase -> objek DB), toRows/diffRows/flushDiff (objek DB -> baris tabel -> upsert/hapus urut FK), friendly() pesan error
  data/seed.ts             <- kosong (tidak dipakai; boleh dihapus)
  lib/format.ts            <- rp, tgl, today, addDays, daysLeft, waLink, sizesText
  lib/calc.ts              <- semua hitungan (total, paid, labor, progress, workerUnpaid)
  lib/images.ts            <- gambar di Supabase Storage: id gambar = PATH file; fetchImg/loadImg/useImg (cache memori), uploadImg, delImg, compress*
  lib/pdf.ts               <- buildDocPdf(): PDF A4 asli (jsPDF) untuk Quotation/Invoice/Surat Jalan
  lib/supabase.ts          <- klien Supabase (baca .env.local), usernameToEmail()
  auth.tsx                 <- AuthProvider/useAuth: login username+PIN, profil & peran dari tabel profiles
  components/AuthGate.tsx  <- penjaga: belum login -> Login; akun nonaktif/tanpa profil -> pesan + Keluar
  pages/Login.tsx          <- halaman login
  vite-env.d.ts            <- tipe import.meta.env
  components/ui.tsx        <- PageHeader, Card, Btn, Badge, Modal, Field, CommitInput, Stepper, SizeGrid, Tabs, Bar, Img, SectionTitle
  components/CustomerPicker.tsx, TxForm.tsx, TxList.tsx
  pages/Beranda, Projects, ProjectNew, ProjectDetail, DocView, Workers, Finance, More (hub)
  pages/more/Pelanggan, Supplier, Pengaturan, Backup, Panduan
  pages/more/KelolaAkun.tsx <- (owner) tambah akun, ubah nama/peran, ganti PIN, nonaktifkan; memanggil lib/accounts.ts
  lib/accounts.ts          <- callAccounts() ke Edge Function manage-users, randomPin()
  pages/project/InfoTab, ItemsTab, ImagesTab, DocsTab, MoneyTab, ProdTab
  pages/workers/WorkerList, Absen, Setoran, Gaji
docs/BLUEPRINT.md
supabase/schema.sql        <- skema + RLS + trigger + bucket Storage (dijalankan di SQL Editor Supabase)
supabase/functions/manage-users/index.ts <- Edge Function kelola akun (service role key hanya di server; deploy lihat 8d)
.env.local / .env.example  <- VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (.env.local tidak di-commit)
```

## 5. Model data (ringkas; detail di `src/types.ts`)

- `Project`: kode, nama, customerId, deadline, status (penawaran|produksi|selesai|batal), catatan, `items[]`, ongkir, diskon, `gambar[]` (metadata), `progress`, quotationNo, invoiceNo
- `Item`: nama, bahan, warna, catatan, harga, `sizes` {ukuran: qty}. **Tidak ada katalog produk master** (produk terlalu beragam); item diketik bebas, bisa "Salin".
- `progress[itemId][size][stage]`, stage = potong | jahit | qc | reject | finishing. **Terkirim tidak disimpan**, dihitung dari `shipments`.
- `Shipment` (surat jalan): bisa kirim sebagian; qty per item per size.
- `Worker`: bagian (Jahit/Finishing/Potong/QC/Lainnya), skema (pcs|harian|campur), tarifHarian, tarifPcs (default)
- `Setoran`: worker, project, item, sizes, tarif per pcs, payrollId?
- `Absen`: worker, tanggal, status hadir|setengah|tidak, bonus, projectId? (opsional), payrollId?
- `Kasbon`, `Payroll`, `Tx` (uang masuk/keluar; kategori DP, Pelunasan, Bahan, Sablon/Bordir, Aksesoris, Ongkir, Listrik/Air, Sewa, Gaji, Kasbon, Lainnya)
- `counters`: penomoran per tahun (P-2026-001, QT-, INV-, SJ-)

## 6. Aturan bisnis penting

1. **Tagihan**: total = subtotal barang + ongkir - diskon. Dibayar = SUM `Tx` masuk dengan projectId. Sisa = total - dibayar. DP & pelunasan hanyalah kategori Tx masuk.
2. **Gaji**: "belum dibayar" = setoran/absen/kasbon yang `payrollId` kosong. Upah = pcs x tarif + hari x tarifHarian + bonus. Hari: hadir=1, setengah=0.5, tidak=0.
3. **Bayar gaji** (`Gaji.tsx`): kasbon dipotong otomatis (maks sebesar upah; sisa kasbon dikurangi jumlahnya). Semua catatan diberi `payrollId`. Dibuat `Tx` keluar kategori "Gaji" (`auto:'gaji'`) senilai net. Pembayaran bisa dibatalkan (undo) dari riwayat.
4. **Kasbon**: saat dicatat langsung membuat `Tx` keluar kategori "Kasbon" (`auto:'kasbon'`). Potongan saat gaji tidak membuat Tx baru (kas sudah keluar saat kasbon). Tx `auto` tidak boleh dihapus manual dari daftar uang.
5. **Perkiraan untung project** = nilai order - Tx keluar project - upah project (`projectLabor`: setoran project + absen yang diberi projectId). Gaji dibayar (Tx 'Gaji') sengaja TIDAK punya projectId agar tidak terhitung ganda.
6. Surat jalan terisi otomatis = finishing - sudah dikirim (boleh diedit).
7. Role (`permsFor` di store.tsx; peran kini dari login Supabase / tabel `profiles`, pemilih peran demo sudah dihapus):
   - owner/admin: semua (`money`, `wages`, `manage`)
   - produksi: project tanpa harga, Pekerja (absen, setoran tanpa tarif), surat jalan; tanpa Uang/gaji
   - potong: hanya Project (info, barang tanpa harga, gambar, tahap Potong); tanpa dokumen/pekerja/uang. **Tanpa data pelanggan & supplier**: menu, nama pelanggan di daftar/detail project, dan URL `/dokumen`, `/lainnya/pelanggan`, `/lainnya/supplier` diblokir lewat `can.customers`, `can.suppliers`, `can.documents` di `permsFor`. Produksi: pelanggan boleh (untuk surat jalan), supplier tidak (supplier = boss saja, sama dengan RLS).
   - Tukang jahit TIDAK punya akun; dicatat oleh produksi/admin.

## 7. STATUS & TODO

### Selesai (frontend, data localStorage)
Beranda, Project (list/baru/detail 6 tab), DocView (pratinjau quotation/invoice/surat jalan + Simpan PDF + Kirim WA), Pekerja (daftar, absen, setoran, gaji+kasbon), komponen bersama. Login Supabase (username+PIN) + tombol Keluar di Lainnya > Akun.

### Update: `Finance.tsx`, `More.tsx`, dan `README.md` SUDAH dibuat. Sisa langkah 4 (compile & perbaiki error) masih harus dijalankan di komputer lokal.

### (Riwayat) Daftar yang tadinya belum ada

1. **`src/pages/Finance.tsx`** (default export, route `/uang`)
   - `PageHeader title="Uang"` + tombol tambah (buka `TxForm`). Jika URL `?tambah=1` langsung buka form.
   - Pemilih bulan (prev/next, label `bulanLabel` dari format.ts); kartu ringkasan: Masuk, Keluar, Selisih bulan itu.
   - Kartu "Tagihan Belum Lunas": project berstatus produksi/selesai dengan `projectTotal - projectPaid > 0`, tekan -> `/project/:id?tab=uang`.
   - Chip filter Semua/Masuk/Keluar, lalu `<TxList txs=... />` (sudah menangani hapus & foto nota).
   - Dua tombol besar: "Uang Masuk" dan "Uang Keluar" (set `jenis` pada `TxForm`).
2. **`src/pages/More.tsx`** (default export, route `/lainnya`)
   - Pelanggan: daftar + modal tambah/ubah/hapus (jangan hapus jika dipakai project).
   - Pengaturan usaha (edit `db.settings`: namaUsaha, alamat, hp, rekening, footer, syarat) - hanya `can.manage`.
   - Ganti peran (owner/admin/produksi/potong) via `setRole` - label "Mode contoh/demo (nanti diganti login)".
   - Backup: unduh JSON `{db, images}` (images = semua key localStorage berawalan `img:`); Restore: unggah JSON lalu `replaceDB` + tulis ulang `img:*`.
   - Reset data contoh (`resetDemo`, dengan konfirmasi). Teks panduan singkat pemakaian.
3. `README.md` singkat (cara jalan).
4. Jalankan `npm install && npm run dev && npm run typecheck`, perbaiki error (kode belum pernah dikompilasi).

### TODO berikutnya (urut prioritas)
- Edit tarif setoran yang sudah tercatat (sekarang hanya hapus & input ulang)
- Pencarian & filter di daftar pekerja/setoran; filter setoran per tukang
- Setoran otomatis menambah progres "jahit" (opsional, sekarang terpisah)
- Laporan bulanan sederhana (pemasukan, pengeluaran, upah, top project)
- Service worker/offline (vite-plugin-pwa); ikon PNG 192/512
- Audit log (siapa mengubah apa, termasuk siapa mengisi absen/setoran) - kerjakan SETELAH setup Supabase (tabel `audit_log` + trigger, lihat bagian 8c)
- Portal tracking pelanggan (link publik read-only progres)
- Panduan "?" di setiap halaman + akun Demo untuk latihan
- Stok bahan sederhana (opsional, tanpa BOM)

## 8. Fase backend (Supabase) - rencana

Ganti `data/store.tsx` & `lib/images.ts` saja; halaman tetap memakai `useDB()`. Langkah:
1. Buat project Supabase; tabel di bawah; aktifkan RLS.
2. Auth: email+password atau PIN (via email palsu `nama@firdaus.local`), role disimpan di tabel `profiles`.
3. Storage bucket `images` (private), simpan path di `gambar`/`fotoId`.
4. Ganti `mutate` menjadi fungsi async per operasi (insert/update) + cache lokal (React Query/SWR), atau sinkron per tabel.
5. Migrasi data: ekspor JSON backup -> skrip import.

Draf skema SQL:

```sql
create table profiles (id uuid primary key references auth.users, nama text, role text check (role in ('owner','admin','produksi','potong')));
create table settings (id int primary key default 1, nama_usaha text, alamat text, hp text, rekening text, footer text, syarat text);
create table customers (id uuid primary key default gen_random_uuid(), nama text not null, hp text, alamat text);
create table projects (id uuid primary key default gen_random_uuid(), kode text unique, nama text, customer_id uuid references customers, deadline date,
  status text default 'penawaran', catatan text, ongkir numeric default 0, diskon numeric default 0, quotation_no text, invoice_no text, created_at date default current_date);
create table items (id uuid primary key default gen_random_uuid(), project_id uuid references projects on delete cascade, nama text, bahan text, warna text, catatan text, harga numeric default 0, sizes jsonb not null default '{}');
create table progress (project_id uuid references projects on delete cascade, item_id uuid references items on delete cascade, size text, stage text, qty int default 0, primary key (item_id, size, stage));
create table project_images (id uuid primary key default gen_random_uuid(), project_id uuid references projects on delete cascade, jenis text, nama text, path text, tanggal date);
create table shipments (id uuid primary key default gen_random_uuid(), project_id uuid references projects on delete cascade, no text, tanggal date, alamat text, catatan text, items jsonb not null);
create table workers (id uuid primary key default gen_random_uuid(), nama text, hp text, bagian text, skema text, tarif_harian numeric default 0, tarif_pcs numeric default 0, aktif boolean default true);
create table payrolls (id uuid primary key default gen_random_uuid(), worker_id uuid references workers, tanggal date, gross numeric, kasbon numeric, net numeric, tx_id uuid);
create table setoran (id uuid primary key default gen_random_uuid(), worker_id uuid references workers, project_id uuid references projects, item_id uuid references items, tanggal date, sizes jsonb, tarif numeric, payroll_id uuid references payrolls);
create table absen (id uuid primary key default gen_random_uuid(), worker_id uuid references workers, tanggal date, status text, bonus numeric default 0, project_id uuid references projects, payroll_id uuid references payrolls, unique (worker_id, tanggal));
create table kasbon (id uuid primary key default gen_random_uuid(), worker_id uuid references workers, tanggal date, jumlah numeric, catatan text, payroll_id uuid references payrolls);
create table txs (id uuid primary key default gen_random_uuid(), tanggal date, jenis text check (jenis in ('masuk','keluar')), kategori text, project_id uuid references projects, jumlah numeric, catatan text, foto_path text, auto text);
create table counters (key text primary key, value int default 0); -- ganti dengan function nextval per tahun
```

RLS ringkas: `money`/`wages` tables (txs, payrolls, kasbon, tarif) hanya role owner/admin; produksi boleh insert/select setoran & absen tanpa kolom tarif (pakai view); potong hanya select projects/items/project_images.

## 8b. Perubahan terbaru (v0.2)

- **PDF dokumen**: `DocView` hanya pratinjau layar (lembar `.doc-sheet` 210mm, di HP diperkecil dengan `zoom`). File PDF dibuat `lib/pdf.ts` (`buildDocPdf`) di belakang layar; tombol "Simpan PDF" mengunduh, "Kirim WA" membuka menu share di HP (PDF terlampir) atau mengunduh + buka WhatsApp di komputer. CSS `@media print` sudah dihapus. DocView tetap dirender di luar `Shell` (lihat `App.tsx`). Jika tampilan pratinjau diubah, ubah juga `lib/pdf.ts` (dua tempat, tidak otomatis sinkron).
- **Syarat & Ketentuan**: teks bebas diedit di Pengaturan. Tulis `{dp}` untuk persen DP otomatis (`syaratText` di `format.ts`); jika DP 0% baris berisi `{dp}` dihilangkan dan nomor dirapikan.
- **DP**: `Project.dpPersen?` (override) -> jika kosong ikut `Customer.dpPersen?` -> jika kosong 0. Helper `projectDpPersen`/`projectDp` di `calc.ts`. Quotation & Invoice selalu menampilkan baris DP (atau "Rp 0 (tanpa DP)"). DP diatur di tab Uang project dan default per pelanggan.
- **Logo usaha**: `Settings.logoId?` (gambar PNG di `img:<id>`), diganti di Lainnya > Pengaturan Usaha, tampil di kop semua dokumen.
- **Menu Lainnya** jadi hub tombol: `pages/more/Pelanggan, Supplier, Pengaturan, Backup, Panduan` (route `/lainnya/...`).
- **Supplier**: `DB.suppliers[]`, `Tx.supplierId?` (dipilih di form Uang Keluar). `migrate()` di store melengkapi data lama.
- **Untung project**: `projectProfit()` di `calc.ts` (nilai project - belanja - upah tukang, rincian per kategori, margin %). Tampil di tab Uang project dan daftar "Untung per Project" di menu Uang.

Tambahan skema Supabase untuk fitur di atas:

```sql
alter table settings add column logo_path text;
alter table customers add column dp_persen numeric default 0;
alter table projects add column dp_persen numeric; -- null = ikut pelanggan
create table suppliers (id uuid primary key default gen_random_uuid(), nama text not null, hp text, alamat text, catatan text);
alter table txs add column supplier_id uuid references suppliers;
```

TODO baru: rekap belanja per supplier per bulan; DP otomatis terisi saat "Terima Bayaran" kategori DP; tombol cetak lain (ukuran A5/struk) jika diminta.

## 8c. Rencana setup Supabase (urutan kerja)

Tujuan: login asli + data di server, supaya pembatasan role benar-benar aman (sekarang `setRole` di menu Lainnya hanya mode demo: siapa pun bisa jadi owner).

Keputusan awal (default yang disarankan, ubah jika perlu):
- Login: username + PIN 6 angka, disimpan sebagai email palsu `nama@firdaus.local` + password PIN. Pendaftaran publik DIMATIKAN; akun dibuat owner lewat Edge Function (memakai service role key, kunci itu TIDAK BOLEH ada di frontend).
- Hanya 4 role berakun: owner, admin, produksi, potong. Tukang jahit/harian tetap tanpa akun (dicatat produksi/admin).
- Frontend di-deploy ke hosting statis gratis (Vercel/Netlify/Cloudflare Pages) agar HTTPS (wajib untuk PWA dan share PDF di HP).
- Supabase paket gratis bisa otomatis di-pause jika lama tidak dipakai; cek kebijakan terbaru di dashboard sebelum dipakai produksi, dan tetap jalankan Backup JSON rutin.

Langkah:
1. **[SELESAI 2026-12-20] Siapkan**: buat project Supabase (region terdekat, mis. Singapore); simpan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` di `.env.local` (jangan di-commit). Data demo dibuang, tidak perlu backup.
2. **[SELESAI 2026-12-20] Skema + RLS**: `supabase/schema.sql` (sudah dibuat; tempel di SQL Editor, jalankan sekali). Menggantikan draf SQL bagian 8: ada fungsi `auth_role()/is_boss()/is_staff()/is_any()`, `next_no(kind)` untuk penomoran, trigger baris pendamping, policy per role, dan bucket Storage `images`. Setelah itu buat akun owner pertama (instruksi di akhir file).
3. **Sembunyikan harga/tarif dari produksi & potong**: RLS hanya per baris, jadi semua angka uang dipisah ke tabel khusus boss (sudah di schema.sql): `item_prices(harga)`, `worker_rates`, `setoran_rates`, `absen_bonus`, `project_money(ongkir, diskon, dp_persen)`, `customer_terms(dp_persen)`, plus `txs/payrolls/kasbon/suppliers`. Trigger membuat baris pendamping bernilai 0 otomatis, jadi frontend cukup UPDATE. Di frontend (langkah 5), `store.tsx` menggabungkan tabel pendamping ke objek `DB`; untuk non-boss angka uang = 0.
4. **[SELESAI 2026-12-20: login, peran dari profil, Keluar, menu Kelola Akun + Edge Function `manage-users`; Edge Function perlu di-deploy sekali, lihat 8d] Login**: halaman login + `AuthProvider`; ganti `setRole`/`can` dengan role dari `profiles`; hapus pemilih peran demo dari menu Lainnya. Menu "Kelola Akun" (owner) memanggil Edge Function untuk buat/ganti PIN/nonaktifkan akun.
5. **Lapisan data**: pertahankan bentuk `useDB()` dan `mutate()` agar halaman tidak ditulis ulang; isi `store.tsx` dengan cache lokal + tulis ke Supabase per operasi (optimistic update, tampilkan status "menyimpan / gagal"). Kerjakan modul per modul: Project & Item -> Pekerja/Absen/Setoran -> Uang/Gaji -> sisanya.
6. **Gambar**: pindah dari `localStorage img:<id>` ke Supabase Storage (bucket `images` private + signed URL); `lib/images.ts` jadi satu-satunya yang diganti.
7. **Migrasi data**: TIDAK DIPERLUKAN. Data di localStorage hanya data contoh dan sudah diputuskan boleh dibuang; mulai dari database kosong. (Tombol Backup/Restore JSON tetap dipertahankan sebagai cadangan, tapi formatnya ikut skema baru.)
8. **Audit log** (setelah langkah 1-7 stabil): tabel `audit_log` (user, tabel, aksi, data lama/baru, waktu) diisi trigger; tampilkan "dicatat oleh" di absen/setoran/uang.
9. **Offline** (opsional, terakhir): service worker + antrean tulis jika sinyal bengkel buruk. Putuskan dulu apakah benar dibutuhkan.

Pertanyaan terbuka: berapa orang berakun (owner/admin/produksi/potong)? Apakah di bengkel ada sinyal/Wi-Fi stabil?

## 8d. LOG PERUBAHAN (terbaru di atas)

### 2026-12-20 (malam 2): menu Uang dibuat lebih lengkap + Laporan PDF
- **Halaman Uang (`pages/Finance.tsx`) ditulis ulang**, UI besar & jelas untuk orang tua: ringkasan 3 angka besar (masuk, keluar, sisa uang) + kalimat perbandingan dengan bulan/tahun lalu; pilih **Per Bulan / Per Tahun**; kartu "Hal Penting" (pengeluaran terbesar, gaji karyawan, satu belanja terbesar, supplier terbanyak, project paling banyak habis uang); grafik batang "Uang Keluar untuk Apa Saja" dan "Uang Masuk dari Mana" (tekan batang -> daftar catatan terfilter); daftar gaji per karyawan; **Peringkat Project** (Terbesar / Paling Untung / Paling Banyak Biaya, top 5 + lihat semua); Tagihan Belum Lunas (+ total); Catatan Uang dengan filter jenis & kategori.
- **`lib/report.ts`** (baru): `buildReport(db, ym, mode)` = satu-satunya tempat hitungan laporan (dipakai halaman dan PDF). Kas dihitung dari `txs` (gaji/kasbon sudah jadi Tx otomatis, jadi tidak dobel); gaji per orang dari `payrolls`; peringkat project dari `projectProfit` (semua waktu, bukan hanya periode).
- **`lib/reportPdf.ts`** (baru): `buildReportPdf()` membuat PDF A4 laporan (ringkasan, hal penting, uang keluar/masuk per kategori, gaji, peringkat project, tagihan belum lunas, rincian catatan). Gaya sama dengan dokumen (Times + footer usaha Arial Bold). Tombol "Simpan Laporan PDF" dan "Kirim WA" (HP: menu bagikan dengan PDF terlampir; komputer: unduh + buka WhatsApp).
- Belum dikompilasi/dites: jalankan `npm run typecheck`.

### 2026-12-20 (malam): batas setoran tidak boleh melebihi order
- **Aturan**: per ukuran, setoran baru + setoran sebelumnya (barang sama, **bagian kerja tukang sama**: Jahit/Finishing/Potong/QC) tidak boleh melebihi jumlah order. Tukang bagian lain punya jatah sendiri.
- **Frontend**: `SizeGrid` (`components/ui.tsx`) punya prop opsional `limits` (tampil "(sisa N)", input dipotong ke sisa, kotak terkunci saat sisa 0). `pages/workers/Setoran.tsx` menghitung `sisa` per ukuran (tergantung tukang terpilih), mengosongkan isian saat ganti tukang, dan memeriksa ulang di `save`.
- **Database (pengaman sebenarnya)**: trigger `t_setoran_cek` (fungsi `trg_setoran_cek`) di tabel `setoran`, BEFORE INSERT/UPDATE, berlaku untuk semua role dan tidak bisa dilewati lewat API. UPDATE yang tidak mengubah `sizes`/`item_id`/`worker_id` (mis. bayar gaji mengisi `payroll_id`) tidak dicek ulang. Ada di `supabase/schema.sql` dan sudah dijalankan di Supabase. Kalau project dibuat ulang dari `schema.sql`, trigger ikut terpasang.
- **Belum dicakup**: mengurangi jumlah order di barang setelah ada setoran tidak mengecek ulang setoran lama.

### 2026-12-20 (lanjutan): langkah 5, 6, 7 SELESAI - data pindah ke Supabase
- **Lapisan data (`data/store.tsx` + `data/sync.ts`)**: bentuk `useDB()`/`mutate(d => ...)` tidak berubah, jadi halaman hampir tidak diubah. Cara kerja:
  - Saat dibuka, `loadDB()` membaca tabel Supabase sesuai peran (non-boss tidak membaca tabel uang; angka uang = 0). Data dibaca berhalaman (1000 baris per permintaan).
  - `mutate()` mengubah tampilan langsung (optimistic), lalu selisihnya (`toRows` -> `diffRows`) digabung ~0,4 detik dan dikirim `flushDiff()` ke Supabase: upsert induk dulu, hapus anak dulu (urutan `TABLES` di sync.ts = urutan relasi FK).
  - Gagal simpan -> banner merah + data dimuat ulang dari server (tampilan kembali sama dengan server). Indikator "Menyimpan..." di pojok.
  - Sinkron antar-HP: baca ulang tiap 20 detik, saat aplikasi dibuka lagi, dan saat sinyal kembali (ditunda selama masih ada perubahan yang belum terkirim). Belum realtime (websocket).
  - Tabel pendamping boss (`item_prices`, `worker_rates`, `setoran_rates`, `absen_bonus`, `project_money`, `customer_terms`) hanya ditulis oleh boss. Saat produksi mencatat setoran/absen, trigger di database mengisi tarif/bonus default.
  - Nomor dokumen: `nextNo(kind)` (async) memanggil fungsi `next_no()` di server; dipakai ProjectNew dan DocsTab. `DB.counters` dihapus.
  - `whenSaved()`: menunggu perubahan benar-benar tersimpan; dipakai sebelum menghapus file gambar di Storage (agar tidak ada baris yang menunjuk file hilang).
  - Barang (`items`) yang sudah dipakai di catatan setoran tidak bisa dihapus (relasi database tanpa cascade); pesan jelas ditampilkan. Menghapus project melepas kaitan `absen.project_id` lebih dulu.
- **Gambar**: `lib/images.ts` memakai Supabase Storage; `ImageMeta.id`, `Settings.logoId`, `Tx.fotoId` sekarang berisi PATH file. Komponen `Img`, `DocView`, `Pengaturan`, `ImagesTab` memakai hook `useImg` agar tampil ulang saat unduhan selesai.
- **Backup & Pembersihan** (`pages/more/Backup.tsx`): Backup = JSON versi 2 (data + gambar). Pulihkan (owner) = ganti data server dengan isi backup lewat mesin selisih yang sama, unggah gambar, lalu `set_counters` agar nomor dokumen tidak bentrok. Backup lama (versi localStorage) ditolak. **Hapus Semua Data** (owner): Edge Function `manage-users` aksi `wipe` menghapus semua data, file gambar (`project/` & `nota/`), nomor dokumen, dan semua akun selain pemilik; Pengaturan Usaha + logo dipertahankan.
- **Edge Function `manage-users` berubah (aksi `wipe` & `set_counters`): WAJIB deploy ulang** (`npx supabase functions deploy manage-users --no-verify-jwt`).
- Pemilih "Reset ke Data Contoh" dan `seed.ts` dihapus dari alur (file seed.ts tinggal stub kosong).
- **Perlu dites manual** (belum pernah dijalankan/dikompilasi): `npm run typecheck`, lalu tiap peran (owner, admin, produksi, potong): buat project, barang, gambar, dokumen, absen, setoran, gaji, kasbon, uang, dan cek dari 2 HP/browser.

### 2026-12-20
- **Daftar Project**: urutan tab Semua = Produksi, lalu Penawaran (deadline terdekat dulu), lalu Selesai (terbaru dulu); Batal disembunyikan. Tab Selesai/Batal punya pemilih bulan (berdasarkan bulan deadline; default "Semua bulan"). Daftar menampilkan 20 project per halaman + tombol "Tampilkan lebih banyak". Pencarian menjangkau SEMUA project (abaikan filter bulan, termasuk batal jika di tab Semua). Tidak ada batas waktu: semua project tetap ada. TODO saat pindah ke Supabase: pagination dari server (range query) bila project sudah ribuan.
- **Pembatasan role potong/produksi di UI**: `permsFor` ditambah `customers`, `suppliers`, `documents`. Potong tanpa menu/URL pelanggan, supplier, dokumen, dan tanpa nama pelanggan di Project. Tab Info project jadi HANYA-BACA untuk non-boss (`!can.manage`, selaras RLS `projects_write`). Tab Gambar: potong hanya melihat/menyimpan, tidak mengunggah. Tab Barang & Produksi sudah sesuai. CATATAN: ini baru lapisan tampilan; pengamanan sebenarnya = RLS setelah langkah 5.
- **Kelola Akun (owner)**: `Lainnya > Kelola Akun` (route `/lainnya/akun`, hanya `profile.role === 'owner'`). Fitur: daftar akun, tambah akun (nama, username, peran admin/produksi/potong, PIN 6 angka + tombol Acak, layar hasil dengan tombol Salin), ubah nama/peran, ganti PIN, nonaktifkan/aktifkan. File: `pages/more/KelolaAkun.tsx`, `lib/accounts.ts`, `supabase/functions/manage-users/index.ts`.
  - Edge Function memverifikasi pemanggil (token valid + profil aktif + role owner), lalu memakai service role key (otomatis tersedia di server Supabase, JANGAN ditaruh di frontend/.env.local). Aksi: `create`, `update`, `reset_pin`.
  - `create` membuat user Auth (`username@firdaus.local`, email_confirm true) LALU baris `profiles`; jika insert profil gagal, user Auth dihapus lagi (rollback). Ini menutup masalah "akun tanpa profil" di bawah.
  - Nonaktif = `profiles.aktif=false` + ban di Supabase Auth (`ban_duration`), aktifkan lagi = `ban_duration: 'none'`.
  - Aturan: owner tidak bisa menonaktifkan/menurunkan dirinya; role `owner` tidak bisa dibuat dari aplikasi (hanya manual lewat SQL).
  - **Deploy Edge Function (sekali)**: `npx supabase login` > `npx supabase link --project-ref <ref>` > `npx supabase functions deploy manage-users --no-verify-jwt`. (`--no-verify-jwt` aman: verifikasi token dilakukan di dalam fungsi.) Alternatif tanpa CLI: Dashboard > Edge Functions > Deploy a new function > tempel isi `index.ts`, nama `manage-users`.
- **PDF asli**: `lib/pdf.ts` (jsPDF + jspdf-autotable) menggantikan cetak browser. CSS `@media print` dihapus dari `index.css`. Bagian 3, 4, 7, 8b blueprint disesuaikan.
- **Syarat & Ketentuan**: token `{dp}` diganti persen DP project (`syaratText` di `format.ts`, dipakai di `pdf.ts` dan `DocView.tsx`). DP 0% -> baris berisi `{dp}` dihilangkan, nomor dirapikan. Teks default di `seed.ts` dan hint di Pengaturan ikut diubah. Syarat lama yang sudah tersimpan di browser harus diedit manual (ganti angka DP dengan `{dp}`).
- **Supabase**: project dibuat (region Singapore), `.env.local` diisi, `supabase/schema.sql` dijalankan, akun owner dibuat (Authentication > Users) + baris `profiles`.
- **Login (langkah 4 sebagian)**: `lib/supabase.ts`, `auth.tsx`, `components/AuthGate.tsx`, `pages/Login.tsx`, `vite-env.d.ts`; `main.tsx` dibungkus `AuthProvider > AuthGate > DBProvider`; `store.tsx` mengambil `role` dari `profile` (setRole dan RKEY dihapus); `More.tsx` memakai kartu Akun + tombol Keluar (pemilih peran demo dihapus); dependensi `@supabase/supabase-js` ditambahkan.
- **Login menerima email lengkap**: kolom Username otomatis ditambah `@firdaus.local` kecuali yang diketik sudah mengandung `@`. (Sebelumnya mengetik email lengkap menghasilkan `x@firdaus.local@firdaus.local` dan ditolak.) Layar login diberi petunjuk.
- **Pelajaran**: akun di Supabase Auth TIDAK otomatis punya baris `profiles`. Tanpa baris itu, aplikasi menampilkan "Akun ini belum punya profil". Setiap akun baru wajib ikut membuat baris `profiles` (nanti dikerjakan Edge Function Kelola Akun). Query manual: `insert into public.profiles (id, username, nama, role) select id, '<username>', '<Nama>', '<role>' from auth.users where email = '<email>';`

### Keputusan yang sudah diambil
- Data contoh di localStorage dibuang, tidak ada migrasi; database mulai kosong.
- Audit log ditunda sampai setelah data pindah ke Supabase (kolom `created_by` sudah disiapkan di beberapa tabel).
- Syarat & Ketentuan fleksibel (teks bebas, `{dp}` opsional).
- Absen tetap diinput produksi/admin/owner (tukang tanpa akun), bukan absen mandiri.
- Angka uang dipisah ke tabel khusus owner/admin di database; frontend untuk non-boss memakai 0.

### Belum diputuskan / belum dikerjakan
- Menambah bagian kerja "Packing" dan mengganti label role "Produksi" menjadi "Mandor/Staf Produksi" (diusulkan, belum dijawab).
- Jumlah akun yang akan dibuat dan apakah bengkel punya sinyal stabil (menentukan perlu tidaknya mode offline).

### Status & langkah berikutnya
- Langkah 1 sampai 7 selesai (data + gambar sudah di Supabase, pembatasan peran kini dijaga RLS). Jalankan `npm run typecheck` dan tes tiap peran (lihat 8d paling atas).
- Deploy ulang Edge Function `manage-users` (ada aksi baru), lalu tes tombol Hapus Semua Data sebelum mengisi data asli.
- Sebelum dipakai produksi: ganti PIN uji (mis. 123456) milik owner dengan PIN yang kuat (Kelola Akun > akun sendiri > Ganti PIN).
- Berikutnya: langkah 8 (audit log), lalu 9 (offline) jika benar dibutuhkan. TODO teknis: pagination project dari server bila sudah ribuan; realtime (Supabase Realtime) sebagai ganti polling 20 detik.

## 9. Konvensi kode

- Perubahan data hanya lewat `mutate(d => {...})` (jangan mutasi `db` langsung).
- Hitungan bisnis ditaruh di `lib/calc.ts`, bukan di komponen.
- Teks UI bahasa Indonesia sederhana; hindari istilah akuntansi.
- Komponen UI baru pakai kelas `.btn .card .input .chip` dan komponen di `ui.tsx`.
- Tap target minimal ~44px. Jangan tambah dependensi berat tanpa alasan.
- Input teks panjang pakai `CommitInput` (simpan saat blur) agar hemat penulisan.
