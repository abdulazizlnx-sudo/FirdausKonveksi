import { useState } from 'react';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { useDB } from '../../data/store';
import { Btn, Empty, Field, Modal } from '../../components/ui';
import { addDays, hariTgl, today, uid } from '../../lib/format';
import type { Absen as AbsenT, Worker } from '../../types';

const OPSI: { key: AbsenT['status']; label: string; on: string }[] = [
  { key: 'hadir', label: 'Hadir', on: 'bg-emerald-600 text-white border-emerald-600' },
  { key: 'setengah', label: '½ Hari', on: 'bg-amber-500 text-white border-amber-500' },
  { key: 'tidak', label: 'Tidak', on: 'bg-red-500 text-white border-red-500' },
];

export default function Absen() {
  const { db, mutate, can } = useDB();
  const [tgl, setTgl] = useState(today());
  const [all, setAll] = useState(false);
  const [detail, setDetail] = useState<Worker | null>(null);

  const workers = db.workers.filter((w) => w.aktif && (all || w.skema !== 'pcs'));
  const rec = (wid: string) => db.absen.find((a) => a.workerId === wid && a.tanggal === tgl);

  const setStatus = (wid: string, status: AbsenT['status']) =>
    mutate((d) => {
      const a = d.absen.find((x) => x.workerId === wid && x.tanggal === tgl);
      if (a) {
        if (!a.payrollId) a.status = status;
      } else d.absen.push({ id: uid(), workerId: wid, tanggal: tgl, status, bonus: 0 });
    });

  const semuaHadir = () =>
    mutate((d) => {
      for (const w of workers) if (!d.absen.find((x) => x.workerId === w.id && x.tanggal === tgl)) d.absen.push({ id: uid(), workerId: w.id, tanggal: tgl, status: 'hadir', bonus: 0 });
    });

  const hadir = workers.filter((w) => rec(w.id)?.status === 'hadir').length;
  const setengah = workers.filter((w) => rec(w.id)?.status === 'setengah').length;
  const belum = workers.filter((w) => !rec(w.id)).length;
  const dRec = detail ? rec(detail.id) : undefined;

  return (
    <div className="space-y-3">
      <div className="card !p-2 flex items-center justify-between">
        <button className="p-3 rounded-xl active:bg-slate-100" onClick={() => setTgl(addDays(-1, tgl))}><ChevronLeft /></button>
        <div className="text-center">
          <div className="font-bold">{hariTgl(tgl)}</div>
          {tgl !== today() && <button className="text-sm text-brand-600 font-semibold" onClick={() => setTgl(today())}>Kembali ke hari ini</button>}
        </div>
        <button className="p-3 rounded-xl active:bg-slate-100" onClick={() => setTgl(addDays(1, tgl))}><ChevronRight /></button>
      </div>

      <div className="flex gap-2">
        <Btn variant="ok" className="flex-1" onClick={semuaHadir} disabled={belum === 0}>Semua Hadir ({belum} belum dicatat)</Btn>
      </div>

      {workers.length === 0 && <Empty text="Tidak ada pekerja harian. Aktifkan 'Tampilkan semua'." />}
      {workers.map((w) => {
        const a = rec(w.id);
        const locked = !!a?.payrollId;
        return (
          <div key={w.id} className="card !p-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="font-bold text-lg leading-tight">{w.nama}</div>
                <div className="text-xs text-slate-500">{w.bagian}{a?.bonus ? ` · bonus ${a.bonus.toLocaleString('id-ID')}` : ''}{a?.projectId ? ` · ${db.projects.find((p) => p.id === a.projectId)?.kode}` : ''}</div>
              </div>
              {locked ? <span className="text-xs text-slate-500 flex items-center gap-1"><Lock size={14} /> sudah dibayar</span> : a && can.wages && <button className="text-sm text-brand-600 font-semibold" onClick={() => setDetail(w)}>Bonus / Project</button>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {OPSI.map((o) => (
                <button key={o.key} disabled={locked} onClick={() => setStatus(w.id, o.key)}
                  className={`rounded-xl border-2 py-3 font-bold disabled:opacity-60 ${a?.status === o.key ? o.on : 'bg-white border-slate-300 text-slate-700'}`}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      <label className="flex items-center gap-3 px-1 text-sm text-slate-600">
        <input type="checkbox" className="w-5 h-5" checked={all} onChange={(e) => setAll(e.target.checked)} /> Tampilkan semua pekerja (termasuk borongan)
      </label>
      <div className="text-center text-sm text-slate-500">Hadir {hadir} · ½ hari {setengah} · belum dicatat {belum}</div>

      <Modal open={!!detail && !!dRec} onClose={() => setDetail(null)} title={detail ? `Bonus / Project: ${detail.nama}` : ''}>
        {detail && dRec && (
          <>
            <Field label="Bonus / lembur hari ini (Rp)">
              <input className="input" type="number" inputMode="numeric" value={dRec.bonus || ''} placeholder="0"
                onChange={(e) => mutate((d) => void (d.absen.find((x) => x.id === dRec.id)!.bonus = parseInt(e.target.value) || 0))} />
            </Field>
            <Field label="Biaya hari ini masuk ke project" hint="Kosongkan jika biaya umum">
              <select className="input" value={dRec.projectId || ''} onChange={(e) => mutate((d) => void (d.absen.find((x) => x.id === dRec.id)!.projectId = e.target.value || undefined))}>
                <option value="">— Biaya umum —</option>
                {db.projects.filter((p) => p.status === 'produksi').map((p) => <option key={p.id} value={p.id}>{p.kode} · {p.nama}</option>)}
              </select>
            </Field>
            <Btn full onClick={() => setDetail(null)}>Selesai</Btn>
          </>
        )}
      </Modal>
    </div>
  );
}
