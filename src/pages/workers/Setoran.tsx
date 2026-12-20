import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useDB } from '../../data/store';
import { Badge, Btn, Empty, Field, Modal, SizeGrid } from '../../components/ui';
import { hariTgl, rp, sizesText, today, uid } from '../../lib/format';
import { sumSizes } from '../../lib/calc';
import type { SizeMap } from '../../types';

export default function Setoran() {
  const { db, mutate, can } = useDB();
  const [open, setOpen] = useState(false);
  const [workerId, setWorkerId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [itemId, setItemId] = useState('');
  const [tanggal, setTanggal] = useState(today());
  const [sizes, setSizes] = useState<SizeMap>({});
  const [tarif, setTarif] = useState(0);

  const project = db.projects.find((p) => p.id === projectId);
  const item = project?.items.find((i) => i.id === itemId);
  const workers = db.workers.filter((w) => w.aktif && w.skema !== 'harian');

  // Sisa yang boleh disetor per ukuran = order - setoran sebelumnya (bagian kerja yang sama)
  const bagian = db.workers.find((w) => w.id === workerId)?.bagian;
  const sisa: Record<string, number> = {};
  if (item) {
    for (const s of Object.keys(item.sizes)) {
      const sudah = db.setoran
        .filter((x) => x.projectId === projectId && x.itemId === itemId && (!bagian || db.workers.find((w) => w.id === x.workerId)?.bagian === bagian))
        .reduce((a, x) => a + (x.sizes[s] || 0), 0);
      sisa[s] = Math.max(0, item.sizes[s] - sudah);
    }
  }

  const lastTarif = (wid: string, iid?: string) => {
    const mine = db.setoran.filter((s) => s.workerId === wid && (!iid || s.itemId === iid)).sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    return mine[0]?.tarif ?? db.workers.find((w) => w.id === wid)?.tarifPcs ?? 0;
  };

  const start = () => {
    setWorkerId(''); setProjectId(''); setItemId(''); setSizes({}); setTarif(0); setTanggal(today());
    setOpen(true);
  };
  const pickWorker = (id: string) => {
    setWorkerId(id); setTarif(lastTarif(id, itemId));
    setSizes((s) => Object.fromEntries(Object.keys(s).map((k) => [k, 0]))); // ganti tukang -> hitung ulang sisa, kosongkan isian
  };
  const pickProject = (id: string) => { setProjectId(id); setItemId(''); setSizes({}); };
  const pickItem = (id: string) => {
    setItemId(id);
    const it = project?.items.find((i) => i.id === id);
    setSizes(Object.fromEntries(Object.keys(it?.sizes || {}).map((k) => [k, 0])));
    if (workerId) setTarif(lastTarif(workerId, id));
  };

  const save = () => {
    if (!workerId || !projectId || !itemId) return alert('Pilih tukang, project, dan barang dulu');
    if (sumSizes(sizes) <= 0) return alert('Isi jumlah yang disetor minimal 1 pcs');
    if (Object.keys(sizes).some((s) => (sizes[s] || 0) > (sisa[s] ?? 0))) return alert('Ada ukuran yang melebihi sisa. Periksa lagi jumlahnya.');
    mutate((d) => void d.setoran.push({ id: uid(), workerId, projectId, itemId, tanggal, sizes, tarif }));
    setOpen(false);
  };

  const del = (id: string) => {
    if (window.confirm('Hapus catatan setoran ini?')) mutate((d) => void (d.setoran = d.setoran.filter((s) => s.id !== id)));
  };

  const recent = [...db.setoran].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 60);
  const groups = recent.reduce<Record<string, typeof recent>>((acc, s) => ((acc[s.tanggal] ||= []).push(s), acc), {});

  return (
    <div className="space-y-3">
      <Btn full onClick={start}><Plus size={20} /> Catat Setoran Baru</Btn>
      {recent.length === 0 && <Empty text="Belum ada setoran." />}
      {Object.entries(groups).map(([tgl, list]) => (
        <div key={tgl}>
          <div className="text-sm font-bold text-slate-500 mb-1 px-1">{hariTgl(tgl)}</div>
          <div className="space-y-2">
            {list.map((s) => {
              const w = db.workers.find((w) => w.id === s.workerId);
              const p = db.projects.find((p) => p.id === s.projectId);
              const it = p?.items.find((i) => i.id === s.itemId);
              const q = sumSizes(s.sizes);
              return (
                <div key={s.id} className="card !p-3">
                  <div className="flex justify-between gap-2">
                    <div className="font-bold">{w?.nama}</div>
                    <div className="font-bold">{q} pcs</div>
                  </div>
                  <div className="text-sm text-slate-600">{p?.kode} · {it?.nama}</div>
                  <div className="text-xs font-mono text-slate-500">{sizesText(s.sizes)}</div>
                  <div className="flex justify-between items-center mt-1">
                    <div className="text-sm">{can.wages ? `${rp(s.tarif)}/pcs = ${rp(q * s.tarif)}` : ''}</div>
                    <div className="flex items-center gap-2">
                      {s.payrollId ? <Badge tone="green">Sudah dibayar</Badge> : <Badge tone="yellow">Belum dibayar</Badge>}
                      {!s.payrollId && <button className="p-1 text-slate-400" onClick={() => del(s.id)}><Trash2 size={18} /></button>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <Modal open={open} onClose={() => setOpen(false)} title="Catat Setoran">
        <Field label="Tukang">
          <select className="input" value={workerId} onChange={(e) => pickWorker(e.target.value)}>
            <option value="">— Pilih tukang —</option>
            {workers.map((w) => <option key={w.id} value={w.id}>{w.nama} ({w.bagian})</option>)}
          </select>
        </Field>
        <Field label="Project">
          <select className="input" value={projectId} onChange={(e) => pickProject(e.target.value)}>
            <option value="">— Pilih project —</option>
            {db.projects.filter((p) => p.status === 'produksi').map((p) => <option key={p.id} value={p.id}>{p.kode} · {p.nama}</option>)}
          </select>
        </Field>
        {project && (
          <Field label="Barang">
            <select className="input" value={itemId} onChange={(e) => pickItem(e.target.value)}>
              <option value="">— Pilih barang —</option>
              {project.items.map((i) => <option key={i.id} value={i.id}>{i.nama} {i.warna && `· ${i.warna}`}</option>)}
            </select>
          </Field>
        )}
        {item && (
          <>
            <Field label="Jumlah disetor per ukuran"><SizeGrid sizes={sizes} onChange={setSizes} limits={sisa} /><div className="text-sm font-bold mt-2">Total: {sumSizes(sizes)} pcs</div></Field>
            {can.wages && (
              <Field label="Tarif per pcs (Rp)" hint={sumSizes(sizes) ? `Upah: ${rp(sumSizes(sizes) * tarif)}` : undefined}>
                <input className="input" type="number" inputMode="numeric" value={tarif || ''} onChange={(e) => setTarif(parseInt(e.target.value) || 0)} />
              </Field>
            )}
            <Field label="Tanggal"><input type="date" className="input" value={tanggal} onChange={(e) => setTanggal(e.target.value)} /></Field>
          </>
        )}
        <Btn full onClick={save}>Simpan Setoran</Btn>
      </Modal>
    </div>
  );
}
