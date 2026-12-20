export const rp = (n: number) => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID');

// ID unik berbentuk UUID v4 (tabel Supabase memakai uuid). Tidak memakai crypto.randomUUID langsung
// karena tidak tersedia di HTTP biasa (mis. membuka lewat IP jaringan lokal saat tes di HP).
export const uid = () => {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());

export const addDays = (n: number, from?: string) => {
  const d = from ? new Date(from + 'T00:00:00') : new Date();
  d.setDate(d.getDate() + n);
  return ymd(d);
};

export const tgl = (s?: string) =>
  s ? new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';

export const hariTgl = (s: string) =>
  new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const bulanLabel = (ym: string) =>
  new Date(ym + '-01T00:00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

// selisih hari dari hari ini (negatif = sudah lewat)
export const daysLeft = (s?: string) => {
  if (!s) return 999;
  const a = new Date(s + 'T00:00:00').getTime();
  const b = new Date(today() + 'T00:00:00').getTime();
  return Math.round((a - b) / 86400000);
};

export const waLink = (hp: string, text: string) => {
  let n = (hp || '').replace(/\D/g, '');
  if (n.startsWith('0')) n = '62' + n.slice(1);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
};

// Syarat & ketentuan: tulis {dp} di teks, otomatis diganti persen DP project (mis. "DP {dp}% saat order disetujui").
// Jika project tanpa DP (0%), baris yang berisi {dp} dihilangkan dan nomor urut (1. 2. 3.) dirapikan ulang.
export const syaratText = (t: string, dpPct: number) => {
  let lines = (t || '').split('\n');
  if (dpPct > 0) lines = lines.map((l) => l.replace(/\{dp\}/gi, String(dpPct)));
  else lines = lines.filter((l) => !/\{dp\}/i.test(l));
  let n = 0;
  return lines.map((l) => (/^\d+\.\s/.test(l) ? `${++n}. ${l.replace(/^\d+\.\s/, '')}` : l)).join('\n');
};

export const sizesText = (s: Record<string, number>) =>
  Object.entries(s || {})
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k}:${v}`)
    .join('  ');
