// =====================================================================
// Edge Function: manage-users  (Kelola Akun - hanya untuk OWNER)
//
// Aksi (POST JSON, field "action"):
//   create     { username, nama, role, pin }   -> buat akun baru + baris profiles
//   update     { id, nama?, role?, aktif? }    -> ubah nama / peran / aktif-nonaktif
//   reset_pin  { id, pin }                     -> ganti PIN (password) akun
//   wipe       { confirm: 'HAPUS SEMUA' }      -> hapus SEMUA data aplikasi + file gambar + semua akun selain pemilik yang memanggil
//   set_counters { counters }                  -> naikkan penomoran dokumen (dipakai Pulihkan Backup)
//
// KEAMANAN
// * SUPABASE_SERVICE_ROLE_KEY disediakan otomatis oleh Supabase di server ini.
//   Kunci itu TIDAK ada di frontend.
// * Pemanggil diverifikasi di sini: token harus valid, profil harus aktif dan ber-role 'owner'.
// * Role yang boleh dibuat lewat aplikasi: admin, produksi, potong (owner hanya satu, dibuat manual).
// * Owner tidak bisa menonaktifkan / menurunkan peran dirinya sendiri.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const ROLES = ['admin', 'produksi', 'potong'];
const BAN_FOREVER = '876000h'; // ~100 tahun = nonaktif
const USERNAME_RE = /^[a-z0-9._-]{3,20}$/;
const PIN_RE = /^\d{6}$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Metode tidak didukung.' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

    // ---- 1) Pastikan pemanggil adalah owner aktif ----
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Belum login.' }, 401);
    const { data: u, error: uErr } = await admin.auth.getUser(token);
    if (uErr || !u.user) return json({ error: 'Sesi tidak valid. Silakan masuk lagi.' }, 401);

    const { data: me } = await admin.from('profiles').select('id,role,aktif').eq('id', u.user.id).maybeSingle();
    if (!me || !me.aktif || me.role !== 'owner') {
      return json({ error: 'Hanya pemilik yang boleh mengelola akun.' }, 403);
    }

    // ---- 2) Jalankan aksi ----
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === 'create') {
      const username = String(body.username ?? '').trim().toLowerCase();
      const nama = String(body.nama ?? '').trim();
      const role = String(body.role ?? '');
      const pin = String(body.pin ?? '');

      if (!USERNAME_RE.test(username)) return json({ error: 'Username 3-20 karakter: huruf kecil, angka, titik, strip, atau garis bawah.' }, 400);
      if (!nama || nama.length > 60) return json({ error: 'Nama harus diisi (maksimal 60 huruf).' }, 400);
      if (!ROLES.includes(role)) return json({ error: 'Peran tidak valid.' }, 400);
      if (!PIN_RE.test(pin)) return json({ error: 'PIN harus 6 angka.' }, 400);

      const { data: dup } = await admin.from('profiles').select('id').eq('username', username).maybeSingle();
      if (dup) return json({ error: 'Username sudah dipakai. Pilih yang lain.' }, 409);

      const { data: created, error: cErr } = await admin.auth.admin.createUser({
        email: `${username}@firdaus.local`,
        password: pin,
        email_confirm: true,
      });
      if (cErr || !created.user) {
        const taken = /already|registered|exists/i.test(cErr?.message ?? '');
        return json({ error: taken ? 'Username sudah dipakai. Pilih yang lain.' : 'Gagal membuat akun: ' + (cErr?.message ?? '') }, taken ? 409 : 500);
      }

      const { error: pErr } = await admin.from('profiles').insert({ id: created.user.id, username, nama, role });
      if (pErr) {
        // Batalkan akun Auth agar tidak ada akun tanpa profil
        await admin.auth.admin.deleteUser(created.user.id);
        return json({ error: 'Gagal menyimpan profil: ' + pErr.message }, 500);
      }
      return json({ ok: true, id: created.user.id });
    }

    if (action === 'update' || action === 'reset_pin') {
      const id = String(body.id ?? '');
      if (!id) return json({ error: 'Akun tidak dikenal.' }, 400);
      const { data: target } = await admin.from('profiles').select('id,role,aktif').eq('id', id).maybeSingle();
      if (!target) return json({ error: 'Akun tidak ditemukan.' }, 404);

      if (action === 'reset_pin') {
        const pin = String(body.pin ?? '');
        if (!PIN_RE.test(pin)) return json({ error: 'PIN harus 6 angka.' }, 400);
        const { error } = await admin.auth.admin.updateUserById(id, { password: pin });
        if (error) return json({ error: 'Gagal mengganti PIN: ' + error.message }, 500);
        return json({ ok: true });
      }

      // update
      const patch: Record<string, unknown> = {};
      const protectedTarget = target.id === me.id || target.role === 'owner';

      if (body.nama !== undefined) {
        const nama = String(body.nama).trim();
        if (!nama || nama.length > 60) return json({ error: 'Nama harus diisi (maksimal 60 huruf).' }, 400);
        patch.nama = nama;
      }
      if (body.role !== undefined) {
        if (protectedTarget) return json({ error: 'Peran pemilik tidak bisa diubah.' }, 400);
        if (!ROLES.includes(String(body.role))) return json({ error: 'Peran tidak valid.' }, 400);
        patch.role = String(body.role);
      }
      if (body.aktif !== undefined) {
        if (protectedTarget) return json({ error: 'Akun pemilik tidak bisa dinonaktifkan.' }, 400);
        patch.aktif = !!body.aktif;
      }
      if (Object.keys(patch).length === 0) return json({ error: 'Tidak ada yang diubah.' }, 400);

      const { error: upErr } = await admin.from('profiles').update(patch).eq('id', id);
      if (upErr) return json({ error: 'Gagal menyimpan: ' + upErr.message }, 500);

      // Nonaktif = juga diblokir di Supabase Auth, supaya tidak bisa login lagi
      if (patch.aktif !== undefined) {
        await admin.auth.admin.updateUserById(id, { ban_duration: patch.aktif ? 'none' : BAN_FOREVER });
      }
      return json({ ok: true });
    }

    if (action === 'set_counters') {
      const c = body.counters;
      if (!c || typeof c !== 'object') return json({ error: 'Data nomor tidak valid.' }, 400);
      const want = Object.entries(c as Record<string, unknown>).filter(
        ([k, v]) => /^(P|QT|INV|SJ)\d{4}$/.test(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1_000_000,
      ) as [string, number][];
      const { data: cur } = await admin.from('counters').select('key,value');
      const have = new Map((cur ?? []).map((r: { key: string; value: number }): [string, number] => [r.key, r.value]));
      const rows = want.filter(([k, v]) => v > (have.get(k) ?? 0)).map(([key, value]) => ({ key, value }));
      if (rows.length) {
        const { error } = await admin.from('counters').upsert(rows);
        if (error) return json({ error: 'Gagal menyimpan nomor: ' + error.message }, 500);
      }
      return json({ ok: true });
    }

    if (action === 'wipe') {
      if (body.confirm !== 'HAPUS SEMUA') return json({ error: 'Konfirmasi tidak cocok.' }, 400);

      // 1) Data aplikasi: anak dulu, induk kemudian (relasi tanpa cascade). Sisanya ikut terhapus lewat cascade.
      const ZERO = '00000000-0000-0000-0000-000000000000';
      const steps: [string, string, string][] = [
        ['setoran', 'id', ZERO], ['absen', 'id', ZERO], ['kasbon', 'id', ZERO], ['payrolls', 'id', ZERO], ['txs', 'id', ZERO],
        ['projects', 'id', ZERO], ['customers', 'id', ZERO], ['suppliers', 'id', ZERO], ['workers', 'id', ZERO], ['counters', 'key', ''],
      ];
      for (const [table, col, none] of steps) {
        const { error } = await admin.from(table).delete().neq(col, none);
        if (error) return json({ error: `Gagal menghapus data "${table}": ${error.message}` }, 500);
      }

      // 2) File gambar (desain/pola/nota). Logo usaha dibiarkan karena bagian dari Pengaturan Usaha.
      const listAll = async (prefix: string): Promise<string[]> => {
        const out: string[] = [];
        for (let offset = 0; ; offset += 1000) {
          const { data, error } = await admin.storage.from('images').list(prefix, { limit: 1000, offset });
          if (error || !data?.length) break;
          for (const e of data) {
            const path = `${prefix}/${e.name}`;
            if (e.id === null) out.push(...(await listAll(path)));
            else out.push(path);
          }
          if (data.length < 1000) break;
        }
        return out;
      };
      let files = 0;
      for (const folder of ['project', 'nota']) {
        const paths = await listAll(folder);
        for (let i = 0; i < paths.length; i += 100) {
          const { error } = await admin.storage.from('images').remove(paths.slice(i, i + 100));
          if (error) return json({ error: 'Gagal menghapus file gambar: ' + error.message }, 500);
        }
        files += paths.length;
      }

      // 3) Semua akun selain pemilik yang sedang memanggil (profil ikut terhapus lewat cascade)
      // (selalu ambil halaman 1 lagi, karena daftar bergeser setiap ada akun yang terhapus)
      let users = 0;
      for (let guard = 0; guard < 100; guard++) {
        const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        if (error) return json({ error: 'Gagal membaca daftar akun: ' + error.message }, 500);
        const others = (data?.users ?? []).filter((usr) => usr.id !== me.id);
        if (!others.length) break;
        for (const usr of others) {
          const { error: dErr } = await admin.auth.admin.deleteUser(usr.id);
          if (dErr) return json({ error: `Gagal menghapus akun ${usr.email}: ${dErr.message}` }, 500);
          users++;
        }
      }
      return json({ ok: true, users, files });
    }

    return json({ error: 'Aksi tidak dikenal.' }, 400);
  } catch (e) {
    return json({ error: 'Kesalahan server: ' + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
