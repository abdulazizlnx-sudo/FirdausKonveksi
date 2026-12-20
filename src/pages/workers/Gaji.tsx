import { useState } from 'react';
import { HandCoins, MessageCircle, Undo2 } from 'lucide-react';
import { useDB } from '../../data/store';
import { Btn, Card, Empty, Field, Modal, SectionTitle } from '../../components/ui';
import { rp, tgl, today, uid, waLink } from '../../lib/format';
import { workerUnpaid } from '../../lib/calc';
import type { Worker } from '../../types';

export default function Gaji() {
  const { db, mutate } = useDB();
  const [pay, setPay] = useState<Worker | null>(null);
  const [kas, setKas] = useState<Worker | null>(null);
  const [kJumlah, setKJumlah] = useState(0);
  const [kCatatan, setKCatatan] = useState('');

  const rows = db.workers.filter((w) => w.aktif || workerUnpaid(db, w).gross > 0).map((w) => ({ w, u: workerUnpaid(db, w) }));
  const grand = rows.reduce((a, r) => a + r.u.net, 0);
  const u = pay ? workerUnpaid(db, pay) : null;

  const doPay = () => {
    if (!pay) return;
    mutate((d) => {
      const w = d.workers.find((x) => x.id === pay.id)!;
      const un = workerUnpaid(d, w);
      if (un.gross <= 0) return;
      const pid = uid();
      let rem = un.gross;
      let kasUsed = 0;
      const ks = d.kasbon.filter((k) => k.workerId === w.id && !k.payrollId).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      for (const k of ks) {
        if (rem <= 0) break;
        if (k.jumlah <= rem) { rem -= k.jumlah; kasUsed += k.jumlah; k.payrollId = pid; }
        else { kasUsed += rem; k.jumlah -= rem; k.catatan += ' (sisa setelah dipotong)'; rem = 0; }
      }
      const net = un.gross - kasUsed;
      const txId = uid();
      d.txs.push({ id: txId, tanggal: today(), jenis: 'keluar', kategori: 'Gaji', jumlah: net, catatan: `Gaji ${w.nama}`, auto: 'gaji' });
      d.setoran.forEach((s) => { if (s.workerId === w.id && !s.payrollId) s.payrollId = pid; });
      d.absen.forEach((a) => { if (a.workerId === w.id && !a.payrollId) a.payrollId = pid; });
      d.payrolls.push({ id: pid, workerId: w.id, tanggal: today(), gross: un.gross, kasbon: kasUsed, net, txId });
    });
    setPay(null);
  };

  const undo = (id: string) => {
    if (!window.confirm('Batalkan pembayaran gaji ini? Catatan kerja akan kembali jadi "belum dibayar".')) return;
    mutate((d) => {
      const pr = d.payrolls.find((x) => x.id === id);
      if (!pr) return;
      d.txs = d.txs.filter((t) => t.id !== pr.txId);
      d.setoran.forEach((s) => { if (s.payrollId === id) s.payrollId = undefined; });
      d.absen.forEach((a) => { if (a.payrollId === id) a.payrollId = undefined; });
      d.kasbon.forEach((k) => { if (k.payrollId === id) k.payrollId = undefined; });
      d.payrolls = d.payrolls.filter((x) => x.id !== id);
    });
  };

  const saveKasbon = () => {
    if (!kas || kJumlah <= 0) return alert('Isi jumlah kasbon');
    mutate((d) => {
      d.kasbon.push({ id: uid(), workerId: kas.id, tanggal: today(), jumlah: kJumlah, catatan: kCatatan });
      d.txs.push({ id: uid(), tanggal: today(), jenis: 'keluar', kategori: 'Kasbon', jumlah: kJumlah, catatan: `Kasbon ${kas.nama}${kCatatan ? ' - ' + kCatatan : ''}`, auto: 'kasbon' });
    });
    setKas(null); setKJumlah(0); setKCatatan('');
  };

  const slip = (w: Worker, x: ReturnType<typeof workerUnpaid>) =>
    `*Slip Gaji ${w.nama}* (${db.settings.namaUsaha})\n` +
    (x.pcs ? `Setoran: ${x.pcs} pcs = ${rp(x.upahPcs)}\n` : '') +
    (x.hari ? `Harian: ${x.hari} hari = ${rp(x.upahHarian)}\n` : '') +
    (x.bonus ? `Bonus: ${rp(x.bonus)}\n` : '') +
    (x.kasbon ? `Potong kasbon: -${rp(Math.min(x.kasbon, x.gross))}\n` : '') +
    `*Diterima: ${rp(x.net)}*`;

  const history = [...db.payrolls].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 15);

  return (
    <div className="space-y-3">
      <Card className="!bg-brand-600 !border-brand-600 text-white">
        <div className="text-sm opacity-90">Total gaji yang harus dibayar</div>
        <div className="text-3xl font-bold">{rp(grand)}</div>
      </Card>

      {rows.length === 0 && <Empty text="Belum ada pekerja." />}
      {rows.map(({ w, u: x }) => (
        <Card key={w.id}>
          <div className="flex justify-between items-start">
            <div>
              <div className="font-bold text-lg">{w.nama}</div>
              <div className="text-xs text-slate-500">{w.bagian}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Dibayar</div>
              <div className="text-xl font-bold">{rp(x.net)}</div>
            </div>
          </div>
          {x.gross > 0 || x.kasbon > 0 ? (
            <div className="text-sm text-slate-600 mt-2 space-y-0.5">
              {x.pcs > 0 && <div className="flex justify-between"><span>Setoran {x.pcs} pcs</span><span>{rp(x.upahPcs)}</span></div>}
              {x.hari > 0 && <div className="flex justify-between"><span>Harian {x.hari} hari</span><span>{rp(x.upahHarian)}</span></div>}
              {x.bonus > 0 && <div className="flex justify-between"><span>Bonus</span><span>{rp(x.bonus)}</span></div>}
              {x.kasbon > 0 && <div className="flex justify-between text-red-600"><span>Kasbon</span><span>− {rp(x.kasbon)}</span></div>}
            </div>
          ) : <div className="text-sm text-slate-400 mt-2">Tidak ada yang perlu dibayar.</div>}
          <div className="flex gap-2 mt-3">
            <Btn variant="ok" sm className="flex-1" disabled={x.gross <= 0} onClick={() => setPay(w)}><HandCoins size={16} /> Bayar</Btn>
            <Btn variant="ghost" sm onClick={() => setKas(w)}>Kasbon</Btn>
            {w.hp && x.gross > 0 && <a href={waLink(w.hp, slip(w, x))} target="_blank" rel="noreferrer"><Btn variant="wa" sm><MessageCircle size={16} /></Btn></a>}
          </div>
        </Card>
      ))}

      <SectionTitle>Riwayat Pembayaran Terakhir</SectionTitle>
      {history.length === 0 && <Empty text="Belum ada pembayaran." />}
      {history.map((h) => (
        <div key={h.id} className="card !p-3 flex items-center gap-2">
          <div className="flex-1">
            <div className="font-bold">{db.workers.find((w) => w.id === h.workerId)?.nama}</div>
            <div className="text-xs text-slate-500">{tgl(h.tanggal)}{h.kasbon ? ` · potong kasbon ${rp(h.kasbon)}` : ''}</div>
          </div>
          <div className="font-bold">{rp(h.net)}</div>
          <button className="p-2 text-slate-400" title="Batalkan" onClick={() => undo(h.id)}><Undo2 size={18} /></button>
        </div>
      ))}

      <Modal open={!!pay} onClose={() => setPay(null)} title={`Bayar ${pay?.nama || ''}`}>
        {pay && u && (
          <>
            <div className="space-y-1 mb-4">
              <div className="flex justify-between"><span>Total upah</span><b>{rp(u.gross)}</b></div>
              {u.kasbon > 0 && <div className="flex justify-between text-red-600"><span>Potong kasbon</span><b>− {rp(Math.min(u.kasbon, u.gross))}</b></div>}
              <div className="flex justify-between text-xl border-t border-slate-200 pt-2"><b>Dibayarkan</b><b className="text-emerald-600">{rp(u.gross - Math.min(u.kasbon, u.gross))}</b></div>
            </div>
            <p className="text-sm text-slate-500 mb-3">Setelah ditandai, otomatis tercatat sebagai pengeluaran di menu Uang.</p>
            <Btn full variant="ok" onClick={doPay}>Ya, Sudah Dibayar</Btn>
          </>
        )}
      </Modal>

      <Modal open={!!kas} onClose={() => setKas(null)} title={`Kasbon ${kas?.nama || ''}`}>
        <Field label="Jumlah kasbon (Rp)"><input className="input text-xl font-bold" type="number" inputMode="numeric" value={kJumlah || ''} onChange={(e) => setKJumlah(parseInt(e.target.value) || 0)} /></Field>
        <Field label="Catatan"><input className="input" value={kCatatan} onChange={(e) => setKCatatan(e.target.value)} /></Field>
        <p className="text-sm text-slate-500 mb-3">Kasbon otomatis dipotong saat gaji berikutnya dibayar.</p>
        <Btn full onClick={saveKasbon}>Simpan Kasbon</Btn>
      </Modal>
    </div>
  );
}
