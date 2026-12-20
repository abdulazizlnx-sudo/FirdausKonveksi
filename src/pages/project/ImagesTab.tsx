import { useState } from 'react';
import { Camera, Download, Trash2 } from 'lucide-react';
import { useDB } from '../../data/store';
import { Btn, Empty, Img, Modal } from '../../components/ui';
import { compressImage, delImg, newImgPath, uploadImg, useImg } from '../../lib/images';
import { today } from '../../lib/format';
import type { ImageMeta, Project } from '../../types';

const JENIS: ImageMeta['jenis'][] = ['Desain', 'Pola', 'Bahan', 'Referensi', 'Lainnya'];

export default function ImagesTab({ p }: { p: Project }) {
  const { mutate, can, whenSaved } = useDB();
  const [jenis, setJenis] = useState<ImageMeta['jenis']>('Desain');
  const [view, setView] = useState<ImageMeta | null>(null);
  const [filter, setFilter] = useState<'Semua' | ImageMeta['jenis']>('Semua');
  const [busy, setBusy] = useState(false);
  const viewSrc = useImg(view?.id);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const metas: ImageMeta[] = [];
      for (const f of Array.from(files)) {
        const data = await compressImage(f, 1100, 0.7);
        const path = newImgPath('project', p.id);
        if (await uploadImg(path, data)) metas.push({ id: path, jenis, nama: f.name.replace(/\.[^.]+$/, ''), tanggal: today() });
      }
      if (metas.length) mutate((d) => void d.projects.find((x) => x.id === p.id)!.gambar.push(...metas));
    } catch {
      alert('Gambar tidak bisa dibaca. Coba file lain.');
    } finally {
      setBusy(false);
    }
  };

  const del = async (g: ImageMeta) => {
    if (!window.confirm('Hapus gambar ini?')) return;
    mutate((d) => {
      const pr = d.projects.find((x) => x.id === p.id)!;
      pr.gambar = pr.gambar.filter((x) => x.id !== g.id);
    });
    setView(null);
    // file baru dihapus dari Storage setelah barisnya terhapus di server
    if (await whenSaved()) delImg(g.id);
  };

  const list = p.gambar.filter((g) => filter === 'Semua' || g.jenis === filter);

  return (
    <div className="space-y-3">
      {!can.onlyCut && (
      <div className="card">
        <div className="label">Jenis gambar yang diunggah</div>
        <div className="flex flex-wrap gap-2 mb-3">
          {JENIS.map((j) => <button key={j} onClick={() => setJenis(j)} className={`chip ${jenis === j ? 'chip-on' : ''}`}>{j}</button>)}
        </div>
        <label className="btn btn-primary w-full cursor-pointer">
          <Camera size={22} /> {busy ? 'Memproses...' : 'Foto / Pilih Gambar'}
          <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        </label>
      </div>
      )}

      <div className="flex gap-2 overflow-x-auto">
        {(['Semua', ...JENIS] as const).map((j) => <button key={j} onClick={() => setFilter(j)} className={`chip ${filter === j ? 'chip-on' : ''}`}>{j}</button>)}
      </div>

      {list.length === 0 ? <Empty text={can.onlyCut ? 'Belum ada gambar untuk project ini.' : 'Belum ada gambar. Upload desain, pola, atau foto bahan.'} /> : (
        <div className="grid grid-cols-2 gap-3">
          {list.map((g) => (
            <div key={g.id} className="card !p-2" onClick={() => setView(g)}>
              <Img id={g.id} className="w-full h-36 object-cover rounded-xl" />
              <div className="text-xs font-bold mt-1 truncate">{g.jenis}: {g.nama}</div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!view} onClose={() => setView(null)} title={view ? `${view.jenis}: ${view.nama}` : ''}>
        {view && (
          <>
            <Img id={view.id} className="w-full rounded-xl" />
            <div className="flex gap-2 mt-3">
              <a className="flex-1" href={viewSrc || '#'} download={`${view.nama}.jpg`}><Btn variant="ghost" full><Download size={18} /> Simpan</Btn></a>
              {can.manage && <Btn variant="danger" onClick={() => del(view)}><Trash2 size={18} /> Hapus</Btn>}
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
