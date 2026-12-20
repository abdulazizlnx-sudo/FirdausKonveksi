import { useState } from 'react';
import { useDB } from '../../data/store';
import { Bar, Card, Empty, Stepper } from '../../components/ui';
import { itemQty, projectQty, shippedQty, shippedTotal, stageDone, stageTotal } from '../../lib/calc';
import type { Project, Stage } from '../../types';

const STAGES: { key: Stage; label: string; hint: string }[] = [
  { key: 'potong', label: 'Potong', hint: 'Jumlah yang sudah dipotong' },
  { key: 'jahit', label: 'Jahit', hint: 'Jumlah yang sudah selesai dijahit' },
  { key: 'qc', label: 'QC Lolos', hint: 'Jumlah yang lolos pengecekan' },
  { key: 'reject', label: 'Reject', hint: 'Jumlah cacat / perlu diperbaiki' },
  { key: 'finishing', label: 'Finishing', hint: 'Sudah rapi, bersih, dan dipacking' },
];

export default function ProdTab({ p }: { p: Project }) {
  const { db, mutate, can } = useDB();
  const stages = can.onlyCut ? STAGES.filter((s) => s.key === 'potong') : STAGES;
  const [stage, setStage] = useState<Stage>('potong');
  const [itemId, setItemId] = useState(p.items[0]?.id || '');
  const item = p.items.find((i) => i.id === itemId) || p.items[0];
  const cur = stages.find((s) => s.key === stage) || stages[0];
  const totalQty = projectQty(p);

  const setVal = (iid: string, size: string, st: Stage, v: number) =>
    mutate((d) => {
      const pr = d.projects.find((x) => x.id === p.id)!;
      pr.progress[iid] ??= {};
      pr.progress[iid][size] ??= {};
      pr.progress[iid][size][st] = v;
    });

  if (!p.items.length) return <Empty text="Isi barang & ukuran dulu di tab Barang & Size." />;

  return (
    <div className="space-y-3">
      {p.catatan && <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm">📝 <b>Catatan:</b> {p.catatan}</div>}

      <Card>
        <div className="font-bold mb-2">Ringkasan Progres (target {totalQty} pcs)</div>
        <div className="space-y-2">
          {STAGES.filter((s) => s.key !== 'reject' && (!can.onlyCut || s.key === 'potong')).map((s) => {
            const v = stageTotal(p, s.key);
            return (
              <div key={s.key}>
                <div className="flex justify-between text-sm"><span>{s.label}</span><b>{v} / {totalQty}</b></div>
                <Bar pct={totalQty ? (v / totalQty) * 100 : 0} tone={v >= totalQty ? 'green' : 'blue'} />
              </div>
            );
          })}
          {!can.onlyCut && (
            <>
              <div>
                <div className="flex justify-between text-sm"><span>Sudah dikirim</span><b>{shippedTotal(db, p.id)} / {totalQty}</b></div>
                <Bar pct={totalQty ? (shippedTotal(db, p.id) / totalQty) * 100 : 0} tone="yellow" />
              </div>
              <div className="text-sm text-red-600 font-semibold">Reject total: {stageTotal(p, 'reject')} pcs</div>
            </>
          )}
        </div>
      </Card>

      {p.items.length > 1 && (
        <div className="flex gap-2 overflow-x-auto">
          {p.items.map((i) => <button key={i.id} onClick={() => setItemId(i.id)} className={`chip ${item?.id === i.id ? 'chip-on' : ''}`}>{i.nama}{i.warna ? ` · ${i.warna}` : ''}</button>)}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto">
        {stages.map((s) => <button key={s.key} onClick={() => setStage(s.key)} className={`chip ${cur.key === s.key ? 'chip-on' : ''}`}>{s.label}</button>)}
      </div>

      {item && (
        <Card>
          <div className="font-bold text-lg">{item.nama} <span className="text-sm font-normal text-slate-500">· {item.warna}</span></div>
          <div className="text-sm text-slate-500 mb-3">{cur.hint} · Pesanan {itemQty(item)} pcs</div>
          <div className="space-y-3">
            {Object.keys(item.sizes).map((size) => {
              const target = item.sizes[size];
              const done = stageDone(p, item.id, size, cur.key);
              const full = cur.key !== 'reject' && done >= target && target > 0;
              return (
                <div key={size} className="flex items-center gap-3">
                  <div className="w-14">
                    <div className="text-xl font-bold">{size}</div>
                    <div className={`text-xs font-semibold ${full ? 'text-emerald-600' : 'text-slate-500'}`}>
                      {cur.key === 'reject' ? `${done} pcs` : `${done}/${target}`}{full ? ' ✓' : ''}
                    </div>
                  </div>
                  <div className="flex-1 flex justify-end"><Stepper value={done} onChange={(v) => setVal(item.id, size, cur.key, v)} /></div>
                </div>
              );
            })}
          </div>
          {!can.onlyCut && cur.key === 'finishing' && (
            <div className="mt-4 text-sm bg-slate-50 rounded-lg p-2">
              Sudah dikirim: {Object.keys(item.sizes).map((s) => `${s}:${shippedQty(db, p.id, item.id, s)}`).join('  ')}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
