import { useState } from 'react';
import { LogIn } from 'lucide-react';
import { useAuth } from '../auth';

export default function Login() {
  const { signIn } = useAuth();
  const [u, setU] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!u.trim() || !pin) {
      setErr('Isi username dan PIN.');
      return;
    }
    setBusy(true);
    setErr('');
    const msg = await signIn(u, pin);
    if (msg) setErr(msg);
    setBusy(false);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <div className="text-center">
          <div className="text-2xl font-extrabold">Firdaus Konveksi</div>
          <div className="text-slate-500 text-sm">Masuk untuk melanjutkan</div>
        </div>
        <div>
          <label className="label">Username</label>
          <input
            className="input" value={u} onChange={(e) => setU(e.target.value)}
            autoCapitalize="none" autoCorrect="off" autoComplete="username" autoFocus placeholder="contoh: owner"
          />
          <div className="text-xs text-slate-500 mt-1">Cukup ketik namanya saja (contoh: owner), tanpa @firdaus.local.</div>
        </div>
        <div>
          <label className="label">PIN</label>
          <input
            className="input" type="password" value={pin} onChange={(e) => setPin(e.target.value)}
            autoComplete="current-password" placeholder="PIN Anda"
          />
        </div>
        {err && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl p-3">{err}</div>}
        <button type="submit" disabled={busy} className="btn btn-primary w-full">
          <LogIn size={20} /> {busy ? 'Memeriksa...' : 'Masuk'}
        </button>
      </form>
    </div>
  );
}
