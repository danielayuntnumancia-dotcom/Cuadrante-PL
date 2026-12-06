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
import { cargarConfiguracionAnio, db } from '../lib/firebase';
import { useFeedback } from '../components/ui/feedback';
import EditorCeldas, { CeldaObjetivo } from '../components/cuadrante/EditorCeldas';
import {
  Agente,
  Grupo,
  ConfiguracionAnual,
  ServicioExtraordinario,
  AusenciaJustificada,
  TipoAusencia,
  TurnoImportado,
  VigenciaCuadrante,
} from '../types';
import { parseExcelCuadrante, ImportResult } from '../lib/excelParser';
import {
  calcularContadoresPeriodo,
  calcularCosteExtra,
  CeldaResuelta,
  getDiaSinServicioEnFecha,
  getFestivoEnFecha,
  getRegimenEfectivo,
  obtenerCatalogoCiclos,
  obtenerEtiquetaRegimen,
  ordenarAgentesPorGrupoYTIP,
  resolverMesCompleto,
  getVigenciaActiva,
  isInversionCicloActivaEnFecha,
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
import {
  exportarCuadranteGoogleSheets,
  exportarMesesExcel,
  exportarMesesPDF,
  ColumnasResumenExport,
  MesExportData,
} from '../lib/cuadranteExports';
import ModalImportarExcel from '../components/cuadrante/ModalImportarExcel';
import ModalCambioCiclo from '../components/cuadrante/ModalCambioCiclo';
import ModalExportar from '../components/cuadrante/ModalExportar';
import FichaAgenteModal from '../components/plantilla/FichaAgenteModal';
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
  Eraser,
  Repeat,
  X,
} from 'lucide-react';

const MESES_LISTA = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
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

  const { toast, confirm } = useFeedback();

  // Editor unificado de casillas y multi-selección
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorCells, setEditorCells] = useState<CeldaObjetivo[]>([]);
  const [fichaAgente, setFichaAgente] = useState<Agente | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'excel' | 'pdf'>('excel');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [selectionAnchor, setSelectionAnchor] = useState<{ agIdx: number; diaIdx: number } | null>(null);
  const [dragMoved, setDragMoved] = useState(false);
  const [isDraggingSelect, setIsDraggingSelect] = useState(false);

  // Modal Cambio de Ciclo
  const [isCambioCicloModalOpen, setIsCambioCicloModalOpen] = useState(false);
  const [selectedGrupoCicloId, setSelectedGrupoCicloId] = useState('');
  const [selectedCicloId, setSelectedCicloId] = useState('7x7_grupo');
  const [alcanceCiclo, setAlcanceCiclo] = useState<'anual' | 'permanente'>('anual');
  const [fechaCambioCiclo, setFechaCambioCiclo] = useState('');
  const [cambioCicloActivo, setCambioCicloActivo] = useState(true);
  const [guardandoCiclo, setGuardandoCiclo] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [agentesSnap, gruposSnap, cfgAnio, ausenciasSnap, extrasSnap, turnosSnap] =
        await Promise.all([
          getDocs(collection(db, 'agentes')),
          getDocs(collection(db, 'grupos')),
          cargarConfiguracionAnio(currentDate.getFullYear()),
          getDocs(collection(db, 'ausencias_justificadas')),
          getDocs(collection(db, 'servicios_extraordinarios')),
          getDocs(collection(db, 'turnos_importados')),
        ]);

      setAgentes(agentesSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Agente)));
      setGrupos(gruposSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Grupo)));
      if (cfgAnio) setConfig(cfgAnio);
      setAusencias(ausenciasSnap.docs.map((d) => ({ ...d.data(), id: d.id } as AusenciaJustificada)));
      setExtras(extrasSnap.docs.map((d) => ({ ...d.data(), id: d.id } as ServicioExtraordinario)));
      setTurnosImportados(turnosSnap.docs.map((d) => ({ ...d.data(), id: d.id } as TurnoImportado)));
    } catch (error) {
      console.error('Error cargando datos del cuadrante:', error);
    } finally {
      setLoading(false);
    }
  };

  const anioActualCuadrante = currentDate.getFullYear();
  useEffect(() => {
    cargarConfiguracionAnio(anioActualCuadrante).then((cfg) => {
      if (cfg) setConfig(cfg);
    });
  }, [anioActualCuadrante]);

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

  // Ordenar agentes agrupados por grupo de trabajo y número TIP
  const agentesOrdenados = useMemo(
    () => ordenarAgentesPorGrupoYTIP(agentes, grupos),
    [agentes, grupos]
  );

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

  const todayISO = toFechaISO(new Date());
  const keyOf = (agenteId: string, dia: Date) => `${agenteId}__${toFechaISO(dia)}`;

  const abrirModalCelda = (agente: Agente, fecha: Date) => {
    setEditorCells([{ agente, fecha }]);
    setEditorOpen(true);
  };

  const abrirModalSeleccionMultiple = () => {
    const targets: CeldaObjetivo[] = [];
    for (const ag of agentesOrdenados) {
      if (!ag.id) continue;
      for (const dia of daysInMonth) {
        if (selectedKeys.has(keyOf(ag.id, dia))) {
          targets.push({ agente: ag, fecha: dia });
        }
      }
    }
    if (targets.length === 0) return;
    setEditorCells(targets);
    setEditorOpen(true);
  };

  const seleccionarRectangulo = (
    anchor: { agIdx: number; diaIdx: number },
    end: { agIdx: number; diaIdx: number }
  ) => {
    const minAg = Math.min(anchor.agIdx, end.agIdx);
    const maxAg = Math.max(anchor.agIdx, end.agIdx);
    const minDia = Math.min(anchor.diaIdx, end.diaIdx);
    const maxDia = Math.max(anchor.diaIdx, end.diaIdx);
    const next = new Set<string>();
    for (let r = minAg; r <= maxAg; r++) {
      const ag = agentesOrdenados[r];
      if (!ag?.id) continue;
      for (let c = minDia; c <= maxDia; c++) {
        const dia = daysInMonth[c];
        if (dia) next.add(keyOf(ag.id, dia));
      }
    }
    setSelectedKeys(next);
  };

  useEffect(() => {
    if (!isDraggingSelect) return;
    const onUp = () => setIsDraggingSelect(false);
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, [isDraggingSelect]);

  // Aplicar o limpiar turno manual sobre un conjunto de casillas (o rango desde 1 celda) con Undo
  const aplicarCodigoACeldas = async (
    cellsTarget: CeldaObjetivo[],
    valorRaw: string,
    fechaFinRango?: string
  ) => {
    if (cellsTarget.length === 0) return;
    try {
      const valor = valorRaw.trim().toUpperCase();
      const pares: { agenteId: string; fecha: Date }[] = [];

      if (cellsTarget.length === 1 && fechaFinRango && cellsTarget[0].agente.id) {
        const inicio = parseISO(toFechaISO(cellsTarget[0].fecha));
        const fin = parseISO(fechaFinRango);
        const diasRango = eachDayOfInterval({
          start: inicio,
          end: fin < inicio ? inicio : fin,
        });
        for (const d of diasRango) {
          pares.push({ agenteId: cellsTarget[0].agente.id, fecha: d });
        }
      } else {
        for (const c of cellsTarget) {
          if (c.agente.id) pares.push({ agenteId: c.agente.id, fecha: c.fecha });
        }
      }

      if (pares.length === 0) return;

      // Agrupar por (agenteId, YYYY-MM) -> Set de 'DD'
      const porDoc = new Map<string, { agenteId: string; ym: string; dias: string[] }>();
      for (const p of pares) {
        const ym = format(p.fecha, 'yyyy-MM');
        const dd = format(p.fecha, 'dd');
        const k = `${p.agenteId}__${ym}`;
        if (!porDoc.has(k)) porDoc.set(k, { agenteId: p.agenteId, ym, dias: [] });
        porDoc.get(k)!.dias.push(dd);
      }

      // Capturar snapshot previo para Undo
      const undoSnapshots: {
        agenteId: string;
        ym: string;
        prevTurnos: Record<string, string> | null;
      }[] = [];

      const batch = writeBatch(db);
      for (const { agenteId, ym, dias } of porDoc.values()) {
        const docExistente = turnosImportados.find(
          (t) => t.id_agente === agenteId && t.mes_anio === ym
        );
        undoSnapshots.push({
          agenteId,
          ym,
          prevTurnos: docExistente ? { ...(docExistente.turnos || {}) } : null,
        });

        if (docExistente?.id) {
          const nuevosTurnos = { ...(docExistente.turnos || {}) };
          for (const dd of dias) {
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
          for (const dd of dias) mapaNuevo[dd] = valor;
          batch.set(doc(collection(db, 'turnos_importados')), {
            id_agente: agenteId,
            mes_anio: ym,
            turnos: mapaNuevo,
          });
        }
      }

      await batch.commit();
      await recargarEventos();
      setEditorOpen(false);
      setSelectedKeys(new Set());

      const msg =
        valor === ''
          ? `${pares.length} casilla${pares.length > 1 ? 's restauradas' : ' restaurada'} a automático.`
          : `Código "${valor}" aplicado a ${pares.length} casilla${pares.length > 1 ? 's' : ''}.`;

      toast.success(msg, {
        label: 'Deshacer',
        onUndo: async () => {
          const undoBatch = writeBatch(db);
          const qSnap = await getDocs(collection(db, 'turnos_importados'));
          const actuales = qSnap.docs.map((d) => ({ id: d.id, ...(d.data() as TurnoImportado) }));

          for (const snap of undoSnapshots) {
            const actual = actuales.find(
              (t) => t.id_agente === snap.agenteId && t.mes_anio === snap.ym
            );
            if (snap.prevTurnos === null || Object.keys(snap.prevTurnos).length === 0) {
              if (actual?.id) undoBatch.delete(doc(db, 'turnos_importados', actual.id));
            } else if (actual?.id) {
              undoBatch.update(doc(db, 'turnos_importados', actual.id), {
                turnos: snap.prevTurnos,
              });
            } else {
              undoBatch.set(doc(collection(db, 'turnos_importados')), {
                id_agente: snap.agenteId,
                mes_anio: snap.ym,
                turnos: snap.prevTurnos,
              });
            }
          }
          await undoBatch.commit();
          await recargarEventos();
        },
      });
    } catch (error) {
      console.error('Error guardando edición manual:', error);
      toast.error('Error actualizando el turno manual.');
    }
  };

  const aplicarTurnoSeleccionMultiple = async (codigo: string) => {
    const targets: CeldaObjetivo[] = [];
    for (const ag of agentesOrdenados) {
      if (!ag.id) continue;
      for (const dia of daysInMonth) {
        if (selectedKeys.has(keyOf(ag.id, dia))) {
          targets.push({ agente: ag, fecha: dia });
        }
      }
    }
    await aplicarCodigoACeldas(targets, codigo);
  };

  // Atajos de teclado cuando hay casillas seleccionadas (M, T, N, L, V, Supr/Backspace, Esc)
  useEffect(() => {
    if (selectedKeys.size === 0 || editorOpen || isCambioCicloModalOpen || isImportModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key.toUpperCase();
      if (['M', 'T', 'N', 'L', 'V'].includes(k)) {
        e.preventDefault();
        aplicarTurnoSeleccionMultiple(k);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        aplicarTurnoSeleccionMultiple('');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedKeys(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleLimpiarManualesMes = async () => {
    const mesAnio = format(currentDate, 'yyyy-MM');
    const docsMes = turnosImportados.filter((t) => t.mes_anio === mesAnio && t.id);
    if (docsMes.length === 0) {
      toast.info('No hay cambios manuales ni importaciones activas en este mes.');
      return;
    }
    const ok = await confirm({
      title: `Restaurar ${format(currentDate, 'MMMM yyyy', { locale: es })} a automático`,
      description: `Se eliminarán ${docsMes.length} registro(s) manuales/importados de este mes. Podrás deshacerlo justo después si lo necesitas.`,
      confirmLabel: 'Restaurar mes',
      variant: 'danger',
    });
    if (!ok) return;

    const snapshots = docsMes.map((d) => ({
      id_agente: d.id_agente,
      mes_anio: d.mes_anio,
      turnos: { ...(d.turnos || {}) },
    }));

    try {
      const batch = writeBatch(db);
      docsMes.forEach((d) => batch.delete(doc(db, 'turnos_importados', d.id!)));
      await batch.commit();
      await recargarEventos();
      toast.success('Turnos manuales del mes restaurados a automático.', {
        label: 'Deshacer',
        onUndo: async () => {
          const restoreBatch = writeBatch(db);
          snapshots.forEach((s) => {
            restoreBatch.set(doc(collection(db, 'turnos_importados')), s);
          });
          await restoreBatch.commit();
          await recargarEventos();
        },
      });
    } catch (err) {
      console.error(err);
      toast.error('Error al limpiar los cambios manuales del mes.');
    }
  };

  const handleGuardarExtra = async (payload: {
    id?: string;
    horaInicio: string;
    horaFin: string;
    motivo: string;
  }) => {
    const refCell = editorCells[0];
    if (!refCell?.agente.id) return;
    try {
      const [hI, mI] = payload.horaInicio.split(':').map(Number);
      const [hF, mF] = payload.horaFin.split(':').map(Number);

      const refDate = payload.id
        ? parseISO(extras.find((x) => x.id === payload.id)?.fecha_inicio || toFechaISO(refCell.fecha))
        : refCell.fecha;

      const fechaInicioDate = new Date(refDate);
      fechaInicioDate.setHours(hI, mI, 0, 0);

      const fechaFinDate = new Date(refDate);
      fechaFinDate.setHours(hF, mF, 0, 0);
      if (fechaFinDate <= fechaInicioDate) {
        fechaFinDate.setDate(fechaFinDate.getDate() + 1);
      }

      const horasTotales = (fechaFinDate.getTime() - fechaInicioDate.getTime()) / 3600000;
      const coste = calcularCosteExtra(refCell.agente, fechaInicioDate, fechaFinDate, config);

      const data = {
        id_agente: refCell.agente.id,
        fecha_inicio: fechaInicioDate.toISOString(),
        fecha_fin: fechaFinDate.toISOString(),
        horas_totales: horasTotales,
        motivo: payload.motivo,
        coste_calculado: coste,
      };

      if (payload.id) {
        await updateDoc(doc(db, 'servicios_extraordinarios', payload.id), data);
        toast.success(`Extra actualizado (${horasTotales.toFixed(1)}h · €${coste.toFixed(2)}).`);
      } else {
        await addDoc(collection(db, 'servicios_extraordinarios'), data);
        toast.success(`Extra añadido (${horasTotales.toFixed(1)}h · €${coste.toFixed(2)}).`);
      }
      await recargarEventos();
    } catch (err) {
      console.error(err);
      toast.error('No se pudo guardar el servicio extraordinario.');
    }
  };

  const handleEliminarExtra = async (extraId: string) => {
    const target = extras.find((e) => e.id === extraId);
    const ok = await confirm({
      title: 'Eliminar horas extraordinarias',
      description: target
        ? `¿Eliminar el servicio "${target.motivo}" (${target.horas_totales.toFixed(1)}h · €${target.coste_calculado.toFixed(2)})?`
        : '¿Eliminar este registro de horas extraordinarias?',
      confirmLabel: 'Eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await deleteDoc(doc(db, 'servicios_extraordinarios', extraId));
      await recargarEventos();
      if (target) {
        const { id: _ignored, ...rest } = target;
        toast.success('Servicio extraordinario eliminado.', {
          label: 'Deshacer',
          onUndo: async () => {
            await addDoc(collection(db, 'servicios_extraordinarios'), rest);
            await recargarEventos();
          },
        });
      } else {
        toast.success('Servicio extraordinario eliminado.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Error al eliminar el servicio extraordinario.');
    }
  };

  const handleGuardarAusencia = async (payload: {
    id?: string;
    tipo: TipoAusencia;
    fecha_inicio: string;
    fecha_fin: string;
  }) => {
    const refCell = editorCells[0];
    if (!refCell?.agente.id) return;
    try {
      const fFin = payload.fecha_fin < payload.fecha_inicio ? payload.fecha_inicio : payload.fecha_fin;
      const data = {
        id_agente: refCell.agente.id,
        fecha_inicio: payload.fecha_inicio,
        fecha_fin: fFin,
        tipo: payload.tipo,
        computa_horas: true,
      };
      if (payload.id) {
        await updateDoc(doc(db, 'ausencias_justificadas', payload.id), data);
        toast.success(`Ausencia (${payload.tipo}) actualizada.`);
      } else {
        await addDoc(collection(db, 'ausencias_justificadas'), data);
        toast.success(`Ausencia (${payload.tipo}) registrada.`);
        setEditorOpen(false);
      }
      await recargarEventos();
    } catch (err) {
      console.error(err);
      toast.error('No se pudo guardar la ausencia.');
    }
  };

  const handleEliminarAusencia = async (ausenciaId: string) => {
    const target = ausencias.find((a) => a.id === ausenciaId);
    const ok = await confirm({
      title: 'Eliminar ausencia',
      description: target
        ? `¿Eliminar la ausencia ${target.tipo} (${target.fecha_inicio} → ${target.fecha_fin})?`
        : '¿Eliminar esta ausencia registrada?',
      confirmLabel: 'Eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await deleteDoc(doc(db, 'ausencias_justificadas', ausenciaId));
      await recargarEventos();
      if (target) {
        const { id: _ignored, ...rest } = target;
        toast.success('Ausencia eliminada.', {
          label: 'Deshacer',
          onUndo: async () => {
            await addDoc(collection(db, 'ausencias_justificadas'), rest);
            await recargarEventos();
          },
        });
      } else {
        toast.success('Ausencia eliminada.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Error al eliminar la ausencia.');
    }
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
      toast.success('Rotación Mañana/Tarde invertida en los grupos.');
    } catch (err) {
      console.error('Error al rotar M/T:', err);
      toast.error('Error al rotar turnos M/T');
    }
  };

  // Exportaciones 100% conectadas al motor centralizado
  const exportPDF = () => {
    setExportFormat('pdf');
    setExportModalOpen(true);
  };

  const exportExcel = () => {
    setExportFormat('excel');
    setExportModalOpen(true);
  };

  const handleConfirmarExportacion = ({
    formato,
    mesesSeleccionados,
    columnasResumen,
  }: {
    formato: 'excel' | 'pdf';
    mesesSeleccionados: number[];
    columnasResumen: ColumnasResumenExport;
  }) => {
    const anio = currentDate.getFullYear();
    const ctx = {
      agentes,
      grupos,
      config,
      ausencias,
      extras,
      turnosImportados,
    };
    const mesesData: MesExportData[] = mesesSeleccionados.map((mIdx) => {
      const fMes = new Date(anio, mIdx, 1);
      const dias = eachDayOfInterval({
        start: startOfMonth(fMes),
        end: endOfMonth(fMes),
      });
      const esActual = mIdx === currentDate.getMonth();
      const matriz = esActual ? matrizMes : resolverMesCompleto(fMes, ctx);
      const cMes = esActual
        ? contadoresMes
        : calcularContadoresPeriodo(startOfMonth(fMes), endOfMonth(fMes), ctx);
      return {
        fechaMes: fMes,
        daysInMonth: dias,
        matrizMes: matriz,
        contadoresMes: cMes,
        contadoresAnio,
      };
    });

    if (formato === 'excel') {
      exportarMesesExcel(mesesData, agentesOrdenados, { config, columnasResumen });
    } else {
      exportarMesesPDF(mesesData, agentesOrdenados, { config, columnasResumen });
    }
    toast.success(
      `Exportación ${formato.toUpperCase()} generada (${mesesData.length} ${
        mesesData.length === 1 ? 'mes' : 'meses'
      }).`
    );
  };

  const handleExportSheets = async () => {
    try {
      const url = await exportarCuadranteGoogleSheets(
        currentDate,
        daysInMonth,
        agentesOrdenados,
        matrizMes
      );
      window.open(url, '_blank');
    } catch (e) {
      console.error(e);
      toast.error('Error exportando a Google Sheets');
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
        toast.error(err.message || 'Error procesando el archivo.');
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
      toast.success('Cuadrante importado desde Excel correctamente.');
    } catch (err) {
      console.error(err);
      toast.error('Error guardando la importación en base de datos.');
    } finally {
      setImportando(false);
    }
  };

  const catalogoCiclos = useMemo(() => obtenerCatalogoCiclos(config), [config]);

  const cicloActivoResumen = useMemo(() => {
    if (grupos.length === 0) return '7x7 Policial';
    const fechaRef = toFechaISO(currentDate);
    const ids = grupos.map((g) => {
      const vig = getVigenciaActiva(g, fechaRef);
      return vig?.id_ciclo || g.id_ciclo || '7x7_grupo';
    });
    const unicos = Array.from(new Set<string>(ids));
    if (unicos.length === 1) {
      return catalogoCiclos.find((c) => c.id === unicos[0])?.nombre || unicos[0];
    }
    return 'Mixto por grupos';
  }, [grupos, currentDate, catalogoCiclos]);

  const handleOpenCambioCiclo = () => {
    const fechaRef = toFechaISO(currentDate);
    if (grupos.length > 0) {
      const g = grupos[0];
      const vig = getVigenciaActiva(g, fechaRef);
      setSelectedGrupoCicloId(grupos.length > 1 ? 'ALL' : g.id || '');
      setSelectedCicloId(vig?.id_ciclo || g.id_ciclo || '7x7_grupo');
      setAlcanceCiclo('anual');
      setFechaCambioCiclo(g.fecha_cambio_ciclo || `${format(currentDate, 'yyyy')}-08-01`);
      setCambioCicloActivo(g.cambio_ciclo_activo !== undefined ? g.cambio_ciclo_activo : true);
    }
    setIsCambioCicloModalOpen(true);
  };

  const handleSelectGrupoCiclo = (grupoId: string) => {
    setSelectedGrupoCicloId(grupoId);
    const fechaRef = toFechaISO(currentDate);
    if (grupoId !== 'ALL') {
      const g = grupos.find((x) => x.id === grupoId);
      if (g) {
        const vig = getVigenciaActiva(g, fechaRef);
        setSelectedCicloId(vig?.id_ciclo || g.id_ciclo || '7x7_grupo');
        setFechaCambioCiclo(g.fecha_cambio_ciclo || `${format(currentDate, 'yyyy')}-08-01`);
        setCambioCicloActivo(g.cambio_ciclo_activo !== undefined ? g.cambio_ciclo_activo : true);
      }
    }
  };

  const handleGuardarCambioCiclo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGrupoCicloId) return;
    setGuardandoCiclo(true);

    const targets =
      selectedGrupoCicloId === 'ALL'
        ? grupos.filter((g) => !!g.id)
        : grupos.filter((g) => g.id === selectedGrupoCicloId);

    const undoSnapshots = targets.map((g) => ({
      id: g.id!,
      id_ciclo: g.id_ciclo ?? null,
      vigencias: JSON.parse(JSON.stringify(g.vigencias || [])),
      fecha_cambio_ciclo: g.fecha_cambio_ciclo || '',
      cambio_ciclo_activo: g.cambio_ciclo_activo ?? true,
    }));

    const anioStr = format(currentDate, 'yyyy');
    const fechaDesdeAnual = `${anioStr}-01-01`;
    const fechaFinMesAnterior = toFechaISO(addDays(parseISO(fechaDesdeAnual), -1));
    const cicloNombre =
      catalogoCiclos.find((c) => c.id === selectedCicloId)?.nombre || selectedCicloId;

    try {
      await Promise.all(
        targets.map((g) => {
          const basePatch: Record<string, any> = {
            fecha_cambio_ciclo: fechaCambioCiclo,
            cambio_ciclo_activo: cambioCicloActivo,
          };
          if (alcanceCiclo === 'permanente') {
            basePatch.id_ciclo = selectedCicloId;
          } else {
            const vigenciasSinAnio = (g.vigencias || []).filter(
              (v) => v.fecha_desde !== fechaDesdeAnual
            );
            const vigAnterior = getVigenciaActiva(g, fechaFinMesAnterior);
            const invertirHeredado =
              isInversionCicloActivaEnFecha(g, fechaFinMesAnterior) ||
              (cambioCicloActivo && fechaDesdeAnual >= fechaCambioCiclo);
            const rotacionHeredada =
              vigAnterior?.rotacion_mt_invertida ?? g.rotacion_mt_invertida ?? false;
            const nuevaVig: VigenciaCuadrante = {
              id: `vig_ciclo_${anioStr}`,
              fecha_desde: fechaDesdeAnual,
              descripcion: `Ciclo ${cicloNombre} (${anioStr})`,
              invertir_ciclo: invertirHeredado,
              division_mt: vigAnterior?.division_mt ?? true,
              rotacion_mt_invertida: rotacionHeredada,
              id_ciclo: selectedCicloId,
            };
            basePatch.vigencias = [...vigenciasSinAnio, nuevaVig].sort((a, b) =>
              a.fecha_desde.localeCompare(b.fecha_desde)
            );
          }
          return updateDoc(doc(db, 'grupos', g.id!), basePatch);
        })
      );

      await loadData();
      setIsCambioCicloModalOpen(false);
      toast.success(`Ciclo "${cicloNombre}" aplicado (${alcanceCiclo === 'anual' ? `desde 01/01/${anioStr}` : 'base permanente'}).`, {
        label: 'Deshacer',
        onUndo: async () => {
          await Promise.all(
            undoSnapshots.map((s) =>
              updateDoc(doc(db, 'grupos', s.id), {
                id_ciclo: s.id_ciclo || '7x7_grupo',
                vigencias: s.vigencias,
                fecha_cambio_ciclo: s.fecha_cambio_ciclo,
                cambio_ciclo_activo: s.cambio_ciclo_activo,
              })
            )
          );
          await loadData();
        },
      });
    } catch (err) {
      console.error('Error guardando cambio de ciclo:', err);
      toast.error('Error al guardar la configuración del cambio de ciclo');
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
  const primaryEditorCell = editorCells.length === 1 ? editorCells[0] : null;
  const fechaCeldaStr = primaryEditorCell ? toFechaISO(primaryEditorCell.fecha) : '';
  const celdaSeleccionada =
    primaryEditorCell?.agente.id ? matrizMes[primaryEditorCell.agente.id]?.[fechaCeldaStr] : undefined;
  const extrasEnCelda = primaryEditorCell?.agente.id
    ? getExtrasEnDia(primaryEditorCell.agente.id, primaryEditorCell.fecha)
    : [];
  const ausenciasEnCelda = primaryEditorCell?.agente.id
    ? ausencias.filter(
      (a) =>
        a.id_agente === primaryEditorCell.agente.id &&
        fechaCeldaStr >= a.fecha_inicio &&
        fechaCeldaStr <= a.fecha_fin
    )
    : [];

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
            className="bg-indigo-600/20 text-indigo-200 border border-indigo-500/40 hover:bg-indigo-500/30 px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
            title="Ver o cambiar el ciclo de trabajo activo y la inversión post-vacacional"
          >
            <Repeat size={13} className="text-indigo-400" />
            <span>Ciclo: {cicloActivoResumen}</span>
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

                  const isHoy = fStr === todayISO;
                  let thClass = 'text-slate-400';
                  let titleTooltip = '';

                  if (isHoy) {
                    thClass = 'bg-indigo-500/25 text-indigo-200 font-bold ring-1 ring-inset ring-indigo-400/60';
                    titleTooltip = 'HOY';
                  } else if (festivoDetalle) {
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
                      className={`px-0.5 py-1 text-center border-r border-slate-800 font-normal min-w-[24px] relative ${thClass}`}
                    >
                      <div className="text-[9px] uppercase">
                        {format(dia, 'EEEEE', { locale: es })}
                      </div>
                      <div>{format(dia, 'd')}</div>
                      {isHoy && (
                        <span className="block text-[7px] leading-none font-bold text-indigo-300 tracking-tighter">
                          HOY
                        </span>
                      )}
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
              {agentesOrdenados.map((agente, agIdx) => {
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
                        <button
                          type="button"
                          onClick={() => setFichaAgente(agente)}
                          className="truncate font-bold text-slate-100 hover:text-indigo-300 max-w-[105px] text-left transition-colors"
                          title={`Ver ficha anual de ${agente.nombre}`}
                        >
                          {agente.nombre}
                        </button>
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

                    {daysInMonth.map((dia, diaIdx) => {
                      const fStr = toFechaISO(dia);
                      const isHoy = fStr === todayISO;
                      const celda = agente.id ? matrizMes[agente.id]?.[fStr] : undefined;
                      const extrasDelDia = agente.id ? getExtrasEnDia(agente.id, dia) : [];
                      const hasExtra = extrasDelDia.length > 0;
                      const { bg, text, textoMostrar } = estiloCelda(celda);
                      const cellKey = agente.id ? keyOf(agente.id, dia) : '';
                      const isSelected = cellKey !== '' && selectedKeys.has(cellKey);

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
                          onMouseDown={(e) => {
                            if (e.button !== 0 || !agente.id) return;
                            if (e.shiftKey && selectionAnchor) {
                              e.preventDefault();
                              seleccionarRectangulo(selectionAnchor, { agIdx, diaIdx });
                              setDragMoved(true);
                              return;
                            }
                            setSelectionAnchor({ agIdx, diaIdx });
                            setDragMoved(false);
                            setIsDraggingSelect(true);
                          }}
                          onMouseEnter={() => {
                            if (!isDraggingSelect || !selectionAnchor) return;
                            if (selectionAnchor.agIdx !== agIdx || selectionAnchor.diaIdx !== diaIdx) {
                              setDragMoved(true);
                              seleccionarRectangulo(selectionAnchor, { agIdx, diaIdx });
                            }
                          }}
                          onClick={(e) => {
                            if (e.shiftKey || dragMoved) {
                              setDragMoved(false);
                              return;
                            }
                            setSelectedKeys(new Set());
                            abrirModalCelda(agente, dia);
                          }}
                          title={tooltipPartes.join(' | ')}
                          className={`border-r border-slate-800/50 text-center cursor-pointer hover:bg-slate-800/90 transition-colors relative select-none py-2 ${bg} ${text} ${celda?.esManual ? 'border-t-2 border-t-fuchsia-400' : ''} ${isHoy && !isSelected ? 'ring-1 ring-inset ring-indigo-500/35' : ''} ${isSelected ? 'ring-2 ring-inset ring-amber-400 bg-amber-500/20' : ''}`}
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
      <ModalImportarExcel
        open={isImportModalOpen}
        onClose={() => {
          setIsImportModalOpen(false);
          setImportResult(null);
        }}
        importando={importando}
        importResult={importResult}
        onFileChange={handleFileChange}
        onGuardarImportacion={handleGuardarImportacion}
      />

      {/* Barra flotante de edición múltiple */}
      {selectedKeys.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900/95 border border-amber-500/40 rounded-2xl shadow-2xl px-4 py-2.5 flex flex-wrap items-center gap-2 backdrop-blur-md">
          <span className="text-[11px] font-mono font-bold text-amber-300 mr-1">
            {selectedKeys.size} casilla{selectedKeys.size > 1 ? 's' : ''}
          </span>
          {(['M', 'T', 'N', 'L', 'V', 'AP'] as const).map((cod) => (
            <button
              key={cod}
              type="button"
              onClick={() => aplicarTurnoSeleccionMultiple(cod)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-mono font-bold text-slate-100 transition-colors"
            >
              {cod}
            </button>
          ))}
          <button
            type="button"
            onClick={() => aplicarTurnoSeleccionMultiple('')}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-500/30 text-[10px] font-mono font-bold text-amber-300 transition-colors"
          >
            Auto
          </button>
          <button
            type="button"
            onClick={abrirModalSeleccionMultiple}
            className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-[10px] font-mono font-bold text-white transition-colors"
          >
            Más códigos...
          </button>
          <button
            type="button"
            onClick={() => setSelectedKeys(new Set())}
            className="p-1 text-slate-400 hover:text-white"
            title="Limpiar selección (Esc)"
          >
            <X size={14} />
          </button>
          <span className="hidden md:inline text-[9px] font-mono text-slate-500 ml-1">
            Atajos: M T N L V · Supr=Auto · Esc
          </span>
        </div>
      )}

      {/* Modal Compartido de Control de Casilla / Selección Múltiple */}
      <EditorCeldas
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        cells={editorCells}
        titlePrefix="Control de Casilla"
        celdaActual={celdaSeleccionada}
        enableAusenciasExtras={true}
        config={config}
        ausenciasEnCelda={ausenciasEnCelda}
        extrasEnCelda={extrasEnCelda}
        onAplicarCodigo={(codigo, fechaFinRango) =>
          aplicarCodigoACeldas(editorCells, codigo, fechaFinRango)
        }
        onGuardarAusencia={handleGuardarAusencia}
        onEliminarAusencia={handleEliminarAusencia}
        onGuardarExtra={handleGuardarExtra}
        onEliminarExtra={handleEliminarExtra}
      />

      {/* Modal Cambio de Ciclo */}
      <ModalCambioCiclo
        open={isCambioCicloModalOpen}
        onClose={() => setIsCambioCicloModalOpen(false)}
        grupos={grupos}
        catalogoCiclos={catalogoCiclos}
        anioActual={currentDate.getFullYear()}
        selectedGrupoCicloId={selectedGrupoCicloId}
        onSelectGrupoCiclo={handleSelectGrupoCiclo}
        selectedCicloId={selectedCicloId}
        onCicloChange={setSelectedCicloId}
        alcanceCiclo={alcanceCiclo}
        onAlcanceChange={setAlcanceCiclo}
        fechaCambioCiclo={fechaCambioCiclo}
        onFechaChange={setFechaCambioCiclo}
        cambioCicloActivo={cambioCicloActivo}
        onActivoChange={setCambioCicloActivo}
        guardandoCiclo={guardandoCiclo}
        onSubmit={handleGuardarCambioCiclo}
      />

      {/* Ficha completa del Agente */}
      <FichaAgenteModal
        open={!!fichaAgente}
        onClose={() => setFichaAgente(null)}
        agente={fichaAgente}
        anio={currentDate.getFullYear()}
        grupos={grupos}
        config={config}
        ausencias={ausencias}
        extras={extras}
        turnosImportados={turnosImportados}
      />

      {/* Modal Opciones de Exportación (Meses y Columnas) */}
      <ModalExportar
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        formatoInicial={exportFormat}
        anio={currentDate.getFullYear()}
        mesActualIdx={currentDate.getMonth()}
        mostrarColumnaExtras={true}
        onConfirmar={handleConfirmarExportacion}
      />
    </div>
  );
}
