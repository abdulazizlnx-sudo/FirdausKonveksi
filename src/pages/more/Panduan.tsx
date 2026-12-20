import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3, Banknote, BookOpen, CalendarCheck, ChevronRight, Clapperboard, ClipboardCheck, Eye, FilePlus2, FileText, FolderKanban,
  FolderPlus, HandCoins, HardDriveDownload, Home, ImagePlus, Lightbulb, Menu, Package, Receipt, Scissors, Settings,
  Shirt, ShoppingBag, TriangleAlert, Truck, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import { useDB } from '../../data/store';
import { Btn, Card, PageHeader } from '../../components/ui';

type Can = ReturnType<typeof useDB>['can'];

// =====================================================================
// "Gambar" panduan: tiruan tampilan asli aplikasi (tombol, tab, kotak isian)
// supaya orang tua tahu persis tombol mana yang ditekan. Tidak bisa diklik.
// =====================================================================
const Pic = ({ children, cap }: { children: ReactNode; cap?: string }) => (
  <div aria-hidden className="mt-3 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-100 p-3 pointer-events-none select-none">
    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-2">{cap || 'Seperti ini tampilannya'}</div>
    {children}
  </div>
);

const HOT = 'ring-4 ring-amber-300 ring-offset-2';

const NAV: { label: string; icon: LucideIcon }[] = [
  { label: 'Beranda', icon: Home }, { label: 'Project', icon: FolderKanban }, { label: 'Pekerja', icon: Users },
  { label: 'Uang', icon: Wallet }, { label: 'Lainnya', icon: Menu },
];
const NavMock = ({ on }: { on: string }) => (
  <div className="grid grid-cols-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
    {NAV.map(({ label, icon: I }) => (
      <div key={label} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${on === label ? `text-brand-600 bg-brand-100 ring-4 ring-inset ring-amber-300` : 'text-slate-400'}`}>
        <I size={24} />{label}
      </div>
    ))}
  </div>
);

const TabsMock = ({ items, on }: { items: string[]; on: string }) => (
  <div className="flex gap-2 overflow-hidden">
    {items.map((t) => <span key={t} className={`chip ${on === t ? `chip-on ${HOT}` : ''}`}>{t}</span>)}
  </div>
);

const ChipsMock = ({ items, on }: { items: string[]; on?: string }) => (
  <div className="flex flex-wrap gap-2">
    {items.map((t) => <span key={t} className={`chip ${on === t ? `chip-on ${HOT}` : ''}`}>{t}</span>)}
  </div>
);

const BtnMock = ({ children, variant = 'primary', sm, full, hot = true }: { children: ReactNode; variant?: 'primary' | 'ok' | 'wa' | 'danger' | 'ghost'; sm?: boolean; full?: boolean; hot?: boolean }) => (
  <div className={`btn btn-${variant} ${sm ? 'btn-sm' : ''} ${full ? 'w-full' : 'inline-flex'} ${hot ? HOT : ''}`}>{children}</div>
);

const FieldMock = ({ label, value }: { label: string; value?: string }) => (
  <div className="mb-2">
    <div className="label">{label}</div>
    <div className={`input ${value ? 'text-slate-900' : 'text-slate-400'}`}>{value || 'Ketik di sini...'}</div>
  </div>
);

const SizeMock = ({ sizes, sisa }: { sizes: [string, number | string][]; sisa?: number[] }) => (
  <div className="grid grid-cols-3 gap-2">
    {sizes.map(([k, v], i) => (
      <div key={k} className="bg-white border border-slate-200 rounded-xl p-2 text-center">
        <div className="text-sm font-bold text-slate-600">{k}{sisa && <span className="font-normal text-xs"> (sisa {sisa[i]})</span>}</div>
        <div className={`text-xl font-bold ${v ? 'text-slate-900' : 'text-slate-300'}`}>{v || 0}</div>
      </div>
    ))}
  </div>
);

const StepperMock = ({ size, done, target }: { size: string; done: number; target: number }) => (
  <div className="bg-white rounded-xl p-3 flex items-center gap-3">
    <div className="w-14"><div className="text-xl font-bold">{size}</div><div className="text-xs font-semibold text-slate-500">{done}/{target}</div></div>
    <div className="flex-1 flex justify-end items-center gap-1">
      <div className="w-11 h-11 rounded-xl bg-slate-200 flex items-center justify-center text-2xl font-bold">−</div>
      <div className="w-16 h-11 rounded-xl border border-slate-300 flex items-center justify-center text-lg font-bold">{done}</div>
      <div className={`w-11 h-11 rounded-xl bg-brand-600 text-white flex items-center justify-center text-2xl font-bold ${HOT}`}>+</div>
    </div>
  </div>
);

const B = ({ children }: { children: ReactNode }) => <b className="text-brand-700">{children}</b>;

interface Step { text: ReactNode; note?: ReactNode; pic?: ReactNode }
interface Topic {
  id: string;
  judul: string;
  ringkas: string;
  icon: LucideIcon;
  warna: string; // kelas warna ikon
  show: (c: Can) => boolean;
  steps: Step[];
  tips?: ReactNode[];
  awas?: ReactNode[];
}

const TOPICS: Topic[] = [
  {
    id: 'project-baru', judul: 'Buat Project Baru', ringkas: 'Saat ada order masuk dari pelanggan', icon: FolderPlus,
    warna: 'bg-brand-100 text-brand-700', show: (c) => c.money,
    steps: [
      { text: <>Tekan menu <B>Project</B> di bawah layar.</>, pic: <NavMock on="Project" /> },
      { text: <>Tekan tombol <B>+ Baru</B> di pojok kanan atas.</>, pic: <BtnMock sm>＋ Baru</BtnMock> },
      { text: <>Isi <B>Nama project</B>.</>, note: 'Contoh: Seragam PT Maju', pic: <FieldMock label="Nama project" value="Seragam PT Maju" /> },
      { text: <>Pilih <B>Pelanggan</B>.</>, note: 'Kalau pelanggan belum ada, tambah baru di kolom itu.' },
      { text: <>Pilih <B>Deadline</B>, yaitu tanggal barang harus selesai.</> },
      { text: <>Tekan <B>Simpan &amp; Lanjut Isi Barang</B>.</>, pic: <BtnMock full>Simpan &amp; Lanjut Isi Barang</BtnMock> },
    ],
    tips: ['Nomor project (contoh P-2026-001) dibuat sendiri oleh aplikasi. Tidak perlu diketik.'],
  },
  {
    id: 'barang', judul: 'Isi Barang & Ukuran', ringkas: 'Tulis pesanan: baju apa, berapa banyak', icon: Package,
    warna: 'bg-amber-100 text-amber-800', show: (c) => c.manage,
    steps: [
      { text: <>Buka project, lalu tekan tab <B>Barang &amp; Size</B>.</>, pic: <TabsMock items={['Info', 'Barang & Size', 'Gambar', 'Dokumen', 'Uang']} on="Barang & Size" /> },
      { text: <>Tekan <B>+ Tambah Barang</B>.</>, pic: <BtnMock full>＋ Tambah Barang</BtnMock> },
      { text: <>Isi <B>nama barang</B>, <B>bahan</B>, dan <B>warna</B>.</>, note: 'Contoh: Kemeja Lengan Panjang, Drill, Hitam.' },
      { text: <>Isi <B>harga jual per pcs</B>.</> },
      { text: <>Pilih <B>set ukuran</B>, lalu isi <B>jumlah tiap ukuran</B>.</>, pic: (
        <>
          <ChipsMock items={['Atasan (S-XXL)', 'Anak (2-12)', 'Celana (28-38)', 'All Size']} on="Atasan (S-XXL)" />
          <div className="mt-3"><SizeMock sizes={[['S', 2], ['M', 4], ['L', 1], ['XL', 5], ['XXL', 0]]} /></div>
        </>
      ) },
      { text: <>Tekan <B>Simpan</B>.</>, note: 'Mau tambah barang lain? Tekan Tambah Barang lagi. Barang yang mirip? Tekan Salin.' },
    ],
    tips: ['Total harga dihitung otomatis. Ongkir dan Diskon diisi di bawah daftar barang.'],
  },
  {
    id: 'gambar', judul: 'Upload Gambar Desain & Pola', ringkas: 'Supaya tukang potong bisa melihat gambarnya', icon: ImagePlus,
    warna: 'bg-pink-100 text-pink-700', show: (c) => !c.onlyCut,
    steps: [
      { text: <>Buka project, lalu tekan tab <B>Gambar</B>.</>, pic: <TabsMock items={['Info', 'Barang & Size', 'Gambar', 'Dokumen', 'Uang']} on="Gambar" /> },
      { text: <>Pilih <B>jenis gambar</B>: Desain, Pola, Bahan, dan lainnya.</>, pic: <ChipsMock items={['Desain', 'Pola', 'Bahan', 'Referensi', 'Lainnya']} on="Pola" /> },
      { text: <>Tekan <B>Foto / Pilih Gambar</B>.</>, pic: <BtnMock full>📷 Foto / Pilih Gambar</BtnMock> },
      { text: <>Ambil foto langsung, atau pilih dari galeri HP.</>, note: 'Boleh pilih beberapa gambar sekaligus.' },
    ],
    tips: ['Gambar pola yang jelas membuat tukang potong tidak salah potong.'],
  },
  {
    id: 'lihat-pola', judul: 'Melihat Gambar Pola', ringkas: 'Untuk tukang potong', icon: Eye,
    warna: 'bg-pink-100 text-pink-700', show: (c) => c.onlyCut,
    steps: [
      { text: <>Tekan menu <B>Project</B> di bawah layar.</>, pic: <NavMock on="Project" /> },
      { text: <>Tekan project yang mau dikerjakan.</> },
      { text: <>Tekan tab <B>Gambar</B>.</>, pic: <TabsMock items={['Info', 'Barang & Size', 'Gambar', 'Produksi']} on="Gambar" /> },
      { text: <>Tekan gambar pola supaya tampil <B>besar</B>.</> },
      { text: <>Tekan <B>Simpan</B> kalau mau menyimpan gambar ke HP.</> },
    ],
  },
  {
    id: 'penawaran', judul: 'Buat Penawaran (Quotation)', ringkas: 'Kirim harga ke pelanggan lewat WhatsApp', icon: FileText,
    warna: 'bg-sky-100 text-sky-700', show: (c) => c.money,
    steps: [
      { text: <>Buka project, lalu tekan tab <B>Dokumen</B>.</>, pic: <TabsMock items={['Info', 'Barang & Size', 'Gambar', 'Dokumen', 'Uang']} on="Dokumen" /> },
      { text: <>Tekan kotak <B>Quotation (Penawaran)</B>.</>, note: 'Nomor penawaran dibuat otomatis.' },
      { text: <>Periksa isinya di layar. Ini baru pratinjau.</> },
      { text: <>Tekan <B>Kirim WA</B> untuk mengirim, atau <B>Simpan PDF</B> untuk menyimpan.</>, pic: <div className="flex gap-2"><BtnMock sm>⬇ Simpan PDF</BtnMock><BtnMock sm variant="wa">Kirim WA</BtnMock></div> },
    ],
    tips: ['Di HP, tombol Kirim WA langsung melampirkan PDF-nya. Di komputer, PDF diunduh dulu, lalu lampirkan sendiri di WhatsApp.', 'Logo, alamat, rekening, dan tulisan di bawah dokumen diatur di Lainnya > Pengaturan Usaha.'],
  },
  {
    id: 'dp', judul: 'Pelanggan Setuju: Mulai Produksi & Terima DP', ringkas: 'Setelah penawaran disetujui', icon: HandCoins,
    warna: 'bg-emerald-100 text-emerald-700', show: (c) => c.money,
    steps: [
      { text: <>Buka project, tab <B>Info</B>.</>, pic: <TabsMock items={['Info', 'Barang & Size', 'Gambar', 'Dokumen', 'Uang']} on="Info" /> },
      { text: <>Di <B>Status project</B>, tekan <B>Produksi</B>.</>, pic: <ChipsMock items={['Penawaran', 'Produksi', 'Selesai', 'Batal']} on="Produksi" /> },
      { text: <>Buka tab <B>Uang</B>. Cek kotak <B>DP (Uang Muka)</B>.</>, note: 'Pilih Tanpa DP, 30%, 50%, 70%, atau ketik sendiri.', pic: <ChipsMock items={['Tanpa DP', '30%', '50%', '70%']} on="50%" /> },
      { text: <>Saat uang DP masuk, tekan <B>Terima Bayaran</B>.</>, pic: <BtnMock variant="ok">Terima Bayaran</BtnMock> },
      { text: <>Pilih jenis <B>DP</B>, isi <B>jumlah</B>, tekan <B>Simpan</B>.</> },
    ],
    awas: ['Project harus berstatus Produksi supaya namanya muncul di Setoran Jahit dan Absen.'],
  },
  {
    id: 'absen', judul: 'Catat Absen Harian', ringkas: 'Setiap hari, untuk pekerja harian', icon: CalendarCheck,
    warna: 'bg-teal-100 text-teal-700', show: (c) => c.workers,
    steps: [
      { text: <>Tekan menu <B>Pekerja</B>, lalu tab <B>Absen Harian</B>.</>, pic: <><NavMock on="Pekerja" /><div className="mt-2"><TabsMock items={['Absen Harian', 'Setoran Jahit', 'Gaji', 'Daftar Pekerja']} on="Absen Harian" /></div></> },
      { text: <>Lihat <B>tanggal</B> di atas. Pakai panah untuk pindah hari.</> },
      { text: <>Kalau hampir semua masuk, tekan <B>Semua Hadir</B>.</>, pic: <BtnMock full variant="ok">Semua Hadir (5 belum dicatat)</BtnMock> },
      { text: <>Untuk yang tidak penuh, tekan <B>½ Hari</B> atau <B>Tidak</B>.</>, pic: (
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border-2 py-3 font-bold text-center bg-emerald-600 text-white border-emerald-600">Hadir</div>
          <div className={`rounded-xl border-2 py-3 font-bold text-center bg-white border-slate-300 text-slate-700 ${HOT}`}>½ Hari</div>
          <div className="rounded-xl border-2 py-3 font-bold text-center bg-white border-slate-300 text-slate-700">Tidak</div>
        </div>
      ) },
    ],
    tips: ['Ada bonus atau lembur? Tekan tulisan Bonus / Project di bawah nama pekerja.', 'Pekerja borongan tidak tampil di sini. Centang "Tampilkan semua pekerja" kalau perlu.'],
    awas: ['Absen yang gajinya sudah dibayar terkunci (ada gambar gembok) dan tidak bisa diubah.'],
  },
  {
    id: 'setoran', judul: 'Catat Setoran Tukang Jahit', ringkas: 'Setiap tukang menyetor hasil jahitan', icon: Shirt,
    warna: 'bg-violet-100 text-violet-700', show: (c) => c.workers,
    steps: [
      { text: <>Tekan menu <B>Pekerja</B>, lalu tab <B>Setoran Jahit</B>.</>, pic: <><NavMock on="Pekerja" /><div className="mt-2"><TabsMock items={['Absen Harian', 'Setoran Jahit', 'Gaji', 'Daftar Pekerja']} on="Setoran Jahit" /></div></> },
      { text: <>Tekan <B>Catat Setoran Baru</B>.</>, pic: <BtnMock full>＋ Catat Setoran Baru</BtnMock> },
      { text: <>Pilih <B>Tukang</B>, <B>Project</B>, lalu <B>Barang</B>.</> },
      { text: <>Isi <B>jumlah per ukuran</B>.</>, note: <>Lihat tulisan <B>(sisa …)</B>. Itu batas jumlah yang boleh disetor.</>, pic: <SizeMock sizes={[['L', 1], ['M', 4], ['S', 0]]} sisa={[0, 0, 2]} /> },
      { text: <>Tekan <B>Simpan Setoran</B>.</>, pic: <BtnMock full>Simpan Setoran</BtnMock> },
    ],
    tips: ['Kalau tulisannya (sisa 0), kotak itu terkunci. Artinya ukuran itu sudah lengkap disetor.', 'Salah catat? Tekan gambar tempat sampah di catatannya (hanya bisa kalau belum dibayar), lalu catat ulang.'],
  },
  {
    id: 'produksi', judul: 'Catat Potong, QC, dan Finishing', ringkas: 'Supaya terlihat sudah sampai mana', icon: Scissors,
    warna: 'bg-orange-100 text-orange-700', show: () => true,
    steps: [
      { text: <>Buka project, lalu tekan tab <B>Produksi</B>.</>, pic: <TabsMock items={['Info', 'Barang & Size', 'Gambar', 'Dokumen', 'Uang', 'Produksi']} on="Produksi" /> },
      { text: <>Pilih tahapnya.</>, note: 'Tukang potong hanya melihat tahap Potong.', pic: <ChipsMock items={['Potong', 'Jahit', 'QC Lolos', 'Reject', 'Finishing']} on="Potong" /> },
      { text: <>Untuk tiap ukuran, tekan <B>+</B> sesuai jumlah yang sudah selesai.</>, note: 'Tekan − kalau kelebihan.', pic: <StepperMock size="M" done={3} target={4} /> },
      { text: <>Kalau sudah penuh, muncul tanda <B>✓</B> hijau.</> },
    ],
    tips: ['Reject = barang cacat atau perlu diperbaiki. Catat di tahap Reject.', 'Angka Finishing dipakai untuk mengisi Surat Jalan otomatis.'],
  },
  {
    id: 'suratjalan', judul: 'Buat Surat Jalan', ringkas: 'Saat barang dikirim ke pelanggan', icon: Truck,
    warna: 'bg-yellow-100 text-yellow-800', show: (c) => c.documents,
    steps: [
      { text: <>Buka project, lalu tekan tab <B>Dokumen</B>.</>, pic: <TabsMock items={['Info', 'Barang & Size', 'Gambar', 'Dokumen', 'Uang']} on="Dokumen" /> },
      { text: <>Tekan <B>Surat Jalan Baru</B>.</>, pic: <BtnMock sm>🚚 Surat Jalan Baru</BtnMock> },
      { text: <>Periksa <B>jumlah</B> yang sudah terisi sendiri. Boleh diubah.</>, note: 'Terisi dari barang yang sudah finishing dan belum dikirim.', pic: <SizeMock sizes={[['L', 1], ['M', 4], ['S', 2]]} sisa={[1, 4, 2]} /> },
      { text: <>Periksa <B>Alamat tujuan</B>.</> },
      { text: <>Tekan <B>Buat Surat Jalan</B>.</>, pic: <BtnMock full>Buat Surat Jalan</BtnMock> },
      { text: <>Tekan <B>Simpan PDF</B> atau <B>Kirim WA</B>.</> },
    ],
    tips: ['Boleh kirim sebagian dulu. Nanti buat surat jalan baru untuk sisanya.'],
  },
  {
    id: 'tagihan', judul: 'Buat Tagihan & Terima Pelunasan', ringkas: 'Setelah barang dikirim atau selesai', icon: Receipt,
    warna: 'bg-red-100 text-red-700', show: (c) => c.money,
    steps: [
      { text: <>Buka project, tab <B>Dokumen</B>, tekan <B>Invoice (Tagihan)</B>.</>, note: 'Nomor tagihan dibuat otomatis.' },
      { text: <>Periksa total, DP, dan <B>Sisa Tagihan</B>.</> },
      { text: <>Tekan <B>Kirim WA</B> atau <B>Simpan PDF</B>.</> },
      { text: <>Saat pelanggan bayar: tab <B>Uang</B>, tekan <B>Terima Bayaran</B>.</>, pic: <BtnMock variant="ok">Terima Bayaran</BtnMock> },
      { text: <>Pilih jenis <B>Pelunasan</B> (atau DP), isi jumlah, tekan <B>Simpan</B>.</> },
      { text: <>Kalau sudah lunas, muncul tulisan hijau <B>LUNAS</B>. Ubah status project jadi <B>Selesai</B>.</> },
    ],
  },
  {
    id: 'belanja', judul: 'Catat Belanja & Uang Keluar', ringkas: 'Beli kain, benang, ongkos, listrik, dll', icon: ShoppingBag,
    warna: 'bg-rose-100 text-rose-700', show: (c) => c.money,
    steps: [
      { text: <>Tekan menu <B>Uang</B>, lalu tombol <B>Uang Keluar</B>.</>, note: 'Atau di dalam project: tab Uang, tombol Catat Biaya.', pic: <><NavMock on="Uang" /><div className="mt-2"><BtnMock>Uang Keluar</BtnMock></div></> },
      { text: <>Pilih <B>jenis</B> pengeluarannya.</>, pic: <ChipsMock items={['Bahan', 'Sablon/Bordir', 'Aksesoris', 'Ongkir', 'Listrik/Air', 'Sewa', 'Lainnya']} on="Bahan" /> },
      { text: <>Pilih <B>project</B> yang memakai uang ini.</>, note: 'Kosongkan kalau biaya umum (listrik, sewa).' },
      { text: <>Pilih <B>supplier</B> (boleh kosong), isi <B>jumlah</B>.</> },
      { text: <>Foto nota kalau ada, lalu tekan <B>Simpan</B>.</> },
    ],
    tips: ['Makin lengkap dicatat, makin benar hitungan untung project.'],
  },
  {
    id: 'gaji', judul: 'Bayar Gaji Tukang & Kasbon', ringkas: 'Waktu gajian', icon: Banknote,
    warna: 'bg-lime-100 text-lime-800', show: (c) => c.wages,
    steps: [
      { text: <>Tekan menu <B>Pekerja</B>, lalu tab <B>Gaji</B>.</>, pic: <><NavMock on="Pekerja" /><div className="mt-2"><TabsMock items={['Absen Harian', 'Setoran Jahit', 'Gaji', 'Daftar Pekerja']} on="Gaji" /></div></> },
      { text: <>Cari nama tukang. Angka besar di kanan = <B>yang harus dibayar</B>.</> },
      { text: <>Tekan tombol hijau <B>Bayar</B>.</>, pic: <div className="flex gap-2"><BtnMock sm variant="ok">Bayar</BtnMock><BtnMock sm variant="ghost" hot={false}>Kasbon</BtnMock></div> },
      { text: <>Periksa rincian, lalu tekan <B>Ya, Sudah Dibayar</B>.</>, note: 'Otomatis tercatat sebagai pengeluaran di menu Uang.' },
      { text: <>Tukang minta kasbon? Tekan <B>Kasbon</B>, isi jumlah, <B>Simpan</B>.</>, note: 'Kasbon dipotong sendiri saat gaji berikutnya.' },
    ],
    tips: ['Tombol hijau WhatsApp di samping nama bisa mengirim slip gaji.'],
    awas: ['Salah menekan Bayar? Di bagian Riwayat Pembayaran, tekan tanda panah batal di sebelah kanan.'],
  },
  {
    id: 'laporan', judul: 'Baca Laporan Uang & Simpan PDF', ringkas: 'Lihat uang masuk, keluar, dan untung', icon: BarChart3,
    warna: 'bg-indigo-100 text-indigo-700', show: (c) => c.money,
    steps: [
      { text: <>Tekan menu <B>Uang</B> di bawah layar.</>, pic: <NavMock on="Uang" /> },
      { text: <>Pilih <B>Per Bulan</B> atau <B>Per Tahun</B>. Pakai panah untuk pindah waktu.</>, pic: <ChipsMock items={['Per Bulan', 'Per Tahun']} on="Per Bulan" /> },
      { text: <>Baca 3 angka besar: <B>Uang masuk</B>, <B>Uang keluar</B>, dan <B>Sisa uang</B>.</>, note: 'Hijau = masih ada sisa. Merah = uang keluar lebih besar dari uang masuk.' },
      { text: <>Turun ke bawah untuk melihat <B>Hal Penting</B>: pengeluaran terbesar, gaji, belanja terbesar, dan project terbesar.</> },
      { text: <>Tekan salah satu batang di <B>Uang Keluar untuk Apa Saja</B> untuk melihat catatannya.</> },
      { text: <>Tekan <B>Simpan Laporan PDF</B> atau <B>Kirim WA</B>.</>, pic: <div className="flex gap-2"><BtnMock sm variant="ghost">⬇ Simpan Laporan PDF</BtnMock><BtnMock sm variant="wa">Kirim WA</BtnMock></div> },
    ],
  },
  {
    id: 'pengaturan', judul: 'Ganti Logo, Alamat, dan Tulisan Dokumen', ringkas: 'Supaya penawaran dan tagihan sesuai', icon: Settings,
    warna: 'bg-slate-200 text-slate-700', show: (c) => c.manage,
    steps: [
      { text: <>Tekan menu <B>Lainnya</B>, lalu <B>Pengaturan Usaha</B>.</>, pic: <NavMock on="Lainnya" /> },
      { text: <>Tekan <B>Pilih Logo</B> untuk mengganti logo.</> },
      { text: <>Isi nama usaha, alamat, nomor HP, dan rekening bank.</> },
      { text: <>Isi <B>Footer dokumen</B>: tulisan tebal di paling bawah setiap halaman.</>, note: 'Contoh: @firdauskonveksi_ | 0857-7059-9669 | Your Solution For Every Custom Uniform' },
      { text: <>Isi <B>Syarat &amp; ketentuan</B> untuk penawaran.</>, note: 'Tulis {dp} supaya angka persen DP terisi otomatis.' },
    ],
    tips: ['Semua tersimpan sendiri setelah selesai mengetik. Tidak ada tombol Simpan.'],
  },
  {
    id: 'backup', judul: 'Simpan Cadangan Data (Backup)', ringkas: 'Lakukan seminggu sekali', icon: HardDriveDownload,
    warna: 'bg-cyan-100 text-cyan-700', show: (c) => c.manage,
    steps: [
      { text: <>Tekan menu <B>Lainnya</B>, lalu <B>Backup &amp; Pembersihan</B>.</>, pic: <NavMock on="Lainnya" /> },
      { text: <>Tekan tombol hijau <B>Backup</B>.</>, pic: <BtnMock variant="ok">⬇ Backup</BtnMock> },
      { text: <>Tunggu sampai selesai. <B>Jangan tutup halaman.</B></> },
      { text: <>Sebuah file bernama <B>backup-firdaus-(tanggal)</B> tersimpan di HP atau komputer.</> },
      { text: <>Kirim file itu ke WhatsApp sendiri supaya aman.</> },
    ],
    awas: ['JANGAN tekan tombol merah "Hapus Semua Data". Itu menghapus semuanya dan tidak bisa dibatalkan.'],
  },
];

const FAQ: [string, string][] = [
  ['Muncul tulisan merah "gagal menyimpan"', 'Biasanya sinyal sedang jelek. Tunggu sebentar, aplikasi memuat ulang data dari server, lalu ulangi mengisi.'],
  ['Tulisan "Menyimpan..." tidak hilang', 'Tunggu beberapa detik. Kalau lama, periksa sinyal atau Wi-Fi.'],
  ['Lupa PIN', 'Minta pemilik: Lainnya > Kelola Akun > pilih nama > Ganti PIN.'],
  ['Data tidak sama dengan HP lain', 'Tutup lalu buka lagi aplikasinya. Data diperbarui otomatis tiap beberapa detik.'],
  ['Salah catat uang', 'Di menu Uang, tekan gambar tempat sampah di catatan itu. Catatan gaji dan kasbon dibatalkan lewat menu Pekerja > Gaji.'],
];

// =====================================================================
function Tip({ icon: Icon, tone, children }: { icon: LucideIcon; tone: 'tip' | 'awas'; children: ReactNode }) {
  const cls = tone === 'tip' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-red-50 border-red-200 text-red-800';
  return (
    <div className={`rounded-2xl border p-4 flex gap-3 text-lg leading-snug ${cls}`}>
      <Icon size={26} className="shrink-0 mt-0.5" />
      <div>{children}</div>
    </div>
  );
}

// =====================================================================
// Video panduan: 6 bagian, file-nya di folder public/panduan/.
// Video baru dimuat setelah ditekan (preload="none") supaya halaman
// tetap ringan. Isi video memakai data contoh, bukan data asli.
// Bagian yang membahas harga, gaji, dan uang hanya tampil untuk
// pemilik/admin; bagian Kelola Akun hanya untuk pemilik.
// =====================================================================
const VIDEOS: { file: string; judul: string; ringkas: string; durasi: string; show: (c: Can) => boolean }[] = [
  { file: 'episode-1-beranda', judul: 'Bagian 1: Menu Beranda', ringkas: 'Melihat keadaan usaha setiap pagi', durasi: '1 menit 55 detik', show: (c) => c.money },
  { file: 'episode-2-project', judul: 'Bagian 2: Menu Project', ringkas: 'Order masuk, barang & ukuran, gambar pola, produksi', durasi: '3 menit 24 detik', show: (c) => c.money },
  { file: 'episode-3-dokumen-wa', judul: 'Bagian 3: Dokumen & WhatsApp', ringkas: 'Penawaran, tagihan, surat jalan, kirim lewat WhatsApp', durasi: '2 menit 53 detik', show: (c) => c.money },
  { file: 'episode-4-pekerja', judul: 'Bagian 4: Menu Pekerja', ringkas: 'Absen, setoran jahitan, kasbon, dan bayar gaji', durasi: '3 menit 33 detik', show: (c) => c.wages },
  { file: 'episode-5-uang', judul: 'Bagian 5: Menu Uang', ringkas: 'Uang masuk, uang keluar, dan laporan', durasi: '3 menit 41 detik', show: (c) => c.money },
  { file: 'episode-6-lainnya', judul: 'Bagian 6: Pengaturan Usaha & Kelola Akun', ringkas: 'Logo, rekening, syarat, dan akun orang lain', durasi: '3 menit 5 detik', show: (c) => c.isOwner },
];

function VideoPanduan({ can }: { can: Can }) {
  const videos = VIDEOS.filter((v) => v.show(can));
  const [pilih, setPilih] = useState(0);
  if (!videos.length) return null;
  const v = videos[Math.min(pilih, videos.length - 1)];
  const base = import.meta.env.BASE_URL;
  return (
    <section className="card !p-4 space-y-3">
      <div className="flex items-center gap-3">
        <div className="shrink-0 w-14 h-14 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center"><Clapperboard size={30} /></div>
        <div>
          <h3 className="text-xl font-extrabold leading-tight">Video Panduan</h3>
          <div className="text-base text-slate-500 leading-snug">Tonton berurutan dari Bagian 1. Tekan tombol putar di tengah video.</div>
        </div>
      </div>

      <video
        key={v.file}
        controls
        playsInline
        preload="none"
        poster={`${base}panduan/${v.file}.jpg`}
        src={`${base}panduan/${v.file}.mp4`}
        className="w-full aspect-[9/16] max-h-[70vh] rounded-2xl bg-black object-contain"
      />
      <div>
        <div className="text-xl font-extrabold leading-tight">{v.judul}</div>
        <div className="text-base text-slate-500">{v.ringkas} · {v.durasi}</div>
      </div>

      <div className="space-y-2">
        {videos.map((item, i) => (
          <button
            key={item.file}
            onClick={() => setPilih(i)}
            className={`w-full text-left rounded-2xl border-2 px-4 py-3 flex items-center gap-3 ${i === pilih ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white'}`}
          >
            <span className={`shrink-0 w-10 h-10 rounded-full text-lg font-extrabold flex items-center justify-center ${i === pilih ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-600'}`}>{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold leading-tight">{item.judul.replace(/^Bagian \d+: /, '')}</span>
              <span className="block text-sm text-slate-500">{item.durasi}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="text-sm text-slate-500">Video memakai data contoh, bukan data asli. Kalau video lama terbuka, tunggu sebentar, sinyalnya sedang lambat.</div>
    </section>
  );
}

export default function Panduan() {
  const { can } = useDB();
  const [sp, setSp] = useSearchParams();
  const topics = TOPICS.filter((t) => t.show(can));
  const id = sp.get('topik');
  const idx = topics.findIndex((t) => t.id === id);
  const topic = idx >= 0 ? topics[idx] : null;
  const next = topic ? topics[idx + 1] : undefined;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [id]);

  // ---------- Halaman daftar ----------
  if (!topic) {
    return (
      <>
        <PageHeader title="Panduan Pemakaian" back="/lainnya" />
        <div className="p-4 space-y-3">
          <div className="rounded-2xl bg-brand-600 text-white p-4 flex gap-3 items-center">
            <BookOpen size={34} className="shrink-0" />
            <div>
              <div className="text-xl font-extrabold leading-tight">Mau melakukan apa?</div>
              <div className="text-base opacity-90">Pilih satu di bawah. Urutannya sama dengan urutan kerja, dari order masuk sampai uang masuk.</div>
            </div>
          </div>

          <VideoPanduan can={can} />

          <h3 className="text-xl font-extrabold text-slate-800 pt-3 px-1">Panduan Tulisan</h3>
          {topics.map((t, i) => {
            const Icon = t.icon;
            return (
              <Card key={t.id} onClick={() => setSp({ topik: t.id })}>
                <div className="flex items-center gap-3">
                  <div className={`shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center ${t.warna}`}><Icon size={30} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xl font-extrabold leading-tight">{i + 1}. {t.judul}</div>
                    <div className="text-base text-slate-500">{t.ringkas}</div>
                  </div>
                  <ChevronRight className="text-slate-400 shrink-0" size={26} />
                </div>
              </Card>
            );
          })}

          <div className="mt-6 px-1">
            <h3 className="text-xl font-extrabold text-slate-800 mb-2">Kalau bingung</h3>
            <div className="space-y-2">
              {FAQ.map(([q, a]) => (
                <div key={q} className="card !p-4">
                  <div className="text-lg font-bold">{q}</div>
                  <div className="text-base text-slate-600 mt-1">{a}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </>
    );
  }

  // ---------- Halaman satu topik ----------
  const Icon = topic.icon;
  return (
    <>
      <PageHeader title={topic.judul} sub={`Panduan ${idx + 1} dari ${topics.length}`} back="/lainnya/panduan" />
      <div className="p-4 space-y-4">
        <div className="flex items-center gap-3">
          <div className={`shrink-0 w-16 h-16 rounded-2xl flex items-center justify-center ${topic.warna}`}><Icon size={34} /></div>
          <div className="text-lg text-slate-600 leading-snug">{topic.ringkas}. Ikuti langkahnya satu per satu.</div>
        </div>

        <ol className="space-y-4">
          {topic.steps.map((s, i) => (
            <li key={i} className="card !p-4 flex gap-3">
              <div className="shrink-0 w-12 h-12 rounded-full bg-brand-600 text-white text-2xl font-extrabold flex items-center justify-center">{i + 1}</div>
              <div className="min-w-0 flex-1">
                <div className="text-xl leading-snug font-semibold text-slate-900">{s.text}</div>
                {s.note && <div className="text-base text-slate-600 mt-1 leading-snug">{s.note}</div>}
                {s.pic && <Pic>{s.pic}</Pic>}
              </div>
            </li>
          ))}
        </ol>

        {topic.awas?.map((t, i) => <Tip key={'a' + i} icon={TriangleAlert} tone="awas">{t}</Tip>)}
        {topic.tips?.map((t, i) => <Tip key={'t' + i} icon={Lightbulb} tone="tip">{t}</Tip>)}

        <div className="space-y-2 pt-2">
          {next && (
            <Btn full className="!py-4 !text-lg" onClick={() => setSp({ topik: next.id })}>
              Berikutnya: {next.judul} <ChevronRight size={22} />
            </Btn>
          )}
          <Btn full variant="ghost" className="!py-4 !text-lg" onClick={() => setSp({})}>Kembali ke Daftar Panduan</Btn>
        </div>
      </div>
    </>
  );
}

// ikon yang dipakai hanya sebagai referensi tipe di atas (menghindari peringatan "unused")
void [ClipboardCheck, FilePlus2, Wallet];
