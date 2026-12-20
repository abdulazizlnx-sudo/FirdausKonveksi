import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileDown, MessageCircle } from 'lucide-react';
import { useDB } from '../data/store';
import { Btn } from '../components/ui';
import { itemsTotal, projectDp, projectDpPersen, projectPaid, projectTotal, sumSizes } from '../lib/calc';
import { useImg } from '../lib/images';
import { buildDocPdf, JUDUL, type DocKind } from '../lib/pdf';
import { rp, sizesText, syaratText, tgl, today, waLink } from '../lib/format';

const SHEET_PX = 794; // lebar A4 (210mm) dalam piksel CSS, hanya untuk pratinjau

export default function DocView() {
  const { pid, jenis = '' } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { db, can } = useDB();
  const sjId = sp.get('s');
  const logoSrc = useImg(db.settings.logoId); // logo dari Supabase Storage (tampil ulang otomatis setelah selesai diunduh)

  // Pratinjau di layar kecil (HP) diperkecil agar muat
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerWidth - 16) / SHEET_PX));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // PDF asli disiapkan di belakang layar, jadi saat tombol ditekan langsung siap (penting untuk share di HP)
  const [pdf, setPdf] = useState<File | null>(null);
  useEffect(() => {
    let off = false;
    const pr = db.projects.find((x) => x.id === pid);
    const shp = db.shipments.find((x) => x.id === sjId);
    const ok = !!pr && jenis in JUDUL && (jenis === 'suratjalan' ? !!shp : can.money);
    if (!ok || !pr) {
      setPdf(null);
      return;
    }
    buildDocPdf({
      db, p: pr, jenis: jenis as DocKind, shipment: shp,
      logo: logoSrc,
    })
      .then(({ blob, filename }) => !off && setPdf(new File([blob], filename, { type: 'application/pdf' })))
      .catch(() => !off && setPdf(null));
    return () => {
      off = true;
    };
  }, [db, pid, jenis, sjId, can.money, logoSrc]);

  const p = db.projects.find((x) => x.id === pid);
  if (!p || !(jenis in JUDUL)) return <div className="p-6">Dokumen tidak ditemukan.</div>;
  const kind = jenis as DocKind;
  const isSJ = kind === 'suratjalan';
  if (!isSJ && !can.money) return <div className="p-6">Anda tidak punya akses ke dokumen ini.</div>;

  const s = db.settings;
  const logo = logoSrc;
  const c = db.customers.find((c) => c.id === p.customerId);
  const sj = isSJ ? db.shipments.find((x) => x.id === sjId) : undefined;
  if (isSJ && !sj) return <div className="p-6">Surat jalan tidak ditemukan.</div>;

  const nomor = isSJ ? sj!.no : kind === 'quotation' ? p.quotationNo : p.invoiceNo;
  const tanggal = isSJ ? sj!.tanggal : today();
  const total = projectTotal(p);
  const paid = projectPaid(db, p.id);
  const dpPct = projectDpPersen(db, p);
  const dp = projectDp(db, p);
  const pays = db.txs.filter((t) => t.projectId === p.id && t.jenis === 'masuk').sort((a, b) => a.tanggal.localeCompare(b.tanggal));

  const rows = isSJ
    ? sj!.items.map((x) => ({ it: p.items.find((i) => i.id === x.itemId)!, sizes: x.sizes })).filter((r) => r.it)
    : p.items.map((it) => ({ it, sizes: it.sizes }));

  const dpText = dpPct > 0 ? `DP ${dpPct}% = ${rp(dp)}` : 'Tanpa DP';
  const waText = isSJ
    ? `Halo ${c?.nama || ''}, berikut surat jalan ${nomor} untuk project ${p.nama} (${rows.reduce((a, r) => a + sumSizes(r.sizes), 0)} pcs).`
    : kind === 'quotation'
      ? `Halo ${c?.nama || ''}, berikut penawaran ${nomor} untuk ${p.nama}.\nTotal ${rp(total)}\n${dpText}\n\nMohon konfirmasinya, terima kasih.\n${s.namaUsaha}`
      : `Halo ${c?.nama || ''}, berikut tagihan ${nomor} untuk ${p.nama}.\nTotal ${rp(total)}\n${dpText}\nSudah dibayar ${rp(paid)}\nSisa ${rp(Math.max(0, total - paid))}\n\nPembayaran ke: ${s.rekening}\n${s.namaUsaha}`;

  const download = (f: File) => {
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const savePdf = () => (pdf ? download(pdf) : alert('PDF masih disiapkan, coba lagi sebentar.'));

  const sendWa = async () => {
    if (!pdf) return alert('PDF masih disiapkan, coba lagi sebentar.');
    // HP: buka menu bagikan dengan file PDF langsung terlampir (pilih WhatsApp)
    const n = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (n.canShare?.({ files: [pdf] })) {
      try {
        await navigator.share({ files: [pdf], text: waText });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    // Komputer: unduh PDF lalu buka WhatsApp dengan teks; PDF dilampirkan manual
    download(pdf);
    window.open(waLink(c?.hp || '', waText), '_blank');
  };

  const dpRows = (
    <div className="my-1 py-1 border-y border-dashed border-slate-300 text-slate-700">
      {dpPct > 0 ? (
        <>
          <div className="flex justify-between py-0.5"><span>DP ({dpPct}%)</span><b>{rp(dp)}</b></div>
          <div className="flex justify-between py-0.5"><span>Sisa setelah DP</span><span>{rp(Math.max(0, total - dp))}</span></div>
        </>
      ) : (
        <div className="flex justify-between py-0.5"><span>DP</span><b>Rp 0 (tanpa DP)</b></div>
      )}
    </div>
  );

  return (
    <div className="doc-page bg-slate-200 min-h-screen overflow-x-hidden">
      <div className="max-w-3xl mx-auto sticky top-0 z-20 bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-2 no-print">
        <button onClick={() => nav(-1)} className="p-2 rounded-full active:bg-slate-100"><ArrowLeft size={24} /></button>
        <div className="flex-1 font-bold truncate">{nomor}</div>
        <Btn sm onClick={savePdf} disabled={!pdf}><FileDown size={18} /> Simpan PDF</Btn>
        <Btn sm variant="wa" onClick={sendWa} disabled={!pdf}><MessageCircle size={18} /> Kirim WA</Btn>
      </div>
      <p className="max-w-3xl mx-auto text-xs text-slate-500 px-4 pt-2 no-print">
        Pratinjau. “Simpan PDF” membuat file A4 bersih. Di HP, “Kirim WA” langsung melampirkan PDF; di komputer, PDF diunduh lalu lampirkan manual di WhatsApp.
      </p>

      <div className="doc-wrap flex justify-center py-3">
        <div className="doc-zoom" style={{ zoom: scale }}>
          <div className="doc-sheet shadow text-[14px] leading-snug">
            {/* Kop */}
            <div className="flex justify-between gap-4 border-b-2 border-slate-800 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                {logo && <img src={logo} alt="" className="h-16 w-auto max-w-[38mm] object-contain shrink-0" />}
                <div className="min-w-0">
                  <div className="text-2xl font-extrabold">{s.namaUsaha}</div>
                  <div className="text-slate-600">{s.alamat}</div>
                  <div className="text-slate-600">Telp/WA: {s.hp}</div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-bold">{JUDUL[kind]}</div>
                <div>No: <b>{nomor}</b></div>
                <div>Tanggal: {tgl(tanggal)}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 my-4">
              <div>
                <div className="text-slate-500 text-xs">{isSJ ? 'Dikirim kepada' : 'Kepada'}</div>
                <div className="font-bold">{c?.nama}</div>
                <div>{isSJ ? sj!.alamat : c?.alamat}</div>
                <div>{c?.hp}</div>
              </div>
              <div>
                <div className="text-slate-500 text-xs">Project</div>
                <div className="font-bold">{p.nama}</div>
                <div>Kode: {p.kode}</div>
                {!isSJ && <div>Deadline: {tgl(p.deadline)}</div>}
                {isSJ && sj!.catatan && <div>Catatan: {sj!.catatan}</div>}
              </div>
            </div>

            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="border border-slate-300 p-1.5 w-8">No</th>
                  <th className="border border-slate-300 p-1.5">Barang</th>
                  <th className="border border-slate-300 p-1.5">Rincian Ukuran</th>
                  <th className="border border-slate-300 p-1.5 text-right">Qty</th>
                  {!isSJ && <th className="border border-slate-300 p-1.5 text-right">Harga</th>}
                  {!isSJ && <th className="border border-slate-300 p-1.5 text-right">Jumlah</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ it, sizes }, i) => {
                  const q = sumSizes(sizes);
                  return (
                    <tr key={it.id} className="align-top">
                      <td className="border border-slate-300 p-1.5">{i + 1}</td>
                      <td className="border border-slate-300 p-1.5">
                        <b>{it.nama}</b>
                        <div className="text-slate-600">{[it.bahan, it.warna].filter(Boolean).join(', ')}</div>
                        {it.catatan && <div className="text-slate-500 text-xs">{it.catatan}</div>}
                      </td>
                      <td className="border border-slate-300 p-1.5 text-[13px]">{sizesText(sizes)}</td>
                      <td className="border border-slate-300 p-1.5 text-right">{q}</td>
                      {!isSJ && <td className="border border-slate-300 p-1.5 text-right">{rp(it.harga)}</td>}
                      {!isSJ && <td className="border border-slate-300 p-1.5 text-right">{rp(q * it.harga)}</td>}
                    </tr>
                  );
                })}
                <tr className="font-bold bg-slate-50">
                  <td className="border border-slate-300 p-1.5 text-right" colSpan={3}>Total Qty</td>
                  <td className="border border-slate-300 p-1.5 text-right">{rows.reduce((a, r) => a + sumSizes(r.sizes), 0)}</td>
                  {!isSJ && <td className="border border-slate-300 p-1.5" colSpan={2}></td>}
                </tr>
              </tbody>
            </table>

            {!isSJ && (
              <div className="flex justify-end mt-3">
                <div className="w-72">
                  <div className="flex justify-between py-0.5"><span>Subtotal</span><span>{rp(itemsTotal(p))}</span></div>
                  {p.ongkir > 0 && <div className="flex justify-between py-0.5"><span>Ongkir</span><span>{rp(p.ongkir)}</span></div>}
                  {p.diskon > 0 && <div className="flex justify-between py-0.5"><span>Diskon</span><span>− {rp(p.diskon)}</span></div>}
                  <div className="flex justify-between py-1 border-t border-slate-800 font-bold text-base"><span>TOTAL</span><span>{rp(total)}</span></div>
                  {dpRows}
                  {kind === 'invoice' && (
                    <>
                      {pays.map((t) => <div key={t.id} className="flex justify-between py-0.5 text-slate-600"><span>{t.kategori} ({tgl(t.tanggal)})</span><span>− {rp(t.jumlah)}</span></div>)}
                      <div className="flex justify-between py-1 border-t border-slate-800 font-extrabold text-base">
                        <span>SISA TAGIHAN</span><span>{total - paid <= 0 ? 'LUNAS' : rp(total - paid)}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {kind === 'quotation' && s.syarat && (
              <div className="mt-4">
                <div className="font-bold">Syarat & Ketentuan</div>
                <div className="whitespace-pre-line text-slate-700">{syaratText(s.syarat, dpPct)}</div>
              </div>
            )}
            {!isSJ && s.rekening && (
              <div className="mt-3"><span className="font-bold">Pembayaran ke:</span> {s.rekening}</div>
            )}

            <div className="grid grid-cols-2 gap-8 mt-10 text-center">
              <div><div className="mb-14">{isSJ ? 'Pengirim' : 'Hormat kami,'}</div><div className="border-t border-slate-600 pt-1">{isSJ ? '(                    )' : s.namaUsaha}</div></div>
              <div><div className="mb-14">{isSJ ? 'Penerima' : 'Menyetujui,'}</div><div className="border-t border-slate-600 pt-1">{isSJ ? '(                    )' : c?.nama}</div></div>
            </div>
            {s.footer && <div className="doc-footer">{s.footer}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
