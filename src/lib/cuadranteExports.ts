import * as XLSX from 'xlsx-js-style';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Agente, ConfiguracionAnual } from '../types';
import {
  CeldaResuelta,
  getFestivoEnFecha,
  ResumenContadoresAgente,
  toFechaISO,
} from './scheduleEngine';
import { exportToGoogleSheets } from './google-workspace';

const LETRAS_DIA = ['D', 'L', 'M', 'X', 'J', 'V', 'S'] as const;

const COLOR_HEADER_AZUL = '0F4C81';
const COLOR_HEADER_ROJO = 'FF0000';

const PALETA_TURNOS: Record<string, { hex: string; rgb: [number, number, number] }> = {
  M: { hex: '86EFAC', rgb: [134, 239, 172] },
  T: { hex: '7DD3FC', rgb: [125, 211, 252] },
  N: { hex: 'D8B4FE', rgb: [216, 180, 254] },
  L: { hex: 'B0B0B0', rgb: [176, 176, 176] },
  C: { hex: 'F4B084', rgb: [244, 176, 132] },
  CS: { hex: 'F4B084', rgb: [244, 176, 132] },
  B: { hex: 'FEF08A', rgb: [254, 240, 138] },
  IT: { hex: 'FEF08A', rgb: [254, 240, 138] },
  V: { hex: 'E89BE8', rgb: [232, 155, 232] },
  AP: { hex: 'C7D2FE', rgb: [199, 210, 254] },
  J: { hex: 'FED7AA', rgb: [254, 215, 170] },
  EX: { hex: 'E2E8F0', rgb: [226, 232, 240] },
  SS: { hex: 'E5E7EB', rgb: [229, 231, 235] },
};

export interface ColumnasResumenExport {
  mesMT: boolean;
  horasOrd: boolean;
  apDisp: boolean;
  vac: boolean;
  extrasMes: boolean;
}

export interface MesExportData {
  fechaMes: Date;
  daysInMonth: Date[];
  matrizMes: Record<string, Record<string, CeldaResuelta>>;
  contadoresMes?: Record<string, ResumenContadoresAgente>;
  contadoresAnio?: Record<string, ResumenContadoresAgente>;
  titulo?: string;
}

export interface ExportCuadranteOpciones {
  titulo?: string;
  nombreArchivo?: string;
  config?: ConfiguracionAnual | null;
  columnasResumen?: ColumnasResumenExport;
}

function getColorTurno(valor: string): { hex: string; rgb: [number, number, number] } {
  return PALETA_TURNOS[valor.toUpperCase()] || { hex: 'FFFFFF', rgb: [255, 255, 255] };
}

function obtenerValorExportacion(
  matrizMes: Record<string, Record<string, CeldaResuelta>>,
  agenteId: string | undefined,
  dia: Date
): string {
  if (!agenteId) return 'L';
  const fStr = toFechaISO(dia);
  return matrizMes[agenteId]?.[fStr]?.valor || 'L';
}

function getHorariosLeyenda(config: ConfiguracionAnual | null | undefined) {
  const mLun = config?.horarios_turnos?.M?.lunes;
  const tLun = config?.horarios_turnos?.T?.lunes;
  const tVie = config?.horarios_turnos?.T?.viernes;

  return {
    mHorario: `${mLun?.entrada || '07:30'} A ${mLun?.salida || '15:30'}`,
    tLJHorario: `${tLun?.entrada || '16:00'} A ${tLun?.salida || '24:00'}`,
    tVSDHorario: `${tVie?.entrada || '17:00'} A ${tVie?.salida || '01:00'}`,
  };
}

function getResumenColumnDefs(cols?: ColumnasResumenExport) {
  const defs: {
    key: keyof ColumnasResumenExport;
    label: string;
    pdfWidth: number;
    wch: number;
  }[] = [];
  if (!cols) return defs;
  if (cols.mesMT) defs.push({ key: 'mesMT', label: 'MES M/T', pdfWidth: 15, wch: 11 });
  if (cols.horasOrd) defs.push({ key: 'horasOrd', label: 'H. ORD.', pdfWidth: 13, wch: 9 });
  if (cols.apDisp) defs.push({ key: 'apDisp', label: 'AP DISP.', pdfWidth: 13, wch: 9 });
  if (cols.vac) defs.push({ key: 'vac', label: 'VAC.', pdfWidth: 11, wch: 8 });
  if (cols.extrasMes) defs.push({ key: 'extrasMes', label: 'EXTRAS', pdfWidth: 16, wch: 13 });
  return defs;
}

function getResumenCellValue(
  key: keyof ColumnasResumenExport,
  agente: Agente,
  cMes?: ResumenContadoresAgente,
  cAnio?: ResumenContadoresAgente
): string {
  switch (key) {
    case 'mesMT':
      return `${cMes?.diasM ?? 0}M·${cMes?.diasT ?? 0}T`;
    case 'horasOrd': {
      const h = cMes?.horasOrdinarias ?? 0;
      return `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
    }
    case 'apDisp':
      return `${cAnio?.apRestantes ?? agente.asuntos_propios_total}/${agente.asuntos_propios_total}`;
    case 'vac':
      return `${cAnio?.vacacionesConsumidas ?? 0}d`;
    case 'extrasMes':
      return `${(cMes?.horasExtras ?? 0).toFixed(1)}h/€${(cMes?.costeExtras ?? 0).toFixed(0)}`;
  }
}

export function exportarMesesPDF(
  meses: MesExportData[],
  agentesOrdenados: Agente[],
  opciones?: ExportCuadranteOpciones
) {
  if (meses.length === 0) return;
  const docPdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = docPdf.internal.pageSize.getWidth();
  const cfg = opciones?.config || null;
  const resumenDefs = getResumenColumnDefs(opciones?.columnasResumen);

  meses.forEach((mesData, mesIdx) => {
    if (mesIdx > 0) docPdf.addPage();
    const { fechaMes, daysInMonth, matrizMes, contadoresMes, contadoresAnio } = mesData;
    const mesAnio = format(fechaMes, 'MMMM - yyyy', { locale: es }).toUpperCase();
    const titulo = mesData.titulo || opciones?.titulo || mesAnio;

    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(14);
    docPdf.setTextColor(15, 23, 42);
    docPdf.text(titulo, pageWidth / 2, 13, { align: 'center' });

    const festivosColSet = new Set<number>();
    daysInMonth.forEach((d, idx) => {
      if (getFestivoEnFecha(toFechaISO(d), cfg)) {
        festivosColSet.add(idx + 2);
      }
    });

    const headRow1 = [
      'TIP',
      'AGENTE',
      ...daysInMonth.map((d) => format(d, 'd')),
      ...resumenDefs.map((r) => r.label),
    ];
    const headRow2 = [
      '',
      '',
      ...daysInMonth.map((d) => LETRAS_DIA[d.getDay()]),
      ...resumenDefs.map(() => ''),
    ];

    const body = agentesOrdenados.map((agente) => {
      const cMes = agente.id ? contadoresMes?.[agente.id] : undefined;
      const cAnio = agente.id ? contadoresAnio?.[agente.id] : undefined;
      return [
        agente.placa,
        agente.nombre.toUpperCase(),
        ...daysInMonth.map((dia) => obtenerValorExportacion(matrizMes, agente.id, dia)),
        ...resumenDefs.map((r) => getResumenCellValue(r.key, agente, cMes, cAnio)),
      ];
    });

    const marginX = 7;
    const usableWidth = pageWidth - marginX * 2;
    const tipW = 13;
    const agenteW = 28;
    const resumenTotalW = resumenDefs.reduce((acc, r) => acc + r.pdfWidth, 0);
    const dayW = (usableWidth - tipW - agenteW - resumenTotalW) / daysInMonth.length;

    const columnStyles: Record<number, any> = {
      0: { cellWidth: tipW, halign: 'center' },
      1: { cellWidth: agenteW, halign: 'left' },
    };
    daysInMonth.forEach((_, idx) => {
      columnStyles[idx + 2] = { cellWidth: dayW, halign: 'center' };
    });
    resumenDefs.forEach((r, idx) => {
      columnStyles[2 + daysInMonth.length + idx] = { cellWidth: r.pdfWidth, halign: 'center' };
    });

    const dayColEnd = 2 + daysInMonth.length;

    autoTable(docPdf, {
      head: [headRow1, headRow2],
      body,
      startY: 18,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 6.8,
        cellPadding: 0.9,
        lineColor: [180, 185, 195],
        lineWidth: 0.15,
        textColor: [15, 23, 42],
        valign: 'middle',
      },
      headStyles: {
        fillColor: [15, 76, 129],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 6.8,
        halign: 'center',
      },
      columnStyles,
      didParseCell: (data) => {
        if (data.section === 'head') {
          if (data.row.index === 0 && festivosColSet.has(data.column.index)) {
            data.cell.styles.fillColor = [235, 25, 25];
            data.cell.styles.textColor = [255, 255, 255];
          }
        } else if (data.section === 'body') {
          if (data.column.index >= 2 && data.column.index < dayColEnd) {
            const val = String(data.cell.raw || '');
            data.cell.styles.fillColor = getColorTurno(val).rgb;
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = [15, 23, 42];
          } else if (data.column.index >= dayColEnd) {
            data.cell.styles.fillColor = [248, 250, 252];
            data.cell.styles.fontStyle = 'bold';
          } else {
            data.cell.styles.fillColor = [255, 255, 255];
            if (data.column.index === 1) data.cell.styles.fontStyle = 'bold';
          }
        }
      },
      didDrawCell: (data) => {
        if (festivosColSet.has(data.column.index)) {
          const { x, y, width, height } = data.cell;
          docPdf.setDrawColor(220, 38, 38);
          docPdf.setLineWidth(0.45);
          docPdf.line(x, y, x, y + height);
          docPdf.line(x + width, y, x + width, y + height);
          if (data.section === 'head' && data.row.index === 0) {
            docPdf.line(x, y, x + width, y);
          }
          if (data.section === 'body' && data.row.index === body.length - 1) {
            docPdf.line(x, y + height, x + width, y + height);
          }
        }
      },
    });

    const finalY = (docPdf as any).lastAutoTable?.finalY || 120;
    const { mHorario, tLJHorario, tVSDHorario } = getHorariosLeyenda(cfg);

    const legendRows = [
      ['TURNO MAÑANA', 'M', mHorario, ''],
      ['TURNO TARDE', 'T', `${tLJHorario} (L/J)`, `${tVSDHorario} (V/S/D)`],
      ['LIBRANZA', 'L', '', ''],
      ['EN COMISIÓN', 'CS', '', ''],
      ['BAJA', 'IT', '', ''],
      ['VACACIONES', 'V', '', ''],
    ];

    autoTable(docPdf, {
      body: legendRows,
      startY: finalY + 5,
      margin: { left: 20 },
      tableWidth: 115,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.2,
        cellPadding: 1.1,
        lineColor: [200, 205, 215],
        lineWidth: 0.15,
        textColor: [15, 23, 42],
      },
      columnStyles: {
        0: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
        1: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 35, halign: 'center' },
        3: { cellWidth: 36, halign: 'center' },
      },
      didParseCell: (data) => {
        if (data.column.index === 1) {
          const code = String(data.cell.raw || '');
          data.cell.styles.fillColor = getColorTurno(code).rgb;
        } else {
          data.cell.styles.fillColor = [255, 255, 255];
        }
        if (data.column.index >= 2 && String(data.cell.raw || '') === '') {
          data.cell.styles.lineWidth = 0;
        }
      },
    });
  });

  const fileName =
    opciones?.nombreArchivo ||
    (meses.length === 1
      ? `cuadrante_${format(meses[0].fechaMes, 'yyyy_MM')}.pdf`
      : `cuadrante_${format(meses[0].fechaMes, 'yyyy')}_${meses.length}meses.pdf`);
  docPdf.save(fileName);
}

function buildExcelSheetParaMes(
  mesData: MesExportData,
  agentesOrdenados: Agente[],
  cfg: ConfiguracionAnual | null,
  resumenDefs: ReturnType<typeof getResumenColumnDefs>,
  tituloOverride?: string
): XLSX.WorkSheet {
  const { fechaMes, daysInMonth, matrizMes, contadoresMes, contadoresAnio } = mesData;
  const mesAnio = format(fechaMes, 'MMMM - yyyy', { locale: es }).toUpperCase();
  const titulo = mesData.titulo || tituloOverride || mesAnio;
  const totalCols = 2 + daysInMonth.length + resumenDefs.length;

  const festivosColSet = new Set<number>();
  daysInMonth.forEach((d, idx) => {
    if (getFestivoEnFecha(toFechaISO(d), cfg)) {
      festivosColSet.add(idx + 2);
    }
  });

  const thinBorder = { style: 'thin', color: { rgb: 'B4B9C3' } };
  const redBorder = { style: 'medium', color: { rgb: 'DC2626' } };

  const ws: XLSX.WorkSheet = {};
  const setCell = (r: number, c: number, v: string | number, s: any) => {
    const addr = XLSX.utils.encode_cell({ r, c });
    ws[addr] = { v, t: typeof v === 'number' ? 'n' : 's', s };
  };

  setCell(0, 0, titulo, {
    font: { name: 'Arial', sz: 14, bold: true, color: { rgb: '0F172A' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  });

  setCell(1, 0, 'TIP', {
    fill: { fgColor: { rgb: COLOR_HEADER_AZUL } },
    font: { name: 'Arial', sz: 9, bold: true, color: { rgb: 'FFFFFF' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
  });
  setCell(1, 1, 'AGENTE', {
    fill: { fgColor: { rgb: COLOR_HEADER_AZUL } },
    font: { name: 'Arial', sz: 9, bold: true, color: { rgb: 'FFFFFF' } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
  });
  setCell(2, 0, '', {
    fill: { fgColor: { rgb: COLOR_HEADER_AZUL } },
    border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
  });
  setCell(2, 1, '', {
    fill: { fgColor: { rgb: COLOR_HEADER_AZUL } },
    border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
  });

  daysInMonth.forEach((dia, idx) => {
    const c = idx + 2;
    const isFest = festivosColSet.has(c);
    setCell(1, c, Number(format(dia, 'd')), {
      fill: { fgColor: { rgb: isFest ? COLOR_HEADER_ROJO : COLOR_HEADER_AZUL } },
      font: { name: 'Arial', sz: 9, bold: true, color: { rgb: 'FFFFFF' } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: {
        top: isFest ? redBorder : thinBorder,
        bottom: thinBorder,
        left: isFest ? redBorder : thinBorder,
        right: isFest ? redBorder : thinBorder,
      },
    });
    setCell(2, c, LETRAS_DIA[dia.getDay()], {
      fill: { fgColor: { rgb: COLOR_HEADER_AZUL } },
      font: { name: 'Arial', sz: 9, bold: true, color: { rgb: 'FFFFFF' } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: {
        top: thinBorder,
        bottom: thinBorder,
        left: isFest ? redBorder : thinBorder,
        right: isFest ? redBorder : thinBorder,
      },
    });
  });

  resumenDefs.forEach((rDef, idx) => {
    const c = 2 + daysInMonth.length + idx;
    setCell(1, c, rDef.label, {
      fill: { fgColor: { rgb: COLOR_HEADER_AZUL } },
      font: { name: 'Arial', sz: 8, bold: true, color: { rgb: 'FFFFFF' } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
    });
    setCell(2, c, '', {
      fill: { fgColor: { rgb: COLOR_HEADER_AZUL } },
      border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
    });
  });

  const startBodyRow = 3;
  agentesOrdenados.forEach((agente, agIdx) => {
    const r = startBodyRow + agIdx;
    const isLastBody = agIdx === agentesOrdenados.length - 1;
    const cMes = agente.id ? contadoresMes?.[agente.id] : undefined;
    const cAnio = agente.id ? contadoresAnio?.[agente.id] : undefined;

    setCell(r, 0, agente.placa, {
      font: { name: 'Arial', sz: 9, color: { rgb: '0F172A' } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
    });
    setCell(r, 1, agente.nombre.toUpperCase(), {
      font: { name: 'Arial', sz: 9, bold: true, color: { rgb: '0F172A' } },
      alignment: { horizontal: 'left', vertical: 'center' },
      border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
    });

    daysInMonth.forEach((dia, dIdx) => {
      const c = dIdx + 2;
      const isFest = festivosColSet.has(c);
      const val = obtenerValorExportacion(matrizMes, agente.id, dia);
      const { hex } = getColorTurno(val);

      setCell(r, c, val, {
        fill: { fgColor: { rgb: hex } },
        font: { name: 'Arial', sz: 9, bold: true, color: { rgb: '0F172A' } },
        alignment: { horizontal: 'center', vertical: 'center' },
        border: {
          top: thinBorder,
          bottom: isFest && isLastBody ? redBorder : thinBorder,
          left: isFest ? redBorder : thinBorder,
          right: isFest ? redBorder : thinBorder,
        },
      });
    });

    resumenDefs.forEach((rDef, rIdx) => {
      const c = 2 + daysInMonth.length + rIdx;
      const valStr = getResumenCellValue(rDef.key, agente, cMes, cAnio);
      setCell(r, c, valStr, {
        fill: { fgColor: { rgb: 'F8FAFC' } },
        font: { name: 'Arial', sz: 8, bold: true, color: { rgb: '0F172A' } },
        alignment: { horizontal: 'center', vertical: 'center' },
        border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
      });
    });
  });

  const { mHorario, tLJHorario, tVSDHorario } = getHorariosLeyenda(cfg);
  const legStart = startBodyRow + agentesOrdenados.length + 2;
  const legendItems: { label: string; code: string; h1?: string; h2?: string }[] = [
    { label: 'TURNO MAÑANA', code: 'M', h1: mHorario },
    { label: 'TURNO TARDE', code: 'T', h1: `${tLJHorario} (L/J)`, h2: `${tVSDHorario} (V/S/D)` },
    { label: 'LIBRANZA', code: 'L' },
    { label: 'EN COMISIÓN', code: 'CS' },
    { label: 'BAJA', code: 'IT' },
    { label: 'VACACIONES', code: 'V' },
  ];

  legendItems.forEach((item, i) => {
    const r = legStart + i;
    setCell(r, 1, item.label, {
      font: { name: 'Arial', sz: 9, bold: true, color: { rgb: '0F172A' } },
      alignment: { horizontal: 'right', vertical: 'center' },
    });
    setCell(r, 2, item.code, {
      fill: { fgColor: { rgb: getColorTurno(item.code).hex } },
      font: { name: 'Arial', sz: 9, bold: true, color: { rgb: '0F172A' } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
    });
    if (item.h1) {
      setCell(r, 3, item.h1, {
        font: { name: 'Arial', sz: 8, color: { rgb: '0F172A' } },
        alignment: { horizontal: 'left', vertical: 'center' },
      });
    }
    if (item.h2) {
      setCell(r, 6, item.h2, {
        font: { name: 'Arial', sz: 8, color: { rgb: '0F172A' } },
        alignment: { horizontal: 'left', vertical: 'center' },
      });
    }
  });

  const merges: XLSX.Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 2, c: 0 } },
    { s: { r: 1, c: 1 }, e: { r: 2, c: 1 } },
  ];
  resumenDefs.forEach((_, idx) => {
    const c = 2 + daysInMonth.length + idx;
    merges.push({ s: { r: 1, c }, e: { r: 2, c } });
  });

  const lastRow = legStart + legendItems.length;
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: lastRow, c: totalCols - 1 },
  });
  ws['!merges'] = merges;
  ws['!cols'] = [
    { wch: 9 },
    { wch: 18 },
    ...daysInMonth.map(() => ({ wch: 4 })),
    ...resumenDefs.map((r) => ({ wch: r.wch })),
  ];
  ws['!rows'] = [{ hpt: 24 }, { hpt: 18 }, { hpt: 16 }];
  ws['!pageSetup'] = { orientation: 'landscape', fitToWidth: 1, fitToHeight: 1 };

  return ws;
}

export function exportarMesesExcel(
  meses: MesExportData[],
  agentesOrdenados: Agente[],
  opciones?: ExportCuadranteOpciones
) {
  if (meses.length === 0) return;
  const cfg = opciones?.config || null;
  const resumenDefs = getResumenColumnDefs(opciones?.columnasResumen);
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  meses.forEach((mesData) => {
    const ws = buildExcelSheetParaMes(
      mesData,
      agentesOrdenados,
      cfg,
      resumenDefs,
      meses.length === 1 ? opciones?.titulo : undefined
    );
    const rawName = format(mesData.fechaMes, 'MMMM yyyy', { locale: es })
      .toUpperCase()
      .slice(0, 31);
    let sheetName = rawName;
    let i = 2;
    while (usedNames.has(sheetName)) {
      sheetName = `${rawName.slice(0, 27)}_${i++}`;
    }
    usedNames.add(sheetName);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });

  const fileName =
    opciones?.nombreArchivo ||
    (meses.length === 1
      ? `plantilla_${format(meses[0].fechaMes, 'yyyy_MM')}.xlsx`
      : `cuadrante_${format(meses[0].fechaMes, 'yyyy')}_${meses.length}meses.xlsx`);
  XLSX.writeFile(wb, fileName);
}

export function exportarCuadrantePDF(
  currentDate: Date,
  daysInMonth: Date[],
  agentesOrdenados: Agente[],
  matrizMes: Record<string, Record<string, CeldaResuelta>>,
  opciones?: ExportCuadranteOpciones
) {
  exportarMesesPDF(
    [{ fechaMes: currentDate, daysInMonth, matrizMes, titulo: opciones?.titulo }],
    agentesOrdenados,
    opciones
  );
}

export function exportarCuadranteExcel(
  currentDate: Date,
  daysInMonth: Date[],
  agentesOrdenados: Agente[],
  matrizMes: Record<string, Record<string, CeldaResuelta>>,
  opciones?: ExportCuadranteOpciones
) {
  exportarMesesExcel(
    [{ fechaMes: currentDate, daysInMonth, matrizMes, titulo: opciones?.titulo }],
    agentesOrdenados,
    opciones
  );
}

export interface FilaResumenAnualExport {
  placa: string;
  nombre: string;
  regimen: string;
  diasM: number;
  diasT: number;
  horasOrdinarias: number;
  apDisp: number;
  apTotal: number;
  vacConsumidas: number;
  vacTotal: number;
  otrasAus: number;
  festivosTrabajados: number;
  festivosEnLibranza: number;
  horasExtras: number;
  costeExtras: number;
}

export function exportarResumenAnualExcel(
  anio: number,
  filas: FilaResumenAnualExport[]
) {
  const titulo = `DESGLOSE INDIVIDUAL POR EFECTIVO — ${anio}`;
  const headers = [
    'TIP',
    'EFECTIVO',
    'GRUPO / RÉGIMEN',
    'MAÑANAS (M)',
    'TARDES (T)',
    'H. ORD.',
    'AP DISP.',
    'VACACIONES',
    'BAJAS / AUS.',
    'FEST. TRAB.',
    'FEST. LIB.',
    'H. EXTRAS',
    'IMPORTE (€)',
  ];
  const thinBorder = { style: 'thin', color: { rgb: 'B4B9C3' } };
  const ws: XLSX.WorkSheet = {};
  const setCell = (r: number, c: number, v: string | number, s: any) => {
    const addr = XLSX.utils.encode_cell({ r, c });
    ws[addr] = { v, t: typeof v === 'number' ? 'n' : 's', s };
  };

  setCell(0, 0, titulo, {
    font: { name: 'Arial', sz: 14, bold: true, color: { rgb: '0F172A' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  });

  headers.forEach((h, c) => {
    setCell(1, c, h, {
      fill: { fgColor: { rgb: COLOR_HEADER_AZUL } },
      font: { name: 'Arial', sz: 9, bold: true, color: { rgb: 'FFFFFF' } },
      alignment: { horizontal: c === 1 || c === 2 ? 'left' : 'center', vertical: 'center' },
      border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
    });
  });

  filas.forEach((f, idx) => {
    const r = 2 + idx;
    const zebra = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const vals: (string | number)[] = [
      f.placa,
      f.nombre.toUpperCase(),
      f.regimen,
      `${f.diasM}M`,
      `${f.diasT}T`,
      `${Math.round(f.horasOrdinarias)} h`,
      `${f.apDisp} / ${f.apTotal}`,
      `${f.vacConsumidas} / ${f.vacTotal}d`,
      f.otrasAus > 0 ? `${f.otrasAus} d` : '—',
      f.festivosTrabajados,
      f.festivosEnLibranza,
      `${f.horasExtras.toFixed(1)} h`,
      `€${f.costeExtras.toFixed(2)}`,
    ];

    vals.forEach((val, c) => {
      let fg = zebra;
      if (c === 3) fg = 'DCFCE7';
      else if (c === 4) fg = 'E0F2FE';
      else if (c === 11 || c === 12) fg = f.horasExtras > 0 ? 'D1FAE5' : zebra;

      setCell(r, c, val, {
        fill: { fgColor: { rgb: fg } },
        font: {
          name: 'Arial',
          sz: 9,
          bold: c === 1 || c === 3 || c === 4 || c === 5 || c === 12,
          color: { rgb: '0F172A' },
        },
        alignment: {
          horizontal: c === 1 || c === 2 ? 'left' : c >= 11 ? 'right' : 'center',
          vertical: 'center',
        },
        border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
      });
    });
  });

  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: 1 + filas.length, c: headers.length - 1 },
  });
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }];
  ws['!cols'] = [
    { wch: 9 },
    { wch: 18 },
    { wch: 22 },
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
    { wch: 11 },
    { wch: 12 },
    { wch: 12 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 13 },
  ];
  ws['!rows'] = [{ hpt: 24 }, { hpt: 20 }];
  ws['!pageSetup'] = { orientation: 'landscape', fitToWidth: 1, fitToHeight: 1 };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Resumen ${anio}`);
  XLSX.writeFile(wb, `resumen_plantilla_${anio}.xlsx`);
}

export function exportarResumenAnualPDF(
  anio: number,
  filas: FilaResumenAnualExport[]
) {
  const docPdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = docPdf.internal.pageSize.getWidth();
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(14);
  docPdf.setTextColor(15, 23, 42);
  docPdf.text(`DESGLOSE INDIVIDUAL POR EFECTIVO — ${anio}`, pageWidth / 2, 13, {
    align: 'center',
  });

  const head = [[
    'TIP',
    'EFECTIVO',
    'GRUPO / RÉGIMEN',
    'M',
    'T',
    'H. ORD.',
    'AP DISP.',
    'VAC.',
    'BAJAS',
    'FEST. T.',
    'FEST. L.',
    'EXTRAS (h / €)',
  ]];

  const body = filas.map((f) => [
    f.placa,
    f.nombre.toUpperCase(),
    f.regimen,
    `${f.diasM}M`,
    `${f.diasT}T`,
    `${Math.round(f.horasOrdinarias)}h`,
    `${f.apDisp}/${f.apTotal}`,
    `${f.vacConsumidas}/${f.vacTotal}d`,
    f.otrasAus > 0 ? `${f.otrasAus}d` : '—',
    String(f.festivosTrabajados),
    String(f.festivosEnLibranza),
    `${f.horasExtras.toFixed(1)}h · €${f.costeExtras.toFixed(2)}`,
  ]);

  autoTable(docPdf, {
    head,
    body,
    startY: 18,
    margin: { left: 8, right: 8 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.5,
      lineColor: [180, 185, 195],
      lineWidth: 0.15,
      textColor: [15, 23, 42],
      valign: 'middle',
      halign: 'center',
    },
    headStyles: {
      fillColor: [15, 76, 129],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 15 },
      1: { cellWidth: 32, halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: 38, halign: 'left' },
      11: { cellWidth: 30, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        if (data.column.index === 3) data.cell.styles.fillColor = [220, 252, 231];
        else if (data.column.index === 4) data.cell.styles.fillColor = [224, 242, 254];
        else if (data.row.index % 2 === 1) data.cell.styles.fillColor = [248, 250, 252];
      }
    },
  });

  docPdf.save(`resumen_plantilla_${anio}.pdf`);
}

export async function exportarCuadranteGoogleSheets(
  currentDate: Date,
  daysInMonth: Date[],
  agentesOrdenados: Agente[],
  matrizMes: Record<string, Record<string, CeldaResuelta>>
): Promise<string> {
  const data = [
    ['TIP', 'Agente', ...daysInMonth.map((d) => format(d, 'dd/MM'))],
    ...agentesOrdenados.map((agente) => [
      agente.placa,
      agente.nombre,
      ...daysInMonth.map((dia) => obtenerValorExportacion(matrizMes, agente.id, dia)),
    ]),
  ];
  const tituloLimpio = `Cuadrante ${format(currentDate, 'MMMM yyyy', { locale: es })}`;
  return exportToGoogleSheets(data, tituloLimpio);
}
