import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, FileDown, Flame, HandCoins, MessageCircle, PackageMinus, Receipt, ShoppingBag, Store,
  TrendingDown, TrendingUp, Trophy, Users, Wallet, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useDB } from '../data/store';
import { Btn, Card, PageHeader } from '../components/ui';
import TxForm from '../components/TxForm';
import TxList from '../components/TxList';
import { rp, today, tgl, waLink } from '../lib/format';
import { useImg } from '../lib/images';
import { buildReport, persenBeda, shiftPeriod, type Mode, type Slice } from '../lib/report';
import { buildReportPdf } from '../lib/reportPdf';

// ---------- Komponen kecil (besar & jelas untuk orang tua) ----------
const TONE: Record<string, string> = {
  green: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  red: 'bg-red-50 border-red-200 text-red-700',
  amber: 'bg-amber-50 border-amber-200 text-amber-800',
  slate: 'bg-slate-50 border-slate-200 text-slate-700',
};

function Tile({ icon: Icon, tone, title, value, sub, onClick }: { icon: LucideIcon; tone: keyof typeof TONE; title: string; value: string; sub?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={`rounded-2xl border p-4 flex items-center gap-3 ${TONE[tone]} ${onClick ? 'cursor-pointer active:opacity-80' : ''}`}>
      <div className="shrink-0 w-12 h-12 rounded-full bg-white/80 flex items-center justify-center"><Icon size={26} /></div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xl font-extrabold text-slate-900 break-words">{value}</div>
        {sub && <div className="text-sm text-slate-600">{sub}</div>}
      </div>
    </div>
  );
}

const Judul = ({ children, note }: { children: string; note?: string }) => (
  <div className="mt-7 mb-2 px-1">
    <h3 className="text-lg font-extrabold text-slate-800">{children}</h3>
    {note && <p className="text-sm text-slate-500">{note}</p>}
  </div>
);

const BAR_COLORS = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-lime-500', 'bg-teal-500', 'bg-sky-500', 'bg-violet-500', 'bg-slate-400'];
const BAR_COLORS_IN = ['bg-emerald-600', 'bg-emerald-500', 'bg-teal-500', 'bg-lime-500', 'bg-slate-400'];

function Rows({ data, colors, onPick, active }: { data: Slice[]; colors: string[]; onPick?: (nama: string) => void; active?: string | null }) {
  return (
    <div className="space-y-3">
      {data.map((d, i) => (
        <div key={d.nama} onClick={() => onPick?.(d.nama)} className={`rounded-xl p-2 -m-2 ${onPick ? 'cursor-pointer active:bg-slate-100' : ''} ${active === d.nama ? 'bg-slate-100 ring-2 ring-brand-500' : ''}`}>
          <div className="flex justify-between gap-2 items-baseline">
            <div className="font-bold truncate">{d.nama}</div>
            <div className="font-bold whitespace-nowrap">{rp(d.jumlah)}</div>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <div className="flex-1 h-3 rounded-full bg-slate-200 overflow-hidden">
              <div className={`h-full ${colors[Math.min(i, colors.length - 1)]}`} style={{ width: `${Math.max(2, d.pct)}%` }} />
            </div>
            <div className="w-12 text-right text-sm font-semibold text-slate-600">{d.pct}%</div>
          </div>
        </div>
      ))}
    </div>
  );
}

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

type Rank = 'nilai' | 'untung' | 'boros';

export default function Finance() {
  const { db } = useDB();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [ym, setYm] = useState(today().slice(0, 7));
  const [mode, setMode] = useState<Mode>('bulan');
  const [f, setF] = useState<'semua' | 'masuk' | 'keluar'>('semua');
  const [kat, setKat] = useState<string | null>(null);
  const [rank, setRank] = useState<Rank>('nilai');
  const [showAll, setShowAll] = useState(false);
  const [form, setForm] = useState<null | 'masuk' | 'keluar'>(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const logo = useImg(db.settings.logoId);

  useEffect(() => {
    if (sp.get('tambah')) {
      setForm('keluar');
      setSp({}, { replace: true });
    }
  }, []);

  const r = useMemo(() => buildReport(db, ym, mode), [db, ym, mode]);

  const go = (n: number) => { setYm(shiftPeriod(ym, mode, n)); setKat(null); };
  const pickMode = (m: Mode) => { setMode(m); setKat(null); };
  const pickKat = (nama: string, jenis: 'masuk' | 'keluar') => {
    const same = kat === nama && f === jenis;
    setKat(same ? null : nama);
    setF(same ? 'semua' : jenis);
    if (!same) setTimeout(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const list = r.txs.filter((t) => (f === 'semua' || t.jenis === f) && (!kat || t.kategori === kat));

  const bm = persenBeda(r.masuk, r.prevMasuk);
  const bk = persenBeda(r.keluar, r.prevKeluar);

  const ranked = [...r.ranking].sort((a, b) => (rank === 'nilai' ? b.nilai - a.nilai : rank === 'untung' ? b.untung - a.untung : b.pengeluaran - a.pengeluaran));
  const shown = showAll ? ranked : ranked.slice(0, 5);

  // ---------- Laporan PDF ----------
  const makePdf = async () => {
    const { blob, filename } = await buildReportPdf({ db, ym, mode, logo });
    return new File([blob], filename, { type: 'application/pdf' });
  };
  const savePdf = async () => {
    if (busy) return;
    setBusy(true);
    try {
      download(await makePdf());
    } catch {
      alert('Laporan gagal dibuat. Coba lagi.');
    }
    setBusy(false);
  };
  const sendWa = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const file = await makePdf();
      const text = `Laporan keuangan ${r.label}\nUang masuk ${rp(r.masuk)}\nUang keluar ${rp(r.keluar)}\nSisa uang ${rp(r.selisih)}\n\n${db.settings.namaUsaha}`;
      const n = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (n.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text });
          setBusy(false);
          return;
        } catch (e) {
          if ((e as Error).name === 'AbortError') {
            setBusy(false);
            return;
          }
        }
      }
      download(file);
      window.open(waLink('', text), '_blank');
    } catch {
      alert('Laporan gagal dibuat. Coba lagi.');
    }
    setBusy(false);
  };

  const rankSub = (p: (typeof ranked)[number]) =>
    rank === 'nilai' ? `Untung ${rp(p.untung)}` : rank === 'untung' ? `Nilai order ${rp(p.nilai)}` : `Nilai order ${rp(p.nilai)}`;
  const rankVal = (p: (typeof ranked)[number]) => (rank === 'nilai' ? p.nilai : rank === 'untung' ? p.untung : p.pengeluaran);

  return (
    <>
      <PageHeader title="Uang" />
      <div className="p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Btn variant="ok" onClick={() => setForm('masuk')} className="!py-4 !text-lg"><HandCoins size={24} /> Uang Masuk</Btn>
          <Btn onClick={() => setForm('keluar')} className="!py-4 !text-lg"><PackageMinus size={24} /> Uang Keluar</Btn>
        </div>

        {/* ---------- Pilih waktu ---------- */}
        <div className="flex gap-2">
          <button onClick={() => pickMode('bulan')} className={`chip flex-1 !py-3 !text-base ${mode === 'bulan' ? 'chip-on' : ''}`}>Per Bulan</button>
          <button onClick={() => pickMode('tahun')} className={`chip flex-1 !py-3 !text-base ${mode === 'tahun' ? 'chip-on' : ''}`}>Per Tahun</button>
        </div>
        <div className="card !p-2 flex items-center justify-between">
          <button className="p-4 rounded-xl active:bg-slate-100" onClick={() => go(-1)} aria-label="Sebelumnya"><ChevronLeft size={28} /></button>
          <div className="font-extrabold text-xl capitalize text-center">{r.label}</div>
          <button className="p-4 rounded-xl active:bg-slate-100" onClick={() => go(1)} aria-label="Berikutnya"><ChevronRight size={28} /></button>
        </div>

        {/* ---------- Ringkasan besar ---------- */}
        <Card className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center"><TrendingUp size={24} /></div>
            <div className="flex-1 text-lg font-semibold text-slate-600">Uang masuk</div>
            <div className="text-2xl font-extrabold text-emerald-600">{rp(r.masuk)}</div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-red-100 text-red-700 flex items-center justify-center"><TrendingDown size={24} /></div>
            <div className="flex-1 text-lg font-semibold text-slate-600">Uang keluar</div>
            <div className="text-2xl font-extrabold text-red-600">{rp(r.keluar)}</div>
          </div>
          <div className={`rounded-2xl p-4 flex items-center gap-3 ${r.selisih >= 0 ? 'bg-emerald-600' : 'bg-red-600'} text-white`}>
            <Wallet size={30} className="shrink-0" />
            <div className="flex-1">
              <div className="text-base font-semibold">Sisa uang</div>
              <div className="text-xs opacity-90">uang masuk dikurangi uang keluar</div>
            </div>
            <div className="text-2xl font-extrabold">{rp(r.selisih)}</div>
          </div>
          {(bm !== null || bk !== null) && (
            <div className="text-sm space-y-1 pt-1">
              {bm !== null && (
                <div className={bm >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                  Uang masuk {bm >= 0 ? 'naik' : 'turun'} {Math.abs(bm)}% dibanding {r.prevLabel}
                </div>
              )}
              {bk !== null && (
                <div className={bk > 0 ? 'text-red-700' : 'text-emerald-700'}>
                  Uang keluar {bk >= 0 ? 'naik' : 'turun'} {Math.abs(bk)}% dibanding {r.prevLabel}
                </div>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Btn variant="ghost" disabled={busy} onClick={savePdf}><FileDown size={20} /> {busy ? 'Menyiapkan...' : 'Simpan Laporan PDF'}</Btn>
            <Btn variant="wa" disabled={busy} onClick={sendWa}><MessageCircle size={20} /> Kirim WA</Btn>
          </div>
        </Card>

        {/* ---------- Hal penting ---------- */}
        {(r.keluar > 0 || r.gaji > 0) && (
          <>
            <Judul note={`Rangkuman ${r.label.toLowerCase()}`}>Hal Penting</Judul>
            <div className="space-y-3">
              {r.keluarKat[0] && (
                <Tile
                  icon={Flame} tone="red" title="Pengeluaran terbesar"
                  value={`${r.keluarKat[0].nama} · ${rp(r.keluarKat[0].jumlah)}`}
                  sub={`${r.keluarKat[0].pct}% dari semua uang keluar`}
                  onClick={() => pickKat(r.keluarKat[0].nama, 'keluar')}
                />
              )}
              <Tile
                icon={Users} tone="amber" title="Gaji karyawan dibayar" value={rp(r.gaji)}
                sub={[r.gajiList.length ? `${r.gajiList.length} orang` : 'Belum ada gaji dibayar', r.kasbon ? `kasbon ${rp(r.kasbon)}` : ''].filter(Boolean).join(' · ')}
                onClick={r.gaji ? () => pickKat('Gaji', 'keluar') : undefined}
              />
              {r.belanjaTerbesar && (
                <Tile
                  icon={ShoppingBag} tone="slate" title="Satu belanja terbesar" value={rp(r.belanjaTerbesar.jumlah)}
                  sub={`${r.belanjaTerbesar.kategori}${r.belanjaTerbesar.catatan ? ` · ${r.belanjaTerbesar.catatan}` : ''} · ${tgl(r.belanjaTerbesar.tanggal)}`}
                />
              )}
              {r.supplier[0] && (
                <Tile icon={Store} tone="slate" title="Paling banyak belanja di" value={r.supplier[0].nama} sub={rp(r.supplier[0].jumlah)} />
              )}
              {r.projectKeluar[0] && (
                <Tile icon={Trophy} tone="slate" title="Project paling banyak habis uang" value={r.projectKeluar[0].nama} sub={rp(r.projectKeluar[0].jumlah)} />
              )}
            </div>
          </>
        )}

        {/* ---------- Uang keluar per kategori ---------- */}
        <Judul note="Tekan salah satu untuk melihat catatannya">Uang Keluar untuk Apa Saja</Judul>
        <Card>
          {r.keluarKat.length ? <Rows data={r.keluarKat} colors={BAR_COLORS} onPick={(n) => pickKat(n, 'keluar')} active={f === 'keluar' ? kat : null} /> : <div className="text-slate-500 text-center py-4">Belum ada uang keluar.</div>}
        </Card>

        {/* ---------- Uang masuk ---------- */}
        <Judul>Uang Masuk dari Mana</Judul>
        <Card>
          {r.masukKat.length ? <Rows data={r.masukKat} colors={BAR_COLORS_IN} onPick={(n) => pickKat(n, 'masuk')} active={f === 'masuk' ? kat : null} /> : <div className="text-slate-500 text-center py-4">Belum ada uang masuk.</div>}
        </Card>

        {/* ---------- Gaji karyawan ---------- */}
        {r.gajiList.length > 0 && (
          <>
            <Judul note="Gaji yang sudah dibayar">Gaji Karyawan</Judul>
            <Card>
              <div className="divide-y divide-slate-100">
                {r.gajiList.map((g) => (
                  <div key={g.nama} className="py-2 flex justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{g.nama}</div>
                      {g.kasbon > 0 && <div className="text-sm text-slate-500">Upah {rp(g.gross)} · potong kasbon {rp(g.kasbon)}</div>}
                    </div>
                    <div className="font-bold whitespace-nowrap">{rp(g.net)}</div>
                  </div>
                ))}
              </div>
              <div className="flex justify-between border-t border-slate-200 mt-1 pt-2 text-lg font-extrabold">
                <span>Total dibayar</span><span>{rp(r.gajiList.reduce((a, g) => a + g.net, 0))}</span>
              </div>
            </Card>
          </>
        )}

        {/* ---------- Peringkat project ---------- */}
        {r.ranking.length > 0 && (
          <>
            <Judul note="Semua project yang sudah produksi (bukan hanya bulan ini)">Peringkat Project</Judul>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {([['nilai', 'Terbesar'], ['untung', 'Paling Untung'], ['boros', 'Paling Banyak Biaya']] as [Rank, string][]).map(([k, label]) => (
                <button key={k} onClick={() => { setRank(k); setShowAll(false); }} className={`chip !py-3 !text-base ${rank === k ? 'chip-on' : ''}`}>{label}</button>
              ))}
            </div>
            <div className="space-y-2">
              {shown.map((p, i) => (
                <Card key={p.id} onClick={() => nav(`/project/${p.id}?tab=uang`)}>
                  <div className="flex items-center gap-3">
                    <div className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center font-extrabold ${i === 0 ? 'bg-amber-400 text-white' : 'bg-slate-100 text-slate-600'}`}>{i + 1}</div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold truncate">{p.nama}</div>
                      <div className="text-sm text-slate-500">{rankSub(p)}</div>
                    </div>
                    <div className={`font-extrabold text-right ${rank === 'untung' && rankVal(p) < 0 ? 'text-red-600' : rank === 'untung' ? 'text-emerald-600' : ''}`}>
                      {rp(rankVal(p))}
                      {rank === 'untung' && <div className="text-xs font-normal">{p.margin}%</div>}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
            {ranked.length > 5 && (
              <Btn full variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? 'Tampilkan 5 teratas saja' : `Lihat semua (${ranked.length} project)`}</Btn>
            )}
          </>
        )}

        {/* ---------- Tagihan belum lunas ---------- */}
        {r.piutang.length > 0 && (
          <>
            <Judul note="Uang pelanggan yang belum dibayar">Tagihan Belum Lunas</Judul>
            <Tile icon={Receipt} tone="red" title="Total belum dibayar pelanggan" value={rp(r.piutangTotal)} sub={`${r.piutang.length} project`} />
            <div className="space-y-2">
              {r.piutang.map((x) => (
                <Card key={x.id} onClick={() => nav(`/project/${x.id}?tab=uang`)}>
                  <div className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{x.nama}</div>
                      <div className="text-sm text-slate-500">{x.pelanggan}</div>
                    </div>
                    <div className="font-extrabold text-red-600 whitespace-nowrap">{rp(x.sisa)}</div>
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}

        {/* ---------- Catatan uang ---------- */}
        <div ref={listRef} className="scroll-mt-20" />
        <Judul note={`Semua catatan ${r.label.toLowerCase()}`}>Catatan Uang</Judul>
        <div className="flex gap-2 flex-wrap">
          {(['semua', 'masuk', 'keluar'] as const).map((x) => (
            <button key={x} onClick={() => { setF(x); setKat(null); }} className={`chip capitalize !py-3 !text-base ${f === x && !kat ? 'chip-on' : ''}`}>{x}</button>
          ))}
          {kat && (
            <button onClick={() => { setKat(null); setF('semua'); }} className="chip chip-on !py-3 !text-base flex items-center gap-1">
              {kat} <X size={16} />
            </button>
          )}
        </div>
        <TxList txs={list} />
      </div>
      <TxForm open={!!form} onClose={() => setForm(null)} jenis={form || 'keluar'} />
    </>
  );
}
