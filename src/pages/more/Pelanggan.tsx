import { useState } from 'react';
import { Pencil, Plus, Trash2, UserRound } from 'lucide-react';
import { useDB } from '../../data/store';
import { Btn, Card, Empty, Field, Modal, PageHeader } from '../../components/ui';
import { uid } from '../../lib/format';
import type { Customer } from '../../types';

const DP_CHIPS = [0, 30, 50, 70];
const emptyCust = (): Customer => ({ id: '', nama: '', hp: '', alamat: '', dpPersen: 50 });

export default function Pelanggan() {
  const { db, mutate, can } = useDB();
  const [cust, setCust] = useState<Customer | null>(null);
  const [q, setQ] = useState('');

  const list = db.customers
    .filter((c) => c.nama.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.nama.localeCompare(b.nama));
  const used = (id: string) => db.projects.filter((p) => p.customerId === id).length;

  const save = () => {
    if (!cust) return;
    if (!cust.nama.trim()) return alert('Isi nama pelanggan dulu');
    const data = { ...cust, nama: cust.nama.trim() };
    mutate((d) => {
      if (cust.id) {
        const i = d.customers.findIndex((c) => c.id === cust.id);
        if (i >= 0) d.customers[i] = data;
      } else {
        d.customers.push({ ...data, id: uid() });
      }
    });
    setCust(null);
  };

  const del = (c: Customer) => {
    const n = used(c.id);
    if (n > 0) return alert(`${c.nama} dipakai di ${n} project, jadi tidak bisa dihapus.`);
    if (!window.confirm(`Hapus pelanggan ${c.nama}?`)) return;
    mutate((d) => void (d.customers = d.customers.filter((x) => x.id !== c.id)));
    setCust(null);
  };

  return (
    <>
      <PageHeader title="Daftar Pelanggan" sub={`${db.customers.length} pelanggan`} back="/lainnya" right={<Btn sm onClick={() => setCust(emptyCust())}><Plus size={18} /> Tambah</Btn>} />
      <div className="p-4 space-y-3">
        {db.customers.length > 5 && <input className="input" placeholder="Cari nama pelanggan..." value={q} onChange={(e) => setQ(e.target.value)} />}
        {list.length === 0 ? (
          <Empty text="Belum ada pelanggan." />
        ) : (
          list.map((c) => (
            <Card key={c.id} onClick={() => setCust({ ...c })}>
              <div className="flex items-center gap-3">
                <UserRound className="text-slate-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate">{c.nama}</div>
                  <div className="text-sm text-slate-500 truncate">
                    {c.hp || 'tanpa no. HP'} · {used(c.id)} project · {c.dpPersen ? `DP ${c.dpPersen}%` : 'tanpa DP'}
                  </div>
                </div>
                <Pencil size={18} className="text-slate-400" />
              </div>
            </Card>
          ))
        )}
      </div>

      <Modal open={!!cust} onClose={() => setCust(null)} title={cust?.id ? 'Ubah Pelanggan' : 'Pelanggan Baru'}>
        {cust && (
          <>
            <Field label="Nama">
              <input className="input" value={cust.nama} onChange={(e) => setCust({ ...cust, nama: e.target.value })} placeholder="Nama pelanggan / toko / PT" />
            </Field>
            <Field label="No. WhatsApp" hint="Dipakai untuk tombol Kirim WhatsApp">
              <input className="input" type="tel" inputMode="tel" value={cust.hp} onChange={(e) => setCust({ ...cust, hp: e.target.value })} placeholder="08xxxxxxxxxx" />
            </Field>
            <Field label="Alamat">
              <textarea className="input" rows={3} value={cust.alamat} onChange={(e) => setCust({ ...cust, alamat: e.target.value })} />
            </Field>
            <Field label="DP standar pelanggan ini" hint="Pilih Tanpa DP untuk PT yang tidak butuh DP. Tetap bisa diubah per project.">
              <div className="flex flex-wrap items-center gap-2">
                {DP_CHIPS.map((v) => (
                  <button key={v} type="button" onClick={() => setCust({ ...cust, dpPersen: v })} className={`chip ${(cust.dpPersen || 0) === v ? 'chip-on' : ''}`}>
                    {v === 0 ? 'Tanpa DP' : `${v}%`}
                  </button>
                ))}
                <div className="flex items-center gap-1">
                  <input
                    className="input !w-20 text-center" type="number" inputMode="numeric" min={0} max={100}
                    value={cust.dpPersen || ''} placeholder="0"
                    onChange={(e) => setCust({ ...cust, dpPersen: Math.min(100, Math.max(0, parseInt(e.target.value) || 0)) })}
                  />
                  <span className="font-bold">%</span>
                </div>
              </div>
            </Field>
            <div className="flex gap-2">
              {cust.id && can.manage && <Btn variant="danger" onClick={() => del(cust)}><Trash2 size={20} /></Btn>}
              <Btn full onClick={save}>Simpan</Btn>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
