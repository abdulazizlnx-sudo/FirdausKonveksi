import { useState } from 'react';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { useDB } from '../../data/store';
import { Btn, Card, CommitInput, Empty, Field, Modal, SizeGrid } from '../../components/ui';
import { rp, sizesText, uid } from '../../lib/format';
import { itemQty, itemsTotal, projectTotal } from '../../lib/calc';
import type { Item, Project } from '../../types';

const PRESETS: Record<string, string[]> = {
  'Atasan (S-XXL)': ['S', 'M', 'L', 'XL', 'XXL'],
  'Anak (2-12)': ['2', '4', '6', '8', '10', '12'],
  'Celana (28-38)': ['28', '29', '30', '31', '32', '33', '34', '36', '38'],
  'All Size': ['All'],
};
const blank = (): Item => ({ id: uid(), nama: '', bahan: '', warna: '', catatan: '', harga: 0, sizes: { S: 0, M: 0, L: 0, XL: 0, XXL: 0 } });

export default function ItemsTab({ p }: { p: Project }) {
  const { db, mutate, can } = useDB();
  const [edit, setEdit] = useState<Item | null>(null);
  const [custom, setCustom] = useState('');
  const setP = (fn: (x: Project) => void) => mutate((d) => void fn(d.projects.find((x) => x.id === p.id)!));

  const save = () => {
    if (!edit) return;
    if (!edit.nama.trim()) return alert('Isi nama barang dulu, contoh: Kemeja Lengan Panjang');
    setP((x) => {
      const i = x.items.findIndex((it) => it.id === edit.id);
      if (i >= 0) x.items[i] = edit;
      else x.items.push(edit);
    });
    setEdit(null);
  };
  const dupe = (it: Item) => setP((x) => void x.items.push({ ...it, id: uid(), nama: it.nama + ' (salin)', sizes: { ...it.sizes } }));
  const del = (it: Item) => {
    const n = db.setoran.filter((s) => s.itemId === it.id).length;
    if (n > 0) return alert(`Barang "${it.nama}" sudah dipakai di ${n} catatan setoran tukang, jadi tidak bisa dihapus. Hapus dulu catatan setorannya, atau ubah nama/ukuran barangnya saja.`);
    if (window.confirm(`Hapus barang "${it.nama}"?`)) setP((x) => void (x.items = x.items.filter((i) => i.id !== it.id)));
  };
  const applyPreset = (keys: string[]) => edit && setEdit({ ...edit, sizes: Object.fromEntries(keys.map((k) => [k, edit.sizes[k] || 0])) });
  const addSize = () => {
    const k = custom.trim();
    if (!k || !edit) return;
    setEdit({ ...edit, sizes: { ...edit.sizes, [k]: edit.sizes[k] || 0 } });
    setCustom('');
  };

  return (
    <div className="space-y-3">
      {p.items.length === 0 && <Empty text="Belum ada barang. Tekan tombol di bawah untuk menambah." />}
      {p.items.map((it) => (
        <Card key={it.id}>
          <div className="flex justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold text-lg leading-tight">{it.nama}</div>
              <div className="text-sm text-slate-500">{[it.bahan, it.warna].filter(Boolean).join(' · ') || '—'}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-bold">{itemQty(it)} pcs</div>
              {can.money && <div className="text-sm text-slate-500">{rp(it.harga)}/pcs</div>}
            </div>
          </div>
          <div className="mt-2 text-sm bg-slate-50 rounded-lg p-2 font-mono break-words">{sizesText(it.sizes) || 'Belum ada jumlah per ukuran'}</div>
          {it.catatan && <div className="text-sm text-slate-600 mt-2">📝 {it.catatan}</div>}
          {can.money && <div className="text-right font-bold mt-1">{rp(itemQty(it) * it.harga)}</div>}
          {can.manage && (
            <div className="flex gap-2 mt-3">
              <Btn variant="ghost" sm className="flex-1" onClick={() => setEdit(structuredClone(it))}><Pencil size={16} /> Ubah</Btn>
              <Btn variant="ghost" sm onClick={() => dupe(it)}><Copy size={16} /> Salin</Btn>
              <Btn variant="danger" sm onClick={() => del(it)}><Trash2 size={16} /></Btn>
            </div>
          )}
        </Card>
      ))}

      {can.manage && <Btn full onClick={() => setEdit(blank())}><Plus size={20} /> Tambah Barang</Btn>}

      {can.money && p.items.length > 0 && (
        <Card>
          <div className="flex justify-between py-1"><span>Subtotal barang</span><b>{rp(itemsTotal(p))}</b></div>
          <div className="flex justify-between items-center py-1 gap-3">
            <span>Ongkir</span>
            <CommitInput type="number" inputMode="numeric" className="!w-40 text-right" value={p.ongkir} onCommit={(v) => setP((x) => (x.ongkir = Math.max(0, parseInt(v) || 0)))} />
          </div>
          <div className="flex justify-between items-center py-1 gap-3">
            <span>Diskon</span>
            <CommitInput type="number" inputMode="numeric" className="!w-40 text-right" value={p.diskon} onCommit={(v) => setP((x) => (x.diskon = Math.max(0, parseInt(v) || 0)))} />
          </div>
          <div className="flex justify-between border-t border-slate-200 mt-2 pt-2 text-lg"><b>TOTAL</b><b className="text-brand-700">{rp(projectTotal(p))}</b></div>
        </Card>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit && p.items.find((i) => i.id === edit.id) ? 'Ubah Barang' : 'Tambah Barang'}>
        {edit && (
          <>
            <Field label="Nama barang"><input className="input" value={edit.nama} placeholder="Contoh: Kemeja Lengan Panjang" onChange={(e) => setEdit({ ...edit, nama: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Bahan"><input className="input" value={edit.bahan} placeholder="Drill, Cotton..." onChange={(e) => setEdit({ ...edit, bahan: e.target.value })} /></Field>
              <Field label="Warna"><input className="input" value={edit.warna} onChange={(e) => setEdit({ ...edit, warna: e.target.value })} /></Field>
            </div>
            {can.money && (
              <Field label="Harga jual per pcs (Rp)">
                <input className="input" type="number" inputMode="numeric" value={edit.harga || ''} placeholder="0" onChange={(e) => setEdit({ ...edit, harga: parseInt(e.target.value) || 0 })} />
              </Field>
            )}
            <Field label="Pilih set ukuran">
              <div className="flex flex-wrap gap-2">
                {Object.entries(PRESETS).map(([n, keys]) => (
                  <button key={n} onClick={() => applyPreset(keys)} className="chip">{n}</button>
                ))}
              </div>
            </Field>
            <Field label="Jumlah per ukuran">
              <SizeGrid sizes={edit.sizes} onChange={(s) => setEdit({ ...edit, sizes: s })} />
              <div className="flex gap-2 mt-2">
                <input className="input" placeholder="Tambah ukuran lain (mis. 3XL)" value={custom} onChange={(e) => setCustom(e.target.value)} />
                <Btn variant="ghost" onClick={addSize}>Tambah</Btn>
              </div>
              <div className="text-sm font-bold mt-2">Total: {itemQty(edit)} pcs</div>
            </Field>
            <Field label="Catatan (saku, kancing, label, dll)"><textarea className="input" rows={2} value={edit.catatan} onChange={(e) => setEdit({ ...edit, catatan: e.target.value })} /></Field>
            <Btn full onClick={save}>Simpan</Btn>
          </>
        )}
      </Modal>
    </div>
  );
}
