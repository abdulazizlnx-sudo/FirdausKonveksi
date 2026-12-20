# Firdaus Konveksi

Webapp sederhana untuk usaha konveksi: project, quotation/invoice/surat jalan (cetak PDF + kirim WhatsApp), keuangan, absen, setoran jahit, dan gaji tukang.

Data disimpan di **Supabase** (Postgres + Auth + Storage) dan dipakai bersama oleh semua akun. Pembatasan peran dijaga di database (RLS), bukan hanya di tampilan. Detail arsitektur ada di [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md).

## Cara menjalankan

Butuh Node.js 18 atau lebih baru.

```bash
npm install
npm run dev
```

Buka http://localhost:5173. Dari HP di Wi-Fi yang sama, buka alamat "Network" yang tampil di terminal.

Perintah lain:

```bash
npm run typecheck   # cek error TypeScript
npm run build       # build produksi ke folder dist/
npm run preview     # coba hasil build
```

## Setup Supabase (sekali)

1. Isi `.env.local` (lihat `.env.example`): `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
2. Jalankan `supabase/schema.sql` di SQL Editor (project kosong), lalu buat akun owner (instruksi di akhir file itu).
3. Deploy Edge Function `manage-users` (Kelola Akun, Hapus Semua Data, Pulihkan). **Deploy ulang setiap file `supabase/functions/manage-users/index.ts` berubah:**
   `npx supabase functions deploy manage-users --no-verify-jwt`

## Catatan

- **Backup** rutin lewat Lainnya > Backup & Pembersihan (file berisi data + gambar). Pulihkan dan Hapus Semua Data hanya untuk akun pemilik.
- **Hapus Semua Data** mengosongkan data, gambar, nomor dokumen, dan semua akun selain pemilik. Pengaturan Usaha tetap.
- Login memakai **username + PIN**. Peran (Pemilik/Admin/Produksi/Potong) dibaca dari tabel `profiles`.
- Dokumentasi lengkap, aturan bisnis, dan TODO: `docs/BLUEPRINT.md`.
