import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  Agente,
  AusenciaJustificada,
  ConfiguracionAnual,
  DefinicionCiclo,
  DiaSemana,
  EscenarioSimulacion,
  Grupo,
  TurnoCicloTrabajo,
  TurnoImportado,
  VigenciaCuadrante,
} from '../types';
import {
  calcularContadoresPeriodo,
  CeldaResuelta,
  getDiaSinServicioEnFecha,
  getFestivoEnFecha,
  getRegimenEfectivo,
  obtenerCatalogoCiclos,
  obtenerEtiquetaRegimen,
  resolverMesCompleto,
  ResumenContadoresAgente,
  toFechaISO,
} from '../lib/scheduleEngine';
import GestorCiclos from '../components/GestorCiclos';
import {
  defaultHorariosTurno,
  defaultTurnosDiasSinDivision,
  DIAS_SEMANA,
  formatFechaVisual,
} from './Configuracion';
import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfYear,
  format,
  isWeekend,
  parseISO,
  startOfMonth,
  startOfYear,
} from 'date-fns';
import { es } from 'date-fns/locale';
import {
  FlaskConical,
  Plus,
  Save,
  Trash2,
  Copy,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Unlock,
  Sliders,
  Calendar,
  BarChart3,
  RotateCcw,
  Repeat,
  X,
} from 'lucide-react';
import * as xlsx from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

interface jsPDFWithAutoTable extends jsPDF {
  autoTable: (options: any) => void;
}

const MESES_CORTOS = [
  'ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN',
  'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC',
];

const CICLO_CLICK_MANUAL = ['', 'M', 'T', 'L', 'V', 'AP'];

function adaptarConfigAlAnio(base: ConfiguracionAnual, anioDestino: number): ConfiguracionAnual {
  const clon: ConfiguracionAnual = JSON.parse(JSON.stringify(base));
  const anioStr = String(anioDestino);
  clon.año = anioStr;
  if (clon.festivos_detallados) {
    clon.festivos_detallados = clon.festivos_detallados.map((f) => ({
      ...f,
      fecha: `${anioStr}-${f.fecha.slice(5, 10)}`,
    }));
    clon.festivos = clon.festivos_detallados.map((f) => f.fecha);
  }
  return clon;
}

export default function Simulador() {
  const [escenarios, setEscenarios] = useState<EscenarioSimulacion[]>([]);
  const [activo, setActivo] = useState<EscenarioSimulacion | null>(null);
  const [sinGuardar, setSinGuardar] = useState(false);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  // Datos reales base (solo lectura para clonar nuevos escenarios)
  const [baseReal, setBaseReal] = useState<{
    agentes: Agente[];
    grupos: Grupo[];
    config: ConfiguracionAnual;
    ausencias: AusenciaJustificada[];
    turnosImportados: TurnoImportado[];
  } | null>(null);

  // Navegación interna del simulador
  const [subTab, setSubTab] = useState<'cuadrante' | 'reglas' | 'ciclos' | 'anual'>('reglas');
  const [mesSeleccionado, setMesSeleccionado] = useState<number>(new Date().getMonth());

  // Modal Nuevo Escenario
  const [isNuevoOpen, setIsNuevoOpen] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoAnio, setNuevoAnio] = useState<number>(new Date().getFullYear() + 1);
  const [incluirEventosActuales, setIncluirEventosActuales] = useState(false);

  // Form Vigencia simulada
  const [vigGrupoId, setVigGrupoId] = useState('');
  const [vigFecha, setVigFecha] = useState('');
  const [vigDesc, setVigDesc] = useState('');
  const [vigInvertir, setVigInvertir] = useState(false);
  const [vigDivMT, setVigDivMT] = useState(true);
  const [vigRotInv, setVigRotInv] = useState(false);

  const cargarTodo = async () => {
    setLoading(true);
    try {
      const [simSnap, agSnap, grSnap, cfgSnap, ausSnap, tiSnap] = await Promise.all([
        getDocs(collection(db, 'simulaciones')),
        getDocs(collection(db, 'agentes')),
        getDocs(collection(db, 'grupos')),
        getDoc(doc(db, 'configuracion', 'anual')),
        getDocs(collection(db, 'ausencias_justificadas')),
        getDocs(collection(db, 'turnos_importados')),
      ]);

      const ags = agSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Agente));
      const grs = grSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Grupo));
      const cfg: ConfiguracionAnual = cfgSnap.exists()
        ? (cfgSnap.data() as ConfiguracionAnual)
        : {
            año: String(new Date().getFullYear()),
            horarios_base: { entrada: '06:00', salida: '14:00' },
            horarios_turnos: defaultHorariosTurno(),
            festivos: [],
            dias_sin_servicio: [],
            reglas_turnos: {
              min_agentes_division_mt: 4,
              turno_defecto_sin_division: 'M',
              turnos_dias_sin_division: defaultTurnosDiasSinDivision(),
              division_semanal_vacaciones: true,
            },
            tarifas_extras: {
              Agente: { laborable_diurna: 20, laborable_nocturna: 25, festivo_diurna: 30, festivo_nocturna: 35 },
              Oficial: { laborable_diurna: 25, laborable_nocturna: 30, festivo_diurna: 35, festivo_nocturna: 40 },
              'Oficial-Jefe': { laborable_diurna: 30, laborable_nocturna: 35, festivo_diurna: 40, festivo_nocturna: 45 },
            },
          };
      const aus = ausSnap.docs.map((d) => ({ ...d.data(), id: d.id } as AusenciaJustificada));
      const tis = tiSnap.docs.map((d) => ({ ...d.data(), id: d.id } as TurnoImportado));

      setBaseReal({ agentes: ags, grupos: grs, config: cfg, ausencias: aus, turnosImportados: tis });

      const sims = simSnap.docs
        .map((d) => ({ ...d.data(), id: d.id } as EscenarioSimulacion))
        .sort((a, b) => (b.actualizado_el || '').localeCompare(a.actualizado_el || ''));

      setEscenarios(sims);
      if (sims.length > 0) {
        setActivo(JSON.parse(JSON.stringify(sims[0])));
        if (sims[0].grupos?.[0]?.id) setVigGrupoId(sims[0].grupos[0].id);
      } else if (grs[0]?.id) {
        setVigGrupoId(grs[0].id);
      }
      setSinGuardar(false);
    } catch (error) {
      console.error('Error cargando simulador:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarTodo();
  }, []);

  const actualizarActivo = (mutator: (draft: EscenarioSimulacion) => EscenarioSimulacion) => {
    setActivo((prev) => {
      if (!prev) return null;
      const next = mutator(JSON.parse(JSON.stringify(prev)));
      return next;
    });
    setSinGuardar(true);
  };

  const handleCrearEscenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseReal || !nuevoNombre.trim()) return;
    setGuardando(true);
    try {
      const esMismoAnio = String(nuevoAnio) === String(baseReal.config.año);
      const gruposClon: Grupo[] = JSON.parse(JSON.stringify(baseReal.grupos)).map((g: Grupo) => ({
        ...g,
        ...(g.fecha_cambio_ciclo
          ? { fecha_cambio_ciclo: `${nuevoAnio}-${g.fecha_cambio_ciclo.slice(5, 10)}` }
          : {}),
      }));

      const nuevo: Omit<EscenarioSimulacion, 'id'> = {
        nombre: nuevoNombre.trim(),
        anio: nuevoAnio,
        actualizado_el: new Date().toISOString(),
        agentes: JSON.parse(JSON.stringify(baseReal.agentes)),
        grupos: gruposClon,
        config: adaptarConfigAlAnio(baseReal.config, nuevoAnio),
        ausencias:
          incluirEventosActuales && esMismoAnio
            ? JSON.parse(JSON.stringify(baseReal.ausencias))
            : [],
        turnosImportados:
          incluirEventosActuales && esMismoAnio
            ? JSON.parse(
                JSON.stringify(
                  baseReal.turnosImportados.filter((t) =>
                    t.mes_anio.startsWith(`${nuevoAnio}-`)
                  )
                )
              )
            : [],
      };

      const clean = JSON.parse(JSON.stringify(nuevo));
      const docRef = await addDoc(collection(db, 'simulaciones'), clean);
      const creado: EscenarioSimulacion = { ...clean, id: docRef.id };

      setEscenarios((prev) => [creado, ...prev]);
      setActivo(JSON.parse(JSON.stringify(creado)));
      if (creado.grupos[0]?.id) setVigGrupoId(creado.grupos[0].id);
      setSinGuardar(false);
      setIsNuevoOpen(false);
      setNuevoNombre('');
      setSubTab('reglas');
    } catch (err) {
      console.error('Error creando simulación:', err);
      alert('No se pudo crear la simulación.');
    } finally {
      setGuardando(false);
    }
  };

  const handleDuplicarActivo = async () => {
    if (!activo) return;
    setGuardando(true);
    try {
      const copia: Omit<EscenarioSimulacion, 'id'> = JSON.parse(JSON.stringify(activo));
      delete (copia as any).id;
      copia.nombre = `${activo.nombre} (Copia)`;
      copia.actualizado_el = new Date().toISOString();
      const docRef = await addDoc(collection(db, 'simulaciones'), copia);
      const creado: EscenarioSimulacion = { ...copia, id: docRef.id };
      setEscenarios((prev) => [creado, ...prev]);
      setActivo(JSON.parse(JSON.stringify(creado)));
      setSinGuardar(false);
    } catch (err) {
      console.error(err);
      alert('Error duplicando simulación.');
    } finally {
      setGuardando(false);
    }
  };

  const handleGuardarActivo = async () => {
    if (!activo?.id) return;
    setGuardando(true);
    try {
      const payload: EscenarioSimulacion = {
        ...activo,
        actualizado_el: new Date().toISOString(),
      };
      const clean = JSON.parse(JSON.stringify(payload));
      delete clean.id;
      await updateDoc(doc(db, 'simulaciones', activo.id), clean);
      setEscenarios((prev) =>
        prev.map((s) => (s.id === activo.id ? { ...payload } : s))
      );
      setActivo(payload);
      setSinGuardar(false);
    } catch (err) {
      console.error('Error guardando simulación:', err);
      alert('Error guardando el borrador de simulación.');
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminarActivo = async () => {
    if (!activo?.id) return;
    if (!confirm(`¿Eliminar permanentemente el borrador "${activo.nombre}"?`)) return;
    await deleteDoc(doc(db, 'simulaciones', activo.id));
    const restantes = escenarios.filter((s) => s.id !== activo.id);
    setEscenarios(restantes);
    setActivo(restantes[0] ? JSON.parse(JSON.stringify(restantes[0])) : null);
    setSinGuardar(false);
  };

  const handleAplicarAlOficial = async () => {
    if (!activo) return;
    const msg = `¿Aplicar las reglas, regímenes de agentes y grupos de "${activo.nombre}" (Año ${activo.anio}) al CUADRANTE OFICIAL?\n\nEsto actualizará los Grupos, las fichas de Agentes (grupo, régimen L-V y semanas fijas) y la Configuración Anual.`;
    if (!confirm(msg)) return;

    setGuardando(true);
    try {
      const batch = writeBatch(db);
      for (const g of activo.grupos) {
        if (g.id) {
          const gClean = JSON.parse(JSON.stringify(g));
          delete gClean.id;
          batch.set(doc(db, 'grupos', g.id), gClean, { merge: true });
        }
      }
      for (const a of activo.agentes) {
        if (a.id) {
          const aClean = JSON.parse(JSON.stringify(a));
          delete aClean.id;
          batch.set(doc(db, 'agentes', a.id), aClean, { merge: true });
        }
      }
      const cfgClean = JSON.parse(JSON.stringify(activo.config));
      await setDoc(doc(db, 'configuracion', 'anual'), cfgClean);
      await batch.commit();
      alert('Simulación aplicada con éxito al Cuadrante Oficial.');
      await cargarTodo();
    } catch (err) {
      console.error('Error aplicando al oficial:', err);
      alert('Error al aplicar la simulación al cuadrante oficial.');
    } finally {
      setGuardando(false);
    }
  };

  // --- Cálculos en memoria sobre el escenario activo ---
  const fechaMesSimulado = useMemo(
    () => new Date(activo?.anio || new Date().getFullYear(), mesSeleccionado, 1),
    [activo?.anio, mesSeleccionado]
  );

  const diasMes = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfMonth(fechaMesSimulado),
        end: endOfMonth(fechaMesSimulado),
      }),
    [fechaMesSimulado]
  );

  const agentesOrdenados = useMemo(() => {
    if (!activo) return [];
    const mapaGrupo = new Map<string, string>(
      activo.grupos.map((g): [string, string] => [g.id || '', g.nombre || ''])
    );
    return [...activo.agentes].sort((a, b) => {
      const regA = getRegimenEfectivo(a) !== '7x7_grupo' ? 0 : 1;
      const regB = getRegimenEfectivo(b) !== '7x7_grupo' ? 0 : 1;
      if (regA !== regB) return regA - regB;
      const gA = mapaGrupo.get(a.id_grupo) || 'ZZZ';
      const gB = mapaGrupo.get(b.id_grupo) || 'ZZZ';
      if (gA !== gB) return gA.localeCompare(gB);
      return (a.placa || '').localeCompare(b.placa || '', undefined, { numeric: true });
    });
  }, [activo]);

  const motorCtxSim = useMemo(() => {
    if (!activo) return null;
    return {
      agentes: agentesOrdenados,
      grupos: activo.grupos,
      config: activo.config,
      ausencias: activo.ausencias || [],
      turnosImportados: activo.turnosImportados || [],
    };
  }, [activo, agentesOrdenados]);

  const matrizMesSim = useMemo(() => {
    if (!motorCtxSim) return {};
    return resolverMesCompleto(fechaMesSimulado, motorCtxSim);
  }, [fechaMesSimulado, motorCtxSim]);

  const contadoresMesSim = useMemo(() => {
    if (!motorCtxSim) return {};
    return calcularContadoresPeriodo(
      startOfMonth(fechaMesSimulado),
      endOfMonth(fechaMesSimulado),
      motorCtxSim
    );
  }, [fechaMesSimulado, motorCtxSim]);

  const contadoresAnualesSim = useMemo(() => {
    if (!motorCtxSim || !activo) return {};
    const fAnio = new Date(activo.anio, 0, 1);
    return calcularContadoresPeriodo(startOfYear(fAnio), endOfYear(fAnio), motorCtxSim);
  }, [activo?.anio, motorCtxSim]);

  // Clic rápido en celda simulada: rota entre Automático -> M -> T -> L -> V -> AP
  const handleToggleCeldaSimulada = (agenteId: string, dia: Date) => {
    const ym = format(dia, 'yyyy-MM');
    const dd = format(dia, 'dd');
    actualizarActivo((draft) => {
      const lista = draft.turnosImportados || [];
      let docMes = lista.find((t) => t.id_agente === agenteId && t.mes_anio === ym);
      const actualManual = docMes?.turnos?.[dd] || '';
      const idx = CICLO_CLICK_MANUAL.indexOf(actualManual);
      const siguiente = CICLO_CLICK_MANUAL[(idx + 1) % CICLO_CLICK_MANUAL.length];

      if (!docMes) {
        if (siguiente !== '') {
          lista.push({ id_agente: agenteId, mes_anio: ym, turnos: { [dd]: siguiente } });
        }
      } else {
        if (siguiente === '') delete docMes.turnos[dd];
        else docMes.turnos[dd] = siguiente;
      }
      draft.turnosImportados = lista;
      return draft;
    });
  };

  // Exportaciones del borrador
  const exportSimExcel = () => {
    if (!activo) return;
    const mesAnio = format(fechaMesSimulado, 'MMMM - yyyy', { locale: es }).toUpperCase();
    const row1 = [`${mesAnio} (SIMULACIÓN: ${activo.nombre})`];
    const row2 = ['TIP', 'AGENTE', ...diasMes.map((d) => format(d, 'd'))];
    const row3 = [
      '',
      '',
      ...diasMes.map((d) => format(d, 'E', { locale: es }).charAt(0).toUpperCase()),
    ];
    const wsData: any[][] = [row1, row2, row3];

    agentesOrdenados.forEach((ag) => {
      wsData.push([
        ag.placa,
        ag.nombre,
        ...diasMes.map((d) => matrizMesSim[ag.id!]?.[toFechaISO(d)]?.valor || 'L'),
      ]);
    });

    const ws = xlsx.utils.aoa_to_sheet(wsData);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, 'Simulacion');
    xlsx.writeFile(
      wb,
      `simulacion_${activo.anio}_${String(mesSeleccionado + 1).padStart(2, '0')}.xlsx`
    );
  };

  const exportSimPDF = () => {
    if (!activo) return;
    const docPdf = new jsPDF('landscape') as jsPDFWithAutoTable;
    docPdf.text(
      `SIMULACIÓN [${activo.nombre}] - ${format(fechaMesSimulado, 'MMMM yyyy', { locale: es }).toUpperCase()}`,
      14,
      15
    );
    const headers = ['TIP', 'Agente', ...diasMes.map((d) => format(d, 'd'))];
    const body = agentesOrdenados.map((ag) => [
      ag.placa,
      ag.nombre,
      ...diasMes.map((d) => matrizMesSim[ag.id!]?.[toFechaISO(d)]?.valor || 'L'),
    ]);
    docPdf.autoTable({
      head: [headers],
      body,
      startY: 20,
      styles: { fontSize: 7.5, cellPadding: 1 },
      columnStyles: { 0: { cellWidth: 14 }, 1: { cellWidth: 34 } },
    });
    docPdf.save(
      `simulacion_${activo.anio}_${String(mesSeleccionado + 1).padStart(2, '0')}.pdf`
    );
  };

  if (loading) {
    return (
      <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest p-4">
        Cargando entorno de simulación...
      </div>
    );
  }

  return (
    <div className="space-y-4 flex flex-col h-full">
      {/* Cabecera Aislada de Simulación (compacta) */}
      <div className="bg-fuchsia-950/25 border border-fuchsia-500/30 rounded px-3 py-2 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-2 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="bg-fuchsia-500/20 border border-fuchsia-500/40 p-1.5 rounded text-fuchsia-300">
            <FlaskConical size={15} />
          </div>
          <h1 className="text-xs font-bold text-slate-100 uppercase tracking-widest">
            Simulador
          </h1>
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 font-bold">
            AISLADO (NO TOCA OFICIAL)
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {escenarios.length > 0 && (
            <select
              aria-label="Seleccionar simulación"
              value={activo?.id || ''}
              onChange={(e) => {
                if (sinGuardar && !confirm('Tienes cambios sin guardar en este borrador. ¿Cambiar igualmente?')) {
                  return;
                }
                const sel = escenarios.find((s) => s.id === e.target.value);
                if (sel) {
                  setActivo(JSON.parse(JSON.stringify(sel)));
                  setSinGuardar(false);
                }
              }}
              className="bg-slate-950 border border-fuchsia-500/40 rounded px-3 py-1.5 text-[11px] font-mono font-bold text-fuchsia-200 outline-none"
            >
              {escenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.anio}] {s.nombre}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              setNuevoNombre(`Calendario ${new Date().getFullYear() + 1}`);
              setNuevoAnio(new Date().getFullYear() + 1);
              setIsNuevoOpen(true);
            }}
            className="bg-fuchsia-600 hover:bg-fuchsia-500 text-white px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5 transition-colors"
          >
            <Plus size={13} /> Nueva Simulación
          </button>

          {activo && (
            <>
              <button
                type="button"
                disabled={guardando}
                onClick={handleGuardarActivo}
                className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5 border transition-colors ${
                  sinGuardar
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
              >
                <Save size={13} /> {sinGuardar ? 'Guardar Cambios*' : 'Guardado'}
              </button>
              <button
                type="button"
                onClick={handleDuplicarActivo}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-2.5 py-1.5 rounded text-[10px] font-bold uppercase tracking-widest flex items-center gap-1"
                title="Duplicar este escenario para probar una variante"
              >
                <Copy size={13} /> Duplicar
              </button>
              <button
                type="button"
                onClick={handleAplicarAlOficial}
                className="bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/40 px-2.5 py-1.5 rounded text-[10px] font-bold uppercase tracking-widest flex items-center gap-1"
                title="Volcar las reglas y regímenes de esta simulación al Cuadrante Oficial"
              >
                <CheckCircle2 size={13} /> Aplicar al Oficial
              </button>
              <button
                type="button"
                onClick={handleEliminarActivo}
                className="p-1.5 text-slate-400 hover:text-rose-400 bg-slate-900 border border-slate-800 rounded"
                title="Eliminar borrador"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Estado vacío si no hay simulaciones */}
      {!activo ? (
        <div className="bg-slate-900/40 border border-slate-800 rounded p-10 text-center space-y-3">
          <FlaskConical size={32} className="mx-auto text-fuchsia-400" />
          <h2 className="text-sm font-bold text-slate-200 uppercase tracking-widest">
            Aún no has creado ningún escenario de simulación
          </h2>
          <p className="text-xs font-mono text-slate-400 max-w-lg mx-auto">
            Crea un escenario para diseñar el calendario de 2027 o ensayar cambios durante el año actual (asignar turno L-V a cualquier agente, semanas fijas en verano, cambios de ciclo o vigencias) sin afectar al cuadrante real.
          </p>
          <button
            type="button"
            onClick={() => {
              setNuevoNombre(`Propuesta Calendario ${new Date().getFullYear() + 1}`);
              setNuevoAnio(new Date().getFullYear() + 1);
              setIsNuevoOpen(true);
            }}
            className="bg-fuchsia-600 hover:bg-fuchsia-500 text-white px-4 py-2 rounded text-[11px] font-bold uppercase tracking-widest inline-flex items-center gap-2"
          >
            <Plus size={14} /> Crear Primera Simulación
          </button>
        </div>
      ) : (
        <>
          {/* Sub-pestañas de trabajo */}
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-800 bg-slate-900/40 px-2 rounded-t shrink-0">
            <div className="flex overflow-x-auto">
              <button
                type="button"
                onClick={() => setSubTab('reglas')}
                className={`flex items-center gap-2 px-4 py-2.5 text-[11px] font-mono font-bold uppercase tracking-wider border-b-2 transition-colors ${
                  subTab === 'reglas'
                    ? 'border-fuchsia-500 text-fuchsia-300 bg-fuchsia-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sliders size={14} /> 1. Reglas y Efectivos
              </button>
              <button
                type="button"
                onClick={() => setSubTab('ciclos')}
                className={`flex items-center gap-2 px-4 py-2.5 text-[11px] font-mono font-bold uppercase tracking-wider border-b-2 transition-colors ${
                  subTab === 'ciclos'
                    ? 'border-fuchsia-500 text-fuchsia-300 bg-fuchsia-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Repeat size={14} /> 2. Ciclos del Escenario
              </button>
              <button
                type="button"
                onClick={() => setSubTab('cuadrante')}
                className={`flex items-center gap-2 px-4 py-2.5 text-[11px] font-mono font-bold uppercase tracking-wider border-b-2 transition-colors ${
                  subTab === 'cuadrante'
                    ? 'border-fuchsia-500 text-fuchsia-300 bg-fuchsia-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Calendar size={14} /> 3. Cuadrante ({activo.anio})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('anual')}
                className={`flex items-center gap-2 px-4 py-2.5 text-[11px] font-mono font-bold uppercase tracking-wider border-b-2 transition-colors ${
                  subTab === 'anual'
                    ? 'border-fuchsia-500 text-fuchsia-300 bg-fuchsia-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <BarChart3 size={14} /> 4. Equilibrio Anual ({activo.anio})
              </button>
            </div>

            <div className="flex items-center gap-2 py-1.5 font-mono text-[10px]">
              <span className="text-slate-400">Año simulado:</span>
              <input
                type="number"
                min={2024}
                max={2035}
                value={activo.anio}
                onChange={(e) => {
                  const y = parseInt(e.target.value) || activo.anio;
                  actualizarActivo((d) => {
                    d.anio = y;
                    d.config = adaptarConfigAlAnio(d.config, y);
                    return d;
                  });
                }}
                className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-center font-bold text-fuchsia-300 outline-none"
              />
            </div>
          </div>

          {/* SUB-PESTAÑA CICLOS DEL ESCENARIO */}
          {subTab === 'ciclos' && (
            <div className="bg-slate-900/50 border border-slate-800 rounded p-4 overflow-y-auto">
              <GestorCiclos
                ciclos={obtenerCatalogoCiclos(activo.config)}
                onChange={(nuevos: DefinicionCiclo[]) =>
                  actualizarActivo((d) => {
                    d.config.catalogo_ciclos = nuevos;
                    return d;
                  })
                }
              />
            </div>
          )}

          {/* SUB-PESTAÑA 1: REGLAS Y EFECTIVOS DEL ESCENARIO */}
          {subTab === 'reglas' && (
            <div className="space-y-4 overflow-y-auto pr-1">
              {/* Barra rápida para contraponer grupos según la longitud exacta de su ciclo */}
              {activo.grupos.length >= 2 && (
                <div className="bg-slate-900/60 border border-indigo-500/30 rounded px-3.5 py-2.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 font-mono text-[10px]">
                  <div className="text-slate-300">
                    <strong className="text-indigo-300 uppercase">¿Huecos en fines de semana al cambiar de ciclo?</strong>{' '}
                    Ajusta las fechas de inicio para que los grupos se alternen a mitad exacta de su ciclo (ej. 5 días en 6x4, 7 días en 7x7).
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const cat = obtenerCatalogoCiclos(activo.config);
                      const baseDateStr =
                        activo.grupos[0]?.patron_inicio || `${activo.anio}-01-01`;
                      const baseDate = parseISO(baseDateStr);
                      const n = activo.grupos.length;
                      actualizarActivo((d) => {
                        d.grupos.forEach((gr, i) => {
                          if (i === 0) return;
                          const cic =
                            cat.find((c) => c.id === (gr.id_ciclo || '7x7_grupo')) ||
                            cat[0];
                          const longTotal =
                            cic.modo === 'bloques'
                              ? (cic.dias_trabajo || 7) + (cic.dias_descanso || 7)
                              : cic.modo === 'secuencia'
                              ? cic.secuencia?.length || 14
                              : 14;
                          const desfase = Math.floor((longTotal * i) / n);
                          gr.patron_inicio = format(addDays(baseDate, desfase), 'yyyy-MM-dd');
                        });
                        return d;
                      });
                    }}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded font-bold uppercase tracking-wider shrink-0 transition-colors"
                  >
                    Contraponer Grupos (Sin Huecos)
                  </button>
                </div>
              )}

              {/* Reglas de Grupos */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {activo.grupos.map((g, gIdx) => {
                  const planVac = (activo.config.plan_vacaciones || []).find(
                    (p) => p.id_grupo === g.id
                  );
                  const mesVac = planVac?.meses?.[0] ?? 0;

                  return (
                    <div
                      key={g.id || gIdx}
                      className="bg-slate-900/50 border border-slate-800 rounded p-4 space-y-3 font-mono text-[11px]"
                    >
                      <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                        <span className="font-bold text-indigo-300 uppercase text-xs">
                          {g.nombre}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            actualizarActivo((d) => {
                              d.grupos[gIdx].rotacion_mt_invertida =
                                !d.grupos[gIdx].rotacion_mt_invertida;
                              return d;
                            })
                          }
                          className="px-2 py-1 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[9px] font-bold flex items-center gap-1"
                        >
                          <RotateCcw size={11} /> Rotación M/T:{' '}
                          {g.rotacion_mt_invertida ? 'Invertida' : 'Normal'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[9px] text-slate-400 uppercase mb-1">
                            Ciclo del Grupo
                          </label>
                          <select
                            value={g.id_ciclo || '7x7_grupo'}
                            onChange={(e) =>
                              actualizarActivo((d) => {
                                d.grupos[gIdx].id_ciclo = e.target.value;
                                return d;
                              })
                            }
                            className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] text-sky-300 font-bold"
                          >
                            {obtenerCatalogoCiclos(activo.config).map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nombre}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[9px] text-slate-400 uppercase mb-1">
                            Inicio Ciclo
                          </label>
                          <input
                            type="date"
                            value={g.patron_inicio}
                            onChange={(e) =>
                              actualizarActivo((d) => {
                                d.grupos[gIdx].patron_inicio = e.target.value;
                                return d;
                              })
                            }
                            className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] text-slate-200 [color-scheme:dark]"
                          />
                        </div>

                        <div>
                          <label className="block text-[9px] text-slate-400 uppercase mb-1">
                            Mes Vacaciones
                          </label>
                          <select
                            value={mesVac}
                            onChange={(e) => {
                              const m = parseInt(e.target.value);
                              actualizarActivo((d) => {
                                const lista = d.config.plan_vacaciones || [];
                                const idx = lista.findIndex((p) => p.id_grupo === g.id);
                                const meses = m > 0 ? [m] : [];
                                if (idx >= 0) lista[idx].meses = meses;
                                else lista.push({ id_grupo: g.id!, meses });
                                d.config.plan_vacaciones = lista;
                                return d;
                              });
                            }}
                            className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] text-slate-200"
                          >
                            <option value={0}>Sin bloque fijo</option>
                            <option value={6}>Junio</option>
                            <option value={7}>Julio</option>
                            <option value={8}>Agosto</option>
                            <option value={9}>Septiembre</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[9px] text-slate-400 uppercase mb-1">
                            Cambio Ciclo Desde
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={!!g.cambio_ciclo_activo}
                              onChange={(e) =>
                                actualizarActivo((d) => {
                                  d.grupos[gIdx].cambio_ciclo_activo = e.target.checked;
                                  if (
                                    e.target.checked &&
                                    !d.grupos[gIdx].fecha_cambio_ciclo
                                  ) {
                                    d.grupos[gIdx].fecha_cambio_ciclo = `${activo.anio}-08-01`;
                                  }
                                  return d;
                                })
                              }
                            />
                            <input
                              type="date"
                              disabled={!g.cambio_ciclo_activo}
                              value={g.fecha_cambio_ciclo || `${activo.anio}-08-01`}
                              onChange={(e) =>
                                actualizarActivo((d) => {
                                  d.grupos[gIdx].fecha_cambio_ciclo = e.target.value;
                                  return d;
                                })
                              }
                              className="w-full bg-slate-950 disabled:opacity-40 border border-slate-800 rounded px-2 py-1 text-[10px] text-slate-200 [color-scheme:dark]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Vigencias temporales dentro del escenario */}
                      {(g.vigencias || []).length > 0 && (
                        <div className="pt-2 border-t border-slate-800 space-y-1">
                          <span className="text-[9px] text-slate-400 uppercase">
                            Cambios a mitad de año (Vigencias):
                          </span>
                          {(g.vigencias || []).map((v) => (
                            <div
                              key={v.id}
                              className="flex justify-between items-center bg-slate-950 px-2 py-1 rounded text-[10px]"
                            >
                              <span>
                                <strong className="text-fuchsia-300">
                                  Desde {formatFechaVisual(v.fecha_desde)}:
                                </strong>{' '}
                                {v.descripcion} (
                                {v.invertir_ciclo ? 'Ciclo Invertido' : 'Ciclo Normal'})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  actualizarActivo((d) => {
                                    d.grupos[gIdx].vigencias = (
                                      d.grupos[gIdx].vigencias || []
                                    ).filter((x) => x.id !== v.id);
                                    return d;
                                  })
                                }
                                className="text-rose-400 hover:text-rose-200"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Añadir Vigencia a mitad de año + Regla < 4 agentes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-slate-900/50 border border-slate-800 rounded p-4 space-y-3 font-mono text-[10px]">
                  <h3 className="font-bold text-slate-200 uppercase tracking-widest">
                    Simular Modificación a Mitad de Año (Vigencia Temporal)
                  </h3>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!vigGrupoId || !vigFecha) return;
                      const nueva: VigenciaCuadrante = {
                        id: `${Date.now()}`,
                        fecha_desde: vigFecha,
                        descripcion: vigDesc || 'Cambio en simulación',
                        invertir_ciclo: vigInvertir,
                        division_mt: vigDivMT,
                        rotacion_mt_invertida: vigRotInv,
                      };
                      actualizarActivo((d) => {
                        const gr = d.grupos.find((x) => x.id === vigGrupoId);
                        if (gr) {
                          gr.vigencias = [...(gr.vigencias || []), nueva].sort((a, b) =>
                            a.fecha_desde.localeCompare(b.fecha_desde)
                          );
                        }
                        return d;
                      });
                      setVigFecha('');
                      setVigDesc('');
                    }}
                    className="space-y-2.5"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={vigGrupoId}
                        onChange={(e) => setVigGrupoId(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200"
                      >
                        {activo.grupos.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.nombre}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        type="date"
                        value={vigFecha}
                        onChange={(e) => setVigFecha(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200 [color-scheme:dark]"
                      />
                      <input
                        type="text"
                        placeholder="Motivo (ej. Octubre)"
                        value={vigDesc}
                        onChange={(e) => setVigDesc(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-3">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={vigInvertir}
                            onChange={(e) => setVigInvertir(e.target.checked)}
                          />
                          <span>Invertir 7x7</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={vigDivMT}
                            onChange={(e) => setVigDivMT(e.target.checked)}
                          />
                          <span>Dividir M/T</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={vigRotInv}
                            onChange={(e) => setVigRotInv(e.target.checked)}
                          />
                          <span>Invertir M/T</span>
                        </label>
                      </div>
                      <button
                        type="submit"
                        className="bg-fuchsia-600 hover:bg-fuchsia-500 text-white px-3 py-1 rounded font-bold uppercase"
                      >
                        + Añadir Vigencia
                      </button>
                    </div>
                  </form>
                </div>

                {/* Reglas M/T del escenario */}
                <div className="bg-slate-900/50 border border-slate-800 rounded p-4 space-y-3 font-mono text-[10px]">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold text-slate-200 uppercase tracking-widest">
                      Regla de División M/T y Días sin División (&lt; Umbral)
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400">Mín. agentes:</span>
                      <input
                        type="number"
                        min={2}
                        max={12}
                        value={activo.config.reglas_turnos?.min_agentes_division_mt ?? 4}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 4;
                          actualizarActivo((d) => {
                            d.config.reglas_turnos.min_agentes_division_mt = val;
                            return d;
                          });
                        }}
                        className="w-14 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-center font-bold text-sky-300"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {DIAS_SEMANA.map((dia) => {
                      const mapa =
                        activo.config.reglas_turnos?.turnos_dias_sin_division ||
                        defaultTurnosDiasSinDivision();
                      const actualT = mapa[dia.key] || 'M';
                      return (
                        <button
                          key={dia.key}
                          type="button"
                          onClick={() =>
                            actualizarActivo((d) => {
                              const prevMapa =
                                d.config.reglas_turnos.turnos_dias_sin_division ||
                                defaultTurnosDiasSinDivision();
                              prevMapa[dia.key as DiaSemana] =
                                actualT === 'M' ? 'T' : 'M';
                              d.config.reglas_turnos.turnos_dias_sin_division = prevMapa;
                              return d;
                            })
                          }
                          className={`p-2 rounded border text-center transition-colors ${
                            actualT === 'M'
                              ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                              : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          }`}
                        >
                          <div className="text-[9px] text-slate-400">{dia.abrev}</div>
                          <div className="font-bold text-xs">{actualT}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Tabla de Efectivos en la Simulación */}
              <div className="bg-slate-900/50 border border-slate-800 rounded overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex justify-between items-center">
                  <span className="text-[11px] font-bold text-slate-100 uppercase tracking-widest">
                    Asignación Simulada de Efectivos (Prueba quién va Fijo L-V o con Semanas Fijas)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-mono text-[11px] border-collapse">
                    <thead className="bg-slate-950/60 border-b border-slate-800 text-slate-400 text-[10px]">
                      <tr>
                        <th className="px-3 py-2">TIP / EFECTIVO</th>
                        <th className="px-3 py-2">GRUPO SIMULADO</th>
                        <th className="px-3 py-2">CICLO EN SIMULACIÓN</th>
                        <th className="px-3 py-2">TURNO PREFERENTE</th>
                        <th className="px-3 py-2">CAMBIO CICLO VERANO</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activo.agentes.map((ag, idx) => {
                        const reg = getRegimenEfectivo(ag);
                        const tPref = ag.turno_fijo_preferente || 'AUTO';
                        const catalogoSim = obtenerCatalogoCiclos(activo.config);
                        return (
                          <tr
                            key={ag.id || idx}
                            className="border-b border-slate-800/50 hover:bg-fuchsia-500/5"
                          >
                            <td className="px-3 py-2">
                              <span className="font-bold text-indigo-300 mr-1.5">
                                #{ag.placa}
                              </span>
                              <span className="font-bold text-slate-100">{ag.nombre}</span>{' '}
                              <span className="text-[9px] text-slate-400">
                                ({ag.categoria})
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={ag.id_grupo || ''}
                                onChange={(e) =>
                                  actualizarActivo((d) => {
                                    d.agentes[idx].id_grupo = e.target.value;
                                    return d;
                                  })
                                }
                                className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
                              >
                                <option value="">SIN GRUPO</option>
                                {activo.grupos.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.nombre.toUpperCase()}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={reg}
                                onChange={(e) =>
                                  actualizarActivo((d) => {
                                    d.agentes[idx].regimen_turno = e.target.value;
                                    return d;
                                  })
                                }
                                className={`border rounded px-2 py-1 text-[10px] font-bold ${
                                  reg !== '7x7_grupo'
                                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                                    : 'bg-slate-950 border-slate-700 text-slate-200'
                                }`}
                              >
                                <option value="7x7_grupo" className="bg-slate-950 text-slate-200">
                                  SEGUIR CICLO DEL GRUPO
                                </option>
                                {catalogoSim
                                  .filter((c) => c.id !== '7x7_grupo')
                                  .map((c) => (
                                    <option
                                      key={c.id}
                                      value={c.id}
                                      className="bg-slate-950 text-sky-300"
                                    >
                                      {c.nombre.toUpperCase()}
                                    </option>
                                  ))}
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={tPref}
                                onChange={(e) =>
                                  actualizarActivo((d) => {
                                    d.agentes[idx].turno_fijo_preferente = e.target
                                      .value as TurnoCicloTrabajo;
                                    return d;
                                  })
                                }
                                className={`border rounded px-2 py-1 text-[10px] font-bold ${
                                  tPref !== 'AUTO'
                                    ? 'bg-fuchsia-500/15 border-fuchsia-500/40 text-fuchsia-300'
                                    : 'bg-slate-950 border-slate-800 text-slate-300'
                                }`}
                              >
                                <option value="AUTO">SEGÚN CICLO</option>
                                <option value="M">SIEMPRE M</option>
                                <option value="T">SIEMPRE T</option>
                                <option value="N">SIEMPRE N</option>
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() =>
                                  actualizarActivo((d) => {
                                    d.agentes[idx].exento_cambio_ciclo =
                                      !d.agentes[idx].exento_cambio_ciclo;
                                    return d;
                                  })
                                }
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[9px] font-bold ${
                                  ag.exento_cambio_ciclo
                                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                                    : 'bg-slate-950 border-slate-800 text-slate-400'
                                }`}
                              >
                                {ag.exento_cambio_ciclo ? (
                                  <>
                                    <Lock size={11} /> SEMANAS FIJAS
                                  </>
                                ) : (
                                  <>
                                    <Unlock size={11} /> ROTA CON GRUPO
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-PESTAÑA 2: CUADRANTE SIMULADO MES A MES */}
          {subTab === 'cuadrante' && (
            <div className="space-y-3 flex flex-col flex-1 overflow-hidden">
              <div className="flex flex-wrap justify-between items-center gap-2 shrink-0">
                <div className="flex flex-wrap gap-1">
                  {MESES_CORTOS.map((mLabel, idx) => (
                    <button
                      key={mLabel}
                      type="button"
                      onClick={() => setMesSeleccionado(idx)}
                      className={`px-2.5 py-1 rounded font-mono text-[10px] font-bold transition-colors ${
                        mesSeleccionado === idx
                          ? 'bg-fuchsia-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                      }`}
                    >
                      {mLabel}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-slate-400 hidden sm:inline">
                    Clic en celda rota: Auto → M → T → L → V → AP
                  </span>
                  <button
                    type="button"
                    onClick={exportSimExcel}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2.5 py-1 rounded text-[10px] font-bold uppercase flex items-center gap-1"
                  >
                    <FileSpreadsheet size={13} /> Excel Borrador
                  </button>
                  <button
                    type="button"
                    onClick={exportSimPDF}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2.5 py-1 rounded text-[10px] font-bold uppercase flex items-center gap-1"
                  >
                    <Download size={13} /> PDF Borrador
                  </button>
                </div>
              </div>

              <div className="bg-slate-900/50 border border-slate-800 rounded flex-1 overflow-auto">
                <table className="w-full text-left font-mono text-[10px] border-collapse min-w-[840px]">
                  <thead className="bg-slate-900 sticky top-0 z-20">
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="px-2.5 py-1.5 font-bold uppercase border-r border-slate-800 sticky left-0 bg-slate-900 z-30 min-w-[165px]">
                        Efectivo ({format(fechaMesSimulado, 'MMM yyyy', { locale: es })})
                      </th>
                      {diasMes.map((dia) => {
                        const fStr = toFechaISO(dia);
                        const fest = getFestivoEnFecha(fStr, activo.config);
                        const sinS = getDiaSinServicioEnFecha(fStr, activo.config);
                        const wk = isWeekend(dia);
                        const cls = fest
                          ? 'bg-rose-500/25 text-rose-300 font-bold'
                          : sinS
                          ? 'bg-amber-500/25 text-amber-300 font-bold'
                          : wk
                          ? 'bg-slate-800/70 text-amber-300/90'
                          : 'text-slate-400';
                        return (
                          <th
                            key={fStr}
                            title={fest?.nombre || sinS?.motivo || ''}
                            className={`px-0.5 py-1 text-center border-r border-slate-800 min-w-[24px] ${cls}`}
                          >
                            <div className="text-[9px] uppercase">
                              {format(dia, 'EEEEE', { locale: es })}
                            </div>
                            <div>{format(dia, 'd')}</div>
                          </th>
                        );
                      })}
                      <th className="px-2 py-1 text-center border-r border-slate-800 text-slate-300 font-bold uppercase min-w-[60px]">
                        Mes M/T
                      </th>
                      <th className="px-2 py-1 text-center text-indigo-300 font-bold uppercase min-w-[52px]">
                        H. Ord.
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {agentesOrdenados.map((ag) => {
                      const { textoCorto, esCicloGrupo } = obtenerEtiquetaRegimen(
                        ag,
                        activo.grupos,
                        activo.config
                      );
                      return (
                        <tr
                          key={ag.id}
                          className="border-b border-slate-800/60 hover:bg-fuchsia-500/5"
                        >
                          <td className="px-2.5 py-1 border-r border-slate-800 sticky left-0 bg-slate-950 z-10">
                            <div className="flex justify-between items-center gap-1">
                              <span className="font-bold text-slate-100 truncate max-w-[105px]">
                                {ag.nombre}
                              </span>
                              <span className="text-[8px] text-indigo-300">#{ag.placa}</span>
                            </div>
                            <div className="flex gap-1 mt-0.5 flex-wrap">
                              <span
                                className={`text-[8px] px-1 rounded border font-bold ${
                                  !esCicloGrupo
                                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                                }`}
                              >
                                {textoCorto.toUpperCase()}
                              </span>
                              {ag.turno_fijo_preferente &&
                                ag.turno_fijo_preferente !== 'AUTO' && (
                                  <span className="text-[8px] px-1 rounded bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30 font-bold">
                                    SOLO {ag.turno_fijo_preferente}
                                  </span>
                                )}
                              {ag.exento_cambio_ciclo && (
                                <span className="text-[8px] px-1 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                  SEM. FIJA
                                </span>
                              )}
                            </div>
                          </td>
                          {diasMes.map((dia) => {
                            const fStr = toFechaISO(dia);
                            const c: CeldaResuelta | undefined =
                              matrizMesSim[ag.id!]?.[fStr];
                            const val = c?.valor || 'L';
                            const bg =
                              val === 'M'
                                ? 'bg-sky-500/15 text-sky-300 font-bold'
                                : val === 'T'
                                ? 'bg-amber-500/15 text-amber-300 font-bold'
                                : val === 'V'
                                ? 'bg-teal-500/20 text-teal-300 font-bold'
                                : val === 'AP'
                                ? 'bg-indigo-500/25 text-indigo-300 font-bold'
                                : val === 'L'
                                ? c?.esManual
                                  ? 'bg-slate-800 text-slate-300 font-bold'
                                  : 'text-slate-700'
                                : 'bg-rose-500/20 text-rose-300 font-bold';

                            return (
                              <td
                                key={fStr}
                                onClick={() => handleToggleCeldaSimulada(ag.id!, dia)}
                                title={c?.detalle}
                                className={`border-r border-slate-800/50 text-center cursor-pointer hover:bg-slate-800 py-2 select-none ${bg} ${
                                  c?.esManual ? 'border-t-2 border-t-fuchsia-400' : ''
                                }`}
                              >
                                {val === 'L' && !c?.esManual ? '' : val}
                              </td>
                            );
                          })}
                          <td className="px-2 py-1 text-center border-r border-slate-800 bg-slate-950/60 whitespace-nowrap">
                            <span className="text-sky-300 font-bold">
                              {contadoresMesSim[ag.id!]?.diasM ?? 0}M
                            </span>
                            <span className="text-slate-600 mx-0.5">·</span>
                            <span className="text-amber-300 font-bold">
                              {contadoresMesSim[ag.id!]?.diasT ?? 0}T
                            </span>
                          </td>
                          <td className="px-2 py-1 text-center bg-slate-950/60 text-indigo-300 font-bold whitespace-nowrap">
                            {(contadoresMesSim[ag.id!]?.horasOrdinarias ?? 0).toFixed(0)}h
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
                      {diasMes.map((dia) => {
                        const fStr = toFechaISO(dia);
                        let countM = 0;
                        let countT = 0;
                        agentesOrdenados.forEach((ag) => {
                          const v = ag.id ? matrizMesSim[ag.id]?.[fStr]?.valor : '';
                          if (v === 'M') countM += 1;
                          else if (v === 'T') countT += 1;
                        });
                        const total = countM + countT;
                        const sinServ = !!getDiaSinServicioEnFecha(fStr, activo.config);
                        return (
                          <td
                            key={fStr}
                            title={`Día ${format(dia, 'd')}: ${countM} Mañana, ${countT} Tarde`}
                            className={`border-r border-slate-800/60 text-center py-1 leading-tight ${
                              total === 0 && !sinServ
                                ? 'bg-rose-600/35 text-rose-200 font-bold'
                                : 'text-slate-300'
                            }`}
                          >
                            <div className="text-sky-300 font-bold">{countM}</div>
                            <div className="text-amber-300 font-bold">{countT}</div>
                          </td>
                        );
                      })}
                      <td className="px-2 py-1 text-center border-r border-slate-800 text-slate-400">
                        Total H.
                      </td>
                      <td className="px-2 py-1 text-center text-indigo-300 font-bold">
                        {(Object.values(contadoresMesSim) as ResumenContadoresAgente[])
                          .reduce((acc, r) => acc + (r.horasOrdinarias || 0), 0)
                          .toFixed(0)}h
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* SUB-PESTAÑA 3: EQUILIBRIO ANUAL COMPLETO */}
          {subTab === 'anual' && (
            <div className="bg-slate-900/50 border border-slate-800 rounded overflow-auto">
              <table className="w-full text-left font-mono text-[11px] border-collapse">
                <thead className="bg-slate-900 border-b border-slate-800 text-slate-400 text-[10px]">
                  <tr>
                    <th className="px-3 py-2.5">EFECTIVO</th>
                    <th className="px-3 py-2.5">CONFIGURACIÓN SIMULADA</th>
                    <th className="px-3 py-2.5 text-center text-sky-300">MAÑANAS (M)</th>
                    <th className="px-3 py-2.5 text-center text-amber-300">TARDES (T)</th>
                    <th className="px-3 py-2.5 text-center text-purple-300">NOCHES (N)</th>
                    <th className="px-3 py-2.5 text-center">TOTAL JORNADAS</th>
                    <th className="px-3 py-2.5 text-center text-indigo-300">
                      HORAS ORDINARIAS
                    </th>
                    <th className="px-3 py-2.5 text-center text-teal-300">VACACIONES (V)</th>
                    <th className="px-3 py-2.5 text-center">AP USADOS</th>
                  </tr>
                </thead>
                <tbody>
                  {agentesOrdenados.map((ag) => {
                    const c = ag.id ? contadoresAnualesSim[ag.id] : undefined;
                    const { textoCorto } = obtenerEtiquetaRegimen(
                      ag,
                      activo.grupos,
                      activo.config
                    );
                    return (
                      <tr
                        key={ag.id}
                        className="border-b border-slate-800/50 hover:bg-fuchsia-500/5"
                      >
                        <td className="px-3 py-2.5">
                          <span className="text-indigo-300 font-bold mr-1.5">
                            #{ag.placa}
                          </span>
                          <span className="text-slate-100 font-bold">{ag.nombre}</span>
                        </td>
                        <td className="px-3 py-2.5 text-[10px] text-slate-300">
                          {textoCorto}
                          {ag.turno_fijo_preferente && ag.turno_fijo_preferente !== 'AUTO'
                            ? ` · Solo ${ag.turno_fijo_preferente}`
                            : ''}
                          {ag.exento_cambio_ciclo ? ' · Semanas Fijas' : ''}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-sky-300">
                          {c?.diasM ?? 0}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-amber-300">
                          {c?.diasT ?? 0}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-purple-300">
                          {c?.diasN ?? 0}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-slate-100">
                          {c?.diasTrabajados ?? 0}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-indigo-300">
                          {(c?.horasOrdinarias ?? 0).toFixed(1)} h
                        </td>
                        <td className="px-3 py-2.5 text-center text-teal-300 font-bold">
                          {c?.vacacionesConsumidas ?? 0} d
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-300">
                          {c?.apConsumidos ?? 0} / {ag.asuntos_propios_total}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Modal Crear Nueva Simulación */}
      {isNuevoOpen && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-2">
              <h2 className="text-xs font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                <FlaskConical size={15} className="text-fuchsia-400" /> Nueva Simulación
              </h2>
              <button
                type="button"
                onClick={() => setIsNuevoOpen(false)}
                className="text-slate-500 hover:text-slate-200"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleCrearEscenario} className="space-y-4 font-mono text-[11px]">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Nombre del Escenario / Propuesta
                </label>
                <input
                  required
                  type="text"
                  placeholder="Ej. Propuesta Calendario 2027 / Cambio Octubre"
                  value={nuevoNombre}
                  onChange={(e) => setNuevoNombre(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200 outline-none focus:border-fuchsia-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Año Objetivo
                </label>
                <input
                  required
                  type="number"
                  min={2024}
                  max={2035}
                  value={nuevoAnio}
                  onChange={(e) => setNuevoAnio(parseInt(e.target.value) || 2027)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200 outline-none focus:border-fuchsia-500"
                />
              </div>
              {baseReal && String(nuevoAnio) === String(baseReal.config.año) && (
                <label className="flex items-center gap-2 text-[10px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={incluirEventosActuales}
                    onChange={(e) => setIncluirEventosActuales(e.target.checked)}
                  />
                  <span>
                    Copiar también las ausencias y turnos manuales ya grabados este año
                  </span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNuevoOpen(false)}
                  className="px-3 py-1.5 text-[10px] font-bold uppercase text-slate-400 hover:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="px-4 py-1.5 bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[10px] font-bold uppercase rounded"
                >
                  Crear Borrador
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
