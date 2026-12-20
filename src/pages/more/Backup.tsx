import { useRef, useState } from 'react';
import { AlertTriangle, Download, Trash2, Upload } from 'lucide-react';
import { useDB } from '../../data/store';
import { fixDB } from '../../data/sync';
import { Btn, Card, PageHeader } from '../../components/ui';
import { callAccounts } from '../../lib/accounts';
import { today } from '../../lib/format';
import { clearImgCache, fetchImg, uploadImg } from '../../lib/images';
import type { DB } from '../../types';

// Semua path gambar yang dipakai data (gambar project, foto nota, logo)
const imagePaths = (db: DB) => {
  const s = new Set<string>();
  db.projects.forEach((p) => p.gambar.forEach((g) => s.add(g.id)));
  db.txs.forEach((t) => t.fotoId && s.add(t.fotoId));
  if (db.settings.logoId) s.add(db.settings.logoId);
  return [...s];
};

// Penomoran dokumen tertinggi per jenis & tahun, dibaca dari data (P-2026-007 -> { P2026: 7 })
const countersOf = (db: DB) => {
  const c: Record<string, number> = {};
  const see = (no?: string) => {
    const m = /^(P|QT|INV|SJ)-(\d{4})-(\d+)$/.exec(no || '');
    if (m) c[m[1] + m[2]] = Math.max(c[m[1] + m[2]] || 0, Number(m[3]));
  };
  db.projects.forEach((p) => { see(p.kode); see(p.quotationNo); see(p.invoiceNo); });
  db.shipments.forEach((s) => see(s.no));
  return c;
};

export default function Backup() {
  const { db, replaceDB, reload, whenSaved, can } = useDB();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');

  const backup = async () => {
    try {
      const paths = imagePaths(db);
      const images: Record<string, string> = {};
      for (let i = 0; i < paths.length; i++) {
        setBusy(`Mengambil gambar ${i + 1} dari ${paths.length}...`);
        const u = await fetchImg(paths[i]);
        if (u) images[paths[i]] = u;
      }
      setBusy('Menyiapkan file...');
      const blob = new Blob([JSON.stringify({ app: 'firdaus-konveksi', version: 2, db, images })], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `backup-firdaus-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } finally {
      setBusy('');
    }
  };

  const restore = async (file: File) => {
    let data: { app?: string; version?: number; db?: DB; images?: Record<string, string> };
    try {
      data = JSON.parse(await file.text());
    } catch {
      return alert('File backup tidak bisa dibaca.');
    }
    if (data.app !== 'firdaus-konveksi' || !data.db || !Array.isArray(data.db.projects) || !Array.isArray(data.db.txs)) {
      return alert('File ini bukan backup Firdaus Konveksi.');
    }
    if (data.version !== 2) {
      return alert('Ini backup versi lama (data di HP). Tidak bisa dipulihkan ke server. Gunakan backup yang dibuat dari aplikasi versi baru ini.');
    }
    if (!window.confirm('Semua data di server akan DIGANTI dengan isi file backup, dan berlaku untuk semua akun. Lanjutkan?')) return;
    try {
      const nd = fixDB(data.db);
      const imgs = Object.entries(data.images || {});
      let gagal = 0;
      for (let i = 0; i < imgs.length; i++) {
        setBusy(`Mengunggah gambar ${i + 1} dari ${imgs.length}...`);
        if (!(await uploadImg(imgs[i][0], imgs[i][1], { upsert: true, silent: true }))) gagal++;
      }
      setBusy('Menyimpan data ke server...');
      replaceDB(nd);
      if (!(await whenSaved())) return; // pesan error merah sudah tampil
      const e = await callAccounts({ action: 'set_counters', counters: countersOf(nd) });
      alert(
        'Data berhasil dipulihkan.' +
          (gagal ? `\n${gagal} gambar gagal diunggah.` : '') +
          (e ? `\nCatatan: nomor dokumen otomatis belum disesuaikan (${e}).` : '')
      );
    } finally {
      setBusy('');
    }
  };

  const wipe = async () => {
    if (!window.confirm('HAPUS SEMUA DATA?\n\nSemua project, pelanggan, supplier, pekerja, uang, gambar, dan semua akun selain akun pemilik akan dihapus PERMANEN dari server.\n\nPengaturan Usaha (nama, alamat, rekening, logo) tetap ada.')) return;
    if (window.prompt('Untuk melanjutkan, ketik HAPUS (huruf besar):') !== 'HAPUS') return alert('Dibatalkan, tidak ada yang dihapus.');
    try {
      setBusy('Menghapus semua data...');
      await whenSaved(); // pastikan tidak ada penyimpanan yang masih berjalan
      const e = await callAccounts({ action: 'wipe', confirm: 'HAPUS SEMUA' });
      clearImgCache();
      await reload();
      alert(e ? 'Gagal menghapus: ' + e : 'Selesai. Semua data sudah dihapus; yang tersisa hanya akun pemilik dan Pengaturan Usaha.');
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <PageHeader title="Backup & Pembersihan" back="/lainnya" />
      <div className="p-4 space-y-3">
        <Card>
          <p className="text-sm text-slate-500 mb-3">
            Data tersimpan di server (Supabase) dan dipakai bersama oleh semua akun. Backup = salinan cadangan ke sebuah file (sudah termasuk gambar dan logo). Simpan rutin, misalnya tiap minggu, lalu kirim file-nya ke WhatsApp sendiri.
          </p>
          <div className={`grid gap-2 ${can.isOwner ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <Btn variant="ok" disabled={!!busy} onClick={backup}><Download size={20} /> Backup</Btn>
            {can.isOwner && <Btn variant="ghost" disabled={!!busy} onClick={() => fileRef.current?.click()}><Upload size={20} /> Pulihkan</Btn>}
          </div>
          {!can.isOwner && <p className="text-xs text-slate-500 mt-2">Memulihkan backup hanya bisa dilakukan oleh akun pemilik.</p>}
          <input
            ref={fileRef} type="file" accept="application/json,.json" className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void restore(f);
              e.target.value = '';
            }}
          />
          {busy && <div className="mt-3 rounded-xl bg-brand-100 text-brand-700 p-3 text-sm font-semibold">{busy} Jangan tutup halaman ini.</div>}
        </Card>

        {can.isOwner && (
          <Card className="!border-red-300">
            <div className="flex items-center gap-2 font-bold text-red-700 mb-1"><AlertTriangle size={20} /> Hapus Semua Data</div>
            <p className="text-sm text-slate-600 mb-3">
              Mengosongkan seluruh data di server: project, pelanggan, supplier, pekerja, absen, setoran, gaji, uang, gambar, dan nomor dokumen (mulai lagi dari 001). Semua akun lain juga dihapus, hanya akun pemilik yang tersisa. Pengaturan Usaha (nama, alamat, rekening, logo) tetap ada. Tidak bisa dibatalkan, jadi Backup dulu jika perlu.
            </p>
            <Btn variant="danger" full disabled={!!busy} onClick={wipe}><Trash2 size={20} /> Hapus Semua Data</Btn>
          </Card>
        )}
      </div>
    </>
  );
}
