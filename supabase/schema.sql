-- =====================================================================
-- Firdaus Konveksi - skema Supabase (Postgres) + RLS per role
-- Cara pakai: Supabase > SQL Editor > New query > tempel SEMUA isi file ini > Run.
-- Jalankan sekali pada project KOSONG. (Untuk ulang dari nol, lihat blok RESET paling bawah.)
--
-- PRINSIP KEAMANAN
-- * Role: owner, admin ("boss"), produksi ("staff"), potong. Disimpan di public.profiles.
-- * RLS hanya bisa membatasi per BARIS, bukan per kolom. Jadi semua angka uang dipisah
--   ke tabel khusus boss: item_prices, worker_rates, setoran_rates, absen_bonus,
--   project_money, customer_terms (+ txs, payrolls, kasbon, suppliers).
--   Produksi/potong tidak bisa membacanya sama sekali. Di frontend, harga = 0 untuk mereka.
-- * Baris pendamping (harga, tarif, dst.) dibuat otomatis oleh trigger dengan nilai 0,
--   jadi frontend cukup UPDATE (bukan insert) saat boss mengisi angka.
-- * Tukang jahit/harian TIDAK punya akun (tabel workers), dicatat oleh produksi/admin.
-- =====================================================================

-- ---------- Profil & fungsi bantu role ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,                 -- login memakai username@firdaus.local
  nama text not null,
  role text not null check (role in ('owner','admin','produksi','potong')),
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.auth_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and aktif
$$;
create or replace function public.is_boss() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.auth_role() in ('owner','admin'), false)
$$;
create or replace function public.is_staff() returns boolean   -- boss + produksi
language sql stable security definer set search_path = public as $$
  select coalesce(public.auth_role() in ('owner','admin','produksi'), false)
$$;
create or replace function public.is_any() returns boolean     -- semua role aktif
language sql stable security definer set search_path = public as $$
  select public.auth_role() is not null
$$;

-- ---------- Pengaturan usaha (1 baris) ----------
create table public.settings (
  id int primary key default 1 check (id = 1),
  nama_usaha text not null default 'Firdaus Konveksi',
  alamat text not null default '',
  hp text not null default '',
  rekening text not null default '',
  footer text not null default '',
  syarat text not null default '',
  logo_path text
);
insert into public.settings (nama_usaha, alamat, hp, rekening, footer, syarat) values (
  'Firdaus Konveksi', 'Jl. Contoh No. 1, Kota Anda', '081234567890',
  'BCA 1234567890 a.n. Firdaus', 'Terima kasih atas kepercayaan Anda.',
  E'1. DP {dp}% saat order disetujui.\n2. Pelunasan sebelum barang dikirim.\n3. Pesanan yang sudah masuk produksi tidak dapat dibatalkan.\n4. Estimasi pengerjaan sesuai kesepakatan.'
);

-- ---------- Pelanggan & supplier ----------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  hp text not null default '',
  alamat text not null default ''
);
create table public.customer_terms (                -- boss saja
  customer_id uuid primary key references public.customers on delete cascade,
  dp_persen numeric not null default 0
);
create table public.suppliers (                     -- boss saja
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  hp text not null default '',
  alamat text not null default '',
  catatan text not null default ''
);

-- ---------- Project, barang, progres ----------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  kode text unique not null,                         -- P-2026-001 (dari next_no)
  nama text not null,
  customer_id uuid references public.customers,
  deadline date,
  status text not null default 'penawaran' check (status in ('penawaran','produksi','selesai','batal')),
  catatan text not null default '',
  quotation_no text,
  invoice_no text,
  created_at date not null default current_date
);
create table public.project_money (                 -- boss saja
  project_id uuid primary key references public.projects on delete cascade,
  ongkir numeric not null default 0,
  diskon numeric not null default 0,
  dp_persen numeric                                  -- null = ikut pelanggan
);
create table public.items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  nama text not null,
  bahan text not null default '',
  warna text not null default '',
  catatan text not null default '',
  sizes jsonb not null default '{}',
  urutan int not null default 0
);
create table public.item_prices (                   -- boss saja
  item_id uuid primary key references public.items on delete cascade,
  harga numeric not null default 0
);
create table public.progress (
  project_id uuid not null references public.projects on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  size text not null,
  stage text not null check (stage in ('potong','jahit','qc','reject','finishing')),
  qty int not null default 0,
  primary key (item_id, size, stage)
);
create table public.project_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  jenis text not null default 'Lainnya' check (jenis in ('Desain','Pola','Bahan','Referensi','Lainnya')),
  nama text not null default '',
  path text not null,                                -- path di Storage bucket "images": project/<project_id>/<file>
  tanggal date not null default current_date
);
create table public.shipments (                     -- surat jalan
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  no text unique not null,                           -- SJ-2026-001
  tanggal date not null default current_date,
  alamat text not null default '',
  catatan text not null default '',
  items jsonb not null default '[]',                 -- [{itemId, sizes}]
  created_by uuid default auth.uid()
);

-- ---------- Pekerja, absen, setoran ----------
create table public.workers (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  hp text not null default '',
  bagian text not null default 'Jahit' check (bagian in ('Jahit','Finishing','Potong','QC','Lainnya')),
  skema text not null default 'pcs' check (skema in ('pcs','harian','campur')),
  aktif boolean not null default true
);
create table public.worker_rates (                  -- boss saja
  worker_id uuid primary key references public.workers on delete cascade,
  tarif_harian numeric not null default 0,
  tarif_pcs numeric not null default 0
);
create table public.payrolls (                      -- boss saja
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers,
  tanggal date not null default current_date,
  gross numeric not null default 0,
  kasbon numeric not null default 0,
  net numeric not null default 0,
  tx_id uuid,                                        -- FK ke txs ditambahkan di bawah
  created_by uuid default auth.uid()
);
create table public.setoran (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers,
  project_id uuid not null references public.projects,
  item_id uuid not null references public.items,
  tanggal date not null default current_date,
  sizes jsonb not null default '{}',
  payroll_id uuid references public.payrolls on delete set null,
  created_by uuid default auth.uid()
);
create table public.setoran_rates (                 -- boss saja; default dari worker_rates.tarif_pcs
  setoran_id uuid primary key references public.setoran on delete cascade,
  tarif numeric not null default 0
);
create table public.absen (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers,
  tanggal date not null,
  status text not null check (status in ('hadir','setengah','tidak')),
  project_id uuid references public.projects,
  payroll_id uuid references public.payrolls on delete set null,
  created_by uuid default auth.uid(),
  unique (worker_id, tanggal)
);
create table public.absen_bonus (                   -- boss saja
  absen_id uuid primary key references public.absen on delete cascade,
  bonus numeric not null default 0
);
create table public.kasbon (                        -- boss saja
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers,
  tanggal date not null default current_date,
  jumlah numeric not null default 0,
  catatan text not null default '',
  payroll_id uuid references public.payrolls on delete set null,
  created_by uuid default auth.uid()
);

-- ---------- Uang (boss saja) ----------
create table public.txs (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null default current_date,
  jenis text not null check (jenis in ('masuk','keluar')),
  kategori text not null,
  project_id uuid references public.projects,
  supplier_id uuid references public.suppliers,
  jumlah numeric not null default 0,
  catatan text not null default '',
  foto_path text,                                    -- Storage: nota/<file>
  auto text check (auto in ('gaji','kasbon')),
  created_by uuid default auth.uid()
);
alter table public.payrolls
  add constraint payrolls_tx_fk foreign key (tx_id) references public.txs on delete set null;

-- ---------- Penomoran dokumen ----------
create table public.counters (key text primary key, value int not null default 0);  -- hanya lewat next_no()

create or replace function public.next_no(kind text) returns text
language plpgsql security definer set search_path = public as $$
declare
  y text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  k text; n int;
begin
  if kind not in ('P','QT','INV','SJ') then raise exception 'jenis nomor tidak dikenal'; end if;
  if kind = 'SJ' then
    if not public.is_staff() then raise exception 'tidak boleh'; end if;
  elsif not public.is_boss() then
    raise exception 'tidak boleh';
  end if;
  k := kind || y;
  insert into public.counters (key, value) values (k, 1)
    on conflict (key) do update set value = public.counters.value + 1
    returning value into n;
  return kind || '-' || y || '-' || lpad(n::text, 3, '0');
end $$;

-- ---------- Baris pendamping otomatis (nilai 0) ----------
create or replace function public.trg_default_rows() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'items' then
    insert into item_prices (item_id) values (new.id) on conflict do nothing;
  elsif tg_table_name = 'workers' then
    insert into worker_rates (worker_id) values (new.id) on conflict do nothing;
  elsif tg_table_name = 'projects' then
    insert into project_money (project_id) values (new.id) on conflict do nothing;
  elsif tg_table_name = 'customers' then
    insert into customer_terms (customer_id) values (new.id) on conflict do nothing;
  elsif tg_table_name = 'absen' then
    insert into absen_bonus (absen_id) values (new.id) on conflict do nothing;
  elsif tg_table_name = 'setoran' then
    insert into setoran_rates (setoran_id, tarif)
      values (new.id, coalesce((select tarif_pcs from worker_rates where worker_id = new.worker_id), 0))
      on conflict do nothing;
  end if;
  return new;
end $$;

create trigger t_items_def     after insert on public.items     for each row execute function public.trg_default_rows();
create trigger t_workers_def   after insert on public.workers   for each row execute function public.trg_default_rows();
create trigger t_projects_def  after insert on public.projects  for each row execute function public.trg_default_rows();
create trigger t_customers_def after insert on public.customers for each row execute function public.trg_default_rows();
create trigger t_absen_def     after insert on public.absen     for each row execute function public.trg_default_rows();
create trigger t_setoran_def   after insert on public.setoran   for each row execute function public.trg_default_rows();

-- ---------- Batas setoran: tidak boleh melebihi order ----------
-- Per ukuran: setoran baru + setoran sebelumnya (barang sama, BAGIAN KERJA sama) <= jumlah order.
-- Berlaku untuk semua role (termasuk owner/admin) dan tidak bisa dilewati lewat API.
-- Ubah data lain (mis. payroll_id saat bayar gaji) tidak dicek ulang.
create or replace function public.trg_setoran_cek() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  bag text; k text; v text; qty int; maks int; sudah int;
begin
  if tg_op = 'UPDATE'
     and new.sizes is not distinct from old.sizes
     and new.item_id = old.item_id and new.worker_id = old.worker_id then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext(new.item_id::text)); -- cegah 2 input bersamaan
  select bagian into bag from workers where id = new.worker_id;

  for k, v in select key, value from jsonb_each_text(new.sizes) loop
    qty := coalesce(nullif(v, '')::int, 0);
    if qty < 0 then raise exception 'Jumlah setoran tidak boleh minus.'; end if;
    if qty = 0 then continue; end if;

    select coalesce((i.sizes ->> k)::int, 0) into maks from items i where i.id = new.item_id;
    select coalesce(sum((s.sizes ->> k)::int), 0) into sudah
      from setoran s join workers w on w.id = s.worker_id
      where s.item_id = new.item_id and s.id <> new.id and w.bagian = bag;

    if qty + sudah > maks then
      raise exception 'Setoran ukuran % melebihi sisa (order %, sudah disetor %).', k, maks, sudah;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists t_setoran_cek on public.setoran;
create trigger t_setoran_cek before insert or update on public.setoran
  for each row execute function public.trg_setoran_cek();

-- ---------- Indeks ----------
create index on public.items (project_id);
create index on public.progress (project_id);
create index on public.project_images (project_id);
create index on public.shipments (project_id);
create index on public.setoran (worker_id);
create index on public.setoran (project_id);
create index on public.setoran (payroll_id);
create index on public.absen (tanggal);
create index on public.absen (payroll_id);
create index on public.kasbon (worker_id);
create index on public.txs (project_id);
create index on public.txs (tanggal);
create index on public.payrolls (worker_id);

-- =====================================================================
-- RLS
-- =====================================================================
revoke all on all tables in schema public from anon;      -- tamu tanpa login: tidak boleh apa-apa

alter table public.profiles       enable row level security;
alter table public.settings       enable row level security;
alter table public.customers      enable row level security;
alter table public.customer_terms enable row level security;
alter table public.suppliers      enable row level security;
alter table public.projects       enable row level security;
alter table public.project_money  enable row level security;
alter table public.items          enable row level security;
alter table public.item_prices    enable row level security;
alter table public.progress       enable row level security;
alter table public.project_images enable row level security;
alter table public.shipments      enable row level security;
alter table public.workers        enable row level security;
alter table public.worker_rates   enable row level security;
alter table public.payrolls       enable row level security;
alter table public.setoran        enable row level security;
alter table public.setoran_rates  enable row level security;
alter table public.absen          enable row level security;
alter table public.absen_bonus    enable row level security;
alter table public.kasbon         enable row level security;
alter table public.txs            enable row level security;
alter table public.counters       enable row level security;   -- tanpa policy: hanya via next_no()

-- profiles: lihat diri sendiri (boss lihat semua); hanya owner yang boleh ubah role/aktif.
-- Insert profil dilakukan Edge Function (service role), bukan dari aplikasi.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_boss());
create policy profiles_update on public.profiles for update to authenticated
  using (public.auth_role() = 'owner') with check (public.auth_role() = 'owner');

-- settings
create policy settings_select on public.settings for select to authenticated using (public.is_any());
create policy settings_update on public.settings for update to authenticated
  using (public.is_boss()) with check (public.is_boss());

-- customers (potong tidak perlu), suppliers & semua tabel uang: boss saja
create policy customers_select on public.customers for select to authenticated using (public.is_staff());
create policy customers_write  on public.customers for all    to authenticated
  using (public.is_boss()) with check (public.is_boss());

create policy customer_terms_all on public.customer_terms for all to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy suppliers_all      on public.suppliers      for all to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy project_money_all  on public.project_money  for all to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy item_prices_all    on public.item_prices    for all to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy worker_rates_all   on public.worker_rates   for all to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy setoran_rates_all  on public.setoran_rates  for all to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy absen_bonus_all    on public.absen_bonus    for all to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy payrolls_all       on public.payrolls       for all to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy kasbon_all         on public.kasbon         for all to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy txs_all            on public.txs            for all to authenticated
  using (public.is_boss()) with check (public.is_boss());

-- projects, items: semua role boleh lihat; hanya boss yang mengubah
create policy projects_select on public.projects for select to authenticated using (public.is_any());
create policy projects_write  on public.projects for all    to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy items_select on public.items for select to authenticated using (public.is_any());
create policy items_write  on public.items for all    to authenticated
  using (public.is_boss()) with check (public.is_boss());

-- progress: boss & produksi semua tahap; potong hanya tahap 'potong'
create policy progress_select on public.progress for select to authenticated using (public.is_any());
create policy progress_insert on public.progress for insert to authenticated
  with check (public.is_staff() or (public.auth_role() = 'potong' and stage = 'potong'));
create policy progress_update on public.progress for update to authenticated
  using (public.is_staff() or (public.auth_role() = 'potong' and stage = 'potong'))
  with check (public.is_staff() or (public.auth_role() = 'potong' and stage = 'potong'));
create policy progress_delete on public.progress for delete to authenticated using (public.is_boss());

-- gambar project: semua lihat; boss & produksi unggah; boss ubah/hapus
create policy pimg_select on public.project_images for select to authenticated using (public.is_any());
create policy pimg_insert on public.project_images for insert to authenticated with check (public.is_staff());
create policy pimg_update on public.project_images for update to authenticated
  using (public.is_boss()) with check (public.is_boss());
create policy pimg_delete on public.project_images for delete to authenticated using (public.is_boss());

-- surat jalan & pekerja: boss + produksi (hapus: boss)
create policy shipments_select on public.shipments for select to authenticated using (public.is_staff());
create policy shipments_insert on public.shipments for insert to authenticated with check (public.is_staff());
create policy shipments_update on public.shipments for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy shipments_delete on public.shipments for delete to authenticated using (public.is_boss());

create policy workers_select on public.workers for select to authenticated using (public.is_staff());
create policy workers_insert on public.workers for insert to authenticated with check (public.is_staff());
create policy workers_update on public.workers for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy workers_delete on public.workers for delete to authenticated using (public.is_boss());

-- setoran & absen: boss + produksi; produksi hanya boleh ubah/hapus yang BELUM dibayar (payroll_id kosong)
create policy setoran_select on public.setoran for select to authenticated using (public.is_staff());
create policy setoran_insert on public.setoran for insert to authenticated with check (public.is_staff());
create policy setoran_update on public.setoran for update to authenticated
  using (public.is_boss() or (public.is_staff() and payroll_id is null))
  with check (public.is_boss() or payroll_id is null);
create policy setoran_delete on public.setoran for delete to authenticated
  using (public.is_boss() or (public.is_staff() and payroll_id is null));

create policy absen_select on public.absen for select to authenticated using (public.is_staff());
create policy absen_insert on public.absen for insert to authenticated with check (public.is_staff());
create policy absen_update on public.absen for update to authenticated
  using (public.is_boss() or (public.is_staff() and payroll_id is null))
  with check (public.is_boss() or payroll_id is null);
create policy absen_delete on public.absen for delete to authenticated
  using (public.is_boss() or (public.is_staff() and payroll_id is null));

-- =====================================================================
-- STORAGE: bucket privat "images"
-- Struktur path:  project/<project_id>/<file>   (gambar desain/pola, semua role boleh lihat)
--                 logo/<file>                    (logo usaha)
--                 nota/<file>                    (foto nota uang, boss saja)
-- =====================================================================
insert into storage.buckets (id, name, public) values ('images', 'images', false)
  on conflict (id) do nothing;

create policy images_select on storage.objects for select to authenticated
  using (bucket_id = 'images' and (
    public.is_boss() or ((storage.foldername(name))[1] in ('project','logo') and public.is_any())));
create policy images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (
    public.is_boss() or ((storage.foldername(name))[1] = 'project' and public.is_staff())));
create policy images_update on storage.objects for update to authenticated
  using (bucket_id = 'images' and public.is_boss());
create policy images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'images' and public.is_boss());

-- =====================================================================
-- LANGKAH WAJIB SETELAH SKRIP INI: buat akun OWNER pertama
-- 1. Dashboard > Authentication > Users > Add user > Create new user
--      Email: owner@firdaus.local   Password: (minimal 6 karakter, mis. PIN 6 angka)
--      Centang "Auto Confirm User".
-- 2. Jalankan query ini di SQL Editor (ganti nama jika perlu):
--
--   insert into public.profiles (id, username, nama, role)
--   select id, 'owner', 'Pemilik', 'owner' from auth.users where email = 'owner@firdaus.local';
--
-- Akun lain (admin/produksi/potong) nanti dibuat dari aplikasi lewat Edge Function.
-- =====================================================================

-- =====================================================================
-- RESET (hanya jika ingin mengulang dari nol; HAPUS SEMUA DATA). Hapus tanda komentar untuk memakai.
-- drop table if exists public.absen_bonus, public.absen, public.setoran_rates, public.setoran, public.kasbon,
--   public.payrolls, public.txs, public.worker_rates, public.workers, public.shipments, public.project_images,
--   public.progress, public.item_prices, public.items, public.project_money, public.projects, public.suppliers,
--   public.customer_terms, public.customers, public.settings, public.counters, public.profiles cascade;
-- drop function if exists public.next_no(text), public.trg_default_rows(), public.trg_setoran_cek(), public.auth_role(),
--   public.is_boss(), public.is_staff(), public.is_any();
-- =====================================================================
