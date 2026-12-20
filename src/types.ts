// ============================================================
// TIPE DATA UTAMA - Firdaus Konveksi
// Ini adalah "kontrak data". Saat pindah ke Supabase, tabel mengikuti tipe ini.
// ============================================================

export type Role = 'owner' | 'admin' | 'produksi' | 'potong';
export type Stage = 'potong' | 'jahit' | 'qc' | 'reject' | 'finishing';
export type ProjectStatus = 'penawaran' | 'produksi' | 'selesai' | 'batal';
export type Bagian = 'Jahit' | 'Finishing' | 'Potong' | 'QC' | 'Lainnya';
export type Skema = 'pcs' | 'harian' | 'campur';
export type SizeMap = Record<string, number>; // {S:10, M:30, ...}

export interface Settings {
  namaUsaha: string;
  alamat: string;
  hp: string;
  rekening: string;
  footer: string;
  syarat: string;
  logoId?: string; // PATH gambar logo di Supabase Storage (lihat lib/images.ts)
}

export interface Supplier {
  id: string;
  nama: string;
  hp: string;
  alamat: string;
  catatan: string; // jual apa, contoh: kain drill, benang
}

export interface Customer {
  dpPersen?: number; // DP standar pelanggan ini (0 = tanpa DP)
  id: string;
  nama: string;
  hp: string;
  alamat: string;
}

export interface Item {
  id: string;
  nama: string;
  bahan: string;
  warna: string;
  catatan: string;
  harga: number; // harga jual per pcs
  sizes: SizeMap; // qty pesanan per ukuran
}

export interface ImageMeta {
  id: string; // PATH file di Supabase Storage: project/<project_id>/<uuid>.jpg (lihat lib/images.ts)
  jenis: 'Desain' | 'Pola' | 'Bahan' | 'Referensi' | 'Lainnya';
  nama: string;
  tanggal: string;
}

// progress[itemId][size][stage] = jumlah
export type Progress = Record<string, Record<string, Partial<Record<Stage, number>>>>;

export interface Project {
  id: string;
  kode: string; // P-2026-001
  nama: string;
  customerId: string;
  deadline: string; // YYYY-MM-DD
  status: ProjectStatus;
  catatan: string;
  items: Item[];
  ongkir: number;
  diskon: number;
  gambar: ImageMeta[];
  progress: Progress;
  quotationNo?: string;
  dpPersen?: number; // DP project ini; jika kosong ikut DP standar pelanggan
  invoiceNo?: string;
  createdAt: string;
}

export interface Shipment {
  id: string;
  projectId: string;
  no: string; // SJ-2026-001
  tanggal: string;
  alamat: string;
  catatan: string;
  items: { itemId: string; sizes: SizeMap }[];
}

export interface Worker {
  id: string;
  nama: string;
  hp: string;
  bagian: Bagian;
  skema: Skema;
  tarifHarian: number;
  tarifPcs: number; // tarif default per pcs (bisa diubah saat setoran)
  aktif: boolean;
}

export interface Setoran {
  id: string;
  workerId: string;
  projectId: string;
  itemId: string;
  tanggal: string;
  sizes: SizeMap;
  tarif: number; // per pcs
  payrollId?: string; // terisi jika sudah dibayar
}

export interface Absen {
  id: string;
  workerId: string;
  tanggal: string;
  status: 'hadir' | 'setengah' | 'tidak';
  bonus: number;
  projectId?: string; // opsional: biaya harian masuk ke project ini
  payrollId?: string;
}

export interface Kasbon {
  id: string;
  workerId: string;
  tanggal: string;
  jumlah: number;
  catatan: string;
  payrollId?: string;
}

export interface Payroll {
  id: string;
  workerId: string;
  tanggal: string;
  gross: number; // total upah sebelum potong kasbon
  kasbon: number; // kasbon yang dipotong
  net: number; // yang dibayarkan
  txId: string;
}

export interface Tx {
  id: string;
  tanggal: string;
  jenis: 'masuk' | 'keluar';
  kategori: string; // DP, Pelunasan, Bahan, Sablon/Bordir, Gaji, Kasbon, ...
  projectId?: string;
  jumlah: number;
  catatan: string;
  fotoId?: string;
  supplierId?: string; // opsional: belanja dari supplier mana
  auto?: 'gaji' | 'kasbon'; // dibuat otomatis, tidak boleh dihapus manual
}

export interface DB {
  settings: Settings;
  customers: Customer[];
  suppliers: Supplier[];
  projects: Project[];
  shipments: Shipment[];
  workers: Worker[];
  setoran: Setoran[];
  absen: Absen[];
  kasbon: Kasbon[];
  payrolls: Payroll[];
  txs: Tx[];
  // Penomoran dokumen (P-, QT-, INV-, SJ-) kini dibuat server lewat fungsi next_no() di Supabase.
}
