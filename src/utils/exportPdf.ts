import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DEFAULT_KOP_URL,
  ExportScope,
  MeetingInfo,
} from '../types/attendance';
import {
  loadImageAsPngDataUrl,
  LoadedImageInfo,
  sanitizeFilename,
} from './dateUtils';

export interface PdfExportConfig {
  scope: ExportScope;
}

export async function exportMeetingToPdf(
  meeting: MeetingInfo,
  config: PdfExportConfig
): Promise<void> {
  const isF4 = meeting.paperSize === 'f4';
  const pageWidth = isF4 ? 215 : 210;
  const pageHeight = isF4 ? 330 : 297;
  const marginLeft = 14;
  const marginRight = 14;
  const marginTop = 10;
  const marginBottom = 14;
  const usableWidth = pageWidth - marginLeft - marginRight;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageWidth, pageHeight],
    compress: true,
  });

  // Load KOP image (exact aspect ratio preserved)
  const kopUrl = meeting.customKopDataUrl || DEFAULT_KOP_URL;
  let kopInfo: LoadedImageInfo | null = null;
  try {
    kopInfo = await loadImageAsPngDataUrl(kopUrl);
  } catch {
    kopInfo = null;
  }

  let cursorY = marginTop;

  if (kopInfo) {
    const kopHeight = usableWidth / kopInfo.aspectRatio;
    doc.addImage(
      kopInfo.dataUrl,
      'PNG',
      marginLeft,
      cursorY,
      usableWidth,
      kopHeight,
      undefined,
      'FAST'
    );
    cursorY += kopHeight + 5;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('PEMERINTAH KABUPATEN PURWAKARTA', pageWidth / 2, cursorY + 6, {
      align: 'center',
    });
    doc.setFontSize(16);
    doc.text('RSUD "BAYU ASIH"', pageWidth / 2, cursorY + 13, {
      align: 'center',
    });
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.8);
    doc.line(marginLeft, cursorY + 18, pageWidth - marginRight, cursorY + 18);
    cursorY += 24;
  }

  // Centered title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text((meeting.judulDokumen || 'DAFTAR HADIR').toUpperCase(), pageWidth / 2, cursorY + 2, {
    align: 'center',
  });
  cursorY += 9;

  // Meeting Metadata block matching uploaded PDF
  const metaRows: [string, string, boolean][] = [
    ['Hari', meeting.hari || '-', false],
    ['Tanggal', meeting.tanggalDisplay || '-', false],
    ['Waktu', meeting.waktu || '-', false],
    ['Acara', meeting.acara || '-', false],
    ['Tempat', meeting.tempat || '-', true],
  ];

  doc.setFontSize(10);
  const labelWidth = 22;
  const colonX = marginLeft + labelWidth;
  const valueX = colonX + 4;
  const maxValueWidth = usableWidth - labelWidth - 4;

  for (const [label, value, italic] of metaRows) {
    doc.setFont('helvetica', 'normal');
    doc.text(label, marginLeft, cursorY);
    doc.text(':', colonX, cursorY);
    doc.setFont('helvetica', italic ? 'italic' : 'normal');
    const wrapped = doc.splitTextToSize(value, maxValueWidth);
    doc.text(wrapped, valueX, cursorY);
    cursorY += wrapped.length * 5 + 0.6;
  }

  cursorY += 3;

  // Prepare entries based on selected scope
  const entries =
    config.scope === 'signed'
      ? meeting.entries.filter((e) => Boolean(e.signatureDataUrl))
      : meeting.entries;

  // Preload all signature PNGs for fast, accurate embedding inside autoTable
  const sigMap = new Map<number, LoadedImageInfo>();
  if (config.scope !== 'blank') {
    await Promise.all(
      entries.map(async (entry, idx) => {
        if (!entry.signatureDataUrl) return;
        try {
          const info = await loadImageAsPngDataUrl(entry.signatureDataUrl);
          sigMap.set(idx, info);
        } catch {
          // skip corrupted image
        }
      })
    );
  }

  // Adaptive row height so tables stay balanced & readable
  const count = entries.length;
  const minRowHeight =
    config.scope === 'blank' ? 11.5 : count <= 22 ? 12.5 : count <= 40 ? 11.5 : 10.5;

  const includeNo = meeting.showNomorColumn;
  const head = includeNo
    ? [['NO', 'NAMA', 'JABATAN', 'UNIT / DEPO', 'TANDA TANGAN']]
    : [['NAMA', 'JABATAN', 'UNIT / DEPO', 'TANDA TANGAN']];

  const body =
    entries.length === 0
      ? [
          includeNo
            ? ['', 'Belum ada peserta yang mengisi formulir.', '', '', '']
            : ['Belum ada peserta yang mengisi formulir.', '', '', ''],
        ]
      : entries.map((entry, idx) => {
          const sigText = config.scope === 'blank' ? `${idx + 1}.` : '';
          return includeNo
            ? [String(idx + 1), entry.nama, entry.jabatan, entry.unit, sigText]
            : [entry.nama, entry.jabatan, entry.unit, sigText];
        });

  const colNoW = includeNo ? 10 : 0;
  const remW = usableWidth - colNoW;
  const columnStyles: Record<number, { cellWidth: number; halign?: 'center' | 'left' | 'right' }> =
    includeNo
      ? {
          0: { cellWidth: colNoW, halign: 'center' },
          1: { cellWidth: remW * 0.31, halign: 'left' },
          2: { cellWidth: remW * 0.24, halign: 'left' },
          3: { cellWidth: remW * 0.23, halign: 'left' },
          4: { cellWidth: remW * 0.22, halign: 'left' },
        }
      : {
          0: { cellWidth: remW * 0.31, halign: 'left' },
          1: { cellWidth: remW * 0.24, halign: 'left' },
          2: { cellWidth: remW * 0.23, halign: 'left' },
          3: { cellWidth: remW * 0.22, halign: 'left' },
        };

  const sigColIndex = includeNo ? 4 : 3;

  autoTable(doc, {
    startY: cursorY,
    margin: {
      top: 14,
      right: marginRight,
      bottom: marginBottom,
      left: marginLeft,
    },
    head,
    body,
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: count > 35 ? 8.2 : 9,
      textColor: [24, 34, 48],
      lineColor: [130, 145, 165],
      lineWidth: 0.22,
      cellPadding: { top: 2.2, right: 2.5, bottom: 2.2, left: 2.5 },
      valign: 'middle',
      minCellHeight: minRowHeight,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [43, 76, 126], // #2B4C7E matching uploaded PDF
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
      halign: 'center',
      valign: 'middle',
      minCellHeight: 9,
      lineColor: [43, 76, 126],
      lineWidth: 0.25,
    },
    alternateRowStyles: {
      fillColor: [242, 245, 249], // #F2F5F9 zebra stripe
    },
    columnStyles,
    didParseCell: (data) => {
      if (
        data.section === 'body' &&
        data.column.index === sigColIndex &&
        config.scope === 'blank'
      ) {
        data.cell.styles.textColor = [130, 140, 155];
        data.cell.styles.fontSize = 7.5;
        data.cell.styles.valign = 'bottom';
      }
    },
    didDrawCell: (data) => {
      if (
        data.section === 'body' &&
        data.column.index === sigColIndex &&
        config.scope !== 'blank' &&
        entries.length > 0
      ) {
        const sigInfo = sigMap.get(data.row.index);
        if (!sigInfo) return;
        const padX = 2.2;
        const padY = 1.2;
        const boxW = Math.max(4, data.cell.width - padX * 2);
        const boxH = Math.max(4, data.cell.height - padY * 2);

        let drawW = boxW;
        let drawH = drawW / sigInfo.aspectRatio;
        if (drawH > boxH) {
          drawH = boxH;
          drawW = drawH * sigInfo.aspectRatio;
        }

        const x = data.cell.x + (data.cell.width - drawW) / 2;
        const y = data.cell.y + (data.cell.height - drawH) / 2;
        doc.addImage(sigInfo.dataUrl, 'PNG', x, y, drawW, drawH, undefined, 'FAST');
      }
    },
  });

  // Optional approval signature block at bottom
  const lastTableEndY = (doc as unknown as { lastAutoTable?: { finalY: number } })
    .lastAutoTable?.finalY ?? cursorY;

  if (meeting.showApprovalBlock) {
    let blockY = lastTableEndY + 12;
    const neededHeight = 36;
    if (blockY + neededHeight > pageHeight - marginBottom) {
      doc.addPage([pageWidth, pageHeight], 'portrait');
      blockY = 20;
    }

    const centerX = pageWidth - marginRight - 36;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Purwakarta, ${meeting.tanggalDisplay || '________________'}`,
      centerX,
      blockY,
      { align: 'center' }
    );
    doc.text(meeting.approvalTitle || 'Kepala Instalasi Farmasi', centerX, blockY + 5, {
      align: 'center',
    });
    doc.setFont('helvetica', 'bold');
    const nameStr = meeting.approvalName || '_______________________';
    doc.text(nameStr, centerX, blockY + 26, { align: 'center' });
    const nameWidth = doc.getTextWidth(nameStr);
    doc.setLineWidth(0.28);
    doc.line(
      centerX - nameWidth / 2,
      blockY + 27,
      centerX + nameWidth / 2,
      blockY + 27
    );
    if (meeting.approvalNip) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.text(`NIP. ${meeting.approvalNip}`, centerX, blockY + 31.5, {
        align: 'center',
      });
    }
  }

  // Quiet page numbering footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(115, 128, 145);
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - marginRight,
      pageHeight - 6,
      { align: 'right' }
    );
    if (totalPages > 1 || meeting.acara) {
      doc.text(
        `RSUD "Bayu Asih" Purwakarta · ${meeting.tanggalDisplay || ''}`,
        marginLeft,
        pageHeight - 6,
        { align: 'left' }
      );
    }
  }

  const scopeSuffix =
    config.scope === 'signed' ? '_HADIR' : config.scope === 'blank' ? '_KOSONG' : '';
  const filename = `DAFTAR_HADIR_${sanitizeFilename(meeting.acara)}_${sanitizeFilename(
    meeting.tanggalDisplay
  )}${scopeSuffix}.pdf`;

  doc.save(filename);
}
