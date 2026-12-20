import type { DB, Project, Shipment } from '../types';
import { itemsTotal, projectDp, projectDpPersen, projectPaid, projectTotal, sumSizes } from './calc';
import { rp, sizesText, syaratText, tgl, today } from './format';

// ============================================================
// PEMBUAT PDF ASLI (A4) untuk Quotation / Invoice / Surat Jalan.
// Memakai jsPDF + jspdf-autotable (open source), TIDAK lewat window.print,
// jadi hasilnya selalu A4 bersih: tanpa header/footer browser.
// Library dimuat saat dibutuhkan saja (dynamic import) agar aplikasi tetap ringan.
// ============================================================

export type DocKind = 'quotation' | 'invoice' | 'suratjalan';

export const JUDUL: Record<DocKind, string> = {
  quotation: 'QUOTATION / PENAWARAN',
  invoice: 'INVOICE / TAGIHAN',
  suratjalan: 'SURAT JALAN',
};

interface Args {
  db: DB;
  p: Project;
  jenis: DocKind;
  shipment?: Shipment;
  logo?: string | null; // data URL gambar logo (opsional)
}

type RGB = [number, number, number];
// Gaya mengikuti invoice lama (SEBELUM ERP): isi = Times New Roman hitam, footer = Arial Bold
const INK: RGB = [0, 0, 0];
const GRAY: RGB = [75, 75, 75];
const LINE: RGB = [110, 110, 110];
const DARK: RGB = [0, 0, 0];
const FONT = 'times'; // setara Times New Roman
const FS = 1.12; // Times tampak lebih kecil dari Helvetica, jadi semua ukuran dikali ini
const BOTTOM = 24; // ruang kosong di dasar halaman untuk footer

const W = 210;
const H = 297;
const M = 15;
const CW = W - 2 * M; // 180mm lebar isi

export async function buildDocPdf({ db, p, jenis, shipment, logo }: Args): Promise<{ blob: Blob; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;

  const isSJ = jenis === 'suratjalan';
  const s = db.settings;
  const c = db.customers.find((x) => x.id === p.customerId);
  const nomor = (isSJ ? shipment?.no : jenis === 'quotation' ? p.quotationNo : p.invoiceNo) || '-';
  const tanggal = isSJ ? shipment?.tanggal || today() : today();
  const total = projectTotal(p);
  const paid = projectPaid(db, p.id);
  const dpPct = projectDpPersen(db, p);
  const dp = projectDp(db, p);

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  doc.setProperties({ title: `${JUDUL[jenis]} ${nomor}`, author: s.namaUsaha, creator: 'Firdaus Konveksi' });

  const setText = (size: number, bold = false, color: RGB = INK) => {
    doc.setFont(FONT, bold ? 'bold' : 'normal');
    doc.setFontSize(size * FS);
    doc.setTextColor(...color);
  };
  const hline = (y: number, w = 0.2, color: RGB = LINE, x1 = M, x2 = W - M) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(w);
    doc.line(x1, y, x2, y);
  };
  const wrap = (txt: string, width: number): string[] => (txt ? (doc.splitTextToSize(txt, width) as string[]) : []);
  let y = M;
  const ensure = (h: number) => {
    if (y + h > H - BOTTOM) {
      doc.addPage();
      y = M;
    }
  };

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
  doc.text(JUDUL[jenis], W - M, M + 5, { align: 'right' });
  setText(9.5);
  doc.text(`No: `, W - M - doc.getTextWidth(nomor) - 0.2, M + 11, { align: 'right' });
  setText(9.5, true);
  doc.text(nomor, W - M, M + 11, { align: 'right' });
  setText(9.5);
  doc.text(`Tanggal: ${tgl(tanggal)}`, W - M, M + 16, { align: 'right' });

  y = Math.max(ly, logoBottom, M + 18) + 3;
  hline(y, 0.7, DARK);
  y += 6;

  // ---------- Kepada / Project ----------
  const colR = M + 95;
  let yl = y;
  setText(8, false, GRAY);
  doc.text(isSJ ? 'Dikirim kepada' : 'Kepada', M, yl);
  yl += 4.5;
  setText(10, true);
  doc.text(wrap(c?.nama || '-', 85), M, yl);
  yl += 4.6 * wrap(c?.nama || '-', 85).length;
  setText(9.5);
  const alamatTujuan = wrap((isSJ ? shipment?.alamat : c?.alamat) || '', 85);
  doc.text(alamatTujuan, M, yl);
  yl += alamatTujuan.length * 4.3;
  if (c?.hp) {
    doc.text(c.hp, M, yl);
    yl += 4.3;
  }

  let yr = y;
  setText(8, false, GRAY);
  doc.text('Project', colR, yr);
  yr += 4.5;
  setText(10, true);
  const pn = wrap(p.nama, W - M - colR);
  doc.text(pn, colR, yr);
  yr += 4.6 * pn.length;
  setText(9.5);
  doc.text(`Kode: ${p.kode}`, colR, yr);
  yr += 4.3;
  if (!isSJ) {
    doc.text(`Deadline: ${tgl(p.deadline)}`, colR, yr);
    yr += 4.3;
  } else if (shipment?.catatan) {
    const cl = wrap(`Catatan: ${shipment.catatan}`, W - M - colR);
    doc.text(cl, colR, yr);
    yr += cl.length * 4.3;
  }
  y = Math.max(yl, yr) + 3;

  // ---------- Tabel barang ----------
  const rows = isSJ
    ? (shipment?.items || []).map((x) => ({ it: p.items.find((i) => i.id === x.itemId)!, sizes: x.sizes })).filter((r) => r.it)
    : p.items.map((it) => ({ it, sizes: it.sizes }));
  const totalQty = rows.reduce((a, r) => a + sumSizes(r.sizes), 0);

  // lebar kolom (mm) dibuat tetap supaya tinggi baris "Barang" bisa dihitung
  const widths = isSJ ? [9, 80, 77, 14] : [9, 62, 41, 12, 27, 29];
  const barangW = widths[1] - 4.4;
  const rich: Record<number, { name: string[]; det: string[]; note: string[]; h: number }> = {};
  rows.forEach(({ it }, i) => {
    setText(9.5, true);
    const name = wrap(it.nama, barangW);
    setText(8.5);
    const det = wrap([it.bahan, it.warna].filter(Boolean).join(', '), barangW);
    const note = wrap(it.catatan || '', barangW);
    rich[i] = { name, det, note, h: name.length * 4.4 + (det.length + note.length) * 3.9 + 4.4 };
  });

  const head = [['No', 'Barang', 'Rincian Ukuran', 'Qty', ...(isSJ ? [] : ['Harga', 'Jumlah'])]];
  const body = rows.map(({ it, sizes }, i) => {
    const q = sumSizes(sizes);
    return [String(i + 1), '', sizesText(sizes).replace(/ {2,}/g, '   '), String(q), ...(isSJ ? [] : [rp(it.harga), rp(q * it.harga)])];
  });
  const foot = [
    [
      { content: 'Total Qty', colSpan: 3, styles: { halign: 'right' as const } },
      { content: String(totalQty), styles: { halign: 'right' as const } },
      ...(isSJ ? [] : [{ content: '', colSpan: 2 }]),
    ],
  ];

  const columnStyles: Record<number, any> = {};
  widths.forEach((w, i) => (columnStyles[i] = { cellWidth: w }));
  columnStyles[2] = { cellWidth: widths[2], fontSize: 9 * FS };
  [3, 4, 5].forEach((i) => widths[i] && (columnStyles[i] = { ...columnStyles[i], halign: 'right' }));

  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M, top: M, bottom: BOTTOM },
    tableWidth: CW,
    theme: 'grid',
    head,
    body,
    foot,
    showFoot: 'lastPage',
    styles: { font: FONT, fontSize: 9.5 * FS, cellPadding: 2.2, lineColor: LINE, lineWidth: 0.2, textColor: INK, valign: 'top' },
    headStyles: { fillColor: [235, 235, 235], textColor: INK, fontStyle: 'bold' },
    footStyles: { fillColor: [245, 245, 245], textColor: INK, fontStyle: 'bold' },
    columnStyles,
    didParseCell: (d) => {
      if (d.section === 'head' && d.column.index >= 3) d.cell.styles.halign = 'right';
      if (d.section === 'body' && d.column.index === 1) {
        const r = rich[d.row.index];
        if (r) d.cell.styles.minCellHeight = r.h;
      }
    },
    didDrawCell: (d) => {
      if (d.section !== 'body' || d.column.index !== 1) return;
      const r = rich[d.row.index];
      if (!r) return;
      let ty = d.cell.y + 2.2;
      const tx = d.cell.x + 2.2;
      setText(9.5, true);
      r.name.forEach((ln) => {
        doc.text(ln, tx, ty, { baseline: 'top' });
        ty += 4.4;
      });
      setText(8.5, false, GRAY);
      [...r.det, ...r.note].forEach((ln) => {
        doc.text(ln, tx, ty, { baseline: 'top' });
        ty += 3.9;
      });
    },
  });
  y = ((doc as any).lastAutoTable.finalY as number) + 6;

  // ---------- Total, DP, Sisa ----------
  if (!isSJ) {
    const pays = db.txs.filter((t) => t.projectId === p.id && t.jenis === 'masuk').sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    const nRows = 2 + (p.ongkir > 0 ? 1 : 0) + (p.diskon > 0 ? 1 : 0) + 2 + (jenis === 'invoice' ? pays.length + 1 : 0);
    ensure(nRows * 5.6 + 8);
    const xL = W - M - 84;
    const xR = W - M;
    const row = (label: string, value: string, o: { bold?: boolean; size?: number; color?: RGB } = {}) => {
      setText(o.size || 9.5, !!o.bold, o.color || INK);
      doc.text(label, xL, y);
      doc.text(value, xR, y, { align: 'right' });
      y += (o.size || 9.5) > 10 ? 6.2 : 5.2;
    };
    row('Subtotal', rp(itemsTotal(p)));
    if (p.ongkir > 0) row('Ongkir', rp(p.ongkir));
    if (p.diskon > 0) row('Diskon', `- ${rp(p.diskon)}`);
    hline(y - 3.6, 0.5, DARK, xL, xR);
    y += 0.8;
    row('TOTAL', rp(total), { bold: true, size: 12 });

    // blok DP (garis putus-putus)
    doc.setLineDashPattern([0.8, 0.8], 0);
    hline(y - 2.2, 0.2, LINE, xL, xR);
    y += 1.2;
    if (dpPct > 0) {
      row(`DP (${dpPct}%)`, rp(dp), { bold: true, color: [51, 65, 85] });
      row('Sisa setelah DP', rp(Math.max(0, total - dp)), { color: [51, 65, 85] });
    } else {
      row('DP', 'Rp 0 (tanpa DP)', { bold: true, color: [51, 65, 85] });
    }
    hline(y - 3.4, 0.2, LINE, xL, xR);
    doc.setLineDashPattern([], 0);
    y += 0.6;

    if (jenis === 'invoice') {
      pays.forEach((t) => row(`${t.kategori} (${tgl(t.tanggal)})`, `- ${rp(t.jumlah)}`, { color: GRAY }));
      hline(y - 3.6, 0.5, DARK, xL, xR);
      y += 0.8;
      row('SISA TAGIHAN', total - paid <= 0 ? 'LUNAS' : rp(total - paid), { bold: true, size: 12 });
    }
    y += 3;
  }

  // ---------- Syarat & rekening ----------
  if (jenis === 'quotation' && s.syarat) {
    const lines = wrap(syaratText(s.syarat, dpPct), CW);
    ensure(8 + lines.length * 4.4);
    setText(9.5, true);
    doc.text('Syarat & Ketentuan', M, y);
    y += 4.8;
    setText(9, false, [51, 65, 85]);
    doc.text(lines, M, y);
    y += lines.length * 4.4 + 3;
  }
  if (!isSJ && s.rekening) {
    ensure(8);
    setText(9.5, true);
    doc.text('Pembayaran ke:', M, y);
    setText(9.5);
    doc.text(s.rekening, M + doc.getTextWidth('Pembayaran ke:  ') + 1, y);
    y += 6;
  }

  // ---------- Tanda tangan ----------
  ensure(46);
  y += 4;
  const sigW = 78;
  const sig = (x: number, label: string, nama: string) => {
    setText(9.5);
    doc.text(label, x + sigW / 2, y, { align: 'center' });
    hline(y + 22, 0.3, DARK, x, x + sigW);
    doc.text(nama, x + sigW / 2, y + 27, { align: 'center' });
  };
  const blank = '(                                   )';
  sig(M, isSJ ? 'Pengirim' : 'Hormat kami,', isSJ ? blank : s.namaUsaha);
  sig(W - M - sigW, isSJ ? 'Penerima' : 'Menyetujui,', isSJ ? blank : c?.nama || '');
  y += 36;

  // ---------- Footer (dasar tiap halaman, Arial Bold) + nomor halaman ----------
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
      doc.text(`${nomor}  -  Halaman ${i} dari ${n}`, W / 2, H - 6, { align: 'center' });
    }
  }

  const safe = `${nomor}_${c?.nama || p.nama}`.replace(/[^\w.-]+/g, '-').replace(/-+/g, '-');
  return { blob: doc.output('blob'), filename: `${safe}.pdf` };
}
