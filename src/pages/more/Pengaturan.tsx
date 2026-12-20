import { useRef } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useDB } from '../../data/store';
import { Btn, Card, CommitInput, Field, PageHeader, SectionTitle } from '../../components/ui';
import { compressLogo, delImg, newImgPath, uploadImg, useImg } from '../../lib/images';
import type { Settings } from '../../types';

const SET_FIELDS: { key: Exclude<keyof Settings, 'logoId'>; label: string; multiline?: boolean; hint?: string }[] = [
  { key: 'namaUsaha', label: 'Nama usaha' },
  { key: 'alamat', label: 'Alamat', multiline: true },
  { key: 'hp', label: 'No. HP / WhatsApp' },
  { key: 'rekening', label: 'Rekening bank', hint: 'Tampil di tagihan. Contoh: BCA 1234567890 a.n. Firdaus' },
  { key: 'footer', label: 'Footer dokumen (tulisan paling bawah)', multiline: true, hint: 'Tampil tebal di dasar setiap halaman Penawaran, Tagihan, dan Surat Jalan. Contoh: @firdauskonveksi_ | 0857-7059-9669 | Your Solution For Every Custom Uniform. Kosongkan kalau tidak mau ada footer.' },
  { key: 'syarat', label: 'Syarat & ketentuan (di Penawaran)', multiline: true, hint: 'Tulis {dp} untuk persen DP otomatis, contoh: "1. DP {dp}% saat order disetujui." Kalau project tanpa DP, baris itu otomatis hilang.' },
];

export default function Pengaturan() {
  const { db, mutate, whenSaved } = useDB();
  const fileRef = useRef<HTMLInputElement>(null);
  const logo = useImg(db.settings.logoId);

  const setSetting = (k: Exclude<keyof Settings, 'logoId'>, v: string) => mutate((d) => void (d.settings[k] = v));

  const pickLogo = async (f: File) => {
    try {
      const data = await compressLogo(f);
      const path = newImgPath('logo');
      if (!(await uploadImg(path, data))) return;
      const old = db.settings.logoId;
      mutate((d) => void (d.settings.logoId = path));
      if (old && (await whenSaved())) delImg(old); // logo lama dihapus setelah yang baru tersimpan
    } catch {
      alert('Gambar tidak bisa dibaca. Coba file lain (PNG/JPG).');
    }
  };

  const removeLogo = async () => {
    if (!window.confirm('Hapus logo?')) return;
    const old = db.settings.logoId;
    mutate((d) => void (d.settings.logoId = undefined));
    if (old && (await whenSaved())) delImg(old);
  };

  return (
    <>
      <PageHeader title="Pengaturan Usaha" back="/lainnya" />
      <div className="p-4 space-y-3">
        <SectionTitle>Logo Usaha</SectionTitle>
        <Card>
          <div className="h-28 rounded-xl bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center overflow-hidden mb-3">
            {logo ? <img src={logo} alt="Logo" className="max-h-24 max-w-full object-contain" /> : <span className="text-slate-400 text-sm">Belum ada logo</span>}
          </div>
          <div className="flex gap-2">
            <Btn full variant="ghost" onClick={() => fileRef.current?.click()}><ImagePlus size={20} /> {logo ? 'Ganti Logo' : 'Pilih Logo'}</Btn>
            {logo && <Btn variant="danger" onClick={removeLogo}><Trash2 size={20} /></Btn>}
          </div>
          <input
            ref={fileRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) pickLogo(f);
              e.target.value = '';
            }}
          />
          <p className="text-xs text-slate-500 mt-2">Logo tampil di pojok kiri atas Penawaran, Tagihan, dan Surat Jalan. Bisa diganti kapan saja. Disarankan PNG dengan latar transparan.</p>
        </Card>

        <SectionTitle>Data Usaha</SectionTitle>
        <Card>
          {SET_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint}>
              <CommitInput multiline={f.multiline} value={db.settings[f.key]} onCommit={(v) => setSetting(f.key, v)} />
            </Field>
          ))}
          <p className="text-xs text-slate-500">Tersimpan otomatis setelah selesai mengetik.</p>
        </Card>
      </div>
    </>
  );
}
