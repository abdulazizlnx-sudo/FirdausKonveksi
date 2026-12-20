import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// false jika .env.local belum diisi (atau masih berisi tulisan GANTI-...)
export const supabaseReady = !!url && !!key && !url.includes('GANTI') && !key.includes('GANTI');

export const supabase = createClient(supabaseReady ? url! : 'http://localhost', supabaseReady ? key! : 'not-configured', {
  auth: { persistSession: true, autoRefreshToken: true },
});

// Login memakai username + PIN. Di Supabase tersimpan sebagai email palsu username@firdaus.local
// Jika yang diketik sudah berupa email lengkap (ada @), dipakai apa adanya.
export const usernameToEmail = (u: string) => {
  const t = u.trim().toLowerCase();
  return t.includes('@') ? t : `${t}@firdaus.local`;
};
