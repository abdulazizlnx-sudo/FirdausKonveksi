import type { DB, Tx } from '../types';
import { projectPaid, projectProfit, projectTotal } from './calc';
import { bulanLabel } from './format';

// ============================================================
// HITUNGAN LAPORAN KEUANGAN (dipakai halaman Uang dan PDF laporan)
// Semua angka kas berasal dari catatan uang (Tx). Gaji/kasbon yang dibayar
// sudah tercatat sebagai Tx otomatis, jadi tidak dihitung dua kali.
// ============================================================

export type Mode = 'bulan' | 'tahun';

// ym selalu "YYYY-MM" (bulan acuan). Mode 'tahun' memakai 4 digit pertama.
export const periodKey = (ym: string, mode: Mode) => (mode === 'tahun' ? ym.slice(0, 4) : ym);
export const periodLabel = (ym: string, mode: Mode) => (mode === 'tahun' ? `Tahun ${ym.slice(0, 4)}` : bulanLabel(ym));
export const shiftPeriod = (ym: string, mode: Mode, n: number) => {
  const d = new Date(ym + '-01T00:00:00');
  if (mode === 'tahun') d.setFullYear(d.getFullYear() + n);
  else d.setMonth(d.getMonth() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export interface Slice {
  nama: string;
  jumlah: number;
  pct: number; // persen dari total kelompok
}

const sum = (a: Tx[]) => a.reduce((x, t) => x + t.jumlah, 0);

function group(txs: Tx[], key: (t: Tx) => string): Slice[] {
  const m = new Map<string, number>();
  for (const t of txs) {
    const k = key(t);
    m.set(k, (m.get(k) || 0) + t.jumlah);
  }
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  return [...m.entries()]
    .map(([nama, jumlah]) => ({ nama, jumlah, pct: total ? Math.round((jumlah / total) * 100) : 0 }))
    .sort((a, b) => b.jumlah - a.jumlah);
}

export function buildReport(db: DB, ym: string, mode: Mode) {
  const key = periodKey(ym, mode);
  const prevKey = periodKey(shiftPeriod(ym, mode, -1), mode);

  const txs = db.txs.filter((t) => t.tanggal.startsWith(key)).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const masukTx = txs.filter((t) => t.jenis === 'masuk');
  const keluarTx = txs.filter((t) => t.jenis === 'keluar');
  const prevTx = db.txs.filter((t) => t.tanggal.startsWith(prevKey));

  const masuk = sum(masukTx);
  const keluar = sum(keluarTx);
  const prevMasuk = sum(prevTx.filter((t) => t.jenis === 'masuk'));
  const prevKeluar = sum(prevTx.filter((t) => t.jenis === 'keluar'));

  const keluarKat = group(keluarTx, (t) => t.kategori);
  const masukKat = group(masukTx, (t) => t.kategori);

  // ---- Gaji karyawan (yang sudah dibayar pada periode ini) ----
  const per = new Map<string, { gross: number; kasbon: number; net: number }>();
  for (const p of db.payrolls.filter((x) => x.tanggal.startsWith(key))) {
    const c = per.get(p.workerId) || { gross: 0, kasbon: 0, net: 0 };
    c.gross += p.gross;
    c.kasbon += p.kasbon;
    c.net += p.net;
    per.set(p.workerId, c);
  }
  const gajiList = [...per.entries()]
    .map(([wid, v]) => ({ nama: db.workers.find((w) => w.id === wid)?.nama || '-', ...v }))
    .sort((a, b) => b.net - a.net);
  const gaji = keluarKat.find((k) => k.nama === 'Gaji')?.jumlah ?? 0;
  const kasbon = keluarKat.find((k) => k.nama === 'Kasbon')?.jumlah ?? 0;

  // ---- Sorotan ----
  // belanja terbesar = satu catatan keluar terbesar, di luar gaji/kasbon otomatis
  const belanjaTerbesar = [...keluarTx].filter((t) => !t.auto).sort((a, b) => b.jumlah - a.jumlah)[0] as Tx | undefined;
  const supplier = group(keluarTx.filter((t) => t.supplierId), (t) => db.suppliers.find((s) => s.id === t.supplierId)?.nama || 'Supplier');
  const projectKeluar = group(keluarTx.filter((t) => t.projectId), (t) => db.projects.find((p) => p.id === t.projectId)?.nama || '-');

  // ---- Peringkat project & tagihan (semua waktu, bukan hanya periode ini) ----
  const aktif = db.projects.filter((p) => p.status === 'produksi' || p.status === 'selesai');
  const ranking = aktif.map((p) => {
    const pr = projectProfit(db, p);
    return { id: p.id, kode: p.kode, nama: p.nama, nilai: pr.total, pengeluaran: pr.pengeluaran, untung: pr.untung, margin: pr.margin };
  });
  const piutang = aktif
    .map((p) => ({
      id: p.id,
      kode: p.kode,
      nama: p.nama,
      pelanggan: db.customers.find((c) => c.id === p.customerId)?.nama || '',
      sisa: projectTotal(p) - projectPaid(db, p.id),
    }))
    .filter((x) => x.sisa > 0)
    .sort((a, b) => b.sisa - a.sisa);

  return {
    key,
    label: periodLabel(ym, mode),
    prevLabel: mode === 'tahun' ? 'tahun lalu' : 'bulan lalu',
    txs,
    masuk,
    keluar,
    selisih: masuk - keluar,
    prevMasuk,
    prevKeluar,
    keluarKat,
    masukKat,
    gaji,
    kasbon,
    gajiList,
    belanjaTerbesar,
    supplier,
    projectKeluar,
    ranking,
    piutang,
    piutangTotal: piutang.reduce((a, x) => a + x.sisa, 0),
  };
}

export type Report = ReturnType<typeof buildReport>;

// selisih persen terhadap periode lalu; null jika periode lalu kosong
export const persenBeda = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) : null);
