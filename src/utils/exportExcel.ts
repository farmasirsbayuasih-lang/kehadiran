import ExcelJS from 'exceljs';
import {
  DEFAULT_KOP_URL,
  ExportScope,
  MeetingInfo,
} from '../types/attendance';
import {
  base64ToUint8Array,
  loadImageAsPngDataUrl,
  sanitizeFilename,
  triggerDownload,
} from './dateUtils';

export interface ExcelExportConfig {
  scope: ExportScope;
}

export async function exportMeetingToExcel(
  meeting: MeetingInfo,
  config: ExcelExportConfig
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Instalasi Farmasi RSUD Bayu Asih';
  workbook.created = new Date();

  const includeNo = meeting.showNomorColumn;
  const totalCols = includeNo ? 5 : 4;
  const lastColLetter = includeNo ? 'E' : 'D';

  const sheet = workbook.addWorksheet('Daftar Hadir', {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: (meeting.paperSize === 'f4' ? 5 : 9) as ExcelJS.PaperSize, // 9 = A4, 5 = Legal/F4
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.45,
        right: 0.45,
        top: 0.35,
        bottom: 0.45,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  // Column widths calibrated so total width ~= A4 printable area (~100 excel chars)
  if (includeNo) {
    sheet.columns = [
      { key: 'no', width: 6 },
      { key: 'nama', width: 34 },
      { key: 'unit', width: 25 },
      { key: 'jabatan', width: 25 },
      { key: 'ttd', width: 22 },
    ];
  } else {
    sheet.columns = [
      { key: 'nama', width: 36 },
      { key: 'unit', width: 27 },
      { key: 'jabatan', width: 26 },
      { key: 'ttd', width: 23 },
    ];
  }

  // Reserve top rows for KOP letterhead image
  sheet.mergeCells(`A1:${lastColLetter}4`);
  sheet.getRow(1).height = 24;
  sheet.getRow(2).height = 24;
  sheet.getRow(3).height = 24;
  sheet.getRow(4).height = 20;

  const kopUrl = meeting.customKopDataUrl || DEFAULT_KOP_URL;
  try {
    const kopInfo = await loadImageAsPngDataUrl(kopUrl);
    const kopBytes = base64ToUint8Array(kopInfo.base64);
    const kopImageId = workbook.addImage({
      buffer: kopBytes.buffer.slice(
        kopBytes.byteOffset,
        kopBytes.byteOffset + kopBytes.byteLength
      ) as ArrayBuffer,
      extension: 'png',
    });

    const totalPxWidth = includeNo ? 784 : 784;
    const drawHeight = Math.round(totalPxWidth / kopInfo.aspectRatio);
    // Adjust reserved rows height to fit KOP cleanly with crisp aspect ratio
    const ptsTotal = drawHeight * 0.75;
    sheet.getRow(1).height = ptsTotal * 0.25;
    sheet.getRow(2).height = ptsTotal * 0.25;
    sheet.getRow(3).height = ptsTotal * 0.25;
    sheet.getRow(4).height = ptsTotal * 0.25;

    sheet.addImage(kopImageId, {
      tl: { col: 0, row: 0 },
      ext: { width: totalPxWidth, height: drawHeight },
      editAs: 'oneCell',
    });
  } catch {
    const fallbackCell = sheet.getCell('A1');
    fallbackCell.value = 'PEMERINTAH KABUPATEN PURWAKARTA - RSUD "BAYU ASIH"';
    fallbackCell.font = { name: 'Calibri', size: 14, bold: true };
    fallbackCell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  // Spacer row
  sheet.getRow(5).height = 10;

  // Title Row
  sheet.mergeCells(`A6:${lastColLetter}6`);
  const titleCell = sheet.getCell('A6');
  titleCell.value = (meeting.judulDokumen || 'DAFTAR HADIR').toUpperCase();
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(6).height = 22;

  sheet.getRow(7).height = 8;

  // Metadata rows matching PDF layout
  const metaItems: [string, string, boolean][] = [
    ['Hari', meeting.hari || '-', false],
    ['Tanggal', meeting.tanggalDisplay || '-', false],
    ['Waktu', meeting.waktu || '-', false],
    ['Acara', meeting.acara || '-', false],
    ['Tempat', meeting.tempat || '-', true],
  ];

  let currentRow = 8;
  for (const [label, value, italic] of metaItems) {
    const labelStartCol = 1;
    const labelEndCol = includeNo ? 2 : 1;
    if (includeNo) {
      sheet.mergeCells(currentRow, labelStartCol, currentRow, labelEndCol);
    }
    const labelCell = sheet.getCell(currentRow, 1);
    labelCell.value = `${label}`;
    labelCell.font = { name: 'Calibri', size: 10.5, bold: false, color: { argb: 'FF0F172A' } };
    labelCell.alignment = { horizontal: 'left', vertical: 'middle' };

    const valueStartCol = includeNo ? 3 : 2;
    sheet.mergeCells(currentRow, valueStartCol, currentRow, totalCols);
    const valCell = sheet.getCell(currentRow, valueStartCol);
    valCell.value = `: ${value}`;
    valCell.font = {
      name: 'Calibri',
      size: 10.5,
      italic,
      color: { argb: 'FF0F172A' },
    };
    valCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    sheet.getRow(currentRow).height = 17;
    currentRow += 1;
  }

  // Blank spacer before table
  sheet.getRow(currentRow).height = 10;
  currentRow += 1;

  // Table Header row matching PDF (#2B4C7E navy header + bold white text)
  const headerRowIdx = currentRow;
  const headerLabels = includeNo
    ? ['NO', 'NAMA', 'JABATAN', 'UNIT / DEPO', 'TANDA TANGAN']
    : ['NAMA', 'JABATAN', 'UNIT / DEPO', 'TANDA TANGAN'];

  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.height = 26;
  headerLabels.forEach((lbl, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = lbl;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2B4C7E' },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF2B4C7E' } },
      left: { style: 'thin', color: { argb: 'FF2B4C7E' } },
      bottom: { style: 'thin', color: { argb: 'FF2B4C7E' } },
      right: { style: 'thin', color: { argb: 'FF2B4C7E' } },
    };
  });

  // Repeat table header row on printed pages
  sheet.pageSetup.printTitlesRow = `${headerRowIdx}:${headerRowIdx}`;
  currentRow += 1;

  const entries =
    config.scope === 'signed'
      ? meeting.entries.filter((e) => Boolean(e.signatureDataUrl))
      : meeting.entries;

  const thinBorder = {
    top: { style: 'thin' as const, color: { argb: 'FF94A3B8' } },
    left: { style: 'thin' as const, color: { argb: 'FF94A3B8' } },
    bottom: { style: 'thin' as const, color: { argb: 'FF94A3B8' } },
    right: { style: 'thin' as const, color: { argb: 'FF94A3B8' } },
  };

  if (entries.length === 0) {
    sheet.mergeCells(currentRow, 1, currentRow, totalCols);
    const emptyCell = sheet.getCell(currentRow, 1);
    emptyCell.value = 'Belum ada pegawai yang menandatangani daftar hadir ini.';
    emptyCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
    emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
    emptyCell.border = thinBorder;
    sheet.getRow(currentRow).height = 28;
    currentRow += 1;
  } else {
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const isZebra = i % 2 === 1;
      const row = sheet.getRow(currentRow);
      row.height = 34;

      const values = includeNo
        ? [i + 1, entry.nama, entry.jabatan, entry.unit, config.scope === 'blank' ? `${i + 1}.` : '']
        : [entry.nama, entry.jabatan, entry.unit, config.scope === 'blank' ? `${i + 1}.` : ''];

      values.forEach((val, colIdx) => {
        const cell = row.getCell(colIdx + 1);
        cell.value = val;
        cell.font = {
          name: 'Calibri',
          size: 9.5,
          color: {
            argb:
              config.scope === 'blank' && colIdx === totalCols - 1
                ? 'FF94A3B8'
                : 'FF182230',
          },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isZebra ? 'FFF2F5F9' : 'FFFFFFFF' },
        };
        cell.alignment = {
          horizontal: includeNo && colIdx === 0 ? 'center' : 'left',
          vertical:
            config.scope === 'blank' && colIdx === totalCols - 1 ? 'bottom' : 'middle',
          wrapText: true,
        };
        cell.border = thinBorder;
      });

      // Embed signature image inside the last column cell
      if (config.scope !== 'blank' && entry.signatureDataUrl) {
        try {
          const sigInfo = await loadImageAsPngDataUrl(entry.signatureDataUrl);
          const sigBytes = base64ToUint8Array(sigInfo.base64);
          const sigId = workbook.addImage({
            buffer: sigBytes.buffer.slice(
              sigBytes.byteOffset,
              sigBytes.byteOffset + sigBytes.byteLength
            ) as ArrayBuffer,
            extension: 'png',
          });

          const maxW = 112;
          const maxH = 34;
          let drawW = maxW;
          let drawH = drawW / sigInfo.aspectRatio;
          if (drawH > maxH) {
            drawH = maxH;
            drawW = drawH * sigInfo.aspectRatio;
          }

          sheet.addImage(sigId, {
            tl: {
              col: totalCols - 1 + 0.14,
              row: currentRow - 1 + 0.14,
            },
            ext: {
              width: Math.round(drawW),
              height: Math.round(drawH),
            },
            editAs: 'oneCell',
          });
        } catch {
          // ignore corrupted signature
        }
      }

      currentRow += 1;
    }
  }

  // Optional approval block
  if (meeting.showApprovalBlock) {
    currentRow += 2;
    const startSignCol = includeNo ? 4 : 3;
    sheet.mergeCells(currentRow, startSignCol, currentRow, totalCols);
    sheet.getCell(currentRow, startSignCol).value = `Purwakarta, ${
      meeting.tanggalDisplay || '____________'
    }`;
    sheet.getCell(currentRow, startSignCol).alignment = { horizontal: 'center' };
    sheet.getCell(currentRow, startSignCol).font = { name: 'Calibri', size: 10 };

    currentRow += 1;
    sheet.mergeCells(currentRow, startSignCol, currentRow, totalCols);
    sheet.getCell(currentRow, startSignCol).value =
      meeting.approvalTitle || 'Kepala Instalasi Farmasi';
    sheet.getCell(currentRow, startSignCol).alignment = { horizontal: 'center' };
    sheet.getCell(currentRow, startSignCol).font = { name: 'Calibri', size: 10 };

    currentRow += 4;
    sheet.mergeCells(currentRow, startSignCol, currentRow, totalCols);
    const nameCell = sheet.getCell(currentRow, startSignCol);
    nameCell.value = meeting.approvalName || '_______________________';
    nameCell.alignment = { horizontal: 'center' };
    nameCell.font = { name: 'Calibri', size: 10, bold: true, underline: true };

    if (meeting.approvalNip) {
      currentRow += 1;
      sheet.mergeCells(currentRow, startSignCol, currentRow, totalCols);
      const nipCell = sheet.getCell(currentRow, startSignCol);
      nipCell.value = `NIP. ${meeting.approvalNip}`;
      nipCell.alignment = { horizontal: 'center' };
      nipCell.font = { name: 'Calibri', size: 9.5 };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const scopeSuffix =
    config.scope === 'signed' ? '_HADIR' : config.scope === 'blank' ? '_KOSONG' : '';
  const filename = `DAFTAR_HADIR_${sanitizeFilename(meeting.acara)}_${sanitizeFilename(
    meeting.tanggalDisplay
  )}${scopeSuffix}.xlsx`;

  triggerDownload(blob, filename);
}
