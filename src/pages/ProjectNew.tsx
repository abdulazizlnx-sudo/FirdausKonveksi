import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDB } from '../data/store';
import { Btn, Field, PageHeader } from '../components/ui';
import CustomerPicker from '../components/CustomerPicker';
import { addDays, today, uid } from '../lib/format';

export default function ProjectNew() {
  const { mutate, nextNo } = useDB();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [nama, setNama] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [deadline, setDeadline] = useState(addDays(14));
  const [catatan, setCatatan] = useState('');

  const save = async () => {
    if (busy) return;
    if (!nama.trim()) return alert('Isi nama project dulu, contoh: Seragam PT Maju');
    if (!customerId) return alert('Pilih pelanggan dulu (atau tambah baru)');
    const id = uid();
    setBusy(true);
    try {
      const kode = await nextNo('P'); // nomor project resmi dari server
      mutate((d) => {
        d.projects.push({
          id, kode, nama: nama.trim(), customerId, deadline, status: 'penawaran', catatan,
          items: [], ongkir: 0, diskon: 0, gambar: [], progress: {}, createdAt: today(),
        });
      });
    } catch (e) {
      setBusy(false);
      return alert('Nomor project gagal dibuat: ' + (e as Error).message);
    }
    nav(`/project/${id}?tab=item`, { replace: true });
  };

  return (
    <>
      <PageHeader title="Project Baru" back="/project" />
      <div className="p-4">
        <div className="card">
          <Field label="Nama project"><input className="input" value={nama} placeholder="Contoh: Seragam PT Maju" onChange={(e) => setNama(e.target.value)} /></Field>
          <Field label="Pelanggan"><CustomerPicker value={customerId} onChange={setCustomerId} /></Field>
          <Field label="Deadline / tanggal harus selesai"><input type="date" className="input" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
          <Field label="Catatan (boleh kosong)"><textarea className="input" rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} /></Field>
          <Btn full disabled={busy} onClick={save}>{busy ? 'Menyimpan...' : 'Simpan & Lanjut Isi Barang'}</Btn>
        </div>
        <p className="text-sm text-slate-500 mt-3 px-1">Langkah berikutnya: isi barang & ukuran, upload gambar desain, lalu buat penawaran.</p>
      </div>
    </>
  );
}
