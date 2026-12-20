import { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import { useDB } from '../data/store';
import { today, uid, rp } from '../lib/format';
import { compressImage, newImgPath, uploadImg } from '../lib/images';
import { Btn, Field, Modal } from './ui';

const KAT_MASUK = ['DP', 'Pelunasan', 'Lainnya'];
const KAT_KELUAR = ['Bahan', 'Sablon/Bordir', 'Aksesoris', 'Ongkir', 'Listrik/Air', 'Sewa', 'Lainnya'];

interface Props {
  open: boolean;
  onClose: () => void;
  projectId?: string; // jika diisi, project terkunci
  jenis?: 'masuk' | 'keluar';
  kategori?: string;
}

// Form catat uang masuk / keluar. Dipakai di halaman Uang dan di tab Uang project.
export default function TxForm({ open, onClose, projectId, jenis: j0 = 'keluar', kategori: k0 }: Props) {
  const { db, mutate } = useDB();
  const [jenis, setJenis] = useState<'masuk' | 'keluar'>(j0);
  const [kategori, setKategori] = useState(k0 || '');
  const [pid, setPid] = useState(projectId || '');
  const [jumlah, setJumlah] = useState(0);
  const [tanggal, setTanggal] = useState(today());
  const [catatan, setCatatan] = useState('');
  const [foto, setFoto] = useState('');
  const [sid, setSid] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setJenis(j0);
    setKategori(k0 || (j0 === 'masuk' ? KAT_MASUK[0] : KAT_KELUAR[0]));
    setPid(projectId || '');
    setJumlah(0);
    setTanggal(today());
    setCatatan('');
    setFoto('');
    setSid('');
    setBusy(false);
  }, [open]);

  const cats = jenis === 'masuk' ? KAT_MASUK : KAT_KELUAR;
  const projects = db.projects.filter((p) => p.status !== 'batal');

  const save = async () => {
    if (busy) return;
    if (jumlah <= 0) return alert('Isi jumlah uangnya dulu');
    if (jenis === 'masuk' && ['DP', 'Pelunasan'].includes(kategori) && !pid) return alert('Pilih project untuk DP / Pelunasan');
    let fotoId: string | undefined;
    if (foto) {
      setBusy(true);
      const path = newImgPath('nota');
      const ok = await uploadImg(path, foto);
      setBusy(false);
      if (!ok) return; // pesan error sudah tampil; coba simpan lagi
      fotoId = path;
    }
    mutate((d) => void d.txs.push({ id: uid(), tanggal, jenis, kategori, projectId: pid || undefined, jumlah, catatan, fotoId, supplierId: jenis === 'keluar' && sid ? sid : undefined }));
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={jenis === 'masuk' ? 'Uang Masuk' : 'Uang Keluar'}>
      <div className="grid grid-cols-2 gap-2 mb-3">
        <button onClick={() => { setJenis('masuk'); setKategori(KAT_MASUK[0]); }} className={`btn ${jenis === 'masuk' ? 'btn-ok' : 'btn-ghost'}`}>Uang Masuk</button>
        <button onClick={() => { setJenis('keluar'); setKategori(KAT_KELUAR[0]); }} className={`btn ${jenis === 'keluar' ? 'bg-red-600 text-white' : 'btn-ghost'}`}>Uang Keluar</button>
      </div>
      <Field label="Jenis">
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <button key={c} onClick={() => setKategori(c)} className={`chip ${kategori === c ? 'chip-on' : ''}`}>{c}</button>
          ))}
        </div>
      </Field>
      <Field label="Untuk project" hint={jenis === 'keluar' ? 'Kosongkan jika biaya umum (listrik, sewa, dll)' : undefined}>
        <select className="input" value={pid} disabled={!!projectId} onChange={(e) => setPid(e.target.value)}>
          <option value="">— Tidak ada / biaya umum —</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.kode} · {p.nama}</option>
          ))}
        </select>
      </Field>
      {jenis === 'keluar' && db.suppliers.length > 0 && (
        <Field label="Beli dari supplier (boleh kosong)">
          <select className="input" value={sid} onChange={(e) => setSid(e.target.value)}>
            <option value="">— Tidak dipilih —</option>
            {db.suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.nama}</option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Jumlah (Rp)" hint={jumlah ? rp(jumlah) : undefined}>
        <input className="input text-xl font-bold" type="number" inputMode="numeric" value={jumlah || ''} placeholder="0" onChange={(e) => setJumlah(Math.max(0, parseInt(e.target.value) || 0))} />
      </Field>
      <Field label="Tanggal">
        <input className="input" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
      </Field>
      <Field label="Catatan">
        <input className="input" value={catatan} placeholder="Contoh: kain drill 50 meter" onChange={(e) => setCatatan(e.target.value)} />
      </Field>
      {jenis === 'keluar' && (
        <Field label="Foto nota (boleh kosong)">
          <label className="btn btn-ghost w-full cursor-pointer">
            <Camera size={20} /> {foto ? 'Foto sudah dipilih ✓' : 'Ambil / pilih foto'}
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFoto(await compressImage(f)); }} />
          </label>
        </Field>
      )}
      <Btn full variant={jenis === 'masuk' ? 'ok' : 'primary'} disabled={busy} onClick={save}>{busy ? 'Mengunggah foto...' : 'Simpan'}</Btn>
    </Modal>
  );
}
