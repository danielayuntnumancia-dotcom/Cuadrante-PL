import React, { useState, useEffect, useMemo } from 'react';
import {
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  doc,
  getDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  Agente,
  AsignacionTemporalAgente,
  AusenciaJustificada,
  CategoriaAgente,
  ConfiguracionAnual,
  EstadoAgente,
  getEstadoAgenteEnFecha,
  Grupo,
  PeriodoEstado,
  RegimenTurno,
  ServicioExtraordinario,
  TurnoCicloTrabajo,
  TurnoImportado,
} from '../types';
import {
  calcularContadoresPeriodo,
  getRegimenEfectivo,
  obtenerCatalogoCiclos,
} from '../lib/scheduleEngine';
import {
  UserPlus,
  Trash2,
  Edit2,
  Shield,
  HeartPulse,
  ExternalLink,
  UserCheck,
  Plus,
  Clock,
  Users,
  Lock,
  Unlock,
  Sliders,
  X,
} from 'lucide-react';
import { formatFechaVisual } from './Configuracion';
import { endOfYear, format, startOfYear } from 'date-fns';

type OverrideTriState = 'ciclo' | 'si' | 'no';

function toTriState(val?: boolean | null): OverrideTriState {
  if (val === true) return 'si';
  if (val === false) return 'no';
  return 'ciclo';
}

function fromTriState(val: OverrideTriState): boolean | null {
  if (val === 'si') return true;
  if (val === 'no') return false;
  return null;
}

export default function Plantilla() {
  const [agentes, setAgentes] = useState<Agente[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [config, setConfig] = useState<ConfiguracionAnual | null>(null);
  const [ausencias, setAusencias] = useState<AusenciaJustificada[]>([]);
  const [turnosImportados, setTurnosImportados] = useState<TurnoImportado[]>([]);
  const [extras, setExtras] = useState<ServicioExtraordinario[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal Ficha Básica Agente
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [placa, setPlaca] = useState('');
  const [categoria, setCategoria] = useState<CategoriaAgente>('Agente');
  const [idGrupo, setIdGrupo] = useState('');
  const [regimenTurno, setRegimenTurno] = useState<RegimenTurno>('7x7_grupo');
  const [turnoPreferente, setTurnoPreferente] = useState<TurnoCicloTrabajo>('AUTO');
  const [exentoCambioCiclo, setExentoCambioCiclo] = useState(false);
  const [apTotal, setApTotal] = useState(6);
  const [vacacionesTotal, setVacacionesTotal] = useState(22);

  // Modal Grupo
  const [isGrupoModalOpen, setIsGrupoModalOpen] = useState(false);
  const [editingGrupoId, setEditingGrupoId] = useState<string | null>(null);
  const [grupoNombre, setGrupoNombre] = useState('');
  const [grupoPatronInicio, setGrupoPatronInicio] = useState('2026-01-01');
  const [grupoIdCiclo, setGrupoIdCiclo] = useState('7x7_grupo');

  // Modal Historial de Estados / Bajas / Comisiones
  const [isEstadoModalOpen, setIsEstadoModalOpen] = useState(false);
  const [agenteEstadoSelected, setAgenteEstadoSelected] = useState<Agente | null>(null);
  const [nuevoPeriodoTipo, setNuevoPeriodoTipo] = useState<EstadoAgente>('Baja Médica');
  const [nuevoPeriodoDesde, setNuevoPeriodoDesde] = useState('');
  const [nuevoPeriodoHasta, setNuevoPeriodoHasta] = useState('');
  const [nuevoPeriodoMotivo, setNuevoPeriodoMotivo] = useState('');

  // Modal Situaciones Especiales y Cambios por Fechas (por Agente)
  const [isEspecialModalOpen, setIsEspecialModalOpen] = useState(false);
  const [agenteEspecialSelected, setAgenteEspecialSelected] = useState<Agente | null>(null);
  const [espFestivos, setEspFestivos] = useState<OverrideTriState>('ciclo');
  const [espSabados, setEspSabados] = useState<OverrideTriState>('ciclo');
  const [espDomingos, setEspDomingos] = useState<OverrideTriState>('ciclo');
  const [espPatronIndividual, setEspPatronIndividual] = useState('');

  // Nuevo período de asignación temporal en modal especial
  const [tempDesde, setTempDesde] = useState('');
  const [tempHasta, setTempHasta] = useState('');
  const [tempGrupoId, setTempGrupoId] = useState('');
  const [tempRegimen, setTempRegimen] = useState('7x7_grupo');
  const [tempTurnoPref, setTempTurnoPref] = useState<TurnoCicloTrabajo>('AUTO');
  const [tempExento, setTempExento] = useState(false);
  const [tempMotivo, setTempMotivo] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [agentesSnap, gruposSnap, configSnap, ausenciasSnap, turnosSnap, extrasSnap] =
        await Promise.all([
          getDocs(collection(db, 'agentes')),
          getDocs(collection(db, 'grupos')),
          getDoc(doc(db, 'configuracion', 'anual')),
          getDocs(collection(db, 'ausencias_justificadas')),
          getDocs(collection(db, 'turnos_importados')),
          getDocs(collection(db, 'servicios_extraordinarios')),
        ]);

      setGrupos(gruposSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Grupo)));
      setAgentes(agentesSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Agente)));
      if (configSnap.exists()) setConfig(configSnap.data() as ConfiguracionAnual);
      setAusencias(
        ausenciasSnap.docs.map((d) => ({ ...d.data(), id: d.id } as AusenciaJustificada))
      );
      setTurnosImportados(
        turnosSnap.docs.map((d) => ({ ...d.data(), id: d.id } as TurnoImportado))
      );
      setExtras(
        extrasSnap.docs.map((d) => ({ ...d.data(), id: d.id } as ServicioExtraordinario))
      );
    } catch (error) {
      console.error('Error cargando plantilla:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const catalogoCiclos = useMemo(() => obtenerCatalogoCiclos(config), [config]);
  const anioReferencia = Number(config?.año) || new Date().getFullYear();

  const contadoresAnio = useMemo(() => {
    const fechaBase = new Date(anioReferencia, 0, 1);
    return calcularContadoresPeriodo(startOfYear(fechaBase), endOfYear(fechaBase), {
      agentes,
      grupos,
      config,
      ausencias,
      turnosImportados,
      extras,
    });
  }, [anioReferencia, agentes, grupos, config, ausencias, turnosImportados, extras]);

  const handleQuickUpdateAgente = async (agente: Agente, patch: Partial<Agente>) => {
    if (!agente.id) return;
    try {
      const cleanPatch = JSON.parse(JSON.stringify(patch));
      await updateDoc(doc(db, 'agentes', agente.id), cleanPatch);
      setAgentes((prev) =>
        prev.map((a) => (a.id === agente.id ? { ...a, ...patch } : a))
      );
    } catch (err) {
      console.error('Error actualizando agente:', err);
      alert('No se pudo guardar el cambio del agente.');
    }
  };

  const resetForm = () => {
    setNombre('');
    setPlaca('');
    setCategoria('Agente');
    setIdGrupo(grupos[0]?.id || '');
    setRegimenTurno('7x7_grupo');
    setTurnoPreferente('AUTO');
    setExentoCambioCiclo(false);
    setApTotal(6);
    setVacacionesTotal(22);
    setEditingId(null);
  };

  const handleSaveAgente = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !placa.trim()) return;

    const agenteData: Partial<Agente> = {
      nombre: nombre.trim(),
      placa: placa.trim(),
      categoria,
      id_grupo: idGrupo,
      regimen_turno: regimenTurno,
      turno_fijo_preferente: turnoPreferente,
      exento_cambio_ciclo: exentoCambioCiclo,
      asuntos_propios_total: apTotal,
      dias_vacaciones_total: vacacionesTotal,
    };

    const clean = JSON.parse(JSON.stringify(agenteData));
    if (editingId) {
      await updateDoc(doc(db, 'agentes', editingId), clean);
    } else {
      await addDoc(collection(db, 'agentes'), { ...clean, estado: 'Activo' });
    }

    setIsModalOpen(false);
    resetForm();
    loadData();
  };

  const handleDeleteAgente = async (id: string) => {
    if (confirm('¿Estás seguro de eliminar este efectivo de la plantilla?')) {
      await deleteDoc(doc(db, 'agentes', id));
      loadData();
    }
  };

  // --- Gestión de Grupos Policiales ---
  const abrirNuevoGrupo = () => {
    setEditingGrupoId(null);
    setGrupoNombre('');
    setGrupoPatronInicio(`${anioReferencia}-01-01`);
    setGrupoIdCiclo('7x7_grupo');
    setIsGrupoModalOpen(true);
  };

  const abrirEditarGrupo = (g: Grupo) => {
    setEditingGrupoId(g.id || null);
    setGrupoNombre(g.nombre);
    setGrupoPatronInicio(g.patron_inicio || `${anioReferencia}-01-01`);
    setGrupoIdCiclo(g.id_ciclo || '7x7_grupo');
    setIsGrupoModalOpen(true);
  };

  const handleSaveGrupo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grupoNombre.trim() || !grupoPatronInicio) return;

    const payload = {
      nombre: grupoNombre.trim(),
      patron_inicio: grupoPatronInicio,
      id_ciclo: grupoIdCiclo,
    };

    if (editingGrupoId) {
      await updateDoc(doc(db, 'grupos', editingGrupoId), payload);
    } else {
      await addDoc(collection(db, 'grupos'), payload);
    }

    setIsGrupoModalOpen(false);
    loadData();
  };

  const handleDeleteGrupo = async (grupo: Grupo) => {
    if (!grupo.id) return;
    const asignados = agentes.filter((a) => a.id_grupo === grupo.id).length;
    if (asignados > 0) {
      alert(
        `Este grupo tiene ${asignados} efectivo(s) asignados. Cámbialos de grupo antes de eliminarlo.`
      );
      return;
    }
    if (confirm(`¿Eliminar el grupo "${grupo.nombre}"?`)) {
      await deleteDoc(doc(db, 'grupos', grupo.id));
      loadData();
    }
  };

  // --- Modal Situaciones Especiales y Asignaciones por Fechas ---
  const handleOpenEspecialModal = (agente: Agente) => {
    setAgenteEspecialSelected({ ...agente });
    setEspFestivos(toTriState(agente.trabaja_festivos_override));
    setEspSabados(toTriState(agente.trabaja_sabados_override));
    setEspDomingos(toTriState(agente.trabaja_domingos_override));
    setEspPatronIndividual(agente.patron_inicio_individual || '');
    setTempDesde(format(new Date(), 'yyyy-MM-dd'));
    setTempHasta('');
    setTempGrupoId(agente.id_grupo || '');
    setTempRegimen(getRegimenEfectivo(agente));
    setTempTurnoPref(agente.turno_fijo_preferente || 'AUTO');
    setTempExento(!!agente.exento_cambio_ciclo);
    setTempMotivo('');
    setIsEspecialModalOpen(true);
  };

  const handleGuardarOverridesEspeciales = async () => {
    if (!agenteEspecialSelected?.id) return;
    const patch = {
      trabaja_festivos_override: fromTriState(espFestivos),
      trabaja_sabados_override: fromTriState(espSabados),
      trabaja_domingos_override: fromTriState(espDomingos),
      patron_inicio_individual: espPatronIndividual || '',
    };
    await updateDoc(doc(db, 'agentes', agenteEspecialSelected.id), patch);
    setAgenteEspecialSelected((prev) => (prev ? { ...prev, ...patch } : null));
    await loadData();
    alert('Condiciones especiales del efectivo guardadas.');
  };

  const handleAddAsignacionTemporal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agenteEspecialSelected?.id || !tempDesde) return;

    const nueva: AsignacionTemporalAgente = {
      id: `${Date.now()}`,
      fecha_desde: tempDesde,
      ...(tempHasta ? { fecha_hasta: tempHasta } : {}),
      id_grupo: tempGrupoId,
      regimen_turno: tempRegimen,
      turno_fijo_preferente: tempTurnoPref,
      exento_cambio_ciclo: tempExento,
      motivo: tempMotivo.trim() || 'Cambio temporal',
    };

    const lista = [...(agenteEspecialSelected.asignaciones_temporales || []), nueva].sort(
      (a, b) => a.fecha_desde.localeCompare(b.fecha_desde)
    );
    const clean = JSON.parse(JSON.stringify({ asignaciones_temporales: lista }));
    await updateDoc(doc(db, 'agentes', agenteEspecialSelected.id), clean);
    setAgenteEspecialSelected((prev) =>
      prev ? { ...prev, asignaciones_temporales: lista } : null
    );
    setTempHasta('');
    setTempMotivo('');
    loadData();
  };

  const handleDeleteAsignacionTemporal = async (asigId: string) => {
    if (!agenteEspecialSelected?.id) return;
    const lista = (agenteEspecialSelected.asignaciones_temporales || []).filter(
      (a) => a.id !== asigId
    );
    const clean = JSON.parse(JSON.stringify({ asignaciones_temporales: lista }));
    await updateDoc(doc(db, 'agentes', agenteEspecialSelected.id), clean);
    setAgenteEspecialSelected((prev) =>
      prev ? { ...prev, asignaciones_temporales: lista } : null
    );
    loadData();
  };

  // --- Historial de Bajas / Comisiones / Excedencias ---
  const handleOpenEstadoModal = (agente: Agente) => {
    let periodos = agente.periodos_estado ? [...agente.periodos_estado] : [];
    if (periodos.length === 0 && agente.estado && agente.estado !== 'Activo') {
      periodos = [
        {
          id: `${Date.now()}`,
          tipo: agente.estado,
          fecha_desde: agente.fecha_estado_desde || format(new Date(), 'yyyy-MM-dd'),
          fecha_hasta: agente.fecha_estado_hasta || '',
          motivo: 'Registro anterior',
        },
      ];
    }

    setAgenteEstadoSelected({ ...agente, periodos_estado: periodos });
    setNuevoPeriodoTipo('Baja Médica');
    setNuevoPeriodoDesde(format(new Date(), 'yyyy-MM-dd'));
    setNuevoPeriodoHasta('');
    setNuevoPeriodoMotivo('');
    setIsEstadoModalOpen(true);
  };

  const handleAddPeriodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agenteEstadoSelected?.id || !nuevoPeriodoDesde) return;

    const nuevo: PeriodoEstado = {
      id: `${Date.now()}`,
      tipo: nuevoPeriodoTipo,
      fecha_desde: nuevoPeriodoDesde,
      ...(nuevoPeriodoHasta ? { fecha_hasta: nuevoPeriodoHasta } : {}),
      motivo: nuevoPeriodoMotivo.trim(),
    };

    const actualizados = [...(agenteEstadoSelected.periodos_estado || []), nuevo].sort(
      (a, b) => b.fecha_desde.localeCompare(a.fecha_desde)
    );

    const cleanData = JSON.parse(
      JSON.stringify({
        periodos_estado: actualizados,
        estado: 'Activo',
        fecha_estado_desde: '',
        fecha_estado_hasta: '',
      })
    );
    await updateDoc(doc(db, 'agentes', agenteEstadoSelected.id), cleanData);
    setAgenteEstadoSelected((prev) =>
      prev ? { ...prev, periodos_estado: actualizados, estado: 'Activo' } : null
    );
    setNuevoPeriodoHasta('');
    setNuevoPeriodoMotivo('');
    loadData();
  };

  const handleDeletePeriodo = async (periodoId: string) => {
    if (!agenteEstadoSelected?.id) return;
    const actualizados = (agenteEstadoSelected.periodos_estado || []).filter(
      (p) => p.id !== periodoId
    );
    const cleanData = JSON.parse(JSON.stringify({ periodos_estado: actualizados }));
    await updateDoc(doc(db, 'agentes', agenteEstadoSelected.id), cleanData);
    setAgenteEstadoSelected((prev) =>
      prev ? { ...prev, periodos_estado: actualizados } : null
    );
    loadData();
  };

  const handleDarAltaHoy = async (periodoId: string) => {
    if (!agenteEstadoSelected?.id) return;
    const hoyStr = format(new Date(), 'yyyy-MM-dd');
    const actualizados = (agenteEstadoSelected.periodos_estado || []).map((p) =>
      p.id === periodoId ? { ...p, fecha_hasta: hoyStr } : p
    );
    const cleanData = JSON.parse(JSON.stringify({ periodos_estado: actualizados }));
    await updateDoc(doc(db, 'agentes', agenteEstadoSelected.id), cleanData);
    setAgenteEstadoSelected((prev) =>
      prev ? { ...prev, periodos_estado: actualizados } : null
    );
    loadData();
  };

  const renderBadgeEstado = (agente: Agente) => {
    const { estado: estHoy, periodoActivo } = getEstadoAgenteEnFecha(agente, new Date());
    const totalPeriodos = (agente.periodos_estado || []).length;

    if (estHoy === 'Activo') {
      return (
        <button
          type="button"
          onClick={() => handleOpenEstadoModal(agente)}
          className="flex flex-col items-start text-left cursor-pointer group"
          title="Clic para gestionar bajas, comisiones o consultar historial"
        >
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 group-hover:bg-emerald-500/25 transition-colors">
            <UserCheck size={11} /> ACTIVO
          </span>
          {totalPeriodos > 0 && (
            <span className="text-[8px] font-mono text-slate-500 mt-0.5">
              {totalPeriodos} en historial
            </span>
          )}
        </button>
      );
    }

    const label =
      estHoy === 'Baja Médica'
        ? 'BAJA (IT)'
        : estHoy === 'Comisión de Servicio'
        ? 'COMISIÓN (CS)'
        : 'EXCEDENCIA (EX)';
    const color =
      estHoy === 'Baja Médica'
        ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
        : estHoy === 'Comisión de Servicio'
        ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
        : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    const Icon =
      estHoy === 'Baja Médica'
        ? HeartPulse
        : estHoy === 'Comisión de Servicio'
        ? ExternalLink
        : Shield;

    return (
      <button
        type="button"
        onClick={() => handleOpenEstadoModal(agente)}
        className="flex flex-col items-start text-left cursor-pointer group"
        title="Clic para cambiar estado / registrar reincorporación"
      >
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${color} border transition-colors w-fit`}
        >
          <Icon size={11} /> {label}
        </span>
        {periodoActivo?.fecha_desde && (
          <span className="text-[8px] font-mono text-slate-400 mt-0.5">
            {formatFechaVisual(periodoActivo.fecha_desde)}
            {periodoActivo.fecha_hasta
              ? ` → ${formatFechaVisual(periodoActivo.fecha_hasta)}`
              : ' (Indef.)'}
          </span>
        )}
      </button>
    );
  };

  if (loading) {
    return (
      <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest p-4">
        Cargando plantilla y grupos...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Bloque 1: Gestión de Grupos Policiales */}
      <div className="bg-slate-900/50 border border-slate-800 rounded p-4 space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-2.5">
          <div>
            <h2 className="text-xs font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
              <Users size={15} className="text-indigo-400" /> Grupos Policiales y Ciclo Asignado
            </h2>
            <p className="text-[10px] font-mono text-slate-400 mt-0.5">
              Define cada grupo, qué ciclo del catálogo sigue (7x7 u otro) y su fecha de inicio de referencia.
            </p>
          </div>
          <button
            type="button"
            onClick={abrirNuevoGrupo}
            className="bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded flex items-center gap-1.5 transition-colors"
          >
            <Plus size={13} /> Nuevo Grupo
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {grupos.map((g) => {
            const miembros = agentes.filter(
              (a) => a.id_grupo === g.id && getRegimenEfectivo(a) === '7x7_grupo'
            ).length;
            const cicloGrp =
              catalogoCiclos.find((c) => c.id === (g.id_ciclo || '7x7_grupo')) ||
              catalogoCiclos[0];

            return (
              <div
                key={g.id}
                className="bg-slate-950/80 border border-slate-800 rounded p-3 flex justify-between items-start gap-2"
              >
                <div className="font-mono">
                  <div className="text-xs font-bold text-indigo-300 uppercase">
                    {g.nombre}
                  </div>
                  <div className="text-[10px] text-sky-300 mt-0.5">{cicloGrp?.nombre}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Inicio: <strong className="text-slate-200">{formatFechaVisual(g.patron_inicio)}</strong>
                  </div>
                  <div className="text-[9px] text-slate-500 mt-0.5">
                    {miembros} efectivo(s) siguiendo grupo
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => abrirEditarGrupo(g)}
                    className="p-1 text-slate-400 hover:text-indigo-300 transition-colors"
                    title="Editar nombre, ciclo o fecha de inicio del grupo"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteGrupo(g)}
                    className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                    title="Eliminar grupo"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
          {grupos.length === 0 && (
            <div className="col-span-full text-center py-4 text-[10px] font-mono text-slate-500">
              No hay grupos creados. Pulsa en &quot;Nuevo Grupo&quot; para añadir tus grupos de trabajo.
            </div>
          )}
        </div>
      </div>

      {/* Bloque 2: Tabla de Efectivos */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <div>
            <h1 className="text-sm font-bold text-slate-100 uppercase tracking-widest">
              Plantilla y Situaciones Individuales por Efectivo
            </h1>
            <p className="text-[10px] font-mono text-slate-400 mt-0.5">
              Elige en cada agente su grupo, su ciclo, si bloquea Mañana/Tarde, si mantiene semanas fijas o abre el icono de ajustes para cambios acotados por fechas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setIsModalOpen(true);
            }}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded flex items-center gap-2 transition-colors"
          >
            <UserPlus size={14} />
            Nuevo Efectivo
          </button>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 rounded flex flex-col overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-[11px] border-collapse">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400 text-[9px]">
                <tr>
                  <th className="px-2 py-2 font-bold uppercase">TIP / Efectivo</th>
                  <th className="px-2 py-2 font-bold uppercase">Grupo</th>
                  <th className="px-2 py-2 font-bold uppercase">Ciclo</th>
                  <th className="px-2 py-2 font-bold uppercase">Turno</th>
                  <th className="px-2 py-2 font-bold uppercase">Verano</th>
                  <th className="px-2 py-2 font-bold uppercase">Estado</th>
                  <th className="px-2 py-2 font-bold uppercase">Saldos {anioReferencia}</th>
                  <th className="px-2 py-2 font-bold uppercase text-emerald-300">Extras {anioReferencia}</th>
                  <th className="px-2 py-2 font-bold uppercase text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {agentes.map((agente) => {
                  const regimen = getRegimenEfectivo(agente);
                  const turnoPref = agente.turno_fijo_preferente || 'AUTO';
                  const cAnio = agente.id ? contadoresAnio[agente.id] : undefined;
                  const apDisp = cAnio?.apRestantes ?? agente.asuntos_propios_total;
                  const numEspeciales =
                    (agente.asignaciones_temporales?.length || 0) +
                    (agente.trabaja_festivos_override !== undefined &&
                    agente.trabaja_festivos_override !== null
                      ? 1
                      : 0) +
                    (agente.trabaja_sabados_override !== undefined &&
                    agente.trabaja_sabados_override !== null
                      ? 1
                      : 0) +
                    (agente.trabaja_domingos_override !== undefined &&
                    agente.trabaja_domingos_override !== null
                      ? 1
                      : 0) +
                    (agente.patron_inicio_individual ? 1 : 0);

                  return (
                    <tr
                      key={agente.id}
                      className="border-b border-slate-800/50 hover:bg-indigo-500/5 text-slate-200"
                    >
                      <td className="px-2 py-2 whitespace-nowrap">
                        <div className="font-bold text-slate-100 text-[11px]">
                          <span className="text-indigo-300 mr-1">#{agente.placa}</span>
                          {agente.nombre}
                        </div>
                        <div className="text-[8px] text-slate-400 uppercase flex items-center gap-1">
                          <span>{agente.categoria}</span>
                          {numEspeciales > 0 && (
                            <span className="px-1 rounded bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30 font-bold">
                              {numEspeciales} esp.
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-2 py-2">
                        <select
                          aria-label={`Grupo de ${agente.nombre}`}
                          value={agente.id_grupo || ''}
                          onChange={(e) =>
                            handleQuickUpdateAgente(agente, { id_grupo: e.target.value })
                          }
                          className="bg-slate-950 border border-slate-700/80 rounded px-1.5 py-1 text-[10px] text-slate-200 outline-none focus:border-indigo-500 max-w-[92px]"
                        >
                          <option value="">SIN GRUPO</option>
                          {grupos.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.nombre.toUpperCase()}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Selector de cualquier ciclo del Catálogo */}
                      <td className="px-2 py-2">
                        <select
                          aria-label={`Ciclo de ${agente.nombre}`}
                          value={regimen}
                          onChange={(e) =>
                            handleQuickUpdateAgente(agente, {
                              regimen_turno: e.target.value,
                            })
                          }
                          className={`border rounded px-1.5 py-1 text-[10px] font-bold outline-none max-w-[130px] ${
                            regimen !== '7x7_grupo'
                              ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                              : 'bg-slate-950 border-slate-700/80 text-slate-200'
                          }`}
                        >
                          <option value="7x7_grupo" className="bg-slate-950 text-slate-200">
                            CICLO DEL GRUPO
                          </option>
                          {catalogoCiclos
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

                      {/* Bloqueo opcional de Mañana / Tarde dentro del ciclo */}
                      <td className="px-2 py-2">
                        <select
                          aria-label={`Turno preferente de ${agente.nombre}`}
                          value={turnoPref}
                          onChange={(e) =>
                            handleQuickUpdateAgente(agente, {
                              turno_fijo_preferente: e.target.value as TurnoCicloTrabajo,
                            })
                          }
                          className={`border rounded px-1.5 py-1 text-[10px] font-bold outline-none max-w-[115px] ${
                            turnoPref !== 'AUTO'
                              ? 'bg-fuchsia-500/15 border-fuchsia-500/40 text-fuchsia-300'
                              : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                        >
                          <option value="AUTO" className="bg-slate-950 text-slate-300">
                            SEGÚN CICLO
                          </option>
                          <option value="M" className="bg-slate-950 text-sky-300">
                            SOLO MAÑANA (M)
                          </option>
                          <option value="T" className="bg-slate-950 text-amber-300">
                            SOLO TARDE (T)
                          </option>
                          <option value="N" className="bg-slate-950 text-purple-300">
                            SOLO NOCHE (N)
                          </option>
                        </select>
                      </td>

                      {/* Exención Cambio de Ciclo Verano */}
                      <td className="px-2 py-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickUpdateAgente(agente, {
                              exento_cambio_ciclo: !agente.exento_cambio_ciclo,
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[9px] font-bold transition-colors ${
                            agente.exento_cambio_ciclo
                              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                          title="Mantener semanas pares/impares fijas sin invertir tras vacaciones"
                        >
                          {agente.exento_cambio_ciclo ? (
                            <>
                              <Lock size={10} /> SEM. FIJAS
                            </>
                          ) : (
                            <>
                              <Unlock size={10} /> ROTA
                            </>
                          )}
                        </button>
                      </td>

                      <td className="px-2 py-2 whitespace-nowrap">{renderBadgeEstado(agente)}</td>

                      <td className="px-2 py-2 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 text-[9px]">
                          <span>
                            AP:{' '}
                            <strong
                              className={apDisp <= 0 ? 'text-rose-400' : 'text-indigo-300'}
                            >
                              {apDisp}/{agente.asuntos_propios_total}
                            </strong>
                          </span>
                          <span>
                            Vac:{' '}
                            <strong className="text-teal-300">
                              {cAnio?.vacacionesConsumidas ?? 0}/{agente.dias_vacaciones_total ?? 22}d
                            </strong>
                          </span>
                        </div>
                      </td>

                      <td className="px-2 py-2 whitespace-nowrap">
                        <div className="flex flex-col text-[10px]">
                          <span
                            className={`font-bold ${
                              (cAnio?.horasExtras ?? 0) > 0
                                ? 'text-emerald-300'
                                : 'text-slate-500'
                            }`}
                          >
                            {(cAnio?.horasExtras ?? 0).toFixed(1)}h · €
                            {(cAnio?.costeExtras ?? 0).toFixed(0)}
                          </span>
                        </div>
                      </td>

                      <td className="px-2 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenEspecialModal(agente)}
                          className="text-fuchsia-400 hover:text-fuchsia-300 p-1 mr-1 transition-colors"
                          title="Situaciones especiales (festivos/finde individuales y cambios por fechas)"
                        >
                          <Sliders size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEstadoModal(agente)}
                          className="text-rose-400 hover:text-rose-300 p-1 mr-1 transition-colors"
                          title="Gestionar Baja Médica / Comisión / Excedencia"
                        >
                          <HeartPulse size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNombre(agente.nombre);
                            setPlaca(agente.placa);
                            setCategoria(agente.categoria);
                            setIdGrupo(agente.id_grupo || '');
                            setRegimenTurno(getRegimenEfectivo(agente));
                            setTurnoPreferente(agente.turno_fijo_preferente || 'AUTO');
                            setExentoCambioCiclo(!!agente.exento_cambio_ciclo);
                            setApTotal(agente.asuntos_propios_total ?? 6);
                            setVacacionesTotal(agente.dias_vacaciones_total ?? 22);
                            setEditingId(agente.id!);
                            setIsModalOpen(true);
                          }}
                          className="text-slate-400 hover:text-indigo-400 p-1 mr-1 transition-colors"
                          title="Editar ficha completa"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAgente(agente.id!)}
                          className="text-slate-500 hover:text-rose-400 p-1 transition-colors"
                          title="Eliminar efectivo"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {agentes.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-slate-500 font-mono text-[10px]"
                    >
                      No hay efectivos registrados. Pulsa en &quot;Nuevo Efectivo&quot; para añadirlos.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Situaciones Especiales y Cambios por Fechas */}
      {isEspecialModalOpen && agenteEspecialSelected && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-3xl p-5 flex flex-col gap-5 max-h-[92vh] overflow-y-auto font-mono text-[11px]">
            <div className="flex justify-between items-start border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-xs font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                  <Sliders size={15} className="text-fuchsia-400" />
                  Situaciones Especiales y Cambios por Fechas
                </h2>
                <p className="text-indigo-300 font-bold mt-0.5">
                  #{agenteEspecialSelected.placa} · {agenteEspecialSelected.nombre}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEspecialModalOpen(false)}
                className="text-slate-500 hover:text-slate-200"
              >
                <X size={16} />
              </button>
            </div>

            {/* Bloque A: Exenciones individuales de Festivos, Sábados, Domingos e Inicio propio */}
            <div className="bg-slate-950 p-4 rounded border border-slate-800 space-y-3">
              <h3 className="text-[10px] font-bold text-fuchsia-300 uppercase tracking-widest">
                1. Reglas Individuales de Festivos, Fines de Semana e Inicio de Ciclo
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[9px] text-slate-400 uppercase mb-1">
                    Festivos Oficiales
                  </label>
                  <select
                    value={espFestivos}
                    onChange={(e) => setEspFestivos(e.target.value as OverrideTriState)}
                    className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                  >
                    <option value="ciclo">Según su ciclo</option>
                    <option value="si">Forzar: SÍ trabaja</option>
                    <option value="no">Forzar: LIBRA festivos</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[9px] text-slate-400 uppercase mb-1">
                    Sábados
                  </label>
                  <select
                    value={espSabados}
                    onChange={(e) => setEspSabados(e.target.value as OverrideTriState)}
                    className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                  >
                    <option value="ciclo">Según su ciclo</option>
                    <option value="si">Forzar: SÍ trabaja</option>
                    <option value="no">Forzar: LIBRA sábados</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[9px] text-slate-400 uppercase mb-1">
                    Domingos
                  </label>
                  <select
                    value={espDomingos}
                    onChange={(e) => setEspDomingos(e.target.value as OverrideTriState)}
                    className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                  >
                    <option value="ciclo">Según su ciclo</option>
                    <option value="si">Forzar: SÍ trabaja</option>
                    <option value="no">Forzar: LIBRA domingos</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[9px] text-slate-400 uppercase mb-1">
                    Inicio Ciclo Propio (Opc.)
                  </label>
                  <input
                    type="date"
                    value={espPatronIndividual}
                    onChange={(e) => setEspPatronIndividual(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200 [color-scheme:dark]"
                  />
                </div>
              </div>
              <div className="flex justify-between items-center pt-1">
                <span className="text-[9px] text-slate-500">
                  Deja &quot;Según su ciclo&quot; y la fecha vacía para que herede las reglas generales de su grupo/ciclo.
                </span>
                <button
                  type="button"
                  onClick={handleGuardarOverridesEspeciales}
                  className="bg-fuchsia-600 hover:bg-fuchsia-500 text-white px-3 py-1.5 rounded text-[10px] font-bold uppercase"
                >
                  Guardar Condiciones
                </button>
              </div>
            </div>

            {/* Bloque B: Asignaciones Temporales por Fechas (Permutas / Cambios sin tocar meses pasados) */}
            <div className="bg-slate-950 p-4 rounded border border-slate-800 space-y-3">
              <div>
                <h3 className="text-[10px] font-bold text-indigo-300 uppercase tracking-widest">
                  2. Cambios de Grupo o Ciclo Acotados por Fechas (Sin alterar meses anteriores)
                </h3>
                <p className="text-[9px] text-slate-400 mt-0.5">
                  Ideal para permutas de grupo temporales, adaptaciones por curso escolar o cambios a mitad de año conservando intacto el histórico pasado.
                </p>
              </div>

              <form onSubmit={handleAddAsignacionTemporal} className="space-y-3 bg-slate-900/70 p-3 rounded border border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[9px] text-slate-400 uppercase mb-1">
                      Desde Fecha
                    </label>
                    <input
                      required
                      type="date"
                      value={tempDesde}
                      onChange={(e) => setTempDesde(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200 [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] text-slate-400 uppercase mb-1">
                      Hasta Fecha (Vacío = en adelante)
                    </label>
                    <input
                      type="date"
                      min={tempDesde}
                      value={tempHasta}
                      onChange={(e) => setTempHasta(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200 [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] text-slate-400 uppercase mb-1">
                      Motivo / Referencia
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Permuta Octubre / Curso"
                      value={tempMotivo}
                      onChange={(e) => setTempMotivo(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[9px] text-slate-400 uppercase mb-1">
                      Grupo en ese Período
                    </label>
                    <select
                      value={tempGrupoId}
                      onChange={(e) => setTempGrupoId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                    >
                      <option value="">SIN GRUPO</option>
                      {grupos.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.nombre.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[9px] text-slate-400 uppercase mb-1">
                      Ciclo en ese Período
                    </label>
                    <select
                      value={tempRegimen}
                      onChange={(e) => setTempRegimen(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                    >
                      <option value="7x7_grupo">SEGUIR CICLO DEL GRUPO</option>
                      {catalogoCiclos
                        .filter((c) => c.id !== '7x7_grupo')
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre.toUpperCase()}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[9px] text-slate-400 uppercase mb-1">
                      Turno Preferente
                    </label>
                    <select
                      value={tempTurnoPref}
                      onChange={(e) =>
                        setTempTurnoPref(e.target.value as TurnoCicloTrabajo)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                    >
                      <option value="AUTO">SEGÚN CICLO (NORMAL)</option>
                      <option value="M">SIEMPRE MAÑANA (M)</option>
                      <option value="T">SIEMPRE TARDE (T)</option>
                      <option value="N">SIEMPRE NOCHE (N)</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-1">
                  <label className="flex items-center gap-1.5 text-[10px] text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tempExento}
                      onChange={(e) => setTempExento(e.target.checked)}
                    />
                    <span>Exento de cambio de ciclo (Semanas Fijas) en este período</span>
                  </label>
                  <button
                    type="submit"
                    className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded text-[10px] font-bold uppercase flex items-center gap-1"
                  >
                    <Plus size={13} /> Añadir Período Temporal
                  </button>
                </div>
              </form>

              {/* Listado de asignaciones temporales */}
              <div className="overflow-x-auto border border-slate-800 rounded">
                <table className="w-full text-left text-[10px] border-collapse">
                  <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="px-3 py-2">FECHAS</th>
                      <th className="px-3 py-2">CONFIGURACIÓN APLICADA</th>
                      <th className="px-3 py-2">MOTIVO</th>
                      <th className="px-3 py-2 text-right">ACCIÓN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(agenteEspecialSelected.asignaciones_temporales || []).map((a) => {
                      const grp = grupos.find((g) => g.id === a.id_grupo);
                      const cic = catalogoCiclos.find((c) => c.id === a.regimen_turno);
                      return (
                        <tr key={a.id} className="border-b border-slate-800/50">
                          <td className="px-3 py-2 text-indigo-300 font-bold">
                            {formatFechaVisual(a.fecha_desde)} →{' '}
                            {a.fecha_hasta ? formatFechaVisual(a.fecha_hasta) : 'En adelante'}
                          </td>
                          <td className="px-3 py-2 text-slate-200">
                            {a.regimen_turno === '7x7_grupo'
                              ? `Grupo: ${grp?.nombre || 'Sin grupo'}`
                              : cic?.nombre || a.regimen_turno}
                            {a.turno_fijo_preferente && a.turno_fijo_preferente !== 'AUTO'
                              ? ` · Fijo ${a.turno_fijo_preferente}`
                              : ''}
                            {a.exento_cambio_ciclo ? ' · Sem. Fijas' : ''}
                          </td>
                          <td className="px-3 py-2 text-slate-400">{a.motivo || '—'}</td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteAsignacionTemporal(a.id)}
                              className="text-rose-400 hover:text-rose-200 p-1"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {(agenteEspecialSelected.asignaciones_temporales || []).length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-3 text-center text-slate-500">
                          Sin cambios temporales por fechas registrados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsEspecialModalOpen(false)}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold uppercase rounded"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Grupo */}
      {isGrupoModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-md p-5 flex flex-col gap-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-2">
              <h2 className="text-[12px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                <Users size={14} className="text-indigo-400" />
                {editingGrupoId ? 'Editar Grupo Policial' : 'Nuevo Grupo Policial'}
              </h2>
              <button
                type="button"
                onClick={() => setIsGrupoModalOpen(false)}
                className="text-slate-500 hover:text-slate-200"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSaveGrupo} className="space-y-4 font-mono text-[11px]">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Nombre del Grupo
                </label>
                <input
                  required
                  type="text"
                  placeholder="Ej. Grupo 1 / Grupo A"
                  value={grupoNombre}
                  onChange={(e) => setGrupoNombre(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Ciclo del Catálogo que sigue este Grupo
                </label>
                <select
                  value={grupoIdCiclo}
                  onChange={(e) => setGrupoIdCiclo(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200 outline-none focus:border-indigo-500"
                >
                  {catalogoCiclos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Fecha Inicio Patrón (Primer día de su bloque de trabajo)
                </label>
                <input
                  required
                  type="date"
                  value={grupoPatronInicio}
                  onChange={(e) => setGrupoPatronInicio(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200 outline-none focus:border-indigo-500 [color-scheme:dark]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsGrupoModalOpen(false)}
                  className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold uppercase tracking-widest rounded"
                >
                  Guardar Grupo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Historial de Estados / Bajas / Comisiones */}
      {isEstadoModalOpen &&
        agenteEstadoSelected &&
        (() => {
          const { estado: estHoy } = getEstadoAgenteEnFecha(
            agenteEstadoSelected,
            new Date()
          );
          const periodos = agenteEstadoSelected.periodos_estado || [];
          const hoyStr = format(new Date(), 'yyyy-MM-dd');

          return (
            <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
              <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-2xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
                <div className="border-b border-slate-800 pb-3 flex justify-between items-start flex-wrap gap-2">
                  <div>
                    <h2 className="text-[12px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                      <HeartPulse size={16} className="text-rose-400" />
                      Historial de Situaciones Administrativas y Bajas
                    </h2>
                    <p className="text-[11px] font-mono text-indigo-300 font-bold mt-0.5">
                      #{agenteEstadoSelected.placa} - {agenteEstadoSelected.nombre}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 bg-slate-950 px-3 py-1.5 rounded border border-slate-800 font-mono text-[10px]">
                    <span className="text-slate-500">
                      Estado Hoy ({formatFechaVisual(hoyStr)}):
                    </span>
                    <span
                      className={`font-bold ${
                        estHoy === 'Activo' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {estHoy.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div className="bg-slate-950 p-4 rounded border border-slate-800 space-y-3">
                  <form onSubmit={handleAddPeriodo} className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { tipo: 'Baja Médica', label: 'BAJA (IT)' },
                          { tipo: 'Comisión de Servicio', label: 'COMISIÓN (CS)' },
                          { tipo: 'Excedencia', label: 'EXCEDENCIA (EX)' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.tipo}
                          type="button"
                          onClick={() => setNuevoPeriodoTipo(opt.tipo)}
                          className={`p-2 rounded border text-center font-mono text-[10px] transition-all ${
                            nuevoPeriodoTipo === opt.tipo
                              ? 'bg-indigo-500/20 border-indigo-500 text-white font-bold'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                          Fecha Inicio
                        </label>
                        <input
                          required
                          type="date"
                          value={nuevoPeriodoDesde}
                          onChange={(e) => setNuevoPeriodoDesde(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-200 [color-scheme:dark]"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                          Fecha Fin (Opcional)
                        </label>
                        <input
                          type="date"
                          min={nuevoPeriodoDesde}
                          value={nuevoPeriodoHasta}
                          onChange={(e) => setNuevoPeriodoHasta(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-200 [color-scheme:dark]"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                          Motivo
                        </label>
                        <input
                          type="text"
                          placeholder="Observaciones..."
                          value={nuevoPeriodoMotivo}
                          onChange={(e) => setNuevoPeriodoMotivo(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-200"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] uppercase py-1.5 px-3 rounded flex items-center gap-1"
                      >
                        <Plus size={13} /> Añadir Período
                      </button>
                    </div>
                  </form>
                </div>

                <div className="space-y-2">
                  <h3 className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1.5">
                    <Clock size={13} className="text-slate-500" /> Períodos ({periodos.length})
                  </h3>

                  <div className="overflow-x-auto border border-slate-800 rounded bg-slate-950/60">
                    <table className="w-full text-left font-mono text-[10px] border-collapse">
                      <thead className="bg-slate-900 border-b border-slate-800 text-slate-500">
                        <tr>
                          <th className="px-3 py-2">TIPO</th>
                          <th className="px-3 py-2">PERÍODO</th>
                          <th className="px-3 py-2">MOTIVO</th>
                          <th className="px-3 py-2 text-right">ACCIONES</th>
                        </tr>
                      </thead>
                      <tbody>
                        {periodos.map((p, idx) => {
                          const esPasado = p.fecha_hasta && p.fecha_hasta < hoyStr;
                          const esFuturo = p.fecha_desde > hoyStr;
                          const esEnCurso = !esPasado && !esFuturo;

                          return (
                            <tr
                              key={p.id || idx}
                              className="border-b border-slate-800/50 hover:bg-slate-900/50"
                            >
                              <td className="px-3 py-2 font-bold text-rose-300">
                                {p.tipo}
                              </td>
                              <td className="px-3 py-2 text-slate-300">
                                {formatFechaVisual(p.fecha_desde)} →{' '}
                                {p.fecha_hasta ? (
                                  formatFechaVisual(p.fecha_hasta)
                                ) : (
                                  <span className="text-amber-400">Indefinido</span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-slate-400">{p.motivo || '—'}</td>
                              <td className="px-3 py-2 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  {esEnCurso && (!p.fecha_hasta || p.fecha_hasta > hoyStr) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDarAltaHoy(p.id!)}
                                      className="text-[9px] px-2 py-0.5 rounded bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 border border-emerald-500/40"
                                    >
                                      Dar Alta Hoy
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePeriodo(p.id!)}
                                    className="text-slate-500 hover:text-rose-400 p-1"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {periodos.length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                              Sin períodos registrados (Activo continuo).
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEstadoModalOpen(false);
                      setAgenteEstadoSelected(null);
                    }}
                    className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold uppercase rounded"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Modal Ficha General Editar / Crear Efectivo */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-lg p-5 flex flex-col gap-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-2">
              <h2 className="text-[12px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                <UserPlus size={14} className="text-indigo-400" />
                {editingId ? 'Editar Ficha de Efectivo' : 'Nuevo Efectivo'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-500 hover:text-slate-200"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveAgente} className="space-y-4 font-mono text-[11px]">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    TIP / Placa
                  </label>
                  <input
                    required
                    type="text"
                    value={placa}
                    onChange={(e) => setPlaca(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Nombre y Apellidos
                  </label>
                  <input
                    required
                    type="text"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Categoría
                  </label>
                  <select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value as CategoriaAgente)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200"
                  >
                    <option value="Agente">AGENTE</option>
                    <option value="Oficial">OFICIAL</option>
                    <option value="Oficial-Jefe">OFICIAL-JEFE</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Grupo Policial
                  </label>
                  <select
                    value={idGrupo}
                    onChange={(e) => setIdGrupo(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200"
                  >
                    <option value="">SIN GRUPO</option>
                    {grupos.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.nombre.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Ciclo Asignado
                  </label>
                  <select
                    value={regimenTurno}
                    onChange={(e) => setRegimenTurno(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200"
                  >
                    <option value="7x7_grupo">SEGUIR CICLO DE SU GRUPO</option>
                    {catalogoCiclos
                      .filter((c) => c.id !== '7x7_grupo')
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre.toUpperCase()}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Turno en su Ciclo
                  </label>
                  <select
                    value={turnoPreferente}
                    onChange={(e) =>
                      setTurnoPreferente(e.target.value as TurnoCicloTrabajo)
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200"
                  >
                    <option value="AUTO">SEGÚN CICLO (NORMAL)</option>
                    <option value="M">SIEMPRE MAÑANA (M)</option>
                    <option value="T">SIEMPRE TARDE (T)</option>
                    <option value="N">SIEMPRE NOCHE (N)</option>
                  </select>
                </div>
              </div>

              <label className="flex items-start gap-2.5 bg-slate-950 p-3 rounded border border-amber-500/30 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exentoCambioCiclo}
                  onChange={(e) => setExentoCambioCiclo(e.target.checked)}
                  className="mt-0.5"
                />
                <div className="text-[10px]">
                  <span className="font-bold text-amber-300 block uppercase">
                    Exento de Cambio de Ciclo en Verano (Mantener Semanas Fijas)
                  </span>
                  <span className="text-slate-400 text-[9px]">
                    Mantiene siempre sus semanas pares o impares sin invertir tras vacaciones.
                  </span>
                </div>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Saldo Anual AP
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={apTotal}
                    onChange={(e) => setApTotal(parseInt(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Vacaciones Anuales (Ref.)
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={vacacionesTotal}
                    onChange={(e) => setVacacionesTotal(parseInt(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 text-[10px] font-bold uppercase text-slate-400 hover:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold uppercase rounded"
                >
                  Guardar Efectivo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
