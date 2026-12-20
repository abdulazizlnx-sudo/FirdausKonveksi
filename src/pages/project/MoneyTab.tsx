import { useState } from 'react';
import { HandCoins, PackageMinus } from 'lucide-react';
import { useDB } from '../../data/store';
import { Bar, Btn, Card, SectionTitle } from '../../components/ui';
import TxForm from '../../components/TxForm';
import TxList from '../../components/TxList';
import { projectDp, projectDpPersen, projectProfit } from '../../lib/calc';
import { rp } from '../../lib/format';
import type { Project } from '../../types';

const DP_CHIPS = [0, 30, 50, 70];

export default function MoneyTab({ p }: { p: Project }) {
  const { db, mutate, can } = useDB();
  const [form, setForm] = useState<null | { jenis: 'masuk' | 'keluar'; kategori?: string }>(null);
  const pr = projectProfit(db, p);
  const { total, paid } = pr;
  const sisa = total - paid;
  const txs = db.txs.filter((t) => t.projectId === p.id);

  const dpPct = projectDpPersen(db, p);
  const dp = projectDp(db, p);
  const dpMasuk = txs.filter((t) => t.jenis === 'masuk' && t.kategori === 'DP').reduce((a, t) => a + t.jumlah, 0);
  const setDp = (v: number) =>
    mutate((d) => {
      const x = d.projects.find((q) => q.id === p.id);
      if (x) x.dpPersen = Math.min(100, Math.max(0, v));
    });

  const kategori = Object.entries(pr.byKat).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex justify-between"><span className="text-slate-500">Nilai project</span><b>{rp(total)}</b></div>
        <div className="flex justify-between"><span className="text-slate-500">Sudah dibayar pelanggan</span><b className="text-emerald-600">{rp(paid)}</b></div>
        <div className="flex justify-between text-lg border-t border-slate-200 mt-2 pt-2">
          <b>Sisa tagihan</b>
          <b className={sisa > 0 ? 'text-red-600' : 'text-emerald-600'}>{sisa > 0 ? rp(sisa) : 'LUNAS'}</b>
        </div>
        <div className="mt-2"><Bar pct={total ? (paid / total) * 100 : 0} tone="green" /></div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Btn variant="ok" onClick={() => setForm({ jenis: 'masuk', kategori: paid === 0 ? 'DP' : 'Pelunasan' })}><HandCoins size={20} /> Terima Bayaran</Btn>
        <Btn onClick={() => setForm({ jenis: 'keluar', kategori: 'Bahan' })}><PackageMinus size={20} /> Catat Biaya</Btn>
      </div>

      {can.money && (
        <Card>
          <div className="font-bold mb-2">DP (Uang Muka)</div>
          <div className="flex flex-wrap items-center gap-2">
            {DP_CHIPS.map((v) => (
              <button key={v} onClick={() => setDp(v)} className={`chip ${dpPct === v ? 'chip-on' : ''}`}>{v === 0 ? 'Tanpa DP' : `${v}%`}</button>
            ))}
            <div className="flex items-center gap-1">
              <input
                className="input !w-20 text-center" type="number" inputMode="numeric" min={0} max={100}
                value={dpPct || ''} placeholder="0" onFocus={(e) => e.target.select()}
                onChange={(e) => setDp(parseInt(e.target.value) || 0)}
              />
              <span className="font-bold">%</span>
            </div>
          </div>
          <div className="flex justify-between mt-3"><span className="text-slate-500">Jumlah DP di dokumen</span><b>{dpPct > 0 ? `${rp(dp)} (${dpPct}%)` : 'Rp 0 (tanpa DP)'}</b></div>
          {dpPct > 0 && (
            <div className="flex justify-between text-sm"><span className="text-slate-500">DP sudah diterima</span><span className={dpMasuk >= dp ? 'text-emerald-600 font-bold' : ''}>{rp(dpMasuk)}</span></div>
          )}
          <p className="text-xs text-slate-500 mt-2">Angka ini tampil di Penawaran dan Tagihan. Awalnya ikut DP standar pelanggan, bisa diubah khusus project ini.</p>
        </Card>
      )}

      <Card>
        <div className="font-bold mb-2">Untung Project</div>
        <div className="flex justify-between"><span className="text-slate-500">Nilai project</span><b>{rp(total)}</b></div>

        <div className="mt-2 pt-2 border-t border-slate-200">
          <div className="text-sm font-semibold text-slate-600 mb-1">Pengeluaran project ini</div>
          {kategori.map(([k, v]) => (
            <div key={k} className="flex justify-between text-sm"><span className="text-slate-500">{k}</span><span>{rp(v)}</span></div>
          ))}
          <div className="flex justify-between text-sm"><span className="text-slate-500">Upah tukang (dari setoran & absen)</span><span>{rp(pr.upah)}</span></div>
          <div className="flex justify-between border-t border-slate-200 mt-1 pt-1"><b>Total pengeluaran</b><b className="text-red-600">{rp(pr.pengeluaran)}</b></div>
        </div>

        <div className="flex justify-between text-lg border-t-2 border-slate-300 mt-2 pt-2">
          <b>Keuntungan</b>
          <b className={pr.untung >= 0 ? 'text-emerald-600' : 'text-red-600'}>{rp(pr.untung)} {total > 0 && <span className="text-sm">({pr.margin}%)</span>}</b>
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Contoh: nilai project 10 juta, pengeluaran 7 juta, untung 3 juta. Makin lengkap biaya dicatat, makin akurat. Gaji yang dibayar dari menu Pekerja tidak dihitung dua kali.
        </p>
        <div className="flex justify-between text-sm border-t border-slate-200 mt-2 pt-2">
          <span className="text-slate-500">Uang kas project saat ini (dibayar − pengeluaran)</span>
          <b className={pr.kas >= 0 ? 'text-emerald-600' : 'text-red-600'}>{rp(pr.kas)}</b>
        </div>
      </Card>

      <SectionTitle>Riwayat Uang Project Ini</SectionTitle>
      <TxList txs={txs} showProject={false} />

      <TxForm open={!!form} onClose={() => setForm(null)} projectId={p.id} jenis={form?.jenis} kategori={form?.kategori} />
    </div>
  );
}
