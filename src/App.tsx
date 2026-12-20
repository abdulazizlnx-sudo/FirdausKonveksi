import { HashRouter, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom';
import { Home, FolderKanban, Users, Wallet, Menu } from 'lucide-react';
import { useDB } from './data/store';
import Beranda from './pages/Beranda';
import Projects from './pages/Projects';
import ProjectNew from './pages/ProjectNew';
import ProjectDetail from './pages/ProjectDetail';
import DocView from './pages/DocView';
import Workers from './pages/Workers';
import Finance from './pages/Finance';
import More from './pages/More';
import Pelanggan from './pages/more/Pelanggan';
import Supplier from './pages/more/Supplier';
import Pengaturan from './pages/more/Pengaturan';
import Backup from './pages/more/Backup';
import Panduan from './pages/more/Panduan';
import KelolaAkun from './pages/more/KelolaAkun';
import { useAuth } from './auth';

function Shell() {
  const { can } = useDB();
  const { profile } = useAuth();
  const loc = useLocation();

  // Dokumen (quotation/invoice/surat jalan) dirender DI LUAR wadah aplikasi
  // supaya hasil cetak/PDF berupa lembar A4 penuh, tanpa bingkai aplikasi.
  if (loc.pathname.startsWith('/dokumen')) {
    return (
      <Routes>
        <Route path="/dokumen/:pid/:jenis" element={can.documents ? <DocView /> : <Navigate to="/" />} />
      </Routes>
    );
  }

  const nav = [
    { to: '/', label: 'Beranda', icon: Home, show: true },
    { to: '/project', label: 'Project', icon: FolderKanban, show: true },
    { to: '/pekerja', label: 'Pekerja', icon: Users, show: can.workers },
    { to: '/uang', label: 'Uang', icon: Wallet, show: can.money },
    { to: '/lainnya', label: 'Lainnya', icon: Menu, show: true },
  ].filter((n) => n.show);

  return (
    <>
      <div className="max-w-xl mx-auto min-h-screen bg-slate-50 pb-28 shadow-xl">
        <Routes>
          <Route path="/" element={<Beranda />} />
          <Route path="/project" element={<Projects />} />
          <Route path="/project/baru" element={can.money ? <ProjectNew /> : <Navigate to="/project" />} />
          <Route path="/project/:id" element={<ProjectDetail />} />
          <Route path="/pekerja" element={can.workers ? <Workers /> : <Navigate to="/" />} />
          <Route path="/uang" element={can.money ? <Finance /> : <Navigate to="/" />} />
          <Route path="/lainnya" element={<More />} />
          <Route path="/lainnya/pelanggan" element={can.customers ? <Pelanggan /> : <Navigate to="/lainnya" />} />
          <Route path="/lainnya/supplier" element={can.suppliers ? <Supplier /> : <Navigate to="/lainnya" />} />
          <Route path="/lainnya/pengaturan" element={can.manage ? <Pengaturan /> : <Navigate to="/lainnya" />} />
          <Route path="/lainnya/backup" element={can.manage ? <Backup /> : <Navigate to="/lainnya" />} />
          <Route path="/lainnya/panduan" element={<Panduan />} />
          <Route path="/lainnya/akun" element={profile?.role === 'owner' ? <KelolaAkun /> : <Navigate to="/lainnya" />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </div>
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 no-print" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="max-w-xl mx-auto grid" style={{ gridTemplateColumns: `repeat(${nav.length}, 1fr)` }}>
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to} to={to} end={to === '/'}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2.5 text-xs font-semibold ${isActive ? 'text-brand-600' : 'text-slate-500'}`}
            >
              <Icon size={26} />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
