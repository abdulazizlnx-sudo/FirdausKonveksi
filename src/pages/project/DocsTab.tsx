import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Receipt, Trash2, Truck } from 'lucide-react';
import { useDB } from '../../data/store';
import { Btn, Card, Empty, Field, Modal, SectionTitle } from '../../components/ui';
import { shippedQty, stageDone, sumSizes } from '../../lib/calc';
import { sizesText, tgl, today, uid } from '../../lib/format';
import type { Project, SizeMap } from '../../types';

export default function DocsTab({ p }: { p: Project }) {
  const { db, mutate, can, nextNo } = useDB();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [tanggal, setTanggal] = useState(today());
  const [alamat, setAlamat] = useState('');
  const [catatan, setCatatan] = useState('');
  const [qty, setQty] = useState<Record<string, SizeMap>>({});
  const shipments = db.shipments.filter((s) => s.projectId === p.id).sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const openDoc = async (kind: 'quotation' | 'invoice') => {
    if (busy) return;
    const has = kind === 'quotation' ? p.quotationNo : p.invoiceNo;
    if (!has) {
      setBusy(true);
      try {
        const no = await nextNo(kind === 'quotation' ? 'QT' : 'INV'); // nomor resmi dari server
        mutate((d) => {
          const pr = d.projects.find((x) => x.id === p.id)!;
          if (kind === 'quotation' && !pr.quotationNo) pr.quotationNo = no;
          if (kind === 'invoice' && !pr.invoiceNo) pr.invoiceNo = no;
        });
      } catch (e) {
        setBusy(false);
        return alert('Nomor dokumen gagal dibuat: ' + (e as Error).message);
      }
      setBusy(false);
    }
    nav(`/dokumen/${p.id}/${kind}`);
  };

  const startShipment = () => {
    // isi otomatis: yang sudah finishing dikurangi yang sudah dikirim
    const q: Record<string, SizeMap> = {};
    for (const it of p.items) {
      q[it.id] = {};
      for (const s of Object.keys(it.sizes)) q[it.id][s] = Math.max(0, stageDone(p, it.id, s, 'finishing') - shippedQty(db, p.id, it.id, s));
    }
    setQty(q);
    setTanggal(today());
    setAlamat(db.customers.find((c) => c.id === p.customerId)?.alamat || '');
    setCatatan('');
    setOpen(true);
  };

  const saveShipment = async () => {
    if (busy) return;
    const items = p.items.map((it) => ({ itemId: it.id, sizes: qty[it.id] || {} })).filter((x) => sumSizes(x.sizes) > 0);
    if (!items.length) return alert('Isi jumlah yang dikirim minimal 1 pcs');
    const id = uid();
    setBusy(true);
    try {
      const no = await nextNo('SJ');
      mutate((d) => void d.shipments.push({ id, projectId: p.id, no, tanggal, alamat, catatan, items }));
    } catch (e) {
      setBusy(false);
      return alert('Nomor surat jalan gagal dibuat: ' + (e as Error).message);
    }
    setBusy(false);
    setOpen(false);
    nav(`/dokumen/${p.id}/suratjalan?s=${id}`);
  };

  const delShipment = (id: string, no: string) => {
    if (window.confirm(`Hapus surat jalan ${no}?`)) mutate((d) => void (d.shipments = d.shipments.filter((s) => s.id !== id)));
  };

  return (
    <div className="space-y-3">
      {can.money && (
        <>
          <Card onClick={() => openDoc('quotation')}>
            <div className="flex items-center gap-3">
              <FileText className="text-brand-600" size={32} />
              <div className="flex-1">
                <div className="font-bold text-lg">Quotation (Penawaran)</div>
                <div className="text-sm text-slate-500">{p.quotationNo || 'Belum dibuat — tekan untuk membuat'}</div>
              </div>
            </div>
          </Card>
          <Card onClick={() => openDoc('invoice')}>
            <div className="flex items-center gap-3">
              <Receipt className="text-emerald-600" size={32} />
              <div className="flex-1">
                <div className="font-bold text-lg">Invoice (Tagihan)</div>
                <div className="text-sm text-slate-500">{p.invoiceNo || 'Belum dibuat — tekan untuk membuat'}</div>
              </div>
            </div>
          </Card>
        </>
      )}

      <SectionTitle right={<Btn sm onClick={startShipment} disabled={!p.items.length}><Truck size={16} /> Surat Jalan Baru</Btn>}>Surat Jalan</SectionTitle>
      {shipments.length === 0 && <Empty text="Belum ada surat jalan." />}
      {shipments.map((s) => {
        const total = s.items.reduce((a, i) => a + sumSizes(i.sizes), 0);
        return (
          <Card key={s.id}>
            <div className="flex items-center gap-3" onClick={() => nav(`/dokumen/${p.id}/suratjalan?s=${s.id}`)}>
              <Truck className="text-amber-600" size={30} />
              <div className="flex-1">
                <div className="font-bold">{s.no}</div>
                <div className="text-sm text-slate-500">{tgl(s.tanggal)} · {total} pcs</div>
              </div>
              {can.manage && <button className="p-2 text-slate-400" onClick={(e) => { e.stopPropagation(); delShipment(s.id, s.no); }}><Trash2 size={18} /></button>}
            </div>
          </Card>
        );
      })}

      <Modal open={open} onClose={() => setOpen(false)} title="Surat Jalan Baru">
        <p className="text-sm text-slate-500 mb-3">Jumlah terisi otomatis dari barang yang sudah selesai finishing dan belum dikirim. Boleh diubah.</p>
        <Field label="Tanggal kirim"><input type="date" className="input" value={tanggal} onChange={(e) => setTanggal(e.target.value)} /></Field>
        <Field label="Alamat tujuan"><textarea className="input" rows={2} value={alamat} onChange={(e) => setAlamat(e.target.value)} /></Field>
        {p.items.map((it) => (
          <Field key={it.id} label={`${it.nama} ${it.warna ? '· ' + it.warna : ''}`}>
            <div className="grid grid-cols-3 gap-2">
              {Object.keys(it.sizes).map((s) => {
                const sisa = it.sizes[s] - shippedQty(db, p.id, it.id, s);
                return (
                  <label key={s} className="bg-slate-50 border border-slate-200 rounded-xl p-2 text-center block">
                    <div className="text-sm font-bold text-slate-600">{s} <span className="font-normal text-xs">(sisa {sisa})</span></div>
                    <input
                      type="number" inputMode="numeric" className="w-full text-center text-xl font-bold bg-transparent focus:outline-none"
                      value={qty[it.id]?.[s] || ''} placeholder="0" onFocus={(e) => e.target.select()}
                      onChange={(e) => setQty({ ...qty, [it.id]: { ...(qty[it.id] || {}), [s]: Math.max(0, parseInt(e.target.value) || 0) } })}
                    />
                  </label>
                );
              })}
            </div>
          </Field>
        ))}
        <Field label="Catatan"><input className="input" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: pengiriman tahap 1" /></Field>
        <Btn full disabled={busy} onClick={saveShipment}>{busy ? 'Membuat...' : 'Buat Surat Jalan'}</Btn>
      </Modal>
    </div>
  );
}
