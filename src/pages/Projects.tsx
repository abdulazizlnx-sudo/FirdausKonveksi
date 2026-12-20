import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useDB } from '../data/store';
import { Badge, Bar, Btn, Card, Empty, PageHeader } from '../components/ui';
import { bulanLabel, daysLeft, rp, today, tgl } from '../lib/format';
import { progressPct, projectPaid, projectQty, projectTotal } from '../lib/calc';
import type { Project, ProjectStatus } from '../types';

export const STATUS_LABEL: Record<ProjectStatus, string> = { penawaran: 'Penawaran', produksi: 'Produksi', selesai: 'Selesai', batal: 'Batal' };
export const STATUS_TONE: Record<ProjectStatus, 'gray' | 'blue' | 'green' | 'red'> = { penawaran: 'gray', produksi: 'blue', selesai: 'green', batal: 'red' };

const PAGE = 20; // jumlah project yang tampil sekali; sisanya lewat tombol "Tampilkan lebih banyak"

// Urutan di tab Semua: yang masih berjalan di atas (deadline terdekat dulu), lalu yang sudah selesai (terbaru dulu).
const RANK: Record<ProjectStatus, number> = { produksi: 0, penawaran: 1, selesai: 2, batal: 3 };
const byDeadline = (a: Project, b: Project) => {
  const r = RANK[a.status] - RANK[b.status];
  if (r !== 0) return r;
  const asc = a.deadline.localeCompare(b.deadline);
  return a.status === 'selesai' || a.status === 'batal' ? -asc : asc; // selesai/batal: terbaru di atas
};

const shiftMonth = (ym: string, delta: number) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function Projects() {
  const { db, can } = useDB();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [f, setF] = useState<'semua' | ProjectStatus>('semua');
  const [bulan, setBulan] = useState<string | null>(null); // hanya untuk tab Selesai / Batal; null = semua bulan
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => setLimit(PAGE), [q, f, bulan]);

  const searching = q.trim() !== '';
  const monthFilterOn = (f === 'selesai' || f === 'batal') && !searching;

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return db.projects
      .filter((p) => {
        // Pencarian menjangkau semua project (termasuk yang lama/batal); tanpa pencarian, tab Semua menyembunyikan yang batal.
        if (f === 'semua') return searching || p.status !== 'batal';
        return p.status === f;
      })
      .filter((p) => !monthFilterOn || !bulan || p.deadline.slice(0, 7) === bulan)
      .filter((p) => {
        if (!term) return true;
        const c = can.customers ? db.customers.find((c) => c.id === p.customerId)?.nama || '' : '';
        return (p.nama + p.kode + c).toLowerCase().includes(term);
      })
      .sort(byDeadline);
  }, [db.projects, db.customers, f, q, bulan, searching, monthFilterOn, can.customers]);

  const shown = list.slice(0, limit);

  const geser = (delta: number) => setBulan(shiftMonth(bulan ?? today().slice(0, 7), delta));

  return (
    <>
      <PageHeader title="Project" right={can.money ? <Btn sm onClick={() => nav('/project/baru')}><Plus size={18} /> Baru</Btn> : undefined} />
      <div className="p-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-3.5 text-slate-400" size={20} />
          <input className="input pl-10" placeholder={can.customers ? 'Cari nama project / pelanggan' : 'Cari nama project'} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {(['semua', 'produksi', 'penawaran', 'selesai', 'batal'] as const).map((s) => (
            <button key={s} onClick={() => setF(s)} className={`chip ${f === s ? 'chip-on' : ''}`}>{s === 'semua' ? 'Semua' : STATUS_LABEL[s]}</button>
          ))}
        </div>

        {monthFilterOn && (
          <div className="flex items-center gap-2">
            <button onClick={() => setBulan(null)} className={`chip ${!bulan ? 'chip-on' : ''}`}>Semua bulan</button>
            <button onClick={() => geser(-1)} className="p-2 rounded-full active:bg-slate-200" aria-label="Bulan sebelumnya"><ChevronLeft size={22} /></button>
            <div className="flex-1 text-center font-bold">{bulan ? bulanLabel(bulan) : 'Pilih bulan'}</div>
            <button onClick={() => geser(1)} className="p-2 rounded-full active:bg-slate-200" aria-label="Bulan berikutnya"><ChevronRight size={22} /></button>
          </div>
        )}
        {searching && <p className="text-xs text-slate-500 px-1">Pencarian mencakup semua project, termasuk yang lama{f === 'semua' ? ' dan yang dibatalkan' : ''}.</p>}

        {list.length === 0 && <Empty text={bulan && monthFilterOn ? 'Tidak ada project di bulan ini.' : 'Tidak ada project.'} />}
        {shown.map((p) => {
          const c = can.customers ? db.customers.find((c) => c.id === p.customerId) : undefined;
          const total = projectTotal(p);
          const paid = projectPaid(db, p.id);
          const d = daysLeft(p.deadline);
          const pct = progressPct(p);
          return (
            <Card key={p.id} onClick={() => nav(`/project/${p.id}`)}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-lg leading-tight">{p.nama}</div>
                  <div className="text-sm text-slate-500">{p.kode}{can.customers ? ` · ${c?.nama || 'Tanpa pelanggan'}` : ''}</div>
                </div>
                <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm mt-2 text-slate-600">
                <span>📦 {projectQty(p)} pcs</span>
                <span className={d <= 3 && p.status === 'produksi' ? 'text-red-600 font-bold' : ''}>📅 {tgl(p.deadline)}{p.status === 'produksi' && d >= 0 ? ` (${d} hari)` : ''}</span>
              </div>
              {p.status !== 'penawaran' && (
                <div className="mt-2">
                  <Bar pct={pct} tone={pct >= 100 ? 'green' : 'blue'} />
                  <div className="flex justify-between text-xs text-slate-500 mt-1">
                    <span>Finishing {pct}%</span>
                    {can.money && (paid >= total && total > 0 ? <span className="text-emerald-600 font-bold">LUNAS</span> : <span className="text-red-600 font-bold">Sisa {rp(total - paid)}</span>)}
                  </div>
                </div>
              )}
              {can.money && p.status === 'penawaran' && <div className="text-sm mt-1 font-semibold">{rp(total)}</div>}
            </Card>
          );
        })}

        {list.length > PAGE && (
          <div className="text-center space-y-2 pt-1">
            <div className="text-xs text-slate-500">Menampilkan {shown.length} dari {list.length} project</div>
            {list.length > shown.length && (
              <Btn full variant="ghost" onClick={() => setLimit(limit + PAGE)}>Tampilkan lebih banyak</Btn>
            )}
          </div>
        )}
      </div>
    </>
  );
}
