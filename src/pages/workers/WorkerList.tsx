import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useDB } from '../../data/store';
import { Badge, Btn, Card, Empty, Field, Modal } from '../../components/ui';
import { rp, uid } from '../../lib/format';
import { workerUnpaid } from '../../lib/calc';
import type { Bagian, Skema, Worker } from '../../types';

const BAGIAN: Bagian[] = ['Jahit', 'Finishing', 'Potong', 'QC', 'Lainnya'];
const SKEMA: { key: Skema; label: string }[] = [
  { key: 'pcs', label: 'Per Pcs (borongan)' },
  { key: 'harian', label: 'Harian' },
  { key: 'campur', label: 'Campur (pcs + harian)' },
];
const blank = (): Worker => ({ id: uid(), nama: '', hp: '', bagian: 'Jahit', skema: 'pcs', tarifHarian: 0, tarifPcs: 0, aktif: true });

export default function WorkerList() {
  const { db, mutate, can } = useDB();
  const [edit, setEdit] = useState<Worker | null>(null);

  const save = () => {
    if (!edit) return;
    if (!edit.nama.trim()) return alert('Isi nama pekerja dulu');
    mutate((d) => {
      const i = d.workers.findIndex((w) => w.id === edit.id);
      if (i >= 0) d.workers[i] = edit;
      else d.workers.push(edit);
    });
    setEdit(null);
  };

  const list = [...db.workers].sort((a, b) => Number(b.aktif) - Number(a.aktif) || a.bagian.localeCompare(b.bagian) || a.nama.localeCompare(b.nama));
  const skemaLabel = (s: Skema) => (s === 'pcs' ? 'Per Pcs' : s === 'harian' ? 'Harian' : 'Campur');

  return (
    <div className="space-y-3">
      {can.manage && <Btn full onClick={() => setEdit(blank())}><Plus size={20} /> Tambah Pekerja</Btn>}
      {list.length === 0 && <Empty text="Belum ada pekerja." />}
      {list.map((w) => {
        const u = workerUnpaid(db, w);
        return (
          <Card key={w.id} onClick={can.manage ? () => setEdit({ ...w }) : undefined} className={w.aktif ? '' : 'opacity-50'}>
            <div className="flex justify-between gap-2 items-start">
              <div>
                <div className="font-bold text-lg">{w.nama}</div>
                <div className="text-sm text-slate-500">{w.hp}</div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge tone="blue">{w.bagian}</Badge>
                <Badge>{skemaLabel(w.skema)}</Badge>
              </div>
            </div>
            {can.wages && (
              <div className="text-sm text-slate-600 mt-2 flex justify-between">
                <span>
                  {w.skema !== 'harian' && `Pcs ${rp(w.tarifPcs)} `}
                  {w.skema !== 'pcs' && `· Harian ${rp(w.tarifHarian)}`}
                </span>
                <span className="font-bold">Belum dibayar {rp(u.net)}</span>
              </div>
            )}
          </Card>
        );
      })}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit && db.workers.find((w) => w.id === edit.id) ? 'Ubah Pekerja' : 'Tambah Pekerja'}>
        {edit && (
          <>
            <Field label="Nama"><input className="input" value={edit.nama} onChange={(e) => setEdit({ ...edit, nama: e.target.value })} /></Field>
            <Field label="No. HP"><input className="input" inputMode="tel" value={edit.hp} onChange={(e) => setEdit({ ...edit, hp: e.target.value })} /></Field>
            <Field label="Bagian">
              <div className="flex flex-wrap gap-2">{BAGIAN.map((b) => <button key={b} onClick={() => setEdit({ ...edit, bagian: b })} className={`chip ${edit.bagian === b ? 'chip-on' : ''}`}>{b}</button>)}</div>
            </Field>
            <Field label="Sistem bayar">
              <div className="flex flex-wrap gap-2">{SKEMA.map((s) => <button key={s.key} onClick={() => setEdit({ ...edit, skema: s.key })} className={`chip ${edit.skema === s.key ? 'chip-on' : ''}`}>{s.label}</button>)}</div>
            </Field>
            {edit.skema !== 'harian' && (
              <Field label="Tarif per pcs (Rp)" hint="Bisa diubah lagi saat catat setoran, karena tiap barang tarifnya beda">
                <input className="input" type="number" inputMode="numeric" value={edit.tarifPcs || ''} onChange={(e) => setEdit({ ...edit, tarifPcs: parseInt(e.target.value) || 0 })} />
              </Field>
            )}
            {edit.skema !== 'pcs' && (
              <Field label="Gaji harian (Rp)">
                <input className="input" type="number" inputMode="numeric" value={edit.tarifHarian || ''} onChange={(e) => setEdit({ ...edit, tarifHarian: parseInt(e.target.value) || 0 })} />
              </Field>
            )}
            <label className="flex items-center gap-3 mb-4 text-base">
              <input type="checkbox" className="w-6 h-6" checked={edit.aktif} onChange={(e) => setEdit({ ...edit, aktif: e.target.checked })} /> Pekerja masih aktif
            </label>
            <Btn full onClick={save}>Simpan</Btn>
          </>
        )}
      </Modal>
    </div>
  );
}
