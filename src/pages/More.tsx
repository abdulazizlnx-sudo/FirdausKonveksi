import { useNavigate } from 'react-router-dom';
import { BookOpen, ChevronRight, HardDriveDownload, LogOut, Settings as SettingsIcon, Store, UserCog, UserRound, type LucideIcon } from 'lucide-react';
import { useDB } from '../data/store';
import { useAuth } from '../auth';
import { Card, PageHeader, SectionTitle } from '../components/ui';
import type { Role } from '../types';

const ROLE_LABEL: Record<Role, string> = {
  owner: 'Pemilik',
  admin: 'Admin',
  produksi: 'Produksi',
  potong: 'Potong',
};

export default function More() {
  const { db, can } = useDB();
  const { profile, signOut } = useAuth();
  const nav = useNavigate();

  const menu: { to: string; label: string; desc: string; icon: LucideIcon; show: boolean }[] = [
    { to: '/lainnya/pelanggan', label: 'Daftar Pelanggan', desc: `${db.customers.length} pelanggan`, icon: UserRound, show: can.customers },
    { to: '/lainnya/supplier', label: 'Daftar Supplier', desc: `${db.suppliers.length} supplier (toko kain, benang, dll)`, icon: Store, show: can.suppliers },
    { to: '/lainnya/pengaturan', label: 'Pengaturan Usaha', desc: 'Nama, logo, alamat, rekening, syarat', icon: SettingsIcon, show: can.manage },
    { to: '/lainnya/akun', label: 'Kelola Akun', desc: 'Buat akun admin, produksi, potong; ganti PIN', icon: UserCog, show: profile?.role === 'owner' },
    { to: '/lainnya/backup', label: 'Backup & Pembersihan', desc: 'Simpan data ke file, pulihkan, atau kosongkan data', icon: HardDriveDownload, show: can.manage },
    { to: '/lainnya/panduan', label: 'Panduan Pemakaian', desc: 'Alur kerja dari order sampai bayar tukang', icon: BookOpen, show: true },
  ];

  return (
    <>
      <PageHeader title="Lainnya" sub={db.settings.namaUsaha} />
      <div className="p-4 space-y-3">
        {menu.filter((m) => m.show).map(({ to, label, desc, icon: Icon }) => (
          <Card key={to} onClick={() => nav(to)}>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center shrink-0">
                <Icon size={26} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-lg">{label}</div>
                <div className="text-sm text-slate-500 truncate">{desc}</div>
              </div>
              <ChevronRight className="text-slate-400" />
            </div>
          </Card>
        ))}

        <SectionTitle>Akun</SectionTitle>
        <Card>
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="font-bold text-lg truncate">{profile?.nama}</div>
              <div className="text-sm text-slate-500">{profile ? ROLE_LABEL[profile.role] : ''} · {profile?.username}</div>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => window.confirm('Keluar dari akun ini?') && signOut()}
            >
              <LogOut size={18} /> Keluar
            </button>
          </div>
        </Card>
        <p className="text-center text-xs text-slate-400 pt-2">Firdaus Konveksi v0.2</p>
      </div>
    </>
  );
}
