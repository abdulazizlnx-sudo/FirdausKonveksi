import type { ReactNode } from 'react';
import { useAuth } from '../auth';
import { supabaseReady } from '../lib/supabase';
import Login from '../pages/Login';

function Center({ children }: { children: ReactNode }) {
  return <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 text-center">{children}</div>;
}

// Penjaga: aplikasi hanya tampil jika sudah login dan akun aktif.
export default function AuthGate({ children }: { children: ReactNode }) {
  const { session, profile, ready, profileError, signOut } = useAuth();

  if (!supabaseReady) {
    return (
      <Center>
        <div className="card max-w-sm space-y-2">
          <div className="font-bold text-lg">Supabase belum disetel</div>
          <p className="text-sm text-slate-600">
            Isi <b>VITE_SUPABASE_URL</b> dan <b>VITE_SUPABASE_ANON_KEY</b> di file <b>.env.local</b>, lalu jalankan ulang <b>npm run dev</b>.
          </p>
        </div>
      </Center>
    );
  }
  if (!ready) return <Center><div className="text-slate-500">Memuat...</div></Center>;
  if (!session) return <Login />;

  if (profileError || (profile && !profile.aktif)) {
    return (
      <Center>
        <div className="card max-w-sm space-y-3">
          <div className="font-bold text-lg">Tidak bisa masuk</div>
          <p className="text-sm text-slate-600">{profileError || 'Akun ini dinonaktifkan. Hubungi pemilik.'}</p>
          <button className="btn btn-ghost w-full" onClick={signOut}>Keluar</button>
        </div>
      </Center>
    );
  }
  if (!profile) return <Center><div className="text-slate-500">Memuat akun...</div></Center>;

  return <>{children}</>;
}
