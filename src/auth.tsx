import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, supabaseReady, usernameToEmail } from './lib/supabase';
import type { Role } from './types';

// ============================================================
// AUTH: login username + PIN lewat Supabase Auth.
// Peran (role) dibaca dari tabel `profiles`, BUKAN lagi dipilih manual.
// ============================================================

export interface Profile {
  id: string;
  username: string;
  nama: string;
  role: Role;
  aktif: boolean;
}

interface AuthCtx {
  session: Session | null;
  profile: Profile | null;
  ready: boolean; // false selama sesi tersimpan masih dicek
  profileError: string | null;
  signIn: (username: string, pin: string) => Promise<string | null>; // null = berhasil, selain itu pesan error
  signOut: () => Promise<void>;
}

const C = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(C);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // 1) Sesi login yang tersimpan di browser + perubahan sesi (login/logout/refresh token)
  useEffect(() => {
    if (!supabaseReady) {
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      // Jangan memanggil query Supabase di dalam callback ini (bisa macet); cukup simpan sesi.
      setSession(s);
      if (!s) setProfile(null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // 2) Profil (nama + peran) dimuat saat ada pengguna login
  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) return;
    let off = false;
    setProfile(null);
    setProfileError(null);
    supabase
      .from('profiles')
      .select('id,username,nama,role,aktif')
      .eq('id', uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (off) return;
        if (error) setProfileError('Gagal memuat profil: ' + error.message);
        else if (!data) setProfileError('Akun ini belum punya profil. Hubungi pemilik.');
        else setProfile(data as Profile);
      });
    return () => {
      off = true;
    };
  }, [uid]);

  const signIn: AuthCtx['signIn'] = async (username, pin) => {
    const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password: pin });
    if (!error) return null;
    return /invalid|credentials/i.test(error.message) ? 'Username atau PIN salah.' : 'Gagal masuk: ' + error.message;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setProfileError(null);
  };

  return <C.Provider value={{ session, profile, ready, profileError, signIn, signOut }}>{children}</C.Provider>;
}
