import { useNavigate } from 'react-router-dom';
import { MessageCircle, Trash2 } from 'lucide-react';
import { useDB } from '../../data/store';
import { Badge, Btn, Card, CommitInput, Field } from '../../components/ui';
import CustomerPicker from '../../components/CustomerPicker';
import { STATUS_LABEL, STATUS_TONE } from '../Projects';
import { delImg } from '../../lib/images';
import { tgl, waLink } from '../../lib/format';
import type { Project, ProjectStatus } from '../../types';

export default function InfoTab({ p }: { p: Project }) {
  const { db, mutate, can, whenSaved } = useDB();
  const nav = useNavigate();
  const c = db.customers.find((c) => c.id === p.customerId);
  const set = (fn: (x: Project) => void) => mutate((d) => void fn(d.projects.find((x) => x.id === p.id)!));

  const del = async () => {
    if (!window.confirm(`HAPUS project "${p.nama}" beserta semua datanya? Tidak bisa dikembalikan.`)) return;
    const paths = p.gambar.map((g) => g.id);
    mutate((d) => {
      d.projects = d.projects.filter((x) => x.id !== p.id);
      d.shipments = d.shipments.filter((s) => s.projectId !== p.id);
      d.setoran = d.setoran.filter((s) => s.projectId !== p.id);
      d.txs = d.txs.filter((t) => t.projectId !== p.id);
      // absen yang biayanya dikaitkan ke project ini: lepaskan kaitannya (catatan absennya tetap ada)
      d.absen.forEach((a) => { if (a.projectId === p.id) a.projectId = undefined; });
    });
    nav('/project', { replace: true });
    // file gambar baru dihapus dari Storage setelah project benar-benar terhapus di server
    if (await whenSaved()) paths.forEach((x) => delImg(x));
  };

  // Hanya boss (owner/admin) yang boleh mengubah info project (sama dengan RLS projects_write).
  // Produksi & potong hanya membaca.
  if (!can.manage) {
    return (
      <div className="space-y-4">
        <Card>
          <div className="mb-3"><Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge></div>
          <div className="text-xs font-bold text-slate-500">Nama project</div>
          <div className="font-bold text-lg mb-3">{p.nama}</div>
          <div className="text-xs font-bold text-slate-500">Deadline</div>
          <div className="font-semibold mb-3">{p.deadline ? tgl(p.deadline) : '—'}</div>
          <div className="text-xs font-bold text-slate-500">Catatan penting untuk semua tim</div>
          <div className="whitespace-pre-wrap">{p.catatan || '—'}</div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <Field label="Status project">
          <div className="grid grid-cols-2 gap-2">
            {(['penawaran', 'produksi', 'selesai', 'batal'] as ProjectStatus[]).map((s) => (
              <button key={s} disabled={!can.manage && s === 'batal'} onClick={() => set((x) => (x.status = s))} className={`chip py-3 ${p.status === s ? 'chip-on' : ''}`}>{STATUS_LABEL[s]}</button>
            ))}
          </div>
        </Field>
        <Field label="Nama project"><CommitInput value={p.nama} onCommit={(v) => set((x) => (x.nama = v))} /></Field>
        <Field label="Deadline"><input type="date" className="input" value={p.deadline} onChange={(e) => set((x) => (x.deadline = e.target.value))} /></Field>
        {can.money && <Field label="Pelanggan"><CustomerPicker value={p.customerId} onChange={(id) => set((x) => (x.customerId = id))} /></Field>}
        <Field label="Catatan penting untuk semua tim"><CommitInput multiline value={p.catatan} onCommit={(v) => set((x) => (x.catatan = v))} /></Field>
      </Card>

      {c && can.money && (
        <Card>
          <div className="font-bold">{c.nama}</div>
          <div className="text-sm text-slate-600">{c.alamat}</div>
          <div className="text-sm text-slate-600 mb-2">{c.hp}</div>
          {c.hp && (
            <a href={waLink(c.hp, `Halo ${c.nama}, terkait project ${p.nama}...`)} target="_blank" rel="noreferrer">
              <Btn variant="wa" full><MessageCircle size={20} /> Chat WhatsApp</Btn>
            </a>
          )}
        </Card>
      )}

      {can.isOwner && <Btn variant="danger" full onClick={del}><Trash2 size={18} /> Hapus Project</Btn>}
    </div>
  );
}
