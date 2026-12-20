import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Role } from '../types';

// Pemanggil Edge Function "manage-users" (kelola akun, khusus owner).
// Service role key tidak pernah ada di frontend; semua pekerjaan berat dilakukan di server.

export type ManagedRole = Exclude<Role, 'owner'>;

export type AccountAction =
  | { action: 'create'; username: string; nama: string; role: ManagedRole; pin: string }
  | { action: 'update'; id: string; nama?: string; role?: ManagedRole; aktif?: boolean }
  | { action: 'reset_pin'; id: string; pin: string }
  | { action: 'wipe'; confirm: string } // hapus SEMUA data + semua akun selain pemilik
  | { action: 'set_counters'; counters: Record<string, number> }; // dipakai Pulihkan Backup (nomor dokumen)

// Mengembalikan null jika berhasil, selain itu pesan error (bahasa Indonesia)
export async function callAccounts(body: AccountAction): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('manage-users', { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      try {
        const j = await error.context.json();
        if (j?.error) return String(j.error);
      } catch {
        /* abaikan, pakai pesan umum di bawah */
      }
    }
    return 'Tidak bisa terhubung ke server. Cek sinyal, atau fungsi "manage-users" belum di-deploy.';
  }
  if (data?.error) return String(data.error);
  return null;
}

// PIN acak 6 angka
export const randomPin = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 1_000_000).padStart(6, '0');
};
