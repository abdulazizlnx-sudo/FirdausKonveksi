import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Check, Copy, KeyRound, Plus, Power, RefreshCw, UserCog } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { callAccounts, randomPin, type ManagedRole } from '../../lib/accounts';
import { useAuth, type Profile } from '../../auth';
import { Badge, Btn, Card, Empty, Field, Modal, PageHeader } from '../../components/ui';
import type { Role } from '../../types';

const ROLE_LABEL: Record<Role, string> = { owner: 'Pemilik', admin: 'Admin', produksi: 'Produksi', potong: 'Potong' };
const ROLE_TONE: Record<Role, 'blue' | 'green' | 'yellow' | 'gray'> = { owner: 'blue', admin: 'green', produksi: 'yellow', potong: 'gray' };
const ROLE_DESC: Record<ManagedRole, string> = {
  admin: 'Boleh semua seperti pemilik: harga, uang, gaji. Hanya tidak bisa kelola akun.',
  produksi: 'Lihat project tanpa harga, catat absen, setoran, dan surat jalan. Tanpa menu Uang.',
  potong: 'Hanya lihat project dan gambar pola, lalu catat tahap Potong.',
};
const MANAGED: ManagedRole[] = ['admin', 'produksi', 'potong'];

const onlyDigits = (s: string) => s.replace(/\D/g, '').slice(0, 6);

function PinField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="PIN (6 angka)" hint="Dipakai untuk masuk. Catat dan berikan ke orangnya.">
      <div className="flex gap-2">
        <input
          className="input flex-1 tracking-widest text-xl font-bold"
          inputMode="numeric" maxLength={6} placeholder="••••••"
          value={value} onChange={(e) => onChange(onlyDigits(e.target.value))}
        />
        <Btn variant="ghost" onClick={() => onChange(randomPin())}>
          <RefreshCw size={18} /> Acak
        </Btn>
      </div>
    </Field>
  );
}

function RoleChips({ value, onChange }: { value: ManagedRole; onChange: (r: ManagedRole) => void }) {
  return (
    <Field label="Peran" hint={ROLE_DESC[value]}>
      <div className="flex flex-wrap gap-2">
        {MANAGED.map((r) => (
          <button key={r} type="button" onClick={() => onChange(r)} className={`chip ${value === r ? 'chip-on' : ''}`}>
            {ROLE_LABEL[r]}
          </button>
        ))}
      </div>
    </Field>
  );
}

export default function KelolaAkun() {
  const { profile: me } = useAuth();
  const [list, setList] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = list.find((p) => p.id === editingId) ?? null; // selalu data terbaru dari daftar

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('id,username,nama,role,aktif')
      .order('created_at', { ascending: true });
    if (error) setLoadErr('Gagal memuat daftar akun: ' + error.message);
    else {
      setLoadErr('');
      setList(data as Profile[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (me && me.role !== 'owner') return <Navigate to="/lainnya" />;

  return (
    <>
      <PageHeader
        title="Kelola Akun" sub="Buat akun untuk admin, produksi, potong" back="/lainnya"
        right={<Btn sm onClick={() => setAdding(true)}><Plus size={18} /> Tambah</Btn>}
      />
      <div className="p-4 space-y-3">
        {loadErr && <div className="rounded-xl bg-red-50 text-red-700 p-3 text-sm">{loadErr}</div>}
        {loading && <Empty text="Memuat..." />}
        {!loading && list.length === 0 && !loadErr && <Empty text="Belum ada akun." />}

        {list.map((p) => (
          <Card key={p.id} onClick={() => setEditingId(p.id)} className={p.aktif ? '' : 'opacity-60'}>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-xl shrink-0">
                {p.nama.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-lg truncate">{p.nama}{p.id === me?.id ? ' (Anda)' : ''}</div>
                <div className="text-sm text-slate-500 truncate">{p.username}</div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge tone={ROLE_TONE[p.role]}>{ROLE_LABEL[p.role]}</Badge>
                {!p.aktif && <Badge tone="red">Nonaktif</Badge>}
              </div>
            </div>
          </Card>
        ))}

        <p className="text-xs text-slate-500 px-1 pt-2">
          Tukang jahit tidak perlu akun. Mereka dicatat oleh produksi atau admin di menu Pekerja.
        </p>
      </div>

      <AddModal open={adding} onClose={() => setAdding(false)} onDone={load} />
      <EditModal key={editing?.id} acc={editing} isSelf={editing?.id === me?.id} onClose={() => setEditingId(null)} onDone={load} />
    </>
  );
}

// ---------------------------------------------------------------- Tambah akun
function AddModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [nama, setNama] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<ManagedRole>('produksi');
  const [pin, setPin] = useState(() => randomPin());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [made, setMade] = useState<{ username: string; pin: string; nama: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const reset = () => {
    setNama(''); setUsername(''); setRole('produksi'); setPin(randomPin());
    setErr(''); setMade(null); setCopied(false); setBusy(false);
  };
  const close = () => {
    onClose();
    reset();
  };

  const submit = async () => {
    setErr('');
    if (!nama.trim()) return setErr('Isi nama dulu.');
    if (!/^[a-z0-9._-]{3,20}$/.test(username)) return setErr('Username 3-20 karakter: huruf kecil dan angka, tanpa spasi.');
    if (pin.length !== 6) return setErr('PIN harus 6 angka.');
    setBusy(true);
    const e = await callAccounts({ action: 'create', username, nama: nama.trim(), role, pin });
    setBusy(false);
    if (e) return setErr(e);
    setMade({ username, pin, nama: nama.trim() });
    onDone();
  };

  const infoText = made ? `Akun Firdaus Konveksi\nUsername: ${made.username}\nPIN: ${made.pin}` : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(infoText);
      setCopied(true);
    } catch {
      window.prompt('Salin teks ini:', infoText);
    }
  };

  return (
    <Modal open={open} onClose={close} title={made ? 'Akun berhasil dibuat' : 'Tambah Akun'}>
      {made ? (
        <div className="space-y-3">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-1">
            <div className="font-bold text-lg">{made.nama}</div>
            <div>Username: <b>{made.username}</b></div>
            <div>PIN: <b className="tracking-widest text-xl">{made.pin}</b></div>
          </div>
          <p className="text-sm text-slate-600">Catat atau salin sekarang. PIN tidak bisa dilihat lagi nanti (hanya bisa diganti).</p>
          <Btn full onClick={copy}>{copied ? <><Check size={18} /> Tersalin</> : <><Copy size={18} /> Salin Username & PIN</>}</Btn>
          <Btn full variant="ghost" onClick={close}>Selesai</Btn>
        </div>
      ) : (
        <div>
          <Field label="Nama">
            <input className="input" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="mis. Budi" />
          </Field>
          <Field label="Username" hint="Untuk masuk. Huruf kecil dan angka, tanpa spasi.">
            <input
              className="input" value={username} autoCapitalize="none" autoCorrect="off"
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
              placeholder="mis. budi"
            />
          </Field>
          <RoleChips value={role} onChange={setRole} />
          <PinField value={pin} onChange={setPin} />
          {err && <div className="rounded-xl bg-red-50 text-red-700 p-3 text-sm mb-3">{err}</div>}
          <Btn full disabled={busy} onClick={submit}>{busy ? 'Menyimpan...' : 'Buat Akun'}</Btn>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- Ubah akun
function EditModal({ acc, isSelf, onClose, onDone }: { acc: Profile | null; isSelf: boolean; onClose: () => void; onDone: () => void }) {
  const [nama, setNama] = useState(acc?.nama ?? '');
  const [role, setRole] = useState<ManagedRole>(acc && acc.role !== 'owner' ? acc.role : 'produksi');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  if (!acc) return null;
  const locked = isSelf || acc.role === 'owner'; // peran & status pemilik tidak boleh diubah

  const run = async (fn: () => Promise<string | null>, okMsg: string, closeAfter = false) => {
    setErr(''); setOk(''); setBusy(true);
    const e = await fn();
    setBusy(false);
    if (e) return setErr(e);
    setOk(okMsg);
    onDone();
    if (closeAfter) onClose();
  };

  const save = () => {
    if (!nama.trim()) return setErr('Nama tidak boleh kosong.');
    const body: { action: 'update'; id: string; nama: string; role?: ManagedRole } = { action: 'update', id: acc.id, nama: nama.trim() };
    if (!locked) body.role = role;
    run(() => callAccounts(body), 'Tersimpan.');
  };

  const resetPin = () => {
    if (pin.length !== 6) return setErr('PIN harus 6 angka.');
    run(async () => {
      const e = await callAccounts({ action: 'reset_pin', id: acc.id, pin });
      if (!e) setPin('');
      return e;
    }, `PIN baru berhasil dipasang: ${pin}. Berikan ke ${acc.nama}.`);
  };

  const toggle = () => {
    const next = !acc.aktif;
    const msg = next
      ? `Aktifkan kembali akun ${acc.nama}?`
      : `Nonaktifkan akun ${acc.nama}? Orang ini langsung tidak bisa masuk lagi. Data lama tetap aman.`;
    if (!window.confirm(msg)) return;
    run(() => callAccounts({ action: 'update', id: acc.id, aktif: next }), '', true);
  };

  return (
    <Modal open onClose={onClose} title={acc.nama}>
      <div className="flex items-center gap-2 mb-4">
        <Badge tone={ROLE_TONE[acc.role]}>{ROLE_LABEL[acc.role]}</Badge>
        {!acc.aktif && <Badge tone="red">Nonaktif</Badge>}
        <span className="text-sm text-slate-500">Username: {acc.username}</span>
      </div>

      <Field label="Nama">
        <input className="input" value={nama} onChange={(e) => setNama(e.target.value)} />
      </Field>
      {!locked && <RoleChips value={role} onChange={setRole} />}
      <Btn full onClick={save} disabled={busy}>Simpan</Btn>

      <div className="border-t border-slate-200 mt-5 pt-4">
        <h3 className="font-bold mb-2 flex items-center gap-2"><KeyRound size={18} /> Ganti PIN</h3>
        <PinField value={pin} onChange={setPin} />
        <Btn full variant="ghost" onClick={resetPin} disabled={busy}><UserCog size={18} /> Pasang PIN Baru</Btn>
      </div>

      {!locked && (
        <div className="border-t border-slate-200 mt-5 pt-4">
          <Btn full variant={acc.aktif ? 'danger' : 'ok'} onClick={toggle} disabled={busy}>
            <Power size={18} /> {acc.aktif ? 'Nonaktifkan Akun' : 'Aktifkan Kembali'}
          </Btn>
        </div>
      )}

      {err && <div className="rounded-xl bg-red-50 text-red-700 p-3 text-sm mt-3">{err}</div>}
      {ok && <div className="rounded-xl bg-emerald-50 text-emerald-700 p-3 text-sm mt-3">{ok}</div>}
    </Modal>
  );
}
