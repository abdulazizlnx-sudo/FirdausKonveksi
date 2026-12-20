import type { DB, Item, Project, Stage, Worker, Absen } from '../types';

// ---------- Qty & nilai order ----------
export const sumSizes = (s: Record<string, number>) => Object.values(s || {}).reduce((a, b) => a + (+b || 0), 0);
export const itemQty = (i: Item) => sumSizes(i.sizes);
export const projectQty = (p: Project) => p.items.reduce((a, i) => a + itemQty(i), 0);
export const itemsTotal = (p: Project) => p.items.reduce((a, i) => a + itemQty(i) * (i.harga || 0), 0);
export const projectTotal = (p: Project) => itemsTotal(p) + (p.ongkir || 0) - (p.diskon || 0);

// ---------- Uang per project ----------
export const projectPaid = (db: DB, pid: string) =>
  db.txs.filter((t) => t.projectId === pid && t.jenis === 'masuk').reduce((a, t) => a + t.jumlah, 0);

export const projectExpense = (db: DB, pid: string) =>
  db.txs.filter((t) => t.projectId === pid && t.jenis === 'keluar').reduce((a, t) => a + t.jumlah, 0);

export const dayVal = (s: Absen['status']) => (s === 'hadir' ? 1 : s === 'setengah' ? 0.5 : 0);

// biaya tenaga kerja yang menempel ke project (borongan + harian yang diberi project)
export const projectLabor = (db: DB, pid: string) => {
  const borongan = db.setoran
    .filter((s) => s.projectId === pid)
    .reduce((a, s) => a + sumSizes(s.sizes) * s.tarif, 0);
  const harian = db.absen
    .filter((x) => x.projectId === pid)
    .reduce((a, x) => {
      const w = db.workers.find((w) => w.id === x.workerId);
      return a + dayVal(x.status) * (w?.tarifHarian || 0) + (x.bonus || 0);
    }, 0);
  return borongan + harian;
};

// ---------- DP (uang muka) ----------
// DP project: pakai angka di project; jika kosong ikut DP standar pelanggan; jika kosong juga = 0 (tanpa DP)
export const projectDpPersen = (db: DB, p: Project) =>
  p.dpPersen ?? db.customers.find((c) => c.id === p.customerId)?.dpPersen ?? 0;
export const projectDp = (db: DB, p: Project) => Math.round((projectTotal(p) * projectDpPersen(db, p)) / 100);

// ---------- Untung project ----------
// untung = nilai project - (belanja project + upah tukang project)
export function projectProfit(db: DB, p: Project) {
  const total = projectTotal(p);
  const paid = projectPaid(db, p.id);
  const keluar = db.txs.filter((t) => t.projectId === p.id && t.jenis === 'keluar');
  const byKat: Record<string, number> = {};
  for (const t of keluar) byKat[t.kategori] = (byKat[t.kategori] || 0) + t.jumlah;
  const belanja = keluar.reduce((a, t) => a + t.jumlah, 0);
  const upah = projectLabor(db, p.id);
  const pengeluaran = belanja + upah;
  const untung = total - pengeluaran;
  const margin = total > 0 ? Math.round((untung / total) * 100) : 0;
  return { total, paid, byKat, belanja, upah, pengeluaran, untung, margin, kas: paid - pengeluaran };
}

// ---------- Produksi ----------
export const stageDone = (p: Project, itemId: string, size: string, stage: Stage) =>
  p.progress?.[itemId]?.[size]?.[stage] || 0;

export const stageTotal = (p: Project, stage: Stage) => {
  let t = 0;
  for (const i of p.items) for (const s of Object.keys(i.sizes)) t += stageDone(p, i.id, s, stage);
  return t;
};

export const shippedQty = (db: DB, pid: string, itemId: string, size: string) =>
  db.shipments
    .filter((s) => s.projectId === pid)
    .reduce((a, s) => a + (s.items.find((x) => x.itemId === itemId)?.sizes[size] || 0), 0);

export const shippedTotal = (db: DB, pid: string) =>
  db.shipments
    .filter((s) => s.projectId === pid)
    .reduce((a, s) => a + s.items.reduce((b, it) => b + sumSizes(it.sizes), 0), 0);

export const progressPct = (p: Project) => {
  const q = projectQty(p);
  return q ? Math.min(100, Math.round((stageTotal(p, 'finishing') / q) * 100)) : 0;
};

// ---------- Gaji pekerja (yang belum dibayar) ----------
export function workerUnpaid(db: DB, w: Worker) {
  const set = db.setoran.filter((s) => s.workerId === w.id && !s.payrollId);
  const abs = db.absen.filter((a) => a.workerId === w.id && !a.payrollId);
  const kas = db.kasbon.filter((k) => k.workerId === w.id && !k.payrollId);
  const pcs = set.reduce((a, s) => a + sumSizes(s.sizes), 0);
  const upahPcs = set.reduce((a, s) => a + sumSizes(s.sizes) * s.tarif, 0);
  const hari = abs.reduce((a, x) => a + dayVal(x.status), 0);
  const upahHarian = hari * w.tarifHarian;
  const bonus = abs.reduce((a, x) => a + (x.bonus || 0), 0);
  const gross = upahPcs + upahHarian + bonus;
  const kasbon = kas.reduce((a, k) => a + k.jumlah, 0);
  return { set, abs, kas, pcs, upahPcs, hari, upahHarian, bonus, gross, kasbon, net: Math.max(0, gross - kasbon) };
}
