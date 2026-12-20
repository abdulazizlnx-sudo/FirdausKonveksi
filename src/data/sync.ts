import { supabase } from '../lib/supabase';
import { imgRowId } from '../lib/images';
import type { DB, Project, Stage } from '../types';

// ============================================================
// LAPISAN SINKRON SUPABASE
//
// Aplikasi tetap bekerja dengan SATU objek DB di memori (bentuk lama, halaman tidak berubah).
// File ini punya 3 tugas:
//   1. loadDB()   : membaca semua tabel Supabase lalu merakitnya menjadi objek DB.
//   2. toRows()   : mengubah objek DB menjadi baris-baris tabel (per tabel, per kunci utama).
//   3. diffRows() : membandingkan baris sebelum & sesudah perubahan -> daftar upsert/hapus,
//                   lalu flushDiff() mengirimkannya ke Supabase sesuai urutan relasi (FK).
//
// Angka uang (harga, tarif, bonus, DP, ongkir, dst.) ada di tabel "pendamping" khusus boss.
// Untuk non-boss, tabel itu tidak dibaca dan tidak ditulis (nilainya 0 di tampilan).
// ============================================================

type Row = Record<string, any>;

interface TableDef {
  name: string;
  pk: string[];
  boss?: boolean; // hanya boss (owner/admin) yang boleh menulis
  companion?: boolean; // baris pendamping: hanya di-upsert, terhapus otomatis (cascade) bersama induknya
  update1?: boolean; // satu baris tetap (settings): pakai UPDATE, bukan upsert
}

// URUTAN = induk dulu, anak kemudian. Upsert berjalan maju, hapus berjalan mundur.
export const TABLES: TableDef[] = [
  { name: 'settings', pk: ['id'], boss: true, update1: true },
  { name: 'customers', pk: ['id'] },
  { name: 'customer_terms', pk: ['customer_id'], boss: true, companion: true },
  { name: 'suppliers', pk: ['id'], boss: true },
  { name: 'projects', pk: ['id'] },
  { name: 'project_money', pk: ['project_id'], boss: true, companion: true },
  { name: 'items', pk: ['id'] },
  { name: 'item_prices', pk: ['item_id'], boss: true, companion: true },
  { name: 'progress', pk: ['item_id', 'size', 'stage'] },
  { name: 'project_images', pk: ['id'] },
  { name: 'workers', pk: ['id'] },
  { name: 'worker_rates', pk: ['worker_id'], boss: true, companion: true },
  { name: 'txs', pk: ['id'], boss: true },
  { name: 'payrolls', pk: ['id'], boss: true },
  { name: 'shipments', pk: ['id'] },
  { name: 'setoran', pk: ['id'] },
  { name: 'setoran_rates', pk: ['setoran_id'], boss: true, companion: true },
  { name: 'absen', pk: ['id'] },
  { name: 'absen_bonus', pk: ['absen_id'], boss: true, companion: true },
  { name: 'kasbon', pk: ['id'], boss: true },
];
const DEF: Record<string, TableDef> = Object.fromEntries(TABLES.map((t) => [t.name, t]));

export const emptyDB = (): DB => ({
  settings: { namaUsaha: 'Firdaus Konveksi', alamat: '', hp: '', rekening: '', footer: '', syarat: '' },
  customers: [],
  suppliers: [],
  projects: [],
  shipments: [],
  workers: [],
  setoran: [],
  absen: [],
  kasbon: [],
  payrolls: [],
  txs: [],
});

// Melengkapi data (mis. dari file backup) supaya semua bagian pasti ada
export function fixDB(x: Partial<DB> | null | undefined): DB {
  const e = emptyDB();
  const d = { ...e, ...(x || {}) } as DB;
  d.settings = { ...e.settings, ...(x?.settings || {}) };
  for (const k of ['customers', 'suppliers', 'projects', 'shipments', 'workers', 'setoran', 'absen', 'kasbon', 'payrolls', 'txs'] as const) {
    if (!Array.isArray(d[k])) (d as any)[k] = [];
  }
  for (const p of d.projects) {
    p.items = Array.isArray(p.items) ? p.items : [];
    p.gambar = Array.isArray(p.gambar) ? p.gambar : [];
    p.progress = p.progress || {};
  }
  return d;
}

// ---------------------------------------------------------------- Pesan error ramah
export function friendly(e: unknown): string {
  const m = String((e as any)?.message ?? e ?? '');
  const code = (e as any)?.code;
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) return 'Tidak ada sinyal / koneksi terputus.';
  if (code === '42501' || /row-level security|permission denied/i.test(m)) return 'Akun ini tidak punya izin untuk perubahan tersebut.';
  if (code === '23503' || /foreign key/i.test(m)) return 'Data ini masih dipakai oleh data lain, jadi tidak bisa disimpan/dihapus.';
  if (code === '23505' || /duplicate key/i.test(m)) return 'Data ganda terdeteksi (mungkin sudah dicatat dari HP lain).';
  if (/jwt|token/i.test(m)) return 'Sesi habis. Silakan keluar lalu masuk lagi.';
  return m || 'Terjadi kesalahan.';
}

// ================================================================
// 1. MEMBACA DARI SUPABASE
// ================================================================
async function fetchAll(table: string, order: string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    let q: any = supabase.from(table).select('*');
    for (const o of order) q = q.order(o, { ascending: true });
    const { data, error } = await q.range(from, from + 999);
    if (error) throw error;
    out.push(...((data as Row[]) || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const num = (v: unknown) => Number(v) || 0;
const group = <T extends Row>(rows: T[], col: string) => {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = String(r[col]);
    const a = m.get(k);
    if (a) a.push(r);
    else m.set(k, [r]);
  }
  return m;
};

export async function loadDB(boss: boolean, staff: boolean): Promise<DB> {
  const none = Promise.resolve([] as Row[]);
  const get = (cond: boolean, table: string, order: string[]) => (cond ? fetchAll(table, order) : none);

  const [set, customers, terms, suppliers, projects, money, items, prices, progress, images, shipments, workers, rates, setoran, srates, absen, abonus, kasbon, payrolls, txs] =
    await Promise.all([
      supabase.from('settings').select('*').eq('id', 1).maybeSingle().then(({ data, error }) => {
        if (error) throw error;
        return data as Row | null;
      }),
      get(staff, 'customers', ['id']),
      get(boss, 'customer_terms', ['customer_id']),
      get(boss, 'suppliers', ['id']),
      get(true, 'projects', ['id']),
      get(boss, 'project_money', ['project_id']),
      get(true, 'items', ['id']),
      get(boss, 'item_prices', ['item_id']),
      get(true, 'progress', ['item_id', 'size', 'stage']),
      get(true, 'project_images', ['tanggal', 'id']),
      get(staff, 'shipments', ['id']),
      get(staff, 'workers', ['id']),
      get(boss, 'worker_rates', ['worker_id']),
      get(staff, 'setoran', ['id']),
      get(boss, 'setoran_rates', ['setoran_id']),
      get(staff, 'absen', ['id']),
      get(boss, 'absen_bonus', ['absen_id']),
      get(boss, 'kasbon', ['id']),
      get(boss, 'payrolls', ['id']),
      get(boss, 'txs', ['id']),
    ]);

  const e = emptyDB();
  const termMap = new Map(terms.map((r) => [String(r.customer_id), num(r.dp_persen)]));
  const moneyMap = new Map(money.map((r) => [String(r.project_id), r]));
  const priceMap = new Map(prices.map((r) => [String(r.item_id), num(r.harga)]));
  const rateMap = new Map(rates.map((r) => [String(r.worker_id), r]));
  const srateMap = new Map(srates.map((r) => [String(r.setoran_id), num(r.tarif)]));
  const bonusMap = new Map(abonus.map((r) => [String(r.absen_id), num(r.bonus)]));

  const itemsBy = group(items, 'project_id');
  const imgsBy = group(images, 'project_id');
  const progBy = group(progress, 'project_id');

  const db: DB = {
    settings: set
      ? {
          namaUsaha: set.nama_usaha ?? e.settings.namaUsaha,
          alamat: set.alamat ?? '',
          hp: set.hp ?? '',
          rekening: set.rekening ?? '',
          footer: set.footer ?? '',
          syarat: set.syarat ?? '',
          logoId: set.logo_path ?? undefined,
        }
      : e.settings,
    customers: customers.map((r) => ({
      id: r.id, nama: r.nama, hp: r.hp ?? '', alamat: r.alamat ?? '',
      dpPersen: boss ? termMap.get(String(r.id)) ?? 0 : undefined,
    })),
    suppliers: suppliers.map((r) => ({ id: r.id, nama: r.nama, hp: r.hp ?? '', alamat: r.alamat ?? '', catatan: r.catatan ?? '' })),
    projects: projects.map((r): Project => {
      const m = moneyMap.get(String(r.id));
      const prog: Project['progress'] = {};
      for (const g of progBy.get(String(r.id)) || []) {
        ((prog[g.item_id] ??= {})[g.size] ??= {})[g.stage as Stage] = num(g.qty);
      }
      return {
        id: r.id,
        kode: r.kode,
        nama: r.nama,
        customerId: r.customer_id ?? '',
        deadline: r.deadline ?? '',
        status: r.status,
        catatan: r.catatan ?? '',
        items: (itemsBy.get(String(r.id)) || [])
          .sort((a, b) => num(a.urutan) - num(b.urutan))
          .map((i) => ({
            id: i.id, nama: i.nama, bahan: i.bahan ?? '', warna: i.warna ?? '', catatan: i.catatan ?? '',
            harga: priceMap.get(String(i.id)) ?? 0, sizes: i.sizes || {},
          })),
        ongkir: num(m?.ongkir),
        diskon: num(m?.diskon),
        gambar: (imgsBy.get(String(r.id)) || []).map((g) => ({ id: g.path, jenis: g.jenis, nama: g.nama ?? '', tanggal: g.tanggal })),
        progress: prog,
        quotationNo: r.quotation_no ?? undefined,
        invoiceNo: r.invoice_no ?? undefined,
        dpPersen: m && m.dp_persen != null ? num(m.dp_persen) : undefined,
        createdAt: r.created_at,
      };
    }),
    shipments: shipments.map((r) => ({
      id: r.id, projectId: r.project_id, no: r.no, tanggal: r.tanggal, alamat: r.alamat ?? '', catatan: r.catatan ?? '', items: r.items || [],
    })),
    workers: workers.map((r) => {
      const t = rateMap.get(String(r.id));
      return {
        id: r.id, nama: r.nama, hp: r.hp ?? '', bagian: r.bagian, skema: r.skema, aktif: !!r.aktif,
        tarifHarian: num(t?.tarif_harian), tarifPcs: num(t?.tarif_pcs),
      };
    }),
    setoran: setoran.map((r) => ({
      id: r.id, workerId: r.worker_id, projectId: r.project_id, itemId: r.item_id, tanggal: r.tanggal, sizes: r.sizes || {},
      tarif: srateMap.get(String(r.id)) ?? 0, payrollId: r.payroll_id ?? undefined,
    })),
    absen: absen.map((r) => ({
      id: r.id, workerId: r.worker_id, tanggal: r.tanggal, status: r.status, bonus: bonusMap.get(String(r.id)) ?? 0,
      projectId: r.project_id ?? undefined, payrollId: r.payroll_id ?? undefined,
    })),
    kasbon: kasbon.map((r) => ({
      id: r.id, workerId: r.worker_id, tanggal: r.tanggal, jumlah: num(r.jumlah), catatan: r.catatan ?? '', payrollId: r.payroll_id ?? undefined,
    })),
    payrolls: payrolls.map((r) => ({
      id: r.id, workerId: r.worker_id, tanggal: r.tanggal, gross: num(r.gross), kasbon: num(r.kasbon), net: num(r.net), txId: r.tx_id ?? '',
    })),
    txs: txs.map((r) => ({
      id: r.id, tanggal: r.tanggal, jenis: r.jenis, kategori: r.kategori, projectId: r.project_id ?? undefined,
      jumlah: num(r.jumlah), catatan: r.catatan ?? '', fotoId: r.foto_path ?? undefined,
      supplierId: r.supplier_id ?? undefined, auto: r.auto ?? undefined,
    })),
  };
  return db;
}

// ================================================================
// 2. OBJEK DB  ->  BARIS TABEL
// ================================================================
export type RowSet = Record<string, Map<string, Row>>;
const keyOf = (def: TableDef, row: Row) => def.pk.map((k) => String(row[k])).join('|');

export function toRows(db: DB, boss: boolean): RowSet {
  const out: RowSet = {};
  for (const t of TABLES) out[t.name] = new Map();
  const add = (name: string, row: Row) => void out[name].set(keyOf(DEF[name], row), row);

  const s = db.settings;
  if (boss) {
    add('settings', { id: 1, nama_usaha: s.namaUsaha, alamat: s.alamat, hp: s.hp, rekening: s.rekening, footer: s.footer, syarat: s.syarat, logo_path: s.logoId ?? null });
  }

  for (const c of db.customers) {
    add('customers', { id: c.id, nama: c.nama, hp: c.hp, alamat: c.alamat });
    if (boss) add('customer_terms', { customer_id: c.id, dp_persen: c.dpPersen ?? 0 });
  }
  for (const x of db.suppliers) add('suppliers', { id: x.id, nama: x.nama, hp: x.hp, alamat: x.alamat, catatan: x.catatan });

  for (const p of db.projects) {
    add('projects', {
      id: p.id, kode: p.kode, nama: p.nama, customer_id: p.customerId || null, deadline: p.deadline || null, status: p.status,
      catatan: p.catatan, quotation_no: p.quotationNo ?? null, invoice_no: p.invoiceNo ?? null, created_at: p.createdAt,
    });
    if (boss) add('project_money', { project_id: p.id, ongkir: p.ongkir || 0, diskon: p.diskon || 0, dp_persen: p.dpPersen ?? null });

    const itemIds = new Set<string>();
    p.items.forEach((it, i) => {
      itemIds.add(it.id);
      add('items', { id: it.id, project_id: p.id, nama: it.nama, bahan: it.bahan, warna: it.warna, catatan: it.catatan, sizes: it.sizes, urutan: i });
      if (boss) add('item_prices', { item_id: it.id, harga: it.harga || 0 });
    });
    for (const [itemId, bySize] of Object.entries(p.progress || {})) {
      if (!itemIds.has(itemId)) continue; // progres barang yang sudah dihapus diabaikan
      for (const [size, byStage] of Object.entries(bySize || {})) {
        for (const [stage, v] of Object.entries(byStage || {})) {
          if (v === undefined || v === null) continue;
          add('progress', { project_id: p.id, item_id: itemId, size, stage, qty: Math.max(0, Math.round(Number(v) || 0)) });
        }
      }
    }
    for (const g of p.gambar) {
      const id = imgRowId(g.id);
      if (!id) continue;
      add('project_images', { id, project_id: p.id, jenis: g.jenis, nama: g.nama, path: g.id, tanggal: g.tanggal });
    }
  }

  for (const w of db.workers) {
    add('workers', { id: w.id, nama: w.nama, hp: w.hp, bagian: w.bagian, skema: w.skema, aktif: w.aktif });
    if (boss) add('worker_rates', { worker_id: w.id, tarif_harian: w.tarifHarian || 0, tarif_pcs: w.tarifPcs || 0 });
  }
  for (const t of db.txs) {
    add('txs', {
      id: t.id, tanggal: t.tanggal, jenis: t.jenis, kategori: t.kategori, project_id: t.projectId ?? null, supplier_id: t.supplierId ?? null,
      jumlah: t.jumlah, catatan: t.catatan, foto_path: t.fotoId ?? null, auto: t.auto ?? null,
    });
  }
  for (const r of db.payrolls) {
    add('payrolls', { id: r.id, worker_id: r.workerId, tanggal: r.tanggal, gross: r.gross, kasbon: r.kasbon, net: r.net, tx_id: r.txId || null });
  }
  for (const x of db.shipments) {
    add('shipments', { id: x.id, project_id: x.projectId, no: x.no, tanggal: x.tanggal, alamat: x.alamat, catatan: x.catatan, items: x.items });
  }
  for (const x of db.setoran) {
    add('setoran', { id: x.id, worker_id: x.workerId, project_id: x.projectId, item_id: x.itemId, tanggal: x.tanggal, sizes: x.sizes, payroll_id: x.payrollId ?? null });
    if (boss) add('setoran_rates', { setoran_id: x.id, tarif: x.tarif || 0 });
  }
  for (const x of db.absen) {
    add('absen', { id: x.id, worker_id: x.workerId, tanggal: x.tanggal, status: x.status, project_id: x.projectId ?? null, payroll_id: x.payrollId ?? null });
    if (boss) add('absen_bonus', { absen_id: x.id, bonus: x.bonus || 0 });
  }
  for (const x of db.kasbon) {
    add('kasbon', { id: x.id, worker_id: x.workerId, tanggal: x.tanggal, jumlah: x.jumlah, catatan: x.catatan, payroll_id: x.payrollId ?? null });
  }
  return out;
}

// ================================================================
// 3. SELISIH + PENGIRIMAN
// ================================================================
export interface Diff {
  up: Record<string, Map<string, Row>>;
  del: Record<string, Map<string, Row>>;
}
export const emptyDiff = (): Diff => {
  const d: Diff = { up: {}, del: {} };
  for (const t of TABLES) {
    d.up[t.name] = new Map();
    d.del[t.name] = new Map();
  }
  return d;
};

export const hasChanges = (d: Diff) => TABLES.some((t) => d.up[t.name].size > 0 || d.del[t.name].size > 0);

export function diffRows(a: RowSet, b: RowSet): Diff {
  const d = emptyDiff();
  for (const t of TABLES) {
    const A = a[t.name];
    const B = b[t.name];
    for (const [k, row] of B) {
      const o = A.get(k);
      if (!o || JSON.stringify(o) !== JSON.stringify(row)) d.up[t.name].set(k, row);
    }
    if (!t.companion && !t.update1) for (const [k, row] of A) if (!B.has(k)) d.del[t.name].set(k, row);
  }
  return d;
}

// Gabungkan perubahan baru ke antrean (perubahan terbaru menang). Berguna agar klik beruntun
// (mis. tombol +/- progres) cukup dikirim sekali.
export function mergeDiff(acc: Diff, d: Diff) {
  for (const t of TABLES) {
    for (const [k, row] of d.up[t.name]) {
      acc.up[t.name].set(k, row);
      acc.del[t.name].delete(k);
    }
    for (const [k, row] of d.del[t.name]) {
      acc.up[t.name].delete(k);
      acc.del[t.name].set(k, row);
    }
  }
}

const chunk = <T,>(a: T[], n: number) => {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
};

export async function flushDiff(d: Diff): Promise<void> {
  // 1) simpan / ubah, induk dulu
  for (const t of TABLES) {
    const rows = [...d.up[t.name].values()];
    if (!rows.length) continue;
    if (t.update1) {
      const { id: _id, ...rest } = rows[0];
      const { error } = await supabase.from(t.name).update(rest).eq('id', 1);
      if (error) throw error;
      continue;
    }
    for (const part of chunk(rows, 300)) {
      const { error } = await supabase.from(t.name).upsert(part, { onConflict: t.pk.join(',') });
      if (error) throw error;
    }
  }
  // 2) hapus, anak dulu
  for (const t of [...TABLES].reverse()) {
    const rows = [...d.del[t.name].values()];
    if (!rows.length) continue;
    if (t.pk.length === 1) {
      const col = t.pk[0];
      for (const part of chunk(rows.map((r) => r[col]), 100)) {
        const { error } = await supabase.from(t.name).delete().in(col, part);
        if (error) throw error;
      }
    } else {
      for (const r of rows) {
        let q: any = supabase.from(t.name).delete();
        for (const c of t.pk) q = q.eq(c, r[c]);
        const { error } = await q;
        if (error) throw error;
      }
    }
  }
}
