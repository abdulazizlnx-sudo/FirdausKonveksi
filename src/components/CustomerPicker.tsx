import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useDB } from '../data/store';
import { uid } from '../lib/format';
import { Btn } from './ui';

// Pilih pelanggan + tambah pelanggan baru langsung di tempat
export default function CustomerPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { db, mutate } = useDB();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ nama: '', hp: '', alamat: '' });

  const save = () => {
    if (!f.nama.trim()) return alert('Isi nama pelanggan dulu');
    const id = uid();
    mutate((d) => void d.customers.push({ id, nama: f.nama.trim(), hp: f.hp, alamat: f.alamat }));
    onChange(id);
    setAdding(false);
    setF({ nama: '', hp: '', alamat: '' });
  };

  return (
    <div>
      <div className="flex gap-2">
        <select className="input flex-1" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">— Pilih pelanggan —</option>
          {db.customers.map((c) => (
            <option key={c.id} value={c.id}>{c.nama}</option>
          ))}
        </select>
        <Btn variant="ghost" onClick={() => setAdding(!adding)}><Plus size={20} /> Baru</Btn>
      </div>
      {adding && (
        <div className="mt-2 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <input className="input" placeholder="Nama pelanggan" value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} />
          <input className="input" placeholder="No. HP / WhatsApp" inputMode="tel" value={f.hp} onChange={(e) => setF({ ...f, hp: e.target.value })} />
          <input className="input" placeholder="Alamat" value={f.alamat} onChange={(e) => setF({ ...f, alamat: e.target.value })} />
          <Btn full onClick={save}>Simpan Pelanggan</Btn>
        </div>
      )}
    </div>
  );
}
