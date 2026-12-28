import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
} from 'docx';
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

export interface WordExportConfig {
  scope: ExportScope;
}

const MM_TO_TWIP = 56.6929;

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const CELL_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '8A98AC' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '8A98AC' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '8A98AC' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '8A98AC' },
};

const HEADER_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '2B4C7E' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '2B4C7E' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '2B4C7E' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '2B4C7E' },
};

export async function exportMeetingToWord(
  meeting: MeetingInfo,
  config: WordExportConfig
): Promise<void> {
  const isF4 = meeting.paperSize === 'f4';
  const pageWidthMm = isF4 ? 215 : 210;
  const pageHeightMm = isF4 ? 330 : 297;
  const marginXmm = 14;
  const marginTopMm = 10;
  const marginBottomMm = 14;
  const usableWidthMm = pageWidthMm - marginXmm * 2;
  const usableWidthTwip = Math.round(usableWidthMm * MM_TO_TWIP);

  const children: (Paragraph | Table)[] = [];

  // 1. Official KOP Letterhead Image
  const kopUrl = meeting.customKopDataUrl || DEFAULT_KOP_URL;
  try {
    const kopInfo = await loadImageAsPngDataUrl(kopUrl);
    const kopBytes = base64ToUint8Array(kopInfo.base64);
    const kopPxWidth = Math.round(usableWidthMm * 3.7795); // ~688px for A4 printable width
    const kopPxHeight = Math.round(kopPxWidth / kopInfo.aspectRatio);

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 140 },
        children: [
          new ImageRun({
            type: 'png',
            data: kopBytes,
            transformation: {
              width: kopPxWidth,
              height: kopPxHeight,
            },
          }),
        ],
      })
    );
  } catch {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: 'PEMERINTAH KABUPATEN PURWAKARTA',
            bold: true,
            size: 24,
            font: 'Calibri',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: 'RSUD "BAYU ASIH"',
            bold: true,
            size: 32,
            font: 'Calibri',
          }),
        ],
      })
    );
  }

  // 2. Document Title
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 180 },
      children: [
        new TextRun({
          text: (meeting.judulDokumen || 'DAFTAR HADIR').toUpperCase(),
          bold: true,
          size: 26, // 13pt
          font: 'Calibri',
          color: '0F172A',
        }),
      ],
    })
  );

  // 3. Borderless Meeting Metadata Table matching PDF
  const metaRows: [string, string, boolean][] = [
    ['Hari', meeting.hari || '-', false],
    ['Tanggal', meeting.tanggalDisplay || '-', false],
    ['Waktu', meeting.waktu || '-', false],
    ['Acara', meeting.acara || '-', false],
    ['Tempat', meeting.tempat || '-', true],
  ];

  const metaCol1 = Math.round(22 * MM_TO_TWIP);
  const metaCol2 = Math.round(4 * MM_TO_TWIP);
  const metaCol3 = usableWidthTwip - metaCol1 - metaCol2;

  children.push(
    new Table({
      width: { size: usableWidthTwip, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [metaCol1, metaCol2, metaCol3],
      borders: {
        top: NO_BORDER.top,
        bottom: NO_BORDER.bottom,
        left: NO_BORDER.left,
        right: NO_BORDER.right,
        insideHorizontal: NO_BORDER.top,
        insideVertical: NO_BORDER.left,
      },
      rows: metaRows.map(
        ([label, value, italic]) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: metaCol1, type: WidthType.DXA },
                borders: NO_BORDER,
                margins: { top: 20, bottom: 20, left: 0, right: 40 },
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({ text: label, size: 21, font: 'Calibri', color: '0F172A' }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: metaCol2, type: WidthType.DXA },
                borders: NO_BORDER,
                margins: { top: 20, bottom: 20, left: 0, right: 0 },
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({ text: ':', size: 21, font: 'Calibri', color: '0F172A' }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: metaCol3, type: WidthType.DXA },
                borders: NO_BORDER,
                margins: { top: 20, bottom: 20, left: 40, right: 0 },
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: value,
                        italics: italic,
                        size: 21,
                        font: 'Calibri',
                        color: '0F172A',
                      }),
                    ],
                  }),
                ],
              }),
            ],
          })
      ),
    })
  );

  // Spacer between metadata and attendance table
  children.push(
    new Paragraph({
      spacing: { before: 0, after: 140 },
      children: [],
    })
  );

  // 4. Attendance Table matching PDF styling (#2B4C7E navy header + zebra rows)
  const includeNo = meeting.showNomorColumn;
  const colNoW = includeNo ? Math.round(11 * MM_TO_TWIP) : 0;
  const remTwip = usableWidthTwip - colNoW;
  const colWidths = includeNo
    ? [
        colNoW,
        Math.round(remTwip * 0.31),
        Math.round(remTwip * 0.24),
        Math.round(remTwip * 0.23),
        remTwip -
          Math.round(remTwip * 0.31) -
          Math.round(remTwip * 0.24) -
          Math.round(remTwip * 0.23),
      ]
    : [
        Math.round(remTwip * 0.31),
        Math.round(remTwip * 0.24),
        Math.round(remTwip * 0.23),
        remTwip -
          Math.round(remTwip * 0.31) -
          Math.round(remTwip * 0.24) -
          Math.round(remTwip * 0.23),
      ];

  const headerLabels = includeNo
    ? ['NO', 'NAMA', 'JABATAN', 'UNIT / DEPO', 'TANDA TANGAN']
    : ['NAMA', 'JABATAN', 'UNIT / DEPO', 'TANDA TANGAN'];

  const tableRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      height: { value: 440, rule: HeightRule.ATLEAST },
      children: headerLabels.map(
        (label, idx) =>
          new TableCell({
            width: { size: colWidths[idx], type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: HEADER_BORDER,
            shading: {
              type: ShadingType.CLEAR,
              color: 'auto',
              fill: '2B4C7E',
            },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: label,
                    bold: true,
                    size: 19,
                    font: 'Calibri',
                    color: 'FFFFFF',
                  }),
                ],
              }),
            ],
          })
      ),
    }),
  ];

  const entries =
    config.scope === 'signed'
      ? meeting.entries.filter((e) => Boolean(e.signatureDataUrl))
      : meeting.entries;

  if (entries.length === 0) {
    tableRows.push(
      new TableRow({
        children: [
          new TableCell({
            columnSpan: headerLabels.length,
            borders: CELL_BORDER,
            margins: { top: 200, bottom: 200, left: 120, right: 120 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Belum ada pegawai yang menandatangani daftar hadir ini.',
                    italics: true,
                    size: 19,
                    font: 'Calibri',
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  } else {
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const fill = i % 2 === 1 ? 'F2F5F9' : 'FFFFFF';
      const sigColIdx = headerLabels.length - 1;

      const textCells: { text: string; align: (typeof AlignmentType)[keyof typeof AlignmentType] }[] =
        includeNo
          ? [
              { text: String(i + 1), align: AlignmentType.CENTER },
              { text: entry.nama, align: AlignmentType.LEFT },
              { text: entry.jabatan, align: AlignmentType.LEFT },
              { text: entry.unit, align: AlignmentType.LEFT },
            ]
          : [
              { text: entry.nama, align: AlignmentType.LEFT },
              { text: entry.jabatan, align: AlignmentType.LEFT },
              { text: entry.unit, align: AlignmentType.LEFT },
            ];

      let sigChildren: (TextRun | ImageRun)[] = [];
      let sigAlign: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.CENTER;
      let sigValign: (typeof VerticalAlign)[keyof typeof VerticalAlign] = VerticalAlign.CENTER;

      if (config.scope === 'blank') {
        sigChildren = [
          new TextRun({
            text: `${i + 1}.`,
            size: 15,
            font: 'Calibri',
            color: '94A3B8',
          }),
        ];
        sigAlign = AlignmentType.LEFT;
        sigValign = VerticalAlign.BOTTOM;
      } else if (entry.signatureDataUrl) {
        try {
          const sigInfo = await loadImageAsPngDataUrl(entry.signatureDataUrl);
          const sigBytes = base64ToUint8Array(sigInfo.base64);
          const maxW = 104;
          const maxH = 34;
          let drawW = maxW;
          let drawH = drawW / sigInfo.aspectRatio;
          if (drawH > maxH) {
            drawH = maxH;
            drawW = drawH * sigInfo.aspectRatio;
          }
          sigChildren = [
            new ImageRun({
              type: 'png',
              data: sigBytes,
              transformation: {
                width: Math.max(12, Math.round(drawW)),
                height: Math.max(10, Math.round(drawH)),
              },
            }),
          ];
        } catch {
          sigChildren = [];
        }
      }

      tableRows.push(
        new TableRow({
          cantSplit: true,
          height: { value: 580, rule: HeightRule.ATLEAST },
          children: [
            ...textCells.map(
              (cellData, cIdx) =>
                new TableCell({
                  width: { size: colWidths[cIdx], type: WidthType.DXA },
                  verticalAlign: VerticalAlign.CENTER,
                  borders: CELL_BORDER,
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill },
                  margins: { top: 55, bottom: 55, left: 85, right: 85 },
                  children: [
                    new Paragraph({
                      alignment: cellData.align,
                      spacing: { before: 0, after: 0 },
                      children: [
                        new TextRun({
                          text: cellData.text,
                          size: 18, // 9pt
                          font: 'Calibri',
                          color: '182230',
                        }),
                      ],
                    }),
                  ],
                })
            ),
            new TableCell({
              width: { size: colWidths[sigColIdx], type: WidthType.DXA },
              verticalAlign: sigValign,
              borders: CELL_BORDER,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill },
              margins: { top: 40, bottom: 40, left: 60, right: 60 },
              children: [
                new Paragraph({
                  alignment: sigAlign,
                  spacing: { before: 0, after: 0 },
                  children: sigChildren,
                }),
              ],
            }),
          ],
        })
      );
    }
  }

  children.push(
    new Table({
      width: { size: usableWidthTwip, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: colWidths,
      rows: tableRows,
    })
  );

  // 5. Optional Approval Block
  if (meeting.showApprovalBlock) {
    const leftBlankW = Math.round(usableWidthTwip * 0.54);
    const rightSignW = usableWidthTwip - leftBlankW;

    children.push(
      new Paragraph({ spacing: { before: 280, after: 0 }, children: [] }),
      new Table({
        width: { size: usableWidthTwip, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [leftBlankW, rightSignW],
        borders: {
          top: NO_BORDER.top,
          bottom: NO_BORDER.bottom,
          left: NO_BORDER.left,
          right: NO_BORDER.right,
          insideHorizontal: NO_BORDER.top,
          insideVertical: NO_BORDER.left,
        },
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: leftBlankW, type: WidthType.DXA },
                borders: NO_BORDER,
                children: [new Paragraph({ children: [] })],
              }),
              new TableCell({
                width: { size: rightSignW, type: WidthType.DXA },
                borders: NO_BORDER,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 30 },
                    children: [
                      new TextRun({
                        text: `Purwakarta, ${meeting.tanggalDisplay || '____________'}`,
                        size: 20,
                        font: 'Calibri',
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 960 },
                    children: [
                      new TextRun({
                        text: meeting.approvalTitle || 'Kepala Instalasi Farmasi',
                        size: 20,
                        font: 'Calibri',
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 30 },
                    children: [
                      new TextRun({
                        text: meeting.approvalName || '_______________________',
                        bold: true,
                        underline: { type: UnderlineType.SINGLE },
                        size: 20,
                        font: 'Calibri',
                      }),
                    ],
                  }),
                  ...(meeting.approvalNip
                    ? [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          children: [
                            new TextRun({
                              text: `NIP. ${meeting.approvalNip}`,
                              size: 18,
                              font: 'Calibri',
                            }),
                          ],
                        }),
                      ]
                    : []),
                ],
              }),
            ],
          }),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: Math.round(pageWidthMm * MM_TO_TWIP),
              height: Math.round(pageHeightMm * MM_TO_TWIP),
            },
            margin: {
              top: Math.round(marginTopMm * MM_TO_TWIP),
              bottom: Math.round(marginBottomMm * MM_TO_TWIP),
              left: Math.round(marginXmm * MM_TO_TWIP),
              right: Math.round(marginXmm * MM_TO_TWIP),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: 'Halaman ',
                    size: 15,
                    font: 'Calibri',
                    color: '738091',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 15,
                    font: 'Calibri',
                    color: '738091',
                  }),
                  new TextRun({
                    text: ' dari ',
                    size: 15,
                    font: 'Calibri',
                    color: '738091',
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    size: 15,
                    font: 'Calibri',
                    color: '738091',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const scopeSuffix =
    config.scope === 'signed' ? '_HADIR' : config.scope === 'blank' ? '_KOSONG' : '';
  const filename = `DAFTAR_HADIR_${sanitizeFilename(meeting.acara)}_${sanitizeFilename(
    meeting.tanggalDisplay
  )}${scopeSuffix}.docx`;

  triggerDownload(blob, filename);
}
