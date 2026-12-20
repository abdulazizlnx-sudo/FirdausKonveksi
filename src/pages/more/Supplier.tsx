import { useState } from 'react';
import { Pencil, Plus, Store, Trash2 } from 'lucide-react';
import { useDB } from '../../data/store';
import { Btn, Card, Empty, Field, Modal, PageHeader } from '../../components/ui';
import { rp, uid } from '../../lib/format';
import type { Supplier as Sup } from '../../types';

const emptySup = (): Sup => ({ id: '', nama: '', hp: '', alamat: '', catatan: '' });

export default function Supplier() {
  const { db, mutate, can } = useDB();
  const [sup, setSup] = useState<Sup | null>(null);

  const list = [...db.suppliers].sort((a, b) => a.nama.localeCompare(b.nama));
  const txOf = (id: string) => db.txs.filter((t) => t.supplierId === id && t.jenis === 'keluar');
  const belanja = (id: string) => txOf(id).reduce((a, t) => a + t.jumlah, 0);

  const save = () => {
    if (!sup) return;
    if (!sup.nama.trim()) return alert('Isi nama supplier dulu');
    const data = { ...sup, nama: sup.nama.trim() };
    mutate((d) => {
      if (sup.id) {
        const i = d.suppliers.findIndex((s) => s.id === sup.id);
        if (i >= 0) d.suppliers[i] = data;
      } else {
        d.suppliers.push({ ...data, id: uid() });
      }
    });
    setSup(null);
  };

  const del = (s: Sup) => {
    const n = txOf(s.id).length;
    if (n > 0) return alert(`${s.nama} dipakai di ${n} catatan belanja, jadi tidak bisa dihapus.`);
    if (!window.confirm(`Hapus supplier ${s.nama}?`)) return;
    mutate((d) => void (d.suppliers = d.suppliers.filter((x) => x.id !== s.id)));
    setSup(null);
  };

  return (
    <>
      <PageHeader title="Daftar Supplier" sub={`${db.suppliers.length} supplier`} back="/lainnya" right={<Btn sm onClick={() => setSup(emptySup())}><Plus size={18} /> Tambah</Btn>} />
      <div className="p-4 space-y-3">
        <p className="text-sm text-slate-500">Toko kain, benang, kancing, sablon, dll. Pilih supplier saat mencatat Uang Keluar agar total belanja per supplier terlihat di sini.</p>
        {list.length === 0 ? (
          <Empty text="Belum ada supplier." />
        ) : (
          list.map((s) => (
            <Card key={s.id} onClick={() => setSup({ ...s })}>
              <div className="flex items-center gap-3">
                <Store className="text-slate-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate">{s.nama}</div>
                  <div className="text-sm text-slate-500 truncate">{s.catatan || s.hp || 'belum ada keterangan'}</div>
                  {can.money && <div className="text-xs text-slate-500">Total belanja: <b>{rp(belanja(s.id))}</b></div>}
                </div>
                <Pencil size={18} className="text-slate-400" />
              </div>
            </Card>
          ))
        )}
      </div>

      <Modal open={!!sup} onClose={() => setSup(null)} title={sup?.id ? 'Ubah Supplier' : 'Supplier Baru'}>
        {sup && (
          <>
            <Field label="Nama toko / supplier">
              <input className="input" value={sup.nama} onChange={(e) => setSup({ ...sup, nama: e.target.value })} placeholder="Contoh: Toko Kain Makmur" />
            </Field>
            <Field label="Jual apa" hint="Contoh: kain drill, benang, kancing">
              <input className="input" value={sup.catatan} onChange={(e) => setSup({ ...sup, catatan: e.target.value })} />
            </Field>
            <Field label="No. HP / WhatsApp">
              <input className="input" type="tel" inputMode="tel" value={sup.hp} onChange={(e) => setSup({ ...sup, hp: e.target.value })} placeholder="08xxxxxxxxxx" />
            </Field>
            <Field label="Alamat">
              <textarea className="input" rows={3} value={sup.alamat} onChange={(e) => setSup({ ...sup, alamat: e.target.value })} />
            </Field>
            <div className="flex gap-2">
              {sup.id && can.manage && <Btn variant="danger" onClick={() => del(sup)}><Trash2 size={20} /></Btn>}
              <Btn full onClick={save}>Simpan</Btn>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
