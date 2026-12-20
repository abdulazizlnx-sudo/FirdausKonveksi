import type { DB } from '../types';
import { buildReport, persenBeda, type Mode } from './report';
import { rp, tgl, today } from './format';

// ============================================================
// PDF LAPORAN KEUANGAN (A4). Gaya sama dengan dokumen lain (lib/pdf.ts):
// isi Times, footer usaha Arial Bold di dasar tiap halaman.
// ============================================================

type RGB = [number, number, number];
const INK: RGB = [0, 0, 0];
const GRAY: RGB = [75, 75, 75];
const LINE: RGB = [110, 110, 110];
const FONT = 'times';
const FS = 1.12;
const W = 210;
const H = 297;
const M = 15;
const CW = W - 2 * M;
const BOTTOM = 24;

interface Args {
  db: DB;
  ym: string; // "YYYY-MM" (bulan acuan)
  mode: Mode;
  logo?: string | null;
}

export async function buildReportPdf({ db, ym, mode, logo }: Args): Promise<{ blob: Blob; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const r = buildReport(db, ym, mode);
  const s = db.settings;

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  doc.setProperties({ title: `Laporan Keuangan ${r.label}`, author: s.namaUsaha, creator: 'Firdaus Konveksi' });

  const setText = (size: number, bold = false, color: RGB = INK) => {
    doc.setFont(FONT, bold ? 'bold' : 'normal');
    doc.setFontSize(size * FS);
    doc.setTextColor(...color);
  };
  const wrap = (txt: string, width: number): string[] => (txt ? (doc.splitTextToSize(txt, width) as string[]) : []);
  let y = M;
  const ensure = (h: number) => {
    if (y + h > H - BOTTOM) {
      doc.addPage();
      y = M;
    }
  };
  const lastY = () => (doc as any).lastAutoTable.finalY as number;

  // ---------- Kop ----------
  let leftX = M;
  let logoBottom = M;
  if (logo) {
    try {
      const pr = doc.getImageProperties(logo);
      let w = 16 * (pr.width / pr.height);
      let h = 16;
      if (w > 38) {
        w = 38;
        h = 38 * (pr.height / pr.width);
      }
      doc.addImage(logo, pr.fileType, M, M, w, h);
      leftX = M + w + 4;
      logoBottom = M + h;
    } catch {
      /* logo rusak: abaikan */
    }
  }
  const leftW = 112 - (leftX - M);
  setText(18, true);
  const nameLines = wrap(s.namaUsaha, leftW);
  let ly = M + 6;
  doc.text(nameLines, leftX, ly);
  ly += (nameLines.length - 1) * 7.8 + 5.5;
  setText(9, false, GRAY);
  const addr = wrap(s.alamat, leftW);
  doc.text(addr, leftX, ly);
  ly += addr.length * 4.2;
  doc.text(`Telp/WA: ${s.hp}`, leftX, ly);
  ly += 2;

  setText(13, true);
  doc.text('LAPORAN KEUANGAN', W - M, M + 5, { align: 'right' });
  setText(10.5, true);
  doc.text(r.label, W - M, M + 11, { align: 'right' });
  setText(9, false, GRAY);
  doc.text(`Dicetak: ${tgl(today())}`, W - M, M + 16, { align: 'right' });

  y = Math.max(ly, logoBottom, M + 18) + 3;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.7);
  doc.line(M, y, W - M, y);
  y += 7;

  // ---------- Pembantu tabel ----------
  const base: any = {
    margin: { left: M, right: M, top: M, bottom: BOTTOM },
    tableWidth: CW,
    theme: 'grid',
    styles: { font: FONT, fontSize: 9.5 * FS, cellPadding: 2, lineColor: LINE, lineWidth: 0.2, textColor: INK, valign: 'top' },
    headStyles: { fillColor: [235, 235, 235], textColor: INK, fontStyle: 'bold' },
    footStyles: { fillColor: [245, 245, 245], textColor: INK, fontStyle: 'bold' },
  };
  const title = (t: string, note?: string) => {
    ensure(note ? 30 : 24);
    setText(11.5, true);
    doc.text(t, M, y);
    y += 2.5;
    if (note) {
      setText(8.5, false, GRAY);
      doc.text(note, M, y + 2.2);
      y += 4;
    }
  };
  const empty = (t: string) => {
    setText(9.5, false, GRAY);
    doc.text(t, M, y + 4);
    y += 11;
  };
  const right = { halign: 'right' as const };

  // ---------- 1. Ringkasan ----------
  title('Ringkasan');
  autoTable(doc, {
    ...base,
    startY: y,
    body: [
      ['Uang masuk', rp(r.masuk)],
      ['Uang keluar', rp(r.keluar)],
      [{ content: 'Sisa uang (masuk dikurangi keluar)', styles: { fontStyle: 'bold' } }, { content: rp(r.selisih), styles: { fontStyle: 'bold', halign: 'right' } }],
    ],
    columnStyles: { 0: { cellWidth: 110 }, 1: { cellWidth: CW - 110, ...right, fontStyle: 'bold' } },
  });
  y = lastY() + 5;
  const bm = persenBeda(r.masuk, r.prevMasuk);
  const bk = persenBeda(r.keluar, r.prevKeluar);
  setText(9.5, false, GRAY);
  if (bm !== null) {
    doc.text(`Uang masuk ${bm >= 0 ? 'naik' : 'turun'} ${Math.abs(bm)}% dibanding ${r.prevLabel} (${rp(r.prevMasuk)}).`, M, y);
    y += 4.8;
  }
  if (bk !== null) {
    doc.text(`Uang keluar ${bk >= 0 ? 'naik' : 'turun'} ${Math.abs(bk)}% dibanding ${r.prevLabel} (${rp(r.prevKeluar)}).`, M, y);
    y += 4.8;
  }
  y += 4;

  // ---------- 2. Sorotan ----------
  const sorot: string[][] = [];
  if (r.keluarKat[0]) sorot.push(['Pengeluaran terbesar', `${r.keluarKat[0].nama}: ${rp(r.keluarKat[0].jumlah)} (${r.keluarKat[0].pct}% dari semua uang keluar)`]);
  sorot.push(['Gaji karyawan dibayar', `${rp(r.gaji)}${r.gajiList.length ? ` untuk ${r.gajiList.length} orang` : ''}${r.kasbon ? `. Kasbon diberikan: ${rp(r.kasbon)}` : ''}`]);
  if (r.belanjaTerbesar) {
    const b = r.belanjaTerbesar;
    sorot.push(['Satu belanja terbesar', `${rp(b.jumlah)} - ${b.kategori}${b.catatan ? ` (${b.catatan})` : ''}, ${tgl(b.tanggal)}`]);
  }
  if (r.supplier[0]) sorot.push(['Paling banyak belanja di', `${r.supplier[0].nama}: ${rp(r.supplier[0].jumlah)}`]);
  if (r.projectKeluar[0]) sorot.push(['Project paling banyak habis uang', `${r.projectKeluar[0].nama}: ${rp(r.projectKeluar[0].jumlah)}`]);
  const topNilai = [...r.ranking].sort((a, b) => b.nilai - a.nilai)[0];
  const topUntung = [...r.ranking].sort((a, b) => b.untung - a.untung)[0];
  if (topNilai) sorot.push(['Project terbesar (nilai order)', `${topNilai.nama}: ${rp(topNilai.nilai)}`]);
  if (topUntung) sorot.push(['Project paling untung', `${topUntung.nama}: ${rp(topUntung.untung)} (${topUntung.margin}%)`]);
  title('Hal Penting');
  autoTable(doc, {
    ...base,
    startY: y,
    body: sorot,
    columnStyles: { 0: { cellWidth: 58, fontStyle: 'bold' }, 1: { cellWidth: CW - 58 } },
  });
  y = lastY() + 8;

  // ---------- 3. Uang keluar per kategori ----------
  title('Uang Keluar untuk Apa Saja');
  if (!r.keluarKat.length) empty('Tidak ada uang keluar pada periode ini.');
  else {
    autoTable(doc, {
      ...base,
      startY: y,
      head: [['Untuk', 'Jumlah', '%']],
      body: r.keluarKat.map((k) => [k.nama, rp(k.jumlah), `${k.pct}%`]),
      foot: [['Total', rp(r.keluar), '100%']],
      showFoot: 'lastPage',
      columnStyles: { 0: { cellWidth: 100 }, 1: { cellWidth: 50, ...right }, 2: { cellWidth: 30, ...right } },
      didParseCell: (d: any) => {
        if (d.column.index > 0 && (d.section === 'head' || d.section === 'foot')) d.cell.styles.halign = 'right';
      },
    });
    y = lastY() + 8;
  }

  // ---------- 4. Uang masuk per kategori ----------
  title('Uang Masuk dari Mana');
  if (!r.masukKat.length) empty('Tidak ada uang masuk pada periode ini.');
  else {
    autoTable(doc, {
      ...base,
      startY: y,
      head: [['Dari', 'Jumlah', '%']],
      body: r.masukKat.map((k) => [k.nama, rp(k.jumlah), `${k.pct}%`]),
      foot: [['Total', rp(r.masuk), '100%']],
      showFoot: 'lastPage',
      columnStyles: { 0: { cellWidth: 100 }, 1: { cellWidth: 50, ...right }, 2: { cellWidth: 30, ...right } },
      didParseCell: (d: any) => {
        if (d.column.index > 0 && (d.section === 'head' || d.section === 'foot')) d.cell.styles.halign = 'right';
      },
    });
    y = lastY() + 8;
  }

  // ---------- 5. Gaji karyawan ----------
  title('Gaji Karyawan', 'Yang sudah dibayar pada periode ini');
  if (!r.gajiList.length) empty('Belum ada gaji yang dibayar pada periode ini.');
  else {
    autoTable(doc, {
      ...base,
      startY: y,
      head: [['Nama', 'Upah', 'Potong kasbon', 'Dibayar']],
      body: r.gajiList.map((g) => [g.nama, rp(g.gross), g.kasbon ? `- ${rp(g.kasbon)}` : '-', rp(g.net)]),
      foot: [['Total', rp(r.gajiList.reduce((a, g) => a + g.gross, 0)), `- ${rp(r.gajiList.reduce((a, g) => a + g.kasbon, 0))}`, rp(r.gajiList.reduce((a, g) => a + g.net, 0))]],
      showFoot: 'lastPage',
      columnStyles: { 0: { cellWidth: 66 }, 1: { cellWidth: 38, ...right }, 2: { cellWidth: 38, ...right }, 3: { cellWidth: 38, ...right } },
      didParseCell: (d: any) => {
        if (d.column.index > 0 && (d.section === 'head' || d.section === 'foot')) d.cell.styles.halign = 'right';
      },
    });
    y = lastY() + 8;
  }

  // ---------- 6. Peringkat project ----------
  title('Peringkat Project', 'Semua project yang sedang/sudah produksi (bukan hanya periode ini). Pengeluaran = belanja + upah tukang.');
  if (!r.ranking.length) empty('Belum ada project produksi.');
  else {
    autoTable(doc, {
      ...base,
      startY: y,
      head: [['Project', 'Nilai order', 'Pengeluaran', 'Untung', '%']],
      body: [...r.ranking].sort((a, b) => b.nilai - a.nilai).slice(0, 15).map((p) => [`${p.nama}\n${p.kode}`, rp(p.nilai), rp(p.pengeluaran), rp(p.untung), `${p.margin}%`]),
      columnStyles: { 0: { cellWidth: 62 }, 1: { cellWidth: 36, ...right }, 2: { cellWidth: 36, ...right }, 3: { cellWidth: 36, ...right }, 4: { cellWidth: 10, ...right } },
      didParseCell: (d: any) => {
        if (d.column.index > 0 && d.section === 'head') d.cell.styles.halign = 'right';
      },
    });
    y = lastY() + 8;
  }

  // ---------- 7. Tagihan belum lunas ----------
  title('Tagihan Belum Lunas');
  if (!r.piutang.length) empty('Semua tagihan sudah lunas.');
  else {
    autoTable(doc, {
      ...base,
      startY: y,
      head: [['Project', 'Pelanggan', 'Sisa tagihan']],
      body: r.piutang.map((x) => [`${x.nama} (${x.kode})`, x.pelanggan, rp(x.sisa)]),
      foot: [['Total belum dibayar', '', rp(r.piutangTotal)]],
      showFoot: 'lastPage',
      columnStyles: { 0: { cellWidth: 88 }, 1: { cellWidth: 54 }, 2: { cellWidth: 38, ...right } },
      didParseCell: (d: any) => {
        if (d.column.index === 2 && (d.section === 'head' || d.section === 'foot')) d.cell.styles.halign = 'right';
      },
    });
    y = lastY() + 8;
  }

  // ---------- 8. Rincian transaksi ----------
  title('Rincian Catatan Uang', `${r.txs.length} catatan, urut tanggal`);
  if (!r.txs.length) empty('Tidak ada catatan uang pada periode ini.');
  else {
    autoTable(doc, {
      ...base,
      startY: y,
      head: [['Tanggal', 'Jenis', 'Kategori', 'Project / catatan', 'Jumlah']],
      body: r.txs.map((t) => {
        const p = db.projects.find((x) => x.id === t.projectId);
        const ket = [p?.kode, t.catatan].filter(Boolean).join(' - ');
        return [tgl(t.tanggal), t.jenis === 'masuk' ? 'Masuk' : 'Keluar', t.kategori, ket || '-', `${t.jenis === 'masuk' ? '+' : '-'} ${rp(t.jumlah)}`];
      }),
      columnStyles: { 0: { cellWidth: 25 }, 1: { cellWidth: 16 }, 2: { cellWidth: 32 }, 3: { cellWidth: 69 }, 4: { cellWidth: 38, ...right } },
      didParseCell: (d: any) => {
        if (d.column.index === 4 && d.section === 'head') d.cell.styles.halign = 'right';
      },
    });
    y = lastY() + 6;
  }

  // ---------- Footer usaha (dasar tiap halaman) + nomor halaman ----------
  const n = doc.getNumberOfPages();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const footLines = s.footer ? (doc.splitTextToSize(s.footer, CW) as string[]) : [];
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    if (footLines.length) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text(footLines, W / 2, H - 12 - (footLines.length - 1) * 4.4, { align: 'center' });
    }
    if (n > 1) {
      setText(8, false, GRAY);
      doc.text(`Laporan Keuangan ${r.label}  -  Halaman ${i} dari ${n}`, W / 2, H - 6, { align: 'center' });
    }
  }

  const safe = `Laporan-Keuangan_${r.label}`.replace(/[^\w.-]+/g, '-').replace(/-+/g, '-');
  return { blob: doc.output('blob'), filename: `${safe}.pdf` };
}
