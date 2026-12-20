import { useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { useDB } from '../data/store';
import { rp, tgl } from '../lib/format';
import { delImg } from '../lib/images';
import type { Tx } from '../types';
import { Empty, Img, Modal } from './ui';

// Daftar transaksi uang (dipakai di halaman Uang & tab Uang project)
export default function TxList({ txs, showProject = true }: { txs: Tx[]; showProject?: boolean }) {
  const { db, mutate, can, whenSaved } = useDB();
  const [foto, setFoto] = useState<string | null>(null);
  const sorted = [...txs].sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  if (!sorted.length) return <Empty text="Belum ada catatan uang." />;

  const del = async (t: Tx) => {
    if (t.auto) return alert('Catatan ini dibuat otomatis dari menu Gaji. Batalkan dari menu Pekerja > Gaji.');
    if (!window.confirm(`Hapus catatan ${t.kategori} ${rp(t.jumlah)}?`)) return;
    mutate((d) => void (d.txs = d.txs.filter((x) => x.id !== t.id)));
    // file foto nota baru dihapus setelah catatannya benar-benar terhapus di server
    if (t.fotoId && (await whenSaved())) delImg(t.fotoId);
  };

  return (
    <>
      <div className="space-y-2">
        {sorted.map((t) => {
          const p = db.projects.find((p) => p.id === t.projectId);
          return (
            <div key={t.id} className="card !p-3 flex items-center gap-3">
              <div className={`w-1.5 self-stretch rounded-full ${t.jenis === 'masuk' ? 'bg-emerald-500' : 'bg-red-500'}`} />
              <div className="flex-1 min-w-0">
                <div className="font-bold">{t.kategori}</div>
                <div className="text-sm text-slate-500 truncate">
                  {tgl(t.tanggal)}{showProject && p ? ` · ${p.kode}` : ''}{t.supplierId ? ` · ${db.suppliers.find((s) => s.id === t.supplierId)?.nama || ''}` : ''}{t.catatan ? ` · ${t.catatan}` : ''}
                </div>
              </div>
              <div className={`font-bold ${t.jenis === 'masuk' ? 'text-emerald-600' : 'text-red-600'}`}>
                {t.jenis === 'masuk' ? '+' : '−'}{rp(t.jumlah)}
              </div>
              {t.fotoId && <button onClick={() => setFoto(t.fotoId!)} className="p-2 text-slate-500"><Camera size={20} /></button>}
              {can.manage && !t.auto && <button onClick={() => del(t)} className="p-2 text-slate-400"><Trash2 size={18} /></button>}
            </div>
          );
        })}
      </div>
      <Modal open={!!foto} onClose={() => setFoto(null)} title="Foto Nota">
        {foto && <Img id={foto} className="w-full rounded-xl" />}
      </Modal>
    </>
  );
}
