import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CalendarCheck, HandCoins, PackagePlus, Plus, Receipt, Wallet2 } from 'lucide-react';
import { useDB } from '../data/store';
import { Badge, Card, PageHeader, SectionTitle, Bar } from '../components/ui';
import { daysLeft, hariTgl, rp, today, tgl } from '../lib/format';
import { progressPct, projectPaid, projectTotal, workerUnpaid } from '../lib/calc';

export default function Beranda() {
  const { db, can, role } = useDB();
  const nav = useNavigate();

  const aktif = db.projects.filter((p) => p.status === 'produksi');
  const penawaran = db.projects.filter((p) => p.status === 'penawaran');
  const mendesak = aktif.filter((p) => daysLeft(p.deadline) <= 5).sort((a, b) => a.deadline.localeCompare(b.deadline));

  const piutang = db.projects
    .filter((p) => p.status === 'produksi' || p.status === 'selesai')
    .map((p) => ({ p, sisa: projectTotal(p) - projectPaid(db, p.id) }))
    .filter((x) => x.sisa > 0);
  const totalPiutang = piutang.reduce((a, x) => a + x.sisa, 0);
  const totalGaji = db.workers.reduce((a, w) => a + workerUnpaid(db, w).net, 0);

  const quick = [
    can.money && { label: 'Project Baru', icon: Plus, to: '/project/baru', cls: 'bg-brand-600 text-white' },
    can.workers && { label: 'Catat Absen', icon: CalendarCheck, to: '/pekerja?tab=absen', cls: 'bg-emerald-600 text-white' },
    can.workers && { label: 'Catat Setoran', icon: PackagePlus, to: '/pekerja?tab=setoran', cls: 'bg-amber-500 text-white' },
    can.money && { label: 'Catat Uang', icon: Receipt, to: '/uang?tambah=1', cls: 'bg-slate-700 text-white' },
  ].filter(Boolean) as { label: string; icon: any; to: string; cls: string }[];

  return (
    <>
      <PageHeader title="Firdaus Konveksi" sub={hariTgl(today())} />
      <div className="p-4">
        {quick.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {quick.map(({ label, icon: Icon, to, cls }) => (
              <button key={label} onClick={() => nav(to)} className={`${cls} rounded-2xl p-4 flex flex-col items-start gap-2 active:scale-[.98] transition`}>
                <Icon size={28} />
                <span className="font-bold text-lg leading-tight">{label}</span>
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 mt-4">
          <Card onClick={() => nav('/project')}>
            <div className="text-sm text-slate-500">Sedang Produksi</div>
            <div className="text-3xl font-bold">{aktif.length}</div>
            <div className="text-xs text-slate-500">{penawaran.length} masih penawaran</div>
          </Card>
          {can.money ? (
            <Card onClick={() => nav('/uang')}>
              <div className="text-sm text-slate-500">Tagihan Belum Lunas</div>
              <div className="text-xl font-bold text-red-600">{rp(totalPiutang)}</div>
              <div className="text-xs text-slate-500">{piutang.length} project</div>
            </Card>
          ) : (
            <Card>
              <div className="text-sm text-slate-500">Peran Anda</div>
              <div className="text-xl font-bold capitalize">{role}</div>
            </Card>
          )}
        </div>
        {can.wages && (
          <Card className="mt-3" onClick={() => nav('/pekerja?tab=gaji')}>
            <div className="flex items-center gap-3">
              <HandCoins className="text-amber-500" size={30} />
              <div className="flex-1">
                <div className="text-sm text-slate-500">Gaji Pekerja Belum Dibayar</div>
                <div className="text-xl font-bold">{rp(totalGaji)}</div>
              </div>
            </div>
          </Card>
        )}

        <SectionTitle>
          <span className="flex items-center gap-2"><AlertTriangle size={18} className="text-amber-500" /> Perlu Perhatian (deadline ≤ 5 hari)</span>
        </SectionTitle>
        {mendesak.length === 0 ? (
          <Card><p className="text-slate-500 text-center">Tidak ada yang mendesak 👍</p></Card>
        ) : (
          <div className="space-y-2">
            {mendesak.map((p) => {
              const d = daysLeft(p.deadline);
              return (
                <Card key={p.id} onClick={() => nav(`/project/${p.id}?tab=produksi`)}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold">{p.nama}</div>
                    <Badge tone={d < 0 ? 'red' : d <= 2 ? 'red' : 'yellow'}>{d < 0 ? `Telat ${-d} hari` : d === 0 ? 'Hari ini' : `${d} hari lagi`}</Badge>
                  </div>
                  <div className="text-sm text-slate-500 mb-2">{p.kode} · deadline {tgl(p.deadline)}</div>
                  <Bar pct={progressPct(p)} tone={progressPct(p) >= 100 ? 'green' : 'blue'} />
                  <div className="text-xs text-slate-500 mt-1">Selesai finishing {progressPct(p)}%</div>
                </Card>
              );
            })}
          </div>
        )}

        {can.money && piutang.length > 0 && (
          <>
            <SectionTitle><span className="flex items-center gap-2"><Wallet2 size={18} className="text-red-500" /> Belum Lunas</span></SectionTitle>
            <div className="space-y-2">
              {piutang.slice(0, 5).map(({ p, sisa }) => (
                <Card key={p.id} onClick={() => nav(`/project/${p.id}?tab=uang`)}>
                  <div className="flex justify-between gap-2">
                    <div className="font-bold truncate">{p.nama}</div>
                    <div className="font-bold text-red-600">{rp(sisa)}</div>
                  </div>
                  <div className="text-sm text-slate-500">{db.customers.find((c) => c.id === p.customerId)?.nama}</div>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
