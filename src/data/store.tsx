import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DB, Role } from '../types';
import { useAuth } from '../auth';
import { supabase } from '../lib/supabase';
import { clearImgCache } from '../lib/images';
import { diffRows, emptyDB, emptyDiff, fixDB, flushDiff, friendly, hasChanges, loadDB, mergeDiff, toRows, type Diff, type RowSet } from './sync';

// ============================================================
// STORE: seluruh data tetap satu objek DB di memori (halaman memakai useDB() + mutate(d => ...)),
// tetapi sumber kebenarannya sekarang SUPABASE.
//
// - Saat aplikasi dibuka: data dibaca dari Supabase (hanya tabel yang boleh dibaca perannya).
// - mutate(): tampilan langsung berubah (optimistic), selisihnya dikirim ke Supabase di belakang layar
//   (digabung per ~0,4 detik). Kalau gagal: muncul pesan merah dan data dimuat ulang dari server.
// - Data dari HP lain ikut diambil: tiap 20 detik, saat aplikasi dibuka lagi, dan saat sinyal kembali.
// ============================================================

// Hak akses per peran
export function permsFor(r: Role) {
  const boss = r === 'owner' || r === 'admin';
  return {
    money: boss, // lihat harga, tagihan, keuangan
    wages: boss, // lihat tarif & gaji pekerja
    manage: boss, // pengaturan, hapus data penting
    workers: r !== 'potong', // menu Pekerja (absen, setoran)
    customers: r !== 'potong', // data pelanggan (nama, HP, alamat): boss + produksi (sama dengan RLS customers_select)
    suppliers: boss, // data supplier: boss saja (sama dengan RLS suppliers_all)
    documents: r !== 'potong', // halaman dokumen (quotation/invoice/surat jalan)
    onlyCut: r === 'potong', // hanya lihat bagian potong
    isOwner: r === 'owner',
  };
}
export type Perms = ReturnType<typeof permsFor>;

export type NoKind = 'P' | 'QT' | 'INV' | 'SJ';

interface Ctx {
  db: DB;
  mutate: <T>(fn: (d: DB) => T) => T;
  role: Role; // dari akun yang login (tabel profiles), tidak bisa diganti manual
  can: Perms;
  replaceDB: (d: DB) => void; // dipakai Pulihkan Backup
  reload: () => Promise<boolean>; // baca ulang dari server
  whenSaved: () => Promise<boolean>; // selesai ketika semua perubahan sudah tersimpan di server (false = gagal)
  nextNo: (kind: NoKind) => Promise<string>; // nomor dokumen dari server (P-2026-001, QT-, INV-, SJ-)
}

const C = createContext<Ctx>(null as unknown as Ctx);
export const useDB = () => useContext(C);

function Center({ children }: { children: ReactNode }) {
  return <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 text-center">{children}</div>;
}

export function DBProvider({ children }: { children: ReactNode }) {
  const { profile, signOut } = useAuth();
  const role: Role = profile!.role; // AuthGate memastikan profile sudah ada
  const can = useMemo(() => permsFor(role), [role]);
  const boss = can.manage;
  const staff = role !== 'potong';

  const [db, setDb] = useState<DB | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [sync, setSync] = useState<{ saving: boolean; error: string | null }>({ saving: false, error: null });

  const ref = useRef<DB>(emptyDB()); // data terkini di memori
  const rows = useRef<RowSet>(toRows(ref.current, boss)); // baris tabel dari data terkini
  const acc = useRef<Diff>(emptyDiff()); // perubahan yang belum terkirim
  const timer = useRef<number | undefined>(undefined);
  const flushing = useRef(false);
  const waiters = useRef<((ok: boolean) => void)[]>([]);

  const busy = () => flushing.current || hasChanges(acc.current);

  // ---------- baca dari server ----------
  const reload = useCallback(
    async (silent = false): Promise<boolean> => {
      if (busy()) return false; // masih ada perubahan yang belum terkirim: jangan ditimpa
      try {
        const d = await loadDB(boss, staff);
        if (busy()) return false;
        const nr = toRows(d, boss);
        // polling diam-diam: tampilan hanya diperbarui jika memang ada perbedaan dengan data di layar
        if (!silent || hasChanges(diffRows(rows.current, nr)) || hasChanges(diffRows(nr, rows.current))) {
          ref.current = d;
          rows.current = nr;
          setDb(d);
        }
        setLoadErr(null);
        return true;
      } catch (e) {
        if (!silent) {
          setLoadErr('Gagal memuat data: ' + friendly(e));
          setSync((s) => ({ ...s, error: 'Gagal memuat data: ' + friendly(e) }));
        }
        return false;
      }
    },
    [boss, staff]
  );

  useEffect(() => {
    reload();
    const tick = () => document.visibilityState === 'visible' && void reload(true);
    const iv = window.setInterval(tick, 20000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('online', tick);
    return () => {
      window.clearInterval(iv);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('online', tick);
      clearImgCache();
    };
  }, [reload]);

  // Peringatan jika menutup halaman saat masih ada yang belum tersimpan
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (busy()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, []);

  // ---------- tulis ke server ----------
  const run = async () => {
    window.clearTimeout(timer.current);
    if (flushing.current) return; // putaran yang sedang jalan akan mengambil perubahan baru juga
    flushing.current = true;
    let ok = true;
    try {
      while (hasChanges(acc.current)) {
        const d = acc.current;
        acc.current = emptyDiff();
        await flushDiff(d);
      }
    } catch (e) {
      ok = false;
      acc.current = emptyDiff();
      setSync({ saving: false, error: 'Gagal menyimpan: ' + friendly(e) });
    }
    flushing.current = false;
    if (ok) setSync((s) => ({ saving: false, error: s.error }));
    waiters.current.splice(0).forEach((w) => w(ok));
    if (!ok) await reload(); // samakan lagi dengan server
  };

  const schedule = (delay = 400) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(run, delay);
  };

  const commit = (next: DB) => {
    const nr = toRows(next, boss);
    mergeDiff(acc.current, diffRows(rows.current, nr));
    ref.current = next;
    rows.current = nr;
    setDb(next);
    if (hasChanges(acc.current)) {
      setSync((s) => ({ ...s, saving: true }));
      schedule();
    }
  };

  const mutate = <T,>(fn: (d: DB) => T): T => {
    const d = structuredClone(ref.current);
    const result = fn(d);
    commit(d);
    return result;
  };

  const whenSaved = () =>
    new Promise<boolean>((resolve) => {
      if (!busy()) return resolve(true);
      waiters.current.push(resolve);
      void run();
    });

  const nextNo = async (kind: NoKind) => {
    const { data, error } = await supabase.rpc('next_no', { kind });
    if (error) throw new Error(friendly(error));
    return data as string;
  };

  // ---------- tampilan ----------
  if (!db) {
    return (
      <Center>
        {loadErr ? (
          <div className="card max-w-sm space-y-3">
            <div className="font-bold text-lg">Data belum bisa dimuat</div>
            <p className="text-sm text-slate-600">{loadErr}</p>
            <button className="btn btn-primary w-full" onClick={() => { setLoadErr(null); void reload(); }}>Coba Lagi</button>
            <button className="btn btn-ghost w-full" onClick={signOut}>Keluar</button>
          </div>
        ) : (
          <div className="text-slate-500">Memuat data...</div>
        )}
      </Center>
    );
  }

  const value: Ctx = {
    db,
    mutate,
    role,
    can,
    replaceDB: (d) => commit(fixDB(d)),
    reload: () => reload(),
    whenSaved,
    nextNo,
  };

  return (
    <C.Provider value={value}>
      {children}
      {sync.error ? (
        <div className="fixed top-0 inset-x-0 z-[60] bg-red-600 text-white text-sm px-3 py-2 flex items-center gap-3 no-print">
          <span className="flex-1">{sync.error}</span>
          <button className="font-bold underline shrink-0" onClick={() => { setSync((s) => ({ ...s, error: null })); void reload(); }}>Muat ulang</button>
        </div>
      ) : (
        sync.saving && (
          <div className="fixed top-2 right-2 z-[60] bg-slate-800/90 text-white text-xs font-semibold rounded-full px-3 py-1 no-print">Menyimpan...</div>
        )
      )}
    </C.Provider>
  );
}
