import React, { useState, useEffect, useMemo } from 'react';
import {
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  doc,
  getDoc,
  updateDoc,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  Agente,
  Grupo,
  ConfiguracionAnual,
  ServicioExtraordinario,
  AusenciaJustificada,
  TipoAusencia,
  TurnoImportado,
} from '../types';
import { parseExcelCuadrante, ImportResult } from '../lib/excelParser';
import {
  calcularContadoresPeriodo,
  calcularCosteExtra,
  CeldaResuelta,
  getDiaSinServicioEnFecha,
  getFestivoEnFecha,
  getRegimenEfectivo,
  obtenerEtiquetaRegimen,
  resolverMesCompleto,
  ResumenContadoresAgente,
  toFechaISO,
} from '../lib/scheduleEngine';
import {
  format,
  addDays,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  eachDayOfInterval,
  isSameDay,
  parseISO,
  isWeekend,
} from 'date-fns';
import { exportToGoogleSheets } from '../lib/google-workspace';
import { es } from 'date-fns/locale';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Download,
  FileSpreadsheet,
  CloudUpload,
  ArrowLeftRight,
  RotateCcw,
  Upload,
  Calendar,
  Edit3,
  Trash2,
  Eraser,
  X,
} from 'lucide-react';
import * as xlsx from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

interface jsPDFWithAutoTable extends jsPDF {
  autoTable: (options: any) => void;
}

const MESES_LISTA = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const CODIGOS_RAPIDOS: { codigo: string; label: string; color: string }[] = [
  { codigo: 'M', label: 'Mañana', color: 'border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25' },
  { codigo: 'T', label: 'Tarde', color: 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25' },
  { codigo: 'N', label: 'Noche', color: 'border-purple-500/40 bg-purple-500/15 text-purple-300 hover:bg-purple-500/25' },
  { codigo: 'L', label: 'Libre', color: 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700' },
  { codigo: 'AP', label: 'Asunto Propio', color: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25' },
  { codigo: 'V', label: 'Vacaciones', color: 'border-teal-500/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25' },
  { codigo: 'IT', label: 'Baja (IT)', color: 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25' },
  { codigo: 'CS', label: 'Comisión (CS)', color: 'border-purple-500/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25' },
  { codigo: 'J', label: 'Juicio (J)', color: 'border-orange-500/40 bg-orange-500/15 text-orange-300 hover:bg-orange-500/25' },
  { codigo: 'SS', label: 'Sin Servicio', color: 'border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20' },
];

function estiloCelda(celda: CeldaResuelta | undefined): { bg: string; text: string; textoMostrar: string } {
  if (!celda) return { bg: 'bg-transparent', text: 'text-slate-700', textoMostrar: '' };
  const v = celda.valor;
  switch (v) {
    case 'M':
      return { bg: 'bg-sky-500/15', text: 'text-sky-300 font-bold', textoMostrar: 'M' };
    case 'T':
      return { bg: 'bg-amber-500/15', text: 'text-amber-300 font-bold', textoMostrar: 'T' };
    case 'N':
      return { bg: 'bg-purple-500/20', text: 'text-purple-300 font-bold', textoMostrar: 'N' };
    case 'L':
      return celda.esManual
        ? { bg: 'bg-slate-800/90', text: 'text-slate-300 font-bold', textoMostrar: 'L' }
        : { bg: 'bg-transparent', text: 'text-slate-700', textoMostrar: '' };
    case 'V':
      return { bg: 'bg-teal-500/20', text: 'text-teal-300 font-bold', textoMostrar: 'V' };
    case 'AP':
      return { bg: 'bg-indigo-500/25', text: 'text-indigo-300 font-bold', textoMostrar: 'AP' };
    case 'IT':
    case 'CS':
    case 'EX':
    case 'J':
      return { bg: 'bg-rose-500/20', text: 'text-rose-300 font-bold', textoMostrar: v };
    case 'SS':
      return { bg: 'bg-amber-500/10', text: 'text-amber-400/90 font-semibold', textoMostrar: 'SS' };
    default:
      return { bg: 'bg-fuchsia-500/20', text: 'text-fuchsia-200 font-bold', textoMostrar: v };
  }
}

export default function Cuadrante() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [agentes, setAgentes] = useState<Agente[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [config, setConfig] = useState<ConfiguracionAnual | null>(null);
  const [ausencias, setAusencias] = useState<AusenciaJustificada[]>([]);
  const [extras, setExtras] = useState<ServicioExtraordinario[]>([]);
  const [turnosImportados, setTurnosImportados] = useState<TurnoImportado[]>([]);

  const [loading, setLoading] = useState(true);

  // Importación Excel
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importando, setImportando] = useState(false);

  // Selector rápido de Mes/Año
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(currentDate.getFullYear());

  // Modal de Control Total de Celda
  const [selectedCell, setSelectedCell] = useState<{ agente: Agente; fecha: Date } | null>(null);
  const [activeTab, setActiveTab] = useState<'manual' | 'ausencia' | 'extra'>('manual');

  // Form Turno Manual
  const [nuevoTurnoManual, setNuevoTurnoManual] = useState('');
  const [fechaFinManual, setFechaFinManual] = useState('');
  const [guardandoManual, setGuardandoManual] = useState(false);

  // Form Horas Extra
  const [horaInicio, setHoraInicio] = useState('');
  const [horaFin, setHoraFin] = useState('');
  const [motivo, setMotivo] = useState('');

  // Form Ausencia
  const [fechaInicioAusencia, setFechaInicioAusencia] = useState('');
  const [fechaFinAusencia, setFechaFinAusencia] = useState('');
  const [tipoAusencia, setTipoAusencia] = useState<TipoAusencia>('AP');

  // Modal Cambio de Ciclo
  const [isCambioCicloModalOpen, setIsCambioCicloModalOpen] = useState(false);
  const [selectedGrupoCicloId, setSelectedGrupoCicloId] = useState('');
  const [fechaCambioCiclo, setFechaCambioCiclo] = useState('');
  const [cambioCicloActivo, setCambioCicloActivo] = useState(true);
  const [guardandoCiclo, setGuardandoCiclo] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [agentesSnap, gruposSnap, configSnap, ausenciasSnap, extrasSnap, turnosSnap] =
        await Promise.all([
          getDocs(collection(db, 'agentes')),
          getDocs(collection(db, 'grupos')),
          getDoc(doc(db, 'configuracion', 'anual')),
          getDocs(collection(db, 'ausencias_justificadas')),
          getDocs(collection(db, 'servicios_extraordinarios')),
          getDocs(collection(db, 'turnos_importados')),
        ]);

      setAgentes(agentesSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Agente)));
      setGrupos(gruposSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Grupo)));
      if (configSnap.exists()) setConfig(configSnap.data() as ConfiguracionAnual);
      setAusencias(ausenciasSnap.docs.map((d) => ({ ...d.data(), id: d.id } as AusenciaJustificada)));
      setExtras(extrasSnap.docs.map((d) => ({ ...d.data(), id: d.id } as ServicioExtraordinario)));
      setTurnosImportados(turnosSnap.docs.map((d) => ({ ...d.data(), id: d.id } as TurnoImportado)));
    } catch (error) {
      console.error('Error cargando datos del cuadrante:', error);
    } finally {
      setLoading(false);
    }
  };

  const recargarEventos = async () => {
    try {
      const [ausenciasSnap, extrasSnap, turnosSnap] = await Promise.all([
        getDocs(collection(db, 'ausencias_justificadas')),
        getDocs(collection(db, 'servicios_extraordinarios')),
        getDocs(collection(db, 'turnos_importados')),
      ]);
      setAusencias(ausenciasSnap.docs.map((d) => ({ ...d.data(), id: d.id } as AusenciaJustificada)));
      setExtras(extrasSnap.docs.map((d) => ({ ...d.data(), id: d.id } as ServicioExtraordinario)));
      setTurnosImportados(turnosSnap.docs.map((d) => ({ ...d.data(), id: d.id } as TurnoImportado)));
    } catch (error) {
      console.error('Error recargando eventos:', error);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Ordenar agentes: primero régimen fijo L-V (Jefatura), luego por nombre de Grupo y número de Placa
  const agentesOrdenados = useMemo(() => {
    const mapaGrupo = new Map<string, string>(
      grupos.map((g): [string, string] => [g.id || '', g.nombre || ''])
    );
    return [...agentes].sort((a, b) => {
      const regA = getRegimenEfectivo(a) !== '7x7_grupo' ? 0 : 1;
      const regB = getRegimenEfectivo(b) !== '7x7_grupo' ? 0 : 1;
      if (regA !== regB) return regA - regB;

      const gA = mapaGrupo.get(a.id_grupo) || 'ZZZ';
      const gB = mapaGrupo.get(b.id_grupo) || 'ZZZ';
      if (gA !== gB) return gA.localeCompare(gB);

      return (
        (a.placa || '').localeCompare(b.placa || '', undefined, { numeric: true }) ||
        (a.nombre || '').localeCompare(b.nombre || '')
      );
    });
  }, [agentes, grupos]);

  const daysInMonth = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfMonth(currentDate),
        end: endOfMonth(currentDate),
      }),
    [currentDate]
  );

  const motorCtx = useMemo(
    () => ({
      agentes: agentesOrdenados,
      grupos,
      config,
      ausencias,
      turnosImportados,
      extras,
    }),
    [agentesOrdenados, grupos, config, ausencias, turnosImportados, extras]
  );

  // Matriz resuelta de todo el mes actual
  const matrizMes = useMemo(
    () => resolverMesCompleto(currentDate, motorCtx),
    [currentDate, motorCtx]
  );

  // Contadores mensuales (M, T, Extras del mes) y anuales (AP y Vacaciones del año visualizado)
  const contadoresMes = useMemo(
    () =>
      calcularContadoresPeriodo(
        startOfMonth(currentDate),
        endOfMonth(currentDate),
        motorCtx
      ),
    [currentDate, motorCtx]
  );

  const contadoresAnio = useMemo(
    () =>
      calcularContadoresPeriodo(
        startOfYear(currentDate),
        endOfYear(currentDate),
        motorCtx
      ),
    [currentDate.getFullYear(), motorCtx]
  );

  const nextMonth = () => setCurrentDate(addDays(endOfMonth(currentDate), 1));
  const prevMonth = () => setCurrentDate(addDays(startOfMonth(currentDate), -1));

  const getExtrasEnDia = (agenteId: string, fecha: Date) =>
    extras.filter((e) => e.id_agente === agenteId && isSameDay(parseISO(e.fecha_inicio), fecha));

  const abrirModalCelda = (agente: Agente, fecha: Date) => {
    const fStr = toFechaISO(fecha);
    const celda = agente.id ? matrizMes[agente.id]?.[fStr] : undefined;
    setSelectedCell({ agente, fecha });
    setActiveTab('manual');
    setNuevoTurnoManual(celda?.esManual ? celda.valor : '');
    setFechaFinManual(fStr);
    setFechaInicioAusencia(fStr);
    setFechaFinAusencia(fStr);
    setHoraInicio('');
    setHoraFin('');
    setMotivo('');
  };

  // Aplicar o limpiar turno manual en un día o rango de días
  const aplicarTurnoManualRango = async (valorRaw: string) => {
    if (!selectedCell?.agente.id) return;
    setGuardandoManual(true);
    try {
      const valor = valorRaw.trim().toUpperCase();
      const inicio = parseISO(toFechaISO(selectedCell.fecha));
      const fin = fechaFinManual ? parseISO(fechaFinManual) : inicio;
      const diasRango = eachDayOfInterval({
        start: inicio,
        end: fin < inicio ? inicio : fin,
      });

      // Agrupar días por YYYY-MM para actualizar o crear docs por mes
      const porMes = new Map<string, string[]>();
      for (const d of diasRango) {
        const ym = format(d, 'yyyy-MM');
        const dd = format(d, 'dd');
        if (!porMes.has(ym)) porMes.set(ym, []);
        porMes.get(ym)!.push(dd);
      }

      const batch = writeBatch(db);
      for (const [ym, diasLista] of porMes.entries()) {
        const docExistente = turnosImportados.find(
          (t) => t.id_agente === selectedCell.agente.id && t.mes_anio === ym
        );

        if (docExistente?.id) {
          const nuevosTurnos = { ...(docExistente.turnos || {}) };
          for (const dd of diasLista) {
            if (valor === '') delete nuevosTurnos[dd];
            else nuevosTurnos[dd] = valor;
          }
          if (Object.keys(nuevosTurnos).length === 0) {
            batch.delete(doc(db, 'turnos_importados', docExistente.id));
          } else {
            batch.update(doc(db, 'turnos_importados', docExistente.id), {
              turnos: nuevosTurnos,
            });
          }
        } else if (valor !== '') {
          const mapaNuevo: Record<string, string> = {};
          for (const dd of diasLista) mapaNuevo[dd] = valor;
          batch.set(doc(collection(db, 'turnos_importados')), {
            id_agente: selectedCell.agente.id,
            mes_anio: ym,
            turnos: mapaNuevo,
          });
        }
      }

      await batch.commit();
      await recargarEventos();
      setSelectedCell(null);
    } catch (error) {
      console.error('Error guardando edición manual:', error);
      alert('Error actualizando el turno manual.');
    } finally {
      setGuardandoManual(false);
    }
  };

  const handleLimpiarManualesMes = async () => {
    const mesAnio = format(currentDate, 'yyyy-MM');
    const docsMes = turnosImportados.filter((t) => t.mes_anio === mesAnio && t.id);
    if (docsMes.length === 0) {
      alert('No hay cambios manuales ni importaciones activas en este mes.');
      return;
    }
    if (
      !confirm(
        `¿Restaurar todo el mes de ${format(currentDate, 'MMMM yyyy', { locale: es })} al cálculo automático? Se eliminarán los turnos manuales/importados de este mes.`
      )
    ) {
      return;
    }
    try {
      const batch = writeBatch(db);
      docsMes.forEach((d) => batch.delete(doc(db, 'turnos_importados', d.id!)));
      await batch.commit();
      await recargarEventos();
    } catch (err) {
      console.error(err);
      alert('Error al limpiar los cambios manuales del mes.');
    }
  };

  const handleGuardarExtra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCell?.agente.id || !horaInicio || !horaFin || !motivo) return;

    const [hI, mI] = horaInicio.split(':').map(Number);
    const [hF, mF] = horaFin.split(':').map(Number);

    const fechaInicioDate = new Date(selectedCell.fecha);
    fechaInicioDate.setHours(hI, mI, 0, 0);

    const fechaFinDate = new Date(selectedCell.fecha);
    fechaFinDate.setHours(hF, mF, 0, 0);
    if (fechaFinDate <= fechaInicioDate) {
      fechaFinDate.setDate(fechaFinDate.getDate() + 1);
    }

    const horasTotales = (fechaFinDate.getTime() - fechaInicioDate.getTime()) / 3600000;
    const coste = calcularCosteExtra(selectedCell.agente, fechaInicioDate, fechaFinDate, config);

    await addDoc(collection(db, 'servicios_extraordinarios'), {
      id_agente: selectedCell.agente.id,
      fecha_inicio: fechaInicioDate.toISOString(),
      fecha_fin: fechaFinDate.toISOString(),
      horas_totales: horasTotales,
      motivo: motivo.trim(),
      coste_calculado: coste,
    });

    setHoraInicio('');
    setHoraFin('');
    setMotivo('');
    await recargarEventos();
  };

  const handleEliminarExtra = async (extraId: string) => {
    if (!confirm('¿Eliminar este registro de horas extraordinarias?')) return;
    await deleteDoc(doc(db, 'servicios_extraordinarios', extraId));
    await recargarEventos();
  };

  const handleGuardarAusencia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCell?.agente.id || !fechaInicioAusencia || !fechaFinAusencia) return;

    await addDoc(collection(db, 'ausencias_justificadas'), {
      id_agente: selectedCell.agente.id,
      fecha_inicio: fechaInicioAusencia,
      fecha_fin: fechaFinAusencia < fechaInicioAusencia ? fechaInicioAusencia : fechaFinAusencia,
      tipo: tipoAusencia,
      computa_horas: true,
    });

    await recargarEventos();
    setSelectedCell(null);
  };

  const handleEliminarAusencia = async (ausenciaId: string) => {
    if (!confirm('¿Eliminar esta ausencia registrada?')) return;
    await deleteDoc(doc(db, 'ausencias_justificadas', ausenciaId));
    await recargarEventos();
  };

  const handleRotarMT = async () => {
    try {
      if (grupos.length === 0) return;
      await Promise.all(
        grupos.map((g) =>
          g.id
            ? updateDoc(doc(db, 'grupos', g.id), {
              rotacion_mt_invertida: !g.rotacion_mt_invertida,
            })
            : Promise.resolve()
        )
      );
      await loadData();
    } catch (err) {
      console.error('Error al rotar M/T:', err);
      alert('Error al rotar turnos M/T');
    }
  };

  // Exportaciones 100% conectadas al motor centralizado
  const obtenerValorExportacion = (agenteId: string | undefined, dia: Date): string => {
    if (!agenteId) return 'L';
    const fStr = toFechaISO(dia);
    const celda = matrizMes[agenteId]?.[fStr];
    if (!celda) return 'L';
    return celda.valor;
  };

  const exportPDF = () => {
    const docPdf = new jsPDF('landscape') as jsPDFWithAutoTable;
    docPdf.text(
      `Cuadrante Policial - ${format(currentDate, 'MMMM yyyy', { locale: es }).toUpperCase()}`,
      14,
      15
    );

    const headers = ['TIP', 'Agente', ...daysInMonth.map((d) => format(d, 'd'))];
    const data = agentesOrdenados.map((agente) => [
      agente.placa,
      agente.nombre,
      ...daysInMonth.map((dia) => obtenerValorExportacion(agente.id, dia)),
    ]);

    docPdf.autoTable({
      head: [headers],
      body: data,
      startY: 20,
      styles: { fontSize: 7.5, cellPadding: 1 },
      columnStyles: { 0: { cellWidth: 14 }, 1: { cellWidth: 34 } },
    });

    docPdf.save(`cuadrante_${format(currentDate, 'yyyy_MM')}.pdf`);
  };

  const exportExcel = () => {
    const mesAnio = format(currentDate, 'MMMM - yyyy', { locale: es }).toUpperCase();
    const row1 = [mesAnio];
    const row2 = ['TIP', 'AGENTE', ...daysInMonth.map((d) => format(d, 'd'))];
    const row3 = [
      '',
      '',
      ...daysInMonth.map((d) => format(d, 'E', { locale: es }).charAt(0).toUpperCase()),
    ];

    const wsData: any[][] = [row1, row2, row3];

    agentesOrdenados.forEach((agente) => {
      const row = [
        agente.placa,
        agente.nombre,
        ...daysInMonth.map((dia) => obtenerValorExportacion(agente.id, dia)),
      ];
      wsData.push(row);
    });

    const ws = xlsx.utils.aoa_to_sheet(wsData);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, 'Cuadrante');
    xlsx.writeFile(wb, `plantilla_${format(currentDate, 'yyyy_MM')}.xlsx`);
  };

  const handleExportSheets = async () => {
    try {
      const data = [
        ['TIP', 'Agente', ...daysInMonth.map((d) => format(d, 'dd/MM'))],
        ...agentesOrdenados.map((agente) => [
          agente.placa,
          agente.nombre,
          ...daysInMonth.map((dia) => obtenerValorExportacion(agente.id, dia)),
        ]),
      ];
      const tituloLimpio = `Cuadrante ${format(currentDate, 'MMMM yyyy', { locale: es })}`;
      const url = await exportToGoogleSheets(data, tituloLimpio);
      window.open(url, '_blank');
    } catch (e) {
      console.error(e);
      alert('Error exportando a Google Sheets');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      setImportando(true);
      try {
        const result = await parseExcelCuadrante(file, agentes);
        setImportResult(result);
      } catch (err: any) {
        alert(err.message || 'Error procesando el archivo.');
        setImportResult(null);
      } finally {
        setImportando(false);
      }
    }
  };

  const handleGuardarImportacion = async () => {
    if (!importResult || importResult.turnosImportados.length === 0 || !importResult.mes_anio)
      return;
    setImportando(true);
    try {
      const batch = writeBatch(db);
      const mesAnio = importResult.mes_anio;

      const qViejos = query(
        collection(db, 'turnos_importados'),
        where('mes_anio', '==', mesAnio)
      );
      const viejosSnap = await getDocs(qViejos);
      viejosSnap.docs.forEach((d) => {
        const data = d.data();
        if (importResult.turnosImportados.some((ti) => ti.id_agente === data.id_agente)) {
          batch.delete(d.ref);
        }
      });

      importResult.turnosImportados.forEach((ti) => {
        batch.set(doc(collection(db, 'turnos_importados')), ti);
      });

      await batch.commit();
      // Si el Excel corresponde a otro mes, saltar a ese mes para verlo al instante
      const [yStr, mStr] = mesAnio.split('-');
      if (yStr && mStr) {
        setCurrentDate(new Date(Number(yStr), Number(mStr) - 1, 1));
      }
      setIsImportModalOpen(false);
      setImportResult(null);
      await recargarEventos();
    } catch (err) {
      console.error(err);
      alert('Error guardando la importación en base de datos.');
    } finally {
      setImportando(false);
    }
  };

  const handleOpenCambioCiclo = () => {
    if (grupos.length > 0) {
      const g = grupos[0];
      setSelectedGrupoCicloId(g.id || '');
      setFechaCambioCiclo(g.fecha_cambio_ciclo || `${format(currentDate, 'yyyy')}-08-01`);
      setCambioCicloActivo(g.cambio_ciclo_activo !== undefined ? g.cambio_ciclo_activo : true);
    }
    setIsCambioCicloModalOpen(true);
  };

  const handleSelectGrupoCiclo = (grupoId: string) => {
    setSelectedGrupoCicloId(grupoId);
    if (grupoId !== 'ALL') {
      const g = grupos.find((x) => x.id === grupoId);
      if (g) {
        setFechaCambioCiclo(g.fecha_cambio_ciclo || `${format(currentDate, 'yyyy')}-08-01`);
        setCambioCicloActivo(g.cambio_ciclo_activo !== undefined ? g.cambio_ciclo_activo : true);
      }
    }
  };

  const handleGuardarCambioCiclo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGrupoCicloId) return;
    setGuardandoCiclo(true);
    try {
      if (selectedGrupoCicloId === 'ALL') {
        await Promise.all(
          grupos.map((g) =>
            g.id
              ? updateDoc(doc(db, 'grupos', g.id), {
                fecha_cambio_ciclo: fechaCambioCiclo,
                cambio_ciclo_activo: cambioCicloActivo,
              })
              : Promise.resolve()
          )
        );
      } else {
        await updateDoc(doc(db, 'grupos', selectedGrupoCicloId), {
          fecha_cambio_ciclo: fechaCambioCiclo,
          cambio_ciclo_activo: cambioCicloActivo,
        });
      }
      await loadData();
      setIsCambioCicloModalOpen(false);
    } catch (err) {
      console.error('Error guardando cambio de ciclo:', err);
      alert('Error al guardar la configuración del cambio de ciclo');
    } finally {
      setGuardandoCiclo(false);
    }
  };

  if (loading) {
    return (
      <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest p-4">
        Cargando motor de cuadrante...
      </div>
    );
  }

  const mesActualTieneManuales = turnosImportados.some(
    (t) => t.mes_anio === format(currentDate, 'yyyy-MM') && Object.keys(t.turnos || {}).length > 0
  );

  // Datos precalculados para el modal de celda abierta
  const fechaCeldaStr = selectedCell ? toFechaISO(selectedCell.fecha) : '';
  const celdaSeleccionada =
    selectedCell?.agente.id ? matrizMes[selectedCell.agente.id]?.[fechaCeldaStr] : undefined;
  const extrasEnCelda = selectedCell
    ? getExtrasEnDia(selectedCell.agente.id!, selectedCell.fecha)
    : [];
  const ausenciasEnCelda = selectedCell
    ? ausencias.filter(
      (a) =>
        a.id_agente === selectedCell.agente.id &&
        fechaCeldaStr >= a.fecha_inicio &&
        fechaCeldaStr <= a.fecha_fin
    )
    : [];

  // Previsualización de coste de extra en el formulario
  let previewExtra: { horas: number; coste: number } | null = null;
  if (selectedCell && horaInicio && horaFin) {
    const [hI, mI] = horaInicio.split(':').map(Number);
    const [hF, mF] = horaFin.split(':').map(Number);
    const dI = new Date(selectedCell.fecha);
    dI.setHours(hI, mI, 0, 0);
    const dF = new Date(selectedCell.fecha);
    dF.setHours(hF, mF, 0, 0);
    if (dF <= dI) dF.setDate(dF.getDate() + 1);
    const h = (dF.getTime() - dI.getTime()) / 3600000;
    previewExtra = {
      horas: h,
      coste: calcularCosteExtra(selectedCell.agente, dI, dF, config),
    };
  }

  return (
    <div className="space-y-3 flex flex-col h-full">
      {/* Barra superior de navegación y acciones */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-900 rounded border border-slate-800/80 transition-colors"
            title="Mes anterior"
            aria-label="Mes anterior"
          >
            <ChevronLeft size={16} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setPickerYear(currentDate.getFullYear());
                setIsMonthPickerOpen(!isMonthPickerOpen);
              }}
              className="flex items-center justify-center gap-2 px-3 py-1.5 rounded bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/50 text-[12px] font-bold text-slate-100 uppercase tracking-widest transition-all group min-w-[180px]"
              title="Abrir selector rápido de mes y año"
            >
              <span>{format(currentDate, 'MMMM yyyy', { locale: es })}</span>
              <ChevronDown
                size={14}
                className={`text-slate-400 group-hover:text-indigo-400 transition-transform duration-200 ${isMonthPickerOpen ? 'rotate-180 text-indigo-400' : ''
                  }`}
              />
            </button>

            {isMonthPickerOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsMonthPickerOpen(false)}
                />
                <div className="absolute top-full left-0 mt-2 w-72 bg-slate-950/95 backdrop-blur-md border border-slate-800 rounded-lg shadow-2xl p-3 z-50">
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-2 mb-2.5">
                    <button
                      type="button"
                      onClick={() => setPickerYear((prev) => prev - 1)}
                      className="p-1 rounded text-slate-400 hover:text-indigo-400 hover:bg-slate-900 border border-slate-800/60 transition-colors"
                      aria-label="Año anterior"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <div className="flex items-center gap-1.5">
                      <Calendar size={13} className="text-indigo-400" />
                      <span className="text-xs font-mono font-bold text-slate-200 tracking-wider">
                        {pickerYear}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPickerYear((prev) => prev + 1)}
                      className="p-1 rounded text-slate-400 hover:text-indigo-400 hover:bg-slate-900 border border-slate-800/60 transition-colors"
                      aria-label="Año siguiente"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {MESES_LISTA.map((nombreMes, index) => {
                      const isCurrentSelected =
                        currentDate.getFullYear() === pickerYear &&
                        currentDate.getMonth() === index;
                      const isToday =
                        new Date().getFullYear() === pickerYear &&
                        new Date().getMonth() === index;

                      return (
                        <button
                          key={nombreMes}
                          type="button"
                          onClick={() => {
                            setCurrentDate(new Date(pickerYear, index, 1));
                            setIsMonthPickerOpen(false);
                          }}
                          className={`px-2 py-2 text-[10px] font-mono font-semibold rounded transition-all flex flex-col items-center justify-center relative ${isCurrentSelected
                            ? 'bg-indigo-600 text-white font-bold'
                            : 'text-slate-300 hover:bg-slate-900 hover:text-indigo-300 border border-transparent hover:border-slate-800'
                            }`}
                        >
                          <span className="truncate w-full text-center">
                            {nombreMes.slice(0, 3)}
                          </span>
                          {isToday && (
                            <span
                              className={`w-1 h-1 rounded-full mt-0.5 ${isCurrentSelected ? 'bg-white' : 'bg-indigo-400'
                                }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex justify-between items-center text-[9px] font-mono">
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        setPickerYear(now.getFullYear());
                        setCurrentDate(new Date(now.getFullYear(), now.getMonth(), 1));
                        setIsMonthPickerOpen(false);
                      }}
                      className="text-slate-400 hover:text-indigo-400 uppercase tracking-wider transition-colors"
                    >
                      Ir a Hoy
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMonthPickerOpen(false)}
                      className="text-slate-500 hover:text-slate-300 uppercase tracking-wider transition-colors"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            onClick={nextMonth}
            className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-900 rounded border border-slate-800/80 transition-colors"
            title="Mes siguiente"
            aria-label="Mes siguiente"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={handleRotarMT}
            className="bg-sky-600/20 text-sky-300 border border-sky-500/30 hover:bg-sky-500/30 px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
            title="Invertir qué agentes van de Mañana y cuáles de Tarde"
          >
            <RotateCcw size={13} /> Rotar M/T
          </button>
          <button
            onClick={handleOpenCambioCiclo}
            className="bg-amber-600/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
            title="Configurar Cambio de Ciclo (respetando agentes exentos)"
          >
            <ArrowLeftRight size={13} /> Cambio Ciclo
          </button>
          {mesActualTieneManuales && (
            <button
              onClick={handleLimpiarManualesMes}
              className="bg-rose-600/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
              title="Borrar ediciones manuales / Excel de este mes y volver al cálculo automático"
            >
              <Eraser size={13} /> Reset Manuales Mes
            </button>
          )}
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="bg-fuchsia-600/20 text-fuchsia-300 border border-fuchsia-500/30 hover:bg-fuchsia-500/30 px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
            title="Importar Cuadrante desde Excel"
          >
            <Upload size={13} /> Importar
          </button>
          <button
            onClick={handleExportSheets}
            className="bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30 px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
            title="Exportar a Google Sheets"
          >
            <CloudUpload size={13} /> Sheets
          </button>
          <button
            onClick={exportExcel}
            className="bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
            title="Descargar plantilla Excel de este mes"
          >
            <FileSpreadsheet size={13} /> Excel
          </button>
          <button
            onClick={exportPDF}
            className="bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
            title="Descargar cuadrante en PDF"
          >
            <Download size={13} /> PDF
          </button>
        </div>
      </div>

      {/* Leyenda rápida */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] font-mono text-slate-400 bg-slate-900/40 border border-slate-800/80 rounded px-3 py-1.5 shrink-0">
        <span className="text-slate-500 uppercase tracking-wider">Clic en cualquier casilla para editar:</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-sky-400 inline-block" /> M Mañana</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-amber-400 inline-block" /> T Tarde</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-teal-400 inline-block" /> V Vacaciones</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-indigo-400 inline-block" /> AP Asunto Propio</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-400 inline-block" /> IT/CS/EX/J Ausencia</span>
        <span className="flex items-center gap-1"><span className="w-2 h-0.5 bg-fuchsia-400 inline-block" /> Borde sup. fucsia = Manual</span>
        <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" /> Punto verde = Hora Extra</span>
      </div>

      {/* Tabla principal del Cuadrante */}
      <div className="bg-slate-900/50 border border-slate-800 rounded flex flex-col overflow-hidden flex-1 relative">
        <div className="overflow-x-auto overflow-y-auto h-full">
          <table className="w-full text-left font-mono text-[10px] border-collapse min-w-[880px]">
            <thead className="bg-slate-900 sticky top-0 z-20">
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="px-2.5 py-1.5 font-bold tracking-widest uppercase border-r border-slate-800 sticky left-0 bg-slate-900 z-30 min-w-[165px] shadow-[1px_0_0_0_#1e293b]">
                  Efectivo / Grupo
                </th>
                {daysInMonth.map((dia) => {
                  const fStr = toFechaISO(dia);
                  const festivoDetalle = getFestivoEnFecha(fStr, config);
                  const diaSinServDetalle = getDiaSinServicioEnFecha(fStr, config);
                  const isWk = isWeekend(dia);

                  let thClass = 'text-slate-400';
                  let titleTooltip = '';

                  if (festivoDetalle) {
                    thClass = 'bg-rose-500/25 text-rose-300 font-bold';
                    titleTooltip = `Festivo Oficial: ${festivoDetalle.nombre}`;
                  } else if (diaSinServDetalle) {
                    thClass = 'bg-amber-500/25 text-amber-300 font-bold';
                    titleTooltip = `Sin Servicio Ordinario: ${diaSinServDetalle.motivo}`;
                  } else if (isWk) {
                    thClass = 'bg-slate-800/70 text-amber-300/90';
                  }

                  return (
                    <th
                      key={fStr}
                      title={titleTooltip}
                      className={`px-0.5 py-1 text-center border-r border-slate-800 font-normal min-w-[24px] ${thClass}`}
                    >
                      <div className="text-[9px] uppercase">
                        {format(dia, 'EEEEE', { locale: es })}
                      </div>
                      <div>{format(dia, 'd')}</div>
                    </th>
                  );
                })}
                <th
                  className="px-2 py-1.5 text-center border-r border-slate-800 text-slate-400 font-bold uppercase tracking-wider min-w-[68px]"
                  title="Turnos de Mañana y Tarde trabajados este mes"
                >
                  Mes M/T
                </th>
                <th
                  className="px-2 py-1.5 text-center border-r border-slate-800 text-slate-200 font-bold uppercase tracking-wider min-w-[52px]"
                  title="Horas ordinarias realizadas en este mes"
                >
                  H. Ord.
                </th>
                <th
                  className="px-2 py-1.5 text-center border-r border-slate-800 text-indigo-300 font-bold uppercase tracking-wider min-w-[58px]"
                  title="Asuntos Propios restantes / totales en el año"
                >
                  AP Disp.
                </th>
                <th
                  className="px-2 py-1.5 text-center border-r border-slate-800 text-teal-300 font-bold uppercase tracking-wider min-w-[46px]"
                  title="Días de Vacaciones computados en el año"
                >
                  Vac.
                </th>
                <th
                  className="px-2 py-1.5 text-right text-emerald-300 font-bold uppercase tracking-wider min-w-[84px]"
                  title="Horas Extraordinarias realizadas e importe ganado en el mes actual"
                >
                  Extras Mes (h/€)
                </th>
              </tr>
            </thead>
            <tbody>
              {agentesOrdenados.map((agente) => {
                const { textoCorto, esCicloGrupo } = obtenerEtiquetaRegimen(
                  agente,
                  grupos,
                  config
                );
                const cMes = agente.id ? contadoresMes[agente.id] : undefined;
                const cAnio = agente.id ? contadoresAnio[agente.id] : undefined;

                return (
                  <tr
                    key={agente.id}
                    className="border-b border-slate-800/60 hover:bg-indigo-500/5 group"
                  >
                    <td className="px-2.5 py-1 text-slate-200 border-r border-slate-800 sticky left-0 bg-slate-950 group-hover:bg-slate-900 shadow-[1px_0_0_0_#1e293b] z-10">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="truncate font-bold text-slate-100 max-w-[105px]"
                          title={agente.nombre}
                        >
                          {agente.nombre}
                        </span>
                        <span
                          className="text-[8px] bg-slate-800 text-indigo-300 px-1 py-0.2 rounded border border-slate-700 font-mono shrink-0"
                          title="TIP / Placa"
                        >
                          #{agente.placa}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[8px] text-slate-400 uppercase">
                          {agente.categoria}
                        </span>
                        <span
                          className={`text-[8px] px-1 rounded border font-bold ${
                            !esCicloGrupo
                              ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          {textoCorto.toUpperCase()}
                        </span>
                        {agente.turno_fijo_preferente &&
                          agente.turno_fijo_preferente !== 'AUTO' && (
                            <span className="text-[8px] px-1 rounded bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30 font-bold">
                              SOLO {agente.turno_fijo_preferente}
                            </span>
                          )}
                        {agente.exento_cambio_ciclo && (
                          <span
                            className="text-[8px] px-1 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30"
                            title="Exento del cambio de ciclo post-vacacional (mantiene semanas fijas)"
                          >
                            SEM. FIJA
                          </span>
                        )}
                      </div>
                    </td>

                    {daysInMonth.map((dia) => {
                      const fStr = toFechaISO(dia);
                      const celda = agente.id ? matrizMes[agente.id]?.[fStr] : undefined;
                      const extrasDelDia = agente.id ? getExtrasEnDia(agente.id, dia) : [];
                      const hasExtra = extrasDelDia.length > 0;
                      const { bg, text, textoMostrar } = estiloCelda(celda);

                      const tooltipPartes: string[] = [];
                      if (celda?.detalle) tooltipPartes.push(celda.detalle);
                      if (hasExtra) {
                        tooltipPartes.push(
                          `Extras: ${extrasDelDia
                            .map((e) => `${e.horas_totales.toFixed(1)}h (€${e.coste_calculado.toFixed(2)} - ${e.motivo})`)
                            .join(', ')}`
                        );
                      }

                      return (
                        <td
                          key={fStr}
                          onClick={() => abrirModalCelda(agente, dia)}
                          title={tooltipPartes.join(' | ')}
                          className={`border-r border-slate-800/50 text-center cursor-pointer hover:bg-slate-800/90 transition-colors relative select-none py-2 ${bg} ${text} ${celda?.esManual ? 'border-t-2 border-t-fuchsia-400' : ''
                            }`}
                        >
                          {textoMostrar}
                          {hasExtra && (
                            <span
                              className="absolute top-0.5 right-0.5 w-1.5 h-1.5 bg-emerald-400 rounded-full shadow-[0_0_4px_#34d399]"
                              aria-label="Tiene horas extraordinarias"
                            />
                          )}
                        </td>
                      );
                    })}

                    {/* Columnas de resumen en vivo */}
                    <td className="px-2 py-1.5 text-center border-r border-slate-800 bg-slate-950/60 whitespace-nowrap">
                      <span className="text-sky-300 font-bold">{cMes?.diasM ?? 0}M</span>
                      <span className="text-slate-600 mx-1">·</span>
                      <span className="text-amber-300 font-bold">{cMes?.diasT ?? 0}T</span>
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-slate-800 bg-slate-950/60 text-slate-200 font-bold whitespace-nowrap">
                      {Number.isInteger(cMes?.horasOrdinarias ?? 0)
                        ? `${(cMes?.horasOrdinarias ?? 0).toFixed(0)}h`
                        : `${(cMes?.horasOrdinarias ?? 0).toFixed(1)}h`}
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-slate-800 bg-slate-950/60 whitespace-nowrap">
                      <span
                        className={`font-bold ${(cAnio?.apRestantes ?? 0) <= 0 ? 'text-rose-400' : 'text-indigo-300'
                          }`}
                      >
                        {cAnio?.apRestantes ?? agente.asuntos_propios_total}
                      </span>
                      <span className="text-slate-500">/{agente.asuntos_propios_total}</span>
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-slate-800 bg-slate-950/60 text-teal-300 font-bold whitespace-nowrap">
                      {cAnio?.vacacionesConsumidas ?? 0}d
                    </td>
                    <td className="px-2 py-1.5 text-right bg-slate-950/60 whitespace-nowrap">
                      {(cMes?.horasExtras ?? 0) > 0 ? (
                        <span className="text-emerald-300 font-bold">
                          {(cMes?.horasExtras ?? 0).toFixed(1)}h · €{(cMes?.costeExtras ?? 0).toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-slate-600">0h · €0.00</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-950/90 border-t-2 border-slate-800 sticky bottom-0 z-20">
              <tr className="text-[9px] font-mono">
                <td className="px-2.5 py-1.5 font-bold text-slate-300 uppercase border-r border-slate-800 sticky left-0 bg-slate-950 z-30">
                  Cobertura M / T
                </td>
                {daysInMonth.map((dia) => {
                  const fStr = toFechaISO(dia);
                  let countM = 0;
                  let countT = 0;
                  agentesOrdenados.forEach((ag) => {
                    const v = ag.id ? matrizMes[ag.id]?.[fStr]?.valor : '';
                    if (v === 'M') countM += 1;
                    else if (v === 'T') countT += 1;
                  });
                  const total = countM + countT;
                  const sinServ = !!getDiaSinServicioEnFecha(fStr, config);
                  return (
                    <td
                      key={fStr}
                      title={`Día ${format(dia, 'd')}: ${countM} Mañana, ${countT} Tarde`}
                      className={`border-r border-slate-800/60 text-center py-1 leading-tight ${
                        total === 0 && !sinServ
                          ? 'bg-rose-600/30 text-rose-200 font-bold'
                          : 'text-slate-300'
                      }`}
                    >
                      <div className="text-sky-300 font-bold">{countM}</div>
                      <div className="text-amber-300 font-bold">{countT}</div>
                    </td>
                  );
                })}
                <td className="px-2 py-1 text-center border-r border-slate-800 text-slate-400">
                  Totales Mes
                </td>
                <td className="px-2 py-1 text-center border-r border-slate-800 text-slate-200 font-bold whitespace-nowrap">
                  {(Object.values(contadoresMes) as ResumenContadoresAgente[])
                    .reduce((acc, r) => acc + (r.horasOrdinarias || 0), 0)
                    .toFixed(0)}h
                </td>
                <td colSpan={2} className="px-2 py-1 text-center border-r border-slate-800 text-slate-500">
                  M/T · 0 = Rojo
                </td>
                <td className="px-2 py-1 text-right text-emerald-300 font-bold whitespace-nowrap">
                  {(() => {
                    const vals = Object.values(contadoresMes) as ResumenContadoresAgente[];
                    const totH = vals.reduce((acc, r) => acc + (r.horasExtras || 0), 0);
                    const totE = vals.reduce((acc, r) => acc + (r.costeExtras || 0), 0);
                    return `${totH.toFixed(1)}h · €${totE.toFixed(2)}`;
                  })()}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Modal de Importación de Excel */}
      {isImportModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-2xl flex flex-col">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
              <h2 className="text-[12px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                <Upload size={16} className="text-fuchsia-400" /> Importar Cuadrante desde Excel
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportResult(null);
                }}
                className="text-slate-500 hover:text-slate-200"
                aria-label="Cerrar modal"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 flex flex-col gap-4">
              <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded text-xs text-amber-200 font-mono">
                <strong className="block mb-1.5 text-amber-400 font-bold uppercase tracking-widest text-[10px]">
                  Formato Compatible (Ida y Vuelta)
                </strong>
                Puedes descargar primero el botón <strong>Excel</strong> de cualquier mes, editar las casillas que necesites y volver a subirlo aquí. Requiere cabecera con el mes (ej. &quot;SEPTIEMBRE - 2026&quot;) y fila con &quot;TIP&quot;, &quot;AGENTE&quot; y los días 1..31.
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                  Archivo Excel (.xlsx, .xls, .csv)
                </label>
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileChange}
                  className="block w-full text-sm text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-indigo-300 hover:file:bg-slate-700 cursor-pointer"
                />
              </div>

              {importando && (
                <div className="text-center text-slate-400 font-mono text-xs py-3">
                  Procesando archivo...
                </div>
              )}

              {importResult && !importando && (
                <div className="mt-2 border border-slate-700 rounded overflow-hidden font-mono text-xs">
                  <div className="bg-slate-800 p-3 flex justify-between items-center">
                    <span className="text-slate-200 font-bold">
                      Mes Detectado: {importResult.mes_anio}
                    </span>
                    <span className="text-emerald-400 font-bold">
                      {importResult.turnosImportados.length} agentes reconocidos
                    </span>
                  </div>
                  {importResult.errores.length > 0 && (
                    <div className="bg-rose-500/10 p-3 max-h-40 overflow-y-auto">
                      <h4 className="text-rose-400 font-bold text-[10px] uppercase mb-1.5">
                        Advertencias:
                      </h4>
                      <ul className="list-disc list-inside text-rose-300 text-[11px] space-y-1">
                        {importResult.errores.map((e, idx) => (
                          <li key={idx}>{e}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-800 flex gap-2 justify-end bg-slate-950">
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportResult(null);
                }}
                className="px-4 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest hover:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleGuardarImportacion}
                disabled={
                  !importResult || importResult.turnosImportados.length === 0 || importando
                }
                className="bg-fuchsia-600 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-fuchsia-500 text-white px-5 py-2 rounded text-[10px] font-bold uppercase tracking-widest transition-colors"
              >
                {importando ? 'Guardando...' : 'Confirmar y Aplicar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Control Total de Celda */}
      {selectedCell && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-lg flex flex-col max-h-[92vh]">
            <div className="p-4 border-b border-slate-800 flex justify-between items-start gap-2 bg-slate-950/60">
              <div>
                <h2 className="text-[12px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                  <Edit3 size={14} className="text-indigo-400" />
                  Control de Casilla — {format(selectedCell.fecha, 'dd/MM/yyyy')}
                </h2>
                <p className="text-[11px] font-mono text-indigo-300 font-bold mt-0.5">
                  #{selectedCell.agente.placa} · {selectedCell.agente.nombre} ({selectedCell.agente.categoria})
                </p>
                {celdaSeleccionada && (
                  <p className="text-[10px] font-mono text-slate-400 mt-1">
                    Actual: <strong className="text-slate-200">{celdaSeleccionada.valor}</strong> — {celdaSeleccionada.detalle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="text-slate-500 hover:text-slate-200 p-1"
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            {/* Pestañas */}
            <div className="flex border-b border-slate-800 bg-slate-950/30">
              <button
                type="button"
                onClick={() => setActiveTab('manual')}
                className={`flex-1 py-2.5 text-[10px] font-bold uppercase tracking-widest border-b-2 transition-colors ${activeTab === 'manual'
                  ? 'border-fuchsia-500 text-fuchsia-300 bg-fuchsia-500/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
              >
                1. Turno Manual
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ausencia')}
                className={`flex-1 py-2.5 text-[10px] font-bold uppercase tracking-widest border-b-2 transition-colors ${activeTab === 'ausencia'
                  ? 'border-indigo-500 text-indigo-300 bg-indigo-500/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
              >
                2. Ausencia / AP ({ausenciasEnCelda.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('extra')}
                className={`flex-1 py-2.5 text-[10px] font-bold uppercase tracking-widest border-b-2 transition-colors ${activeTab === 'extra'
                  ? 'border-emerald-500 text-emerald-300 bg-emerald-500/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
              >
                3. Horas Extras ({extrasEnCelda.length})
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* PESTAÑA 1: TURNO MANUAL (NIVEL 1) */}
              {activeTab === 'manual' && (
                <div className="space-y-4">
                  <p className="text-[10px] font-mono text-slate-400 leading-relaxed">
                    Fuerza cualquier código sobre esta casilla o un rango de días (máxima prioridad). El resto del grupo reajustará automáticamente su división M/T si cambia el número de efectivos operativos.
                  </p>

                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                      Aplicar hasta fecha (deja igual para un solo día)
                    </label>
                    <input
                      type="date"
                      min={fechaCeldaStr}
                      value={fechaFinManual}
                      onChange={(e) => setFechaFinManual(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-fuchsia-500 [color-scheme:dark]"
                    />
                  </div>

                  <div>
                    <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                      Selección Rápida (1 Clic)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {CODIGOS_RAPIDOS.map((item) => (
                        <button
                          key={item.codigo}
                          type="button"
                          disabled={guardandoManual}
                          onClick={() => aplicarTurnoManualRango(item.codigo)}
                          className={`px-2 py-2 rounded border font-mono text-[10px] font-bold transition-colors flex flex-col items-center justify-center ${item.color}`}
                        >
                          <span>{item.codigo}</span>
                          <span className="text-[8px] font-normal opacity-80">{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (nuevoTurnoManual.trim()) aplicarTurnoManualRango(nuevoTurnoManual);
                    }}
                    className="flex gap-2 pt-2 border-t border-slate-800"
                  >
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="Otro código (ej. F, C...)"
                      value={nuevoTurnoManual}
                      onChange={(e) => setNuevoTurnoManual(e.target.value.toUpperCase())}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 uppercase outline-none focus:border-fuchsia-500"
                    />
                    <button
                      type="submit"
                      disabled={guardandoManual || !nuevoTurnoManual.trim()}
                      className="px-3 py-1.5 bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-50 text-white text-[10px] font-bold uppercase tracking-widest rounded transition-colors"
                    >
                      Fijar Código
                    </button>
                  </form>

                  <div className="flex justify-between items-center pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={guardandoManual}
                      onClick={() => aplicarTurnoManualRango('')}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-[10px] font-bold uppercase tracking-widest rounded flex items-center gap-1.5 transition-colors"
                    >
                      <Eraser size={13} /> Restaurar a Automático
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCell(null)}
                      className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              )}

              {/* PESTAÑA 2: AUSENCIAS / PERMISOS */}
              {activeTab === 'ausencia' && (
                <div className="space-y-4">
                  {ausenciasEnCelda.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="block text-[9px] font-bold text-rose-300 uppercase tracking-widest">
                        Ausencias Activas en esta Fecha
                      </span>
                      {ausenciasEnCelda.map((aus) => (
                        <div
                          key={aus.id}
                          className="flex items-center justify-between bg-rose-500/10 border border-rose-500/30 rounded px-3 py-2 font-mono text-[10px]"
                        >
                          <div>
                            <strong className="text-rose-300">{aus.tipo}</strong>
                            <span className="text-slate-300 ml-2">
                              {aus.fecha_inicio} → {aus.fecha_fin}
                            </span>
                          </div>
                          {aus.id && (
                            <button
                              type="button"
                              onClick={() => handleEliminarAusencia(aus.id!)}
                              className="text-rose-400 hover:text-rose-200 p-1 flex items-center gap-1 font-bold"
                              title="Eliminar ausencia"
                            >
                              <Trash2 size={13} /> Quitar
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {celdaSeleccionada?.origen === 'estado_plantilla' && (
                    <div className="bg-amber-500/10 border border-amber-500/30 rounded p-2.5 text-[10px] font-mono text-amber-200">
                      Este efectivo tiene un período activo en <strong>Plantilla</strong> ({celdaSeleccionada.detalle}). Puedes gestionarlo o darle el alta desde la sección Plantilla.
                    </div>
                  )}

                  <form onSubmit={handleGuardarAusencia} className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Registrar Nueva Ausencia / Permiso
                      </label>
                      <select
                        required
                        value={tipoAusencia}
                        onChange={(e) => setTipoAusencia(e.target.value as TipoAusencia)}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-indigo-500"
                      >
                        <option value="AP">ASUNTOS PROPIOS (AP)</option>
                        <option value="V">VACACIONES INDIVIDUALES (V)</option>
                        <option value="IT">BAJA MÉDICA (IT)</option>
                        <option value="CS">COMISIÓN DE SERVICIO (CS)</option>
                        <option value="EX">EXCEDENCIA (EX)</option>
                        <option value="J">CITACIÓN JUDICIAL / JUICIO (J)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                          Fecha Inicio
                        </label>
                        <input
                          required
                          type="date"
                          value={fechaInicioAusencia}
                          onChange={(e) => {
                            setFechaInicioAusencia(e.target.value);
                            if (fechaFinAusencia < e.target.value) setFechaFinAusencia(e.target.value);
                          }}
                          className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-indigo-500 [color-scheme:dark]"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                          Fecha Fin (Inclusive)
                        </label>
                        <input
                          required
                          type="date"
                          min={fechaInicioAusencia}
                          value={fechaFinAusencia}
                          onChange={(e) => setFechaFinAusencia(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-indigo-500 [color-scheme:dark]"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setSelectedCell(null)}
                        className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold uppercase tracking-widest rounded transition-colors"
                      >
                        Guardar Ausencia
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* PESTAÑA 3: HORAS EXTRAORDINARIAS */}
              {activeTab === 'extra' && (
                <div className="space-y-4">
                  {extrasEnCelda.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="block text-[9px] font-bold text-emerald-300 uppercase tracking-widest">
                        Servicios Extraordinarios en esta Fecha
                      </span>
                      {extrasEnCelda.map((ex) => (
                        <div
                          key={ex.id}
                          className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/30 rounded px-3 py-2 font-mono text-[10px]"
                        >
                          <div>
                            <div className="text-emerald-300 font-bold">
                              {format(parseISO(ex.fecha_inicio), 'HH:mm')} -{' '}
                              {format(parseISO(ex.fecha_fin), 'HH:mm')} ({ex.horas_totales.toFixed(1)}h · €
                              {ex.coste_calculado.toFixed(2)})
                            </div>
                            <div className="text-slate-300">{ex.motivo}</div>
                          </div>
                          {ex.id && (
                            <button
                              type="button"
                              onClick={() => handleEliminarExtra(ex.id!)}
                              className="text-rose-400 hover:text-rose-200 p-1 flex items-center gap-1 font-bold"
                              title="Eliminar servicio extraordinario"
                            >
                              <Trash2 size={13} /> Quitar
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleGuardarExtra} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                          Hora Inicio
                        </label>
                        <input
                          required
                          type="time"
                          value={horaInicio}
                          onChange={(e) => setHoraInicio(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-emerald-500 [color-scheme:dark]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                          Hora Fin
                        </label>
                        <input
                          required
                          type="time"
                          value={horaFin}
                          onChange={(e) => setHoraFin(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-emerald-500 [color-scheme:dark]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Motivo (Informe para Intervención)
                      </label>
                      <input
                        required
                        type="text"
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                        placeholder="Ej. Refuerzo fiestas patronales / Turno noche"
                        className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-emerald-500"
                      />
                    </div>

                    {previewExtra && (
                      <div className="bg-slate-950 p-2.5 rounded border border-slate-800 border-l-2 border-l-emerald-500 text-[10px] font-mono text-slate-300 flex justify-between items-center">
                        <span>Duración: <strong>{previewExtra.horas.toFixed(2)} h</strong></span>
                        <span className="text-emerald-400 font-bold">
                          Importe estimado: €{previewExtra.coste.toFixed(2)}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setSelectedCell(null)}
                        className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200"
                      >
                        Cerrar
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-[10px] font-bold uppercase tracking-widest rounded transition-colors"
                      >
                        Añadir Extra
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Cambio de Ciclo */}
      {isCambioCicloModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-md flex flex-col">
            <div className="p-4 border-b border-slate-800">
              <h2 className="text-[12px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                <ArrowLeftRight size={16} className="text-amber-400" /> Cambio de Ciclo Policial
              </h2>
              <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                Inversión de semanas de trabajo (los agentes marcados como &quot;Exento de cambio de ciclo&quot; mantendrán sus semanas fijas).
              </p>
            </div>

            <form onSubmit={handleGuardarCambioCiclo} className="p-5 space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Grupo Afectado
                </label>
                <select
                  value={selectedGrupoCicloId}
                  onChange={(e) => handleSelectGrupoCiclo(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-amber-500"
                >
                  {grupos.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nombre.toUpperCase()}
                    </option>
                  ))}
                  {grupos.length > 1 && <option value="ALL">TODOS LOS GRUPOS</option>}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Fecha de Entrada en Vigor
                </label>
                <input
                  required
                  type="date"
                  value={fechaCambioCiclo}
                  onChange={(e) => setFechaCambioCiclo(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-amber-500 [color-scheme:dark]"
                />
              </div>

              <div className="bg-slate-950 p-3 rounded border border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">
                    Inversión de Ciclo Activa
                  </span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cambioCicloActivo}
                      onChange={(e) => setCambioCicloActivo(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600" />
                  </label>
                </div>
                <p className="text-[10px] font-mono text-slate-400 leading-relaxed">
                  {cambioCicloActivo
                    ? '✓ Activado: Desde la fecha indicada se invierten las semanas de trabajo/descanso del grupo.'
                    : '✗ Desactivado: El grupo mantiene su patrón 7x7 continuo sin saltos.'}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCambioCicloModalOpen(false)}
                  className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoCiclo}
                  className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-[10px] uppercase tracking-widest rounded transition-colors disabled:opacity-50"
                >
                  {guardandoCiclo ? 'Guardando...' : 'Aplicar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
