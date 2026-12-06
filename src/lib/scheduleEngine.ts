import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  format,
  isAfter,
  isWeekend,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import {
  Agente,
  AsignacionTemporalAgente,
  AusenciaJustificada,
  ConfiguracionAnual,
  DefinicionCiclo,
  DiaSemana,
  DiaSinServicio,
  FestivoAnual,
  getEstadoAgenteEnFecha,
  Grupo,
  HorariosSemana,
  PasoSecuenciaCiclo,
  RegimenTurno,
  ServicioExtraordinario,
  TipoAusencia,
  TurnoCicloTrabajo,
  TurnoImportado,
  VigenciaCuadrante,
} from '../types';

export type OrigenCelda =
  | 'manual'
  | 'ausencia_cuadrante'
  | 'estado_plantilla'
  | 'sin_servicio'
  | 'vacaciones_grupo'
  | 'cobertura_verano'
  | 'fijo_lv'
  | 'automatico';

export interface CeldaResuelta {
  valor: string; // 'M' | 'T' | 'N' | 'L' | 'V' | 'AP' | 'IT' | 'CS' | 'EX' | 'J' | 'SS' | otro manual
  origen: OrigenCelda;
  esManual: boolean;
  trabajaOrdinario: boolean;
  horasOrdinarias: number;
  detalle: string;
  ausenciaActiva?: AusenciaJustificada;
}

export interface MotorContexto {
  agentes: Agente[];
  grupos: Grupo[];
  config: ConfiguracionAnual | null;
  ausencias: AusenciaJustificada[];
  turnosImportados: TurnoImportado[];
  extras?: ServicioExtraordinario[];
}

export interface DetalleFestivoAgente {
  fecha: string; // YYYY-MM-DD
  nombre: string;
  turno: string; // 'M' | 'T' | 'N' | 'L'
}

export interface ResumenContadoresAgente {
  diasM: number;
  diasT: number;
  diasN: number;
  diasTrabajados: number;
  horasOrdinarias: number;
  apConsumidos: number;
  apRestantes: number;
  vacacionesConsumidas: number;
  vacacionesRestantes: number;
  bajasIT: number;
  comisionesCS: number;
  excedenciasEX: number;
  juiciosJ: number;
  horasExtras: number;
  costeExtras: number;
  festivosTrabajados: DetalleFestivoAgente[];
  festivosEnLibranza: DetalleFestivoAgente[];
}

const DIAS_SEMANA_MAP: Record<number, DiaSemana> = {
  0: 'domingo',
  1: 'lunes',
  2: 'martes',
  3: 'miercoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sabado',
};

const TURNOS_TRABAJO_ORDINARIO = new Set(['M', 'T', 'N']);

/**
 * Los 3 ciclos existentes de serie, 100% editables desde el Gestor de Ciclos.
 */
export function catalogoCiclosPorDefecto(): DefinicionCiclo[] {
  return [
    {
      id: '7x7_grupo',
      nombre: 'Ciclo 7x7 Policial',
      es_sistema: true,
      modo: 'bloques',
      dias_trabajo: 7,
      dias_descanso: 7,
      turno_trabajo: 'AUTO',
      trabaja_festivos: true,
      trabaja_sabados: true,
      trabaja_domingos: true,
      suma_operativo_grupo: true,
    },
    {
      id: 'fijo_lv_manana',
      nombre: 'Fijo de Mañana',
      es_sistema: true,
      modo: 'semanal',
      dias_semana_activos: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'],
      turno_trabajo: 'M',
      trabaja_festivos: false,
      trabaja_sabados: false,
      trabaja_domingos: false,
      suma_operativo_grupo: true,
    },
    {
      id: 'fijo_lv_tarde',
      nombre: 'Fijo de Tarde',
      es_sistema: true,
      modo: 'semanal',
      dias_semana_activos: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'],
      turno_trabajo: 'T',
      trabaja_festivos: false,
      trabaja_sabados: false,
      trabaja_domingos: false,
      suma_operativo_grupo: true,
    },
  ];
}

export function obtenerCatalogoCiclos(
  config: ConfiguracionAnual | null
): DefinicionCiclo[] {
  const base = catalogoCiclosPorDefecto();
  const guardados = config?.catalogo_ciclos;
  if (!guardados || guardados.length === 0) return base;

  const mapa = new Map<string, DefinicionCiclo>();
  for (const b of base) mapa.set(b.id, b);
  for (const g of guardados) mapa.set(g.id, g);
  return Array.from(mapa.values());
}

export function toFechaISO(fecha: Date | string): string {
  if (typeof fecha === 'string') return fecha.slice(0, 10);
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDiaSemanaKey(fecha: Date): DiaSemana {
  return DIAS_SEMANA_MAP[fecha.getDay()];
}

export function getRegimenEfectivo(agente: Agente): RegimenTurno {
  return agente.regimen_turno || '7x7_grupo';
}

/**
 * Agrupa por régimen fijo / grupo de trabajo y ordena por número de TIP.
 */
export function ordenarAgentesPorGrupoYTIP(
  agentes: Agente[],
  grupos: Grupo[]
): Agente[] {
  const mapaGrupo = new Map<string, string>(
    grupos.map((g): [string, string] => [g.id || '', g.nombre || ''])
  );

  return [...agentes].sort((a, b) => {
    const regA = getRegimenEfectivo(a) !== '7x7_grupo' ? 0 : 1;
    const regB = getRegimenEfectivo(b) !== '7x7_grupo' ? 0 : 1;
    if (regA !== regB) return regA - regB;

    if (regA === 1) {
      const gA = mapaGrupo.get(a.id_grupo) || 'ZZZ';
      const gB = mapaGrupo.get(b.id_grupo) || 'ZZZ';
      const cmpGrupo = gA.localeCompare(gB, undefined, { numeric: true, sensitivity: 'base' });
      if (cmpGrupo !== 0) return cmpGrupo;
    }

    return (
      (a.placa || '').localeCompare(b.placa || '', undefined, { numeric: true, sensitivity: 'base' }) ||
      (a.nombre || '').localeCompare(b.nombre || '')
    );
  });
}

export interface PerfilAgenteEnFecha {
  idGrupo: string;
  regimenId: string;
  turnoFijoPreferente: TurnoCicloTrabajo;
  exentoCambioCiclo: boolean;
  asignacionTemporal?: AsignacionTemporalAgente;
}

/**
 * Resuelve la configuración efectiva de un agente en una fecha dada, aplicando si existe
 * una asignación temporal acotada por fechas (para no alterar meses pasados).
 */
export function getPerfilAgenteEnFecha(
  agente: Agente,
  fechaStr: string
): PerfilAgenteEnFecha {
  const temporales = (agente.asignaciones_temporales || [])
    .filter(
      (t) =>
        t.fecha_desde <= fechaStr && (!t.fecha_hasta || fechaStr <= t.fecha_hasta)
    )
    .sort((a, b) => a.fecha_desde.localeCompare(b.fecha_desde));

  const activa = temporales.length > 0 ? temporales[temporales.length - 1] : undefined;

  return {
    idGrupo: activa?.id_grupo !== undefined ? activa.id_grupo : agente.id_grupo,
    regimenId: activa?.regimen_turno || agente.regimen_turno || '7x7_grupo',
    turnoFijoPreferente:
      activa?.turno_fijo_preferente || agente.turno_fijo_preferente || 'AUTO',
    exentoCambioCiclo:
      activa?.exento_cambio_ciclo !== undefined
        ? activa.exento_cambio_ciclo
        : !!agente.exento_cambio_ciclo,
    asignacionTemporal: activa,
  };
}

export function obtenerEtiquetaRegimen(
  agente: Agente,
  grupos: Grupo[],
  config: ConfiguracionAnual | null
): { textoCorto: string; esCicloGrupo: boolean; ciclo: DefinicionCiclo } {
  const catalogo = obtenerCatalogoCiclos(config);
  const regId = getRegimenEfectivo(agente);
  const grupo = grupos.find((g) => g.id === agente.id_grupo);
  const esCicloGrupo = regId === '7x7_grupo';
  const idCicloReal = esCicloGrupo ? grupo?.id_ciclo || '7x7_grupo' : regId;
  const ciclo =
    catalogo.find((c) => c.id === idCicloReal) ||
    catalogo.find((c) => c.id === '7x7_grupo') ||
    catalogo[0];

  const textoCorto = esCicloGrupo
    ? `${grupo?.nombre || 'Sin Grupo'}${
        grupo?.id_ciclo && grupo.id_ciclo !== '7x7_grupo' ? ` (${ciclo.nombre})` : ''
      }`
    : ciclo.nombre;

  return { textoCorto, esCicloGrupo, ciclo };
}

export function getFestivoEnFecha(
  fechaStr: string,
  config: ConfiguracionAnual | null
): FestivoAnual | null {
  if (!config) return null;
  const detallado = config.festivos_detallados?.find((f) => f.fecha === fechaStr);
  if (detallado) return detallado;
  if ((config.festivos || []).includes(fechaStr)) {
    return { fecha: fechaStr, nombre: 'Festivo Oficial' };
  }
  return null;
}

export function getDiaSinServicioEnFecha(
  fechaStr: string,
  config: ConfiguracionAnual | null
): DiaSinServicio | null {
  if (!config) return null;
  if (config.dias_sin_servicio_detallados) {
    for (const d of config.dias_sin_servicio_detallados) {
      if (d.fecha_fin && d.fecha_fin >= d.fecha) {
        if (fechaStr >= d.fecha && fechaStr <= d.fecha_fin) return d;
      } else if (d.fecha === fechaStr) {
        return d;
      }
    }
  }
  if ((config.dias_sin_servicio || []).includes(fechaStr)) {
    return { fecha: fechaStr, motivo: 'Sin Servicio Ordinario' };
  }
  return null;
}

export function getVigenciaActiva(
  grupo: Grupo,
  fechaStr: string
): VigenciaCuadrante | null {
  if (!grupo.vigencias || grupo.vigencias.length === 0) return null;
  const validas = grupo.vigencias
    .filter((v) => v.fecha_desde <= fechaStr)
    .sort((a, b) => a.fecha_desde.localeCompare(b.fecha_desde));
  return validas.length > 0 ? validas[validas.length - 1] : null;
}

/**
 * Determina si la inversión de ciclo está activa en una fecha concreta
 * teniendo en cuenta tanto las vigencias como el cambio de ciclo del grupo.
 */
export function isInversionCicloActivaEnFecha(
  grupo: Grupo,
  fechaStr: string
): boolean {
  const vig = getVigenciaActiva(grupo, fechaStr);
  if (vig) {
    if (vig.invertir_ciclo) return true;
    return !!(
      grupo.cambio_ciclo_activo &&
      grupo.fecha_cambio_ciclo &&
      fechaStr >= grupo.fecha_cambio_ciclo &&
      vig.fecha_desde <= grupo.fecha_cambio_ciclo
    );
  }
  return !!(
    grupo.cambio_ciclo_activo &&
    grupo.fecha_cambio_ciclo &&
    fechaStr >= grupo.fecha_cambio_ciclo
  );
}

export function estaGrupoEnVacaciones(
  grupoId: string,
  fecha: Date,
  fechaStr: string,
  config: ConfiguracionAnual | null
): boolean {
  if (!config?.plan_vacaciones || !grupoId) return false;
  const plan = config.plan_vacaciones.find((p) => p.id_grupo === grupoId);
  if (!plan) return false;

  if (plan.fecha_inicio && plan.fecha_fin) {
    return fechaStr >= plan.fecha_inicio && fechaStr <= plan.fecha_fin;
  }
  const mesNum = fecha.getMonth() + 1;
  return Array.isArray(plan.meses) && plan.meses.includes(mesNum);
}

export function getHorasTurnoEnDia(
  turno: string,
  fecha: Date,
  config: ConfiguracionAnual | null
): number {
  if (!TURNOS_TRABAJO_ORDINARIO.has(turno)) return 0;
  const diaKey = getDiaSemanaKey(fecha);
  const horariosTurno: HorariosSemana | undefined =
    config?.horarios_turnos?.[turno as 'M' | 'T' | 'N'];
  const tramo = horariosTurno?.[diaKey] ||
    config?.horarios_base || { entrada: '06:00', salida: '14:00' };

  const [hE, mE] = (tramo.entrada || '06:00').split(':').map(Number);
  const [hS, mS] = (tramo.salida || '14:00').split(':').map(Number);
  let durMin = hS * 60 + (mS || 0) - (hE * 60 + (mE || 0));
  if (durMin <= 0) durMin += 24 * 60;
  return durMin / 60;
}

function getTurnoManual(
  agenteId: string | undefined,
  fechaStr: string,
  turnosImportados: TurnoImportado[]
): string | null {
  if (!agenteId) return null;
  const mesAnio = fechaStr.slice(0, 7);
  const diaStr = fechaStr.slice(8, 10);
  const docMes = turnosImportados.find(
    (t) => t.id_agente === agenteId && t.mes_anio === mesAnio
  );
  const raw = docMes?.turnos?.[diaStr];
  if (!raw) return null;
  const trimmed = raw.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

function getAusenciaOEstado(
  agente: Agente,
  fechaStr: string,
  ausencias: AusenciaJustificada[]
): {
  codigo: TipoAusencia;
  origen: 'ausencia_cuadrante' | 'estado_plantilla';
  detalle: string;
  ausenciaActiva?: AusenciaJustificada;
} | null {
  const explicita = ausencias.find(
    (a) =>
      a.id_agente === agente.id &&
      fechaStr >= a.fecha_inicio &&
      fechaStr <= a.fecha_fin
  );
  if (explicita) {
    const etiquetas: Record<TipoAusencia, string> = {
      IT: 'Baja Médica (IT)',
      CS: 'Comisión de Servicio (CS)',
      EX: 'Excedencia (EX)',
      AP: 'Asuntos Propios (AP)',
      J: 'Citación Judicial (J)',
      V: 'Vacaciones Individuales (V)',
    };
    return {
      codigo: explicita.tipo,
      origen: 'ausencia_cuadrante',
      detalle: etiquetas[explicita.tipo] || explicita.tipo,
      ausenciaActiva: explicita,
    };
  }

  const { estado, periodoActivo } = getEstadoAgenteEnFecha(agente, fechaStr);
  if (estado !== 'Activo') {
    const mapa: Record<string, { codigo: TipoAusencia; nombre: string }> = {
      'Baja Médica': { codigo: 'IT', nombre: 'Baja Médica en Plantilla' },
      'Comisión de Servicio': {
        codigo: 'CS',
        nombre: 'Comisión de Servicio en Plantilla',
      },
      Excedencia: { codigo: 'EX', nombre: 'Excedencia en Plantilla' },
    };
    const info = mapa[estado] || { codigo: 'IT' as TipoAusencia, nombre: estado };
    const sufijo = periodoActivo?.motivo ? `: ${periodoActivo.motivo}` : '';
    return {
      codigo: info.codigo,
      origen: 'estado_plantilla',
      detalle: `${info.nombre}${sufijo}`,
    };
  }

  return null;
}

interface ResultadoEvaluacionCiclo {
  paso: PasoSecuenciaCiclo; // 'AUTO' | 'M' | 'T' | 'N' | 'L'
  longitudCiclo: number;
  detalle: string;
}

/**
 * Evalúa cualquier ciclo del catálogo (bloques, semanal o secuencia) respetando
 * festivos, sábados, domingos y overrides individuales del agente.
 */
function evaluarCicloEnFecha(
  agente: Agente,
  perfil: PerfilAgenteEnFecha,
  ciclo: DefinicionCiclo,
  grupo: Grupo | undefined,
  vigencia: VigenciaCuadrante | null,
  fecha: Date,
  fechaStr: string,
  festivoHoy: FestivoAnual | null
): ResultadoEvaluacionCiclo {
  const diaNum = fecha.getDay();
  const esSabado = diaNum === 6;
  const esDomingo = diaNum === 0;
  const diaKey = DIAS_SEMANA_MAP[diaNum];

  // Exenciones individuales de festivos / fines de semana (si existen pisan al ciclo)
  const trabajaFestivos =
    agente.trabaja_festivos_override !== undefined &&
    agente.trabaja_festivos_override !== null
      ? agente.trabaja_festivos_override
      : ciclo.trabaja_festivos;

  const trabajaSabados =
    agente.trabaja_sabados_override !== undefined &&
    agente.trabaja_sabados_override !== null
      ? agente.trabaja_sabados_override
      : ciclo.trabaja_sabados;

  const trabajaDomingos =
    agente.trabaja_domingos_override !== undefined &&
    agente.trabaja_domingos_override !== null
      ? agente.trabaja_domingos_override
      : ciclo.trabaja_domingos;

  if (festivoHoy && !trabajaFestivos) {
    return {
      paso: 'L',
      longitudCiclo: 7,
      detalle: `Libra festivo oficial (${festivoHoy.nombre}) — ${ciclo.nombre}`,
    };
  }
  if (esSabado && !trabajaSabados) {
    return {
      paso: 'L',
      longitudCiclo: 7,
      detalle: `Libra sábado — ${ciclo.nombre}`,
    };
  }
  if (esDomingo && !trabajaDomingos) {
    return {
      paso: 'L',
      longitudCiclo: 7,
      detalle: `Libra domingo — ${ciclo.nombre}`,
    };
  }

  // Modo 1: Días de la semana activos (ej. Lunes a Viernes, L-S, S-D, etc.)
  if (ciclo.modo === 'semanal') {
    const activos = ciclo.dias_semana_activos || [
      'lunes',
      'martes',
      'miercoles',
      'jueves',
      'viernes',
    ];
    if (!activos.includes(diaKey)) {
      return {
        paso: 'L',
        longitudCiclo: 7,
        detalle: `Descanso semanal (${ciclo.nombre})`,
      };
    }
    const pasoSem: PasoSecuenciaCiclo =
      perfil.turnoFijoPreferente !== 'AUTO'
        ? perfil.turnoFijoPreferente
        : ciclo.turno_trabajo || 'M';
    return {
      paso: pasoSem,
      longitudCiclo: 7,
      detalle: `${ciclo.nombre}`,
    };
  }

  // Fecha de arranque de referencia (propia del agente > vigencia > grupo > ancla fija)
  const fechaRefStr =
    agente.patron_inicio_individual ||
    vigencia?.patron_inicio ||
    grupo?.patron_inicio ||
    '2026-01-01';

  const invertirActivo = !perfil.exentoCambioCiclo
    ? vigencia
      ? !!vigencia.invertir_ciclo ||
        !!(
          grupo?.cambio_ciclo_activo &&
          grupo?.fecha_cambio_ciclo &&
          fechaStr >= grupo.fecha_cambio_ciclo &&
          vigencia.fecha_desde <= grupo.fecha_cambio_ciclo
        )
      : !!(
          grupo?.cambio_ciclo_activo &&
          grupo?.fecha_cambio_ciclo &&
          fechaStr >= grupo.fecha_cambio_ciclo
        )
    : false;

  // Modo Compuesto plurisemanal (pattern binario: 1 = Trabajo, 0 = Libre)
  if (ciclo.type === 'compound' && ciclo.pattern && ciclo.pattern.length > 0) {
    const pattern = ciclo.pattern;
    const total = pattern.length;
    let diff = differenceInCalendarDays(fecha, parseISO(fechaRefStr));
    if (invertirActivo) diff += Math.floor(total / 2);

    const pos = ((diff % total) + total) % total;
    if (pattern[pos] === 0) {
      return {
        paso: 'L',
        longitudCiclo: total,
        detalle: perfil.exentoCambioCiclo
          ? `Descanso ${ciclo.nombre} (Día ${pos + 1}/${total} — exento cambio ciclo)`
          : `Descanso ${ciclo.nombre} (Día ${pos + 1}/${total})`,
      };
    }

    const pasoComp: PasoSecuenciaCiclo =
      perfil.turnoFijoPreferente !== 'AUTO'
        ? perfil.turnoFijoPreferente
        : ciclo.turno_trabajo || 'AUTO';

    return {
      paso: pasoComp,
      longitudCiclo: total,
      detalle: perfil.exentoCambioCiclo
        ? `Servicio ${ciclo.nombre} (Día ${pos + 1}/${total} — exento cambio ciclo)`
        : `Servicio ${ciclo.nombre} (Día ${pos + 1}/${total})`,
    };
  }

  // Modo 2: Bloques Trabajo × Descanso (ej. 7x7, 6x6, 5x5, 4x4, 6x4)
  if (ciclo.modo === 'bloques') {
    const w = Math.max(1, ciclo.dias_trabajo || 7);
    const r = Math.max(1, ciclo.dias_descanso || 7);
    const total = w + r;
    let diff = differenceInCalendarDays(fecha, parseISO(fechaRefStr));
    if (invertirActivo) diff += w;

    const pos = ((diff % total) + total) % total;
    if (pos >= w) {
      return {
        paso: 'L',
        longitudCiclo: total,
        detalle: perfil.exentoCambioCiclo
          ? `Descanso ${ciclo.nombre} (Semanas fijas — exento cambio ciclo)`
          : `Descanso ${ciclo.nombre}${grupo ? ` (${grupo.nombre})` : ''}`,
      };
    }

    const pasoBloque: PasoSecuenciaCiclo =
      perfil.turnoFijoPreferente !== 'AUTO'
        ? perfil.turnoFijoPreferente
        : ciclo.turno_trabajo || 'AUTO';

    return {
      paso: pasoBloque,
      longitudCiclo: total,
      detalle: perfil.exentoCambioCiclo
        ? `Servicio ${ciclo.nombre} (Semanas fijas — exento cambio ciclo)`
        : `Servicio ${ciclo.nombre}${grupo ? ` (${grupo.nombre})` : ''}`,
    };
  }

  // Modo 3: Secuencia Libre Día a Día (ej. ['M','M','T','T','N','N','L','L','L','L'])
  const seq: PasoSecuenciaCiclo[] =
    ciclo.secuencia && ciclo.secuencia.length > 0
      ? ciclo.secuencia
      : ['AUTO', 'L'];
  const total = seq.length;
  let diff = differenceInCalendarDays(fecha, parseISO(fechaRefStr));
  if (invertirActivo) diff += Math.floor(total / 2);

  const pos = ((diff % total) + total) % total;
  let pasoSeq = seq[pos];
  if (pasoSeq !== 'L' && perfil.turnoFijoPreferente !== 'AUTO') {
    pasoSeq = perfil.turnoFijoPreferente;
  }

  return {
    paso: pasoSeq,
    longitudCiclo: total,
    detalle: `${ciclo.nombre} (Día ${pos + 1}/${total})`,
  };
}

function ordenarAgentesEstable(lista: Agente[]): Agente[] {
  return [...lista].sort(
    (a, b) =>
      (a.placa || '').localeCompare(b.placa || '', undefined, { numeric: true }) ||
      (a.nombre || '').localeCompare(b.nombre || '')
  );
}

/**
 * Resuelve el estado exacto de todos los agentes para un día concreto aplicando los 5 niveles de SPEC.md.
 */
export function resolverDiaCompleto(
  fecha: Date,
  ctx: MotorContexto,
  equidadFindePrevios?: Record<string, { findTrabajados: number; diasTrabajados: number }>,
  omitirRefuerzoFinde?: boolean
): Record<string, CeldaResuelta> {
  const { agentes, grupos, config, ausencias, turnosImportados } = ctx;
  const catalogoCiclos = obtenerCatalogoCiclos(config);
  const fechaStr = toFechaISO(fecha);
  const diaSemanaNum = fecha.getDay();
  const esFindeVSD = diaSemanaNum === 5 || diaSemanaNum === 6 || diaSemanaNum === 0;
  const festivoHoy = getFestivoEnFecha(fechaStr, config);
  const sinServicioHoy = getDiaSinServicioEnFecha(fechaStr, config);
  const minAgentes = config?.reglas_turnos?.min_agentes_division_mt ?? 4;
  const diaSemanaKey = getDiaSemanaKey(fecha);
  const turnoDiaSinDivision =
    config?.reglas_turnos?.turnos_dias_sin_division?.[diaSemanaKey] ??
    config?.reglas_turnos?.turno_defecto_sin_division ??
    'M';

  const resultado: Record<string, CeldaResuelta> = {};

  // Efectivos que trabajan hoy con turno ya fijado y que computan para el umbral M/T
  const fijosM: Agente[] = [];
  const fijosT: Agente[] = [];
  const fijosN: Agente[] = [];
  const libresPorCicloFinde: Agente[] = [];

  interface CandidatoAuto {
    agente: Agente;
    grupo?: Grupo;
    longitudCiclo: number;
    turnoCoberturaFijo?: 'M' | 'T';
    turnoGrupoReducidoVerano?: 'M' | 'T';
    detalleBase: string;
    origenBase: OrigenCelda;
  }
  const candidatosAuto: CandidatoAuto[] = [];

  const gruposEnVacacionesIds = new Set(
    grupos
      .filter((g) => g.id && estaGrupoEnVacaciones(g.id, fecha, fechaStr, config))
      .map((g) => g.id!)
  );

  for (const agente of agentes) {
    if (!agente.id) continue;
    const perfil = getPerfilAgenteEnFecha(agente, fechaStr);
    const sufijoTemp = perfil.asignacionTemporal?.motivo
      ? ` [Asignación temporal: ${perfil.asignacionTemporal.motivo}]`
      : '';

    // NIVEL 2: Situación Administrativa (Plantilla) o Ausencia Justificada (Cuadrante)
    const ausencia = getAusenciaOEstado(agente, fechaStr, ausencias);
    if (ausencia) {
      resultado[agente.id] = {
        valor: ausencia.codigo,
        origen: ausencia.origen,
        esManual: false,
        trabajaOrdinario: false,
        horasOrdinarias: 0,
        detalle: ausencia.detalle,
        ausenciaActiva: ausencia.ausenciaActiva,
      };
      continue;
    }

    // NIVEL 3: Fecha o Rango sin Servicio Ordinario
    if (sinServicioHoy) {
      resultado[agente.id] = {
        valor: 'SS',
        origen: 'sin_servicio',
        esManual: false,
        trabajaOrdinario: false,
        horasOrdinarias: 0,
        detalle: `Sin Servicio Ordinario: ${sinServicioHoy.motivo}`,
      };
      continue;
    }

    const grupo = grupos.find((g) => g.id === perfil.idGrupo);
    const vigencia = grupo ? getVigenciaActiva(grupo, fechaStr) : null;
    const usaCicloDeGrupo = perfil.regimenId === '7x7_grupo';

    // NIVEL 4 (Parte A): Grupo en su mes/rango de vacaciones (aplica a quienes siguen el ciclo de grupo)
    if (usaCicloDeGrupo && perfil.idGrupo && gruposEnVacacionesIds.has(perfil.idGrupo)) {
      resultado[agente.id] = {
        valor: 'V',
        origen: 'vacaciones_grupo',
        esManual: false,
        trabajaOrdinario: false,
        horasOrdinarias: 0,
        detalle: `Vacaciones anuales (${grupo?.nombre || 'Grupo'})`,
      };
      continue;
    }

    // Determinar ciclo efectivo del catálogo
    const idCicloReal = usaCicloDeGrupo
      ? vigencia?.id_ciclo || grupo?.id_ciclo || '7x7_grupo'
      : perfil.regimenId;

    const ciclo =
      catalogoCiclos.find((c) => c.id === idCicloReal) ||
      catalogoCiclos.find((c) => c.id === '7x7_grupo') ||
      catalogoCiclos[0];

    if (usaCicloDeGrupo && !grupo && !agente.patron_inicio_individual) {
      resultado[agente.id] = {
        valor: 'L',
        origen: 'automatico',
        esManual: false,
        trabajaOrdinario: false,
        horasOrdinarias: 0,
        detalle: 'Sin grupo policial asignado',
      };
      continue;
    }

    const evalCiclo = evaluarCicloEnFecha(
      agente,
      perfil,
      ciclo,
      grupo,
      vigencia,
      fecha,
      fechaStr,
      festivoHoy
    );

    // NIVEL 4 (Parte B): Cobertura estival cuando otro grupo está en vacaciones (para ciclos por bloques de grupo)
    const otroGrupoDeVacaciones =
      usaCicloDeGrupo &&
      !!grupo &&
      ciclo.modo === 'bloques' &&
      gruposEnVacacionesIds.size > 0 &&
      !gruposEnVacacionesIds.has(grupo.id || '');
    const divisionSemanalVerano =
      config?.reglas_turnos?.division_semanal_vacaciones ?? true;

    if (otroGrupoDeVacaciones && divisionSemanalVerano && grupo) {
      const operativosGrupo = ordenarAgentesEstable(
        agentes.filter((a) => {
          const pA = getPerfilAgenteEnFecha(a, fechaStr);
          return (
            pA.regimenId === '7x7_grupo' &&
            pA.idGrupo === grupo.id &&
            !getAusenciaOEstado(a, fechaStr, ausencias)
          );
        })
      );
      const planGrupo = config?.plan_vacaciones?.find((p) => p.id_grupo === grupo.id);
      const cob = planGrupo?.cobertura;
      const trabajaNatural = evalCiclo.paso !== 'L';

      if (operativosGrupo.length >= minAgentes) {
        const tieneParejasExplicitas =
          (cob?.agentes_semana_natural?.length || 0) > 0 ||
          (cob?.agentes_semana_cobertura?.length || 0) > 0;

        let esParejaCobertura = false;
        if (tieneParejasExplicitas) {
          esParejaCobertura = cob?.agentes_semana_cobertura?.includes(agente.id) ?? false;
        } else {
          const idx = operativosGrupo.findIndex((a) => a.id === agente.id);
          const mitad = Math.ceil(operativosGrupo.length / 2);
          esParejaCobertura = idx >= mitad;
        }

        const trabajaEnVerano = esParejaCobertura ? !trabajaNatural : trabajaNatural;
        if (!trabajaEnVerano) {
          resultado[agente.id] = {
            valor: 'L',
            origen: 'cobertura_verano',
            esManual: false,
            trabajaOrdinario: false,
            horasOrdinarias: 0,
            detalle: esParejaCobertura
              ? 'Descanso cobertura estival (Pareja 2 cubre semanas alternas)'
              : 'Descanso cobertura estival (Pareja 1 cubre semanas naturales)',
          };
          continue;
        }

        const turnoCob: 'M' | 'T' =
          perfil.turnoFijoPreferente === 'M' || perfil.turnoFijoPreferente === 'T'
            ? perfil.turnoFijoPreferente
            : esParejaCobertura
            ? cob?.turno_semana_cobertura || 'T'
            : cob?.turno_semana_natural || 'M';

        candidatosAuto.push({
          agente,
          grupo,
          longitudCiclo: evalCiclo.longitudCiclo,
          turnoCoberturaFijo: turnoCob,
          detalleBase: esParejaCobertura
            ? `Cobertura estival — Pareja 2 (${turnoCob})${sufijoTemp}`
            : `Cobertura estival — Pareja 1 (${turnoCob})${sufijoTemp}`,
          origenBase: 'cobertura_verano',
        });
        continue;
      } else {
        if (!trabajaNatural) {
          resultado[agente.id] = {
            valor: 'L',
            origen: 'cobertura_verano',
            esManual: false,
            trabajaOrdinario: false,
            horasOrdinarias: 0,
            detalle: 'Descanso en periodo estival (grupo reducido)',
          };
          continue;
        }
        if (perfil.turnoFijoPreferente !== 'AUTO') {
          const tf = perfil.turnoFijoPreferente;
          if (ciclo.suma_operativo_grupo) {
            if (tf === 'M') fijosM.push(agente);
            else if (tf === 'T') fijosT.push(agente);
            else if (tf === 'N') fijosN.push(agente);
          }
          resultado[agente.id] = {
            valor: tf,
            origen: 'cobertura_verano',
            esManual: false,
            trabajaOrdinario: true,
            horasOrdinarias: getHorasTurnoEnDia(tf, fecha, config),
            detalle: `${evalCiclo.detalle} — Turno preferente (${tf})${sufijoTemp}`,
          };
          continue;
        }
        candidatosAuto.push({
          agente,
          grupo,
          longitudCiclo: evalCiclo.longitudCiclo,
          turnoGrupoReducidoVerano: cob?.turno_grupo_reducido,
          detalleBase: `Servicio estival grupo reducido${sufijoTemp}`,
          origenBase: 'cobertura_verano',
        });
        continue;
      }
    }

    // NIVEL 5: Resolución normal según el paso del ciclo ('L' | 'M' | 'T' | 'N' | 'AUTO')
    if (evalCiclo.paso === 'L') {
      if (
        esFindeVSD &&
        usaCicloDeGrupo &&
        ciclo.suma_operativo_grupo &&
        agente.trabaja_sabados_override !== false &&
        agente.trabaja_domingos_override !== false
      ) {
        libresPorCicloFinde.push(agente);
      }
      resultado[agente.id] = {
        valor: 'L',
        origen: usaCicloDeGrupo ? 'automatico' : 'fijo_lv',
        esManual: false,
        trabajaOrdinario: false,
        horasOrdinarias: 0,
        detalle: `${evalCiclo.detalle}${sufijoTemp}`,
      };
      continue;
    }

    if (evalCiclo.paso === 'M' || evalCiclo.paso === 'T' || evalCiclo.paso === 'N') {
      const tFijo = evalCiclo.paso;
      if (ciclo.suma_operativo_grupo) {
        if (tFijo === 'M') fijosM.push(agente);
        else if (tFijo === 'T') fijosT.push(agente);
        else if (tFijo === 'N') fijosN.push(agente);
      }
      resultado[agente.id] = {
        valor: tFijo,
        origen: usaCicloDeGrupo ? 'automatico' : 'fijo_lv',
        esManual: false,
        trabajaOrdinario: true,
        horasOrdinarias: getHorasTurnoEnDia(tFijo, fecha, config),
        detalle:
          perfil.turnoFijoPreferente !== 'AUTO'
            ? `${evalCiclo.detalle} — Turno fijo individual (${tFijo})${sufijoTemp}`
            : `${evalCiclo.detalle} (${tFijo})${sufijoTemp}`,
      };
      continue;
    }

    // evalCiclo.paso === 'AUTO' → Entra al reparto dinámico M/T del día
    candidatosAuto.push({
      agente,
      grupo,
      longitudCiclo: evalCiclo.longitudCiclo,
      detalleBase: `${evalCiclo.detalle}${sufijoTemp}`,
      origenBase: 'automatico',
    });
  }

  // Candidatos de cobertura estival con turno ya asignado
  const candidatosCoberturaFija = candidatosAuto.filter((c) => !!c.turnoCoberturaFijo);
  const candidatosDinamicos = candidatosAuto.filter((c) => !c.turnoCoberturaFijo);

  for (const c of candidatosCoberturaFija) {
    const turno = c.turnoCoberturaFijo!;
    if (turno === 'M') fijosM.push(c.agente);
    else fijosT.push(c.agente);

    resultado[c.agente.id!] = {
      valor: turno,
      origen: c.origenBase,
      esManual: false,
      trabajaOrdinario: true,
      horasOrdinarias: getHorasTurnoEnDia(turno, fecha, config),
      detalle: c.detalleBase,
    };
  }

  // Reparto dinámico M/T entre los candidatos automáticos que trabajan hoy
  if (candidatosDinamicos.length > 0) {
    const ordenados = [...candidatosDinamicos].sort(
      (a, b) =>
        (a.agente.placa || '').localeCompare(b.agente.placa || '', undefined, {
          numeric: true,
        }) || (a.agente.nombre || '').localeCompare(b.agente.nombre || '')
    );

    const totalOperativosHoy =
      fijosM.length + fijosT.length + fijosN.length + ordenados.length;

    const conteoGrupos = new Map<string, { grupo: Grupo; count: number }>();
    for (const c of ordenados) {
      if (!c.grupo) continue;
      const gid = c.grupo.id || c.grupo.nombre;
      const actual = conteoGrupos.get(gid);
      if (actual) actual.count += 1;
      else conteoGrupos.set(gid, { grupo: c.grupo, count: 1 });
    }
    const grupoRef =
      Array.from(conteoGrupos.values()).sort((a, b) => b.count - a.count)[0]?.grupo ||
      ordenados[0].grupo;

    const vigenciaRef = grupoRef ? getVigenciaActiva(grupoRef, fechaStr) : null;
    const permitirDivision =
      vigenciaRef?.division_mt !== undefined ? vigenciaRef.division_mt : true;

    const yaEnM = Object.values(resultado).filter((c) => c.valor === 'M').length;
    const yaEnT = Object.values(resultado).filter((c) => c.valor === 'T').length;

    if (totalOperativosHoy < minAgentes || !permitirDivision) {
      let turnoUnico = ordenados[0]?.turnoGrupoReducidoVerano || turnoDiaSinDivision;
      // Regla operativa de mínimos:
      // - 1 único agente cualquier día (incluido festivo/finde) y sin otro en T -> siempre Mañana (M).
      // - Si Mañana ya tiene al menos 1 efectivo (ej. Jefe L-V en M) y Tarde está vacía (0),
      //   y hay >= 2 operativos dinámicos, priorizamos cubrir la Tarde (T).
      // - 2 o 3 agentes en festivo, viernes, sábado o domingo -> juntos en Tarde (T).
      // - 3 agentes cualquier día sin división -> juntos en Tarde (T) (nunca 3 en M).
      if (ordenados.length === 1 && yaEnM === 0 && yaEnT === 0) {
        turnoUnico = 'M';
      } else if (ordenados.length === 1 && yaEnT === 0) {
        turnoUnico = 'M';
      } else if (
        (yaEnM >= 1 && yaEnT === 0 && ordenados.length >= 2) ||
        festivoHoy ||
        isWeekend(fecha) ||
        esFindeVSD ||
        totalOperativosHoy >= 3
      ) {
        turnoUnico = 'T';
      }
      for (const c of ordenados) {
        resultado[c.agente.id!] = {
          valor: turnoUnico,
          origen: c.origenBase,
          esManual: false,
          trabajaOrdinario: true,
          horasOrdinarias: getHorasTurnoEnDia(turnoUnico, fecha, config),
          detalle: `${c.detalleBase} — Sin división (${totalOperativosHoy}/${minAgentes} operativos → ${turnoUnico})`,
        };
      }
    } else {
      const targetM = Math.ceil(totalOperativosHoy / 2);
      let plazasM = Math.max(
        0,
        Math.min(ordenados.length, targetM - fijosM.length)
      );
      if (esFindeVSD || (yaEnM >= 1 && yaEnT < 2)) {
        const minTNecesarios = Math.max(0, 2 - yaEnT);
        const maxPlazasMGarantizandoT = Math.max(0, ordenados.length - minTNecesarios);
        plazasM = Math.min(plazasM, maxPlazasMGarantizandoT);
      }

      const patronRef =
        vigenciaRef?.patron_inicio ||
        grupoRef?.patron_inicio ||
        '2026-01-01';
      const longCiclo = Math.max(2, ordenados[0].longitudCiclo || 14);
      const diffCiclo = differenceInCalendarDays(fecha, parseISO(patronRef));
      const numCiclo = Math.floor(diffCiclo / longCiclo);
      const rotacionInvertida =
        (vigenciaRef?.rotacion_mt_invertida ?? grupoRef?.rotacion_mt_invertida) ??
        false;

      const n = ordenados.length;
      const step = Math.max(1, plazasM);
      const cycleIndex = ((numCiclo % n) + n) % n;
      const effectiveCycle = rotacionInvertida ? cycleIndex + 1 : cycleIndex;
      const startIdx = (effectiveCycle * step) % n;

      const indicesM = new Set<number>();
      for (let k = 0; k < plazasM; k++) {
        indicesM.add((startIdx + k) % n);
      }

      ordenados.forEach((c, idx) => {
        const turnoAsignado: 'M' | 'T' = indicesM.has(idx) ? 'M' : 'T';
        resultado[c.agente.id!] = {
          valor: turnoAsignado,
          origen: c.origenBase,
          esManual: false,
          trabajaOrdinario: true,
          horasOrdinarias: getHorasTurnoEnDia(turnoAsignado, fecha, config),
          detalle: `${c.detalleBase} — División activa (${totalOperativosHoy} operativos → ${turnoAsignado})`,
        };
      });
    }
  }

  // Garantía obligatoria de fin de semana (Viernes, Sábado y Domingo):
  // Siempre debe haber al menos 2 agentes cubriendo el turno de Tarde ('T'),
  // reforzando de forma equitativa entre los agentes libres por ciclo que menos fines de semana hayan trabajado.
  if (esFindeVSD && !sinServicioHoy && !omitirRefuerzoFinde) {
    let agentesEnT = Object.values(resultado).filter((c) => c.valor === 'T').length;

    // Si había un único candidato dinámico que quedó en M por estar solo (1 operativo) y hay refuerzo disponible,
    // lo pasamos a T para que forme pareja en Tarde junto con el refuerzo.
    if (agentesEnT === 0 && candidatosDinamicos.length === 1 && libresPorCicloFinde.length >= 1) {
      const unicoDyn = candidatosDinamicos[0];
      if (unicoDyn.agente.id && resultado[unicoDyn.agente.id]?.valor === 'M') {
        resultado[unicoDyn.agente.id] = {
          valor: 'T',
          origen: unicoDyn.origenBase,
          esManual: false,
          trabajaOrdinario: true,
          horasOrdinarias: getHorasTurnoEnDia('T', fecha, config),
          detalle: `${unicoDyn.detalleBase} — Cobertura mínima fin de semana (T)`,
        };
        agentesEnT = 1;
      }
    }

    const faltanEnT = Math.max(0, 2 - agentesEnT);
    if (faltanEnT > 0 && libresPorCicloFinde.length > 0) {
      const ordenEquitativo = [...libresPorCicloFinde].sort((a, b) => {
        const eqA = equidadFindePrevios?.[a.id || ''] ?? { findTrabajados: 0, diasTrabajados: 0 };
        const eqB = equidadFindePrevios?.[b.id || ''] ?? { findTrabajados: 0, diasTrabajados: 0 };
        return (
          eqA.findTrabajados - eqB.findTrabajados ||
          eqA.diasTrabajados - eqB.diasTrabajados ||
          (a.placa || '').localeCompare(b.placa || '', undefined, { numeric: true }) ||
          (a.nombre || '').localeCompare(b.nombre || '')
        );
      });

      const elegidos = ordenEquitativo.slice(0, faltanEnT);
      for (const agRefuerzo of elegidos) {
        if (!agRefuerzo.id) continue;
        resultado[agRefuerzo.id] = {
          valor: 'T',
          origen: 'automatico',
          esManual: false,
          trabajaOrdinario: true,
          horasOrdinarias: getHorasTurnoEnDia('T', fecha, config),
          detalle: 'Cobertura mínima fin de semana (≥2 en Tarde · reparto equitativo)',
        };
      }
    }
  }

  // NIVEL 1 (Capa final individual): Cambio Manual / Importación Excel.
  // Se aplica al final para que editar una casilla nunca altere los turnos del resto de compañeros ese día.
  for (const agente of agentes) {
    if (!agente.id) continue;
    const manual = getTurnoManual(agente.id, fechaStr, turnosImportados);
    if (manual !== null) {
      const trabajaOrd = TURNOS_TRABAJO_ORDINARIO.has(manual);
      resultado[agente.id] = {
        valor: manual,
        origen: 'manual',
        esManual: true,
        trabajaOrdinario: trabajaOrd,
        horasOrdinarias: getHorasTurnoEnDia(manual, fecha, config),
        detalle: `Turno fijado manualmente (${manual})`,
        ausenciaActiva: ausencias.find(
          (a) =>
            a.id_agente === agente.id &&
            fechaStr >= a.fecha_inicio &&
            fechaStr <= a.fecha_fin
        ),
      };
    }
  }

  return resultado;
}

export function resolverMesCompleto(
  fechaMes: Date,
  ctx: MotorContexto
): Record<string, Record<string, CeldaResuelta>> {
  const dias = eachDayOfInterval({
    start: startOfMonth(fechaMes),
    end: endOfMonth(fechaMes),
  });

  const matriz: Record<string, Record<string, CeldaResuelta>> = {};
  const findeTrabajados: Record<string, number> = {};
  const findeDescansados: Record<string, number> = {};
  const diasTrabajados: Record<string, number> = {};

  for (const ag of ctx.agentes) {
    if (ag.id) {
      matriz[ag.id] = {};
      findeTrabajados[ag.id] = 0;
      findeDescansados[ag.id] = 0;
      diasTrabajados[ag.id] = 0;
    }
  }

  // Pasada 1: Resolver todos los días del mes sin refuerzo de fin de semana
  // para disponer de la foto completa del mes (días L-J con excedente y balance base de V/S/D).
  for (const dia of dias) {
    const fStr = toFechaISO(dia);
    const dSem = dia.getDay();
    const esFinde = dSem === 5 || dSem === 6 || dSem === 0;
    const resueltoDia = resolverDiaCompleto(dia, ctx, undefined, true);
    for (const [agId, celda] of Object.entries(resueltoDia)) {
      if (!matriz[agId]) matriz[agId] = {};
      matriz[agId][fStr] = celda;
      if (celda.trabajaOrdinario) {
        diasTrabajados[agId] = (diasTrabajados[agId] || 0) + 1;
        if (esFinde) findeTrabajados[agId] = (findeTrabajados[agId] || 0) + 1;
      } else if (esFinde && celda.valor === 'L' && celda.origen === 'automatico') {
        findeDescansados[agId] = (findeDescansados[agId] || 0) + 1;
      }
    }
  }

  // Helper para buscar el mejor día compensatorio entre Lunes y Jueves (L-J)
  const buscarDiaCompensatorioLJ = (agId: string, diaFinde: Date): Date | null => {
    const lunesSemana = startOfWeek(diaFinde, { weekStartsOn: 1 });
    const jueSemana = addDays(lunesSemana, 3);
    const lunesSig = addDays(lunesSemana, 7);
    const jueSig = addDays(lunesSig, 3);
    const lunesAnt = addDays(lunesSemana, -7);
    const jueAnt = addDays(lunesAnt, 3);

    const evaluarCandidatos = (inicio: Date, fin: Date): Date | null => {
      const enRango = dias.filter((d) => d >= inicio && d <= fin);
      let mejorDia: Date | null = null;
      let maxOperativos = 0;

      for (const dCand of enRango) {
        const dStr = toFechaISO(dCand);
        const celdaAg = matriz[agId]?.[dStr];
        if (
          !celdaAg ||
          !celdaAg.trabajaOrdinario ||
          celdaAg.esManual ||
          celdaAg.origen !== 'automatico'
        ) {
          continue;
        }
        const totalOperativosDia = ctx.agentes.filter((a) => {
          if (!a.id) return false;
          const c = matriz[a.id]?.[dStr];
          return c?.trabajaOrdinario;
        }).length;

        // Solo compensamos si quedan al menos 2 operativos (o 1 como último recurso) tras darle L
        if (totalOperativosDia <= 1) continue;
        if (totalOperativosDia > maxOperativos) {
          maxOperativos = totalOperativosDia;
          mejorDia = dCand;
        }
      }
      return mejorDia;
    };

    return (
      evaluarCandidatos(lunesSemana, jueSemana) ||
      evaluarCandidatos(lunesSig, jueSig) ||
      evaluarCandidatos(lunesAnt, jueAnt)
    );
  };

  // Helper para reajustar M/T en un día L-J tras dar una libranza compensatoria
  const reajustarMTEnDia = (dComp: Date) => {
    const dStr = toFechaISO(dComp);
    const minAg = ctx.config?.reglas_turnos?.min_agentes_division_mt ?? 4;
    const fest = getFestivoEnFecha(dStr, ctx.config);
    const diaKey = getDiaSemanaKey(dComp);
    const turnoDef =
      ctx.config?.reglas_turnos?.turnos_dias_sin_division?.[diaKey] ??
      ctx.config?.reglas_turnos?.turno_defecto_sin_division ??
      'M';

    const autoTrabajando = ctx.agentes.filter((a) => {
      if (!a.id) return false;
      const c = matriz[a.id]?.[dStr];
      return c && c.trabajaOrdinario && !c.esManual && c.origen === 'automatico';
    });

    const yaEnMDia = ctx.agentes.filter(
      (a) => a.id && matriz[a.id]?.[dStr]?.valor === 'M' && matriz[a.id]?.[dStr]?.origen !== 'automatico'
    ).length;
    const yaEnTDia = ctx.agentes.filter(
      (a) => a.id && matriz[a.id]?.[dStr]?.valor === 'T' && matriz[a.id]?.[dStr]?.origen !== 'automatico'
    ).length;

    if (autoTrabajando.length === 0) return;
    if (autoTrabajando.length < minAg) {
      let t = turnoDef;
      if (autoTrabajando.length === 1 && yaEnTDia === 0) {
        t = 'M';
      } else if ((yaEnMDia >= 1 && yaEnTDia === 0 && autoTrabajando.length >= 2) || fest || autoTrabajando.length >= 3) {
        t = 'T';
      }
      for (const a of autoTrabajando) {
        const prev = matriz[a.id!][dStr];
        matriz[a.id!][dStr] = {
          ...prev,
          valor: t,
          horasOrdinarias: getHorasTurnoEnDia(t, dComp, ctx.config),
        };
      }
    }
  };

  // Pasada 2: Garantía obligatoria de >=2 en Tarde (V/S/D) con libranza compensatoria (L-J)
  // y reparto equitativo de descansos de fin de semana entre todos los agentes.
  for (const dia of dias) {
    const dSem = dia.getDay();
    const esFindeVSD = dSem === 5 || dSem === 6 || dSem === 0;
    if (!esFindeVSD) continue;

    const fStr = toFechaISO(dia);
    if (getDiaSinServicioEnFecha(fStr, ctx.config)) continue;

    let agentesEnT = ctx.agentes.filter(
      (a) => a.id && matriz[a.id]?.[fStr]?.valor === 'T'
    ).length;

    if (agentesEnT >= 2) continue;

    // Candidatos que están libres por ciclo ese V/S/D (no manual, no baja/vacaciones, no L-V fijo)
    const getLibresElegibles = () =>
      ctx.agentes.filter((a) => {
        if (!a.id) return false;
        const c = matriz[a.id]?.[fStr];
        if (!c || c.esManual || c.valor !== 'L' || c.origen !== 'automatico') return false;
        if (a.trabaja_sabados_override === false || a.trabaja_domingos_override === false) {
          return false;
        }
        return true;
      });

    // Si había exactamente 1 dinámico en M (solo por estar 1 operativo) y hay al menos 1 libre elegible, lo pasamos a T
    if (agentesEnT === 0) {
      const dynEnM = ctx.agentes.filter(
        (a) =>
          a.id &&
          matriz[a.id]?.[fStr]?.valor === 'M' &&
          !matriz[a.id]?.[fStr]?.esManual &&
          matriz[a.id]?.[fStr]?.origen === 'automatico'
      );
      if (dynEnM.length === 1 && getLibresElegibles().length >= 1) {
        const agUnico = dynEnM[0];
        matriz[agUnico.id!][fStr] = {
          ...matriz[agUnico.id!][fStr],
          valor: 'T',
          horasOrdinarias: getHorasTurnoEnDia('T', dia, ctx.config),
          detalle: `${matriz[agUnico.id!][fStr].detalle} — Cobertura mínima fin de semana (T)`,
        };
        agentesEnT = 1;
      }
    }

    while (agentesEnT < 2) {
      const libres = getLibresElegibles();
      if (libres.length === 0) break;

      const conCompensacion = libres.map((a) => ({
        agente: a,
        diaComp: buscarDiaCompensatorioLJ(a.id!, dia),
      }));

      // Priorizar agentes que sí tienen un día L-J disponible para compensar la libranza,
      // y ordenar por equidad de fines de semana (más fines descansados / menos trabajados).
      conCompensacion.sort((x, y) => {
        const tieneCompX = x.diaComp ? 0 : 1;
        const tieneCompY = y.diaComp ? 0 : 1;
        if (tieneCompX !== tieneCompY) return tieneCompX - tieneCompY;

        const idX = x.agente.id!;
        const idY = y.agente.id!;
        return (
          (findeDescansados[idY] || 0) - (findeDescansados[idX] || 0) ||
          (findeTrabajados[idX] || 0) - (findeTrabajados[idY] || 0) ||
          (diasTrabajados[idX] || 0) - (diasTrabajados[idY] || 0) ||
          (x.agente.placa || '').localeCompare(y.agente.placa || '', undefined, {
            numeric: true,
          })
        );
      });

      const elegido = conCompensacion[0];
      const agId = elegido.agente.id!;

      matriz[agId][fStr] = {
        valor: 'T',
        origen: 'automatico',
        esManual: false,
        trabajaOrdinario: true,
        horasOrdinarias: getHorasTurnoEnDia('T', dia, ctx.config),
        detalle: 'Cobertura mínima fin de semana (≥2 en Tarde · reparto equitativo)',
      };
      findeTrabajados[agId] = (findeTrabajados[agId] || 0) + 1;
      findeDescansados[agId] = Math.max(0, (findeDescansados[agId] || 0) - 1);
      diasTrabajados[agId] = (diasTrabajados[agId] || 0) + 1;

      if (elegido.diaComp) {
        const compStr = toFechaISO(elegido.diaComp);
        matriz[agId][compStr] = {
          valor: 'L',
          origen: 'automatico',
          esManual: false,
          trabajaOrdinario: false,
          horasOrdinarias: 0,
          detalle: `Libranza compensatoria por cobertura fin de semana (${format(dia, 'dd/MM')})`,
        };
        diasTrabajados[agId] = Math.max(0, (diasTrabajados[agId] || 0) - 1);
        reajustarMTEnDia(elegido.diaComp);
      }

      agentesEnT += 1;
    }
  }

  return matriz;
}

export function calcularCosteExtra(
  agente: Agente,
  fInicio: Date,
  fFin: Date,
  config: ConfiguracionAnual | null
): number {
  if (!config) return 0;
  const tarifas = config.tarifas_extras?.[agente.categoria];
  if (!tarifas) return 0;

  let costeTotal = 0;
  let iter = new Date(fInicio.getTime());

  while (isAfter(fFin, iter)) {
    const hora = iter.getHours();
    const esNocturna = hora >= 22 || hora < 6;
    const fechaStr = format(iter, 'yyyy-MM-dd');
    const esFestivoDia =
      isWeekend(iter) || !!getFestivoEnFecha(fechaStr, config);

    let tarifaHora = 0;
    if (esFestivoDia) {
      tarifaHora = esNocturna ? tarifas.festivo_nocturna : tarifas.festivo_diurna;
    } else {
      tarifaHora = esNocturna
        ? tarifas.laborable_nocturna
        : tarifas.laborable_diurna;
    }

    const diffMs = fFin.getTime() - iter.getTime();
    let fraccionHora = 1;
    if (diffMs < 3600000) {
      fraccionHora = diffMs / 3600000;
      iter = new Date(fFin.getTime());
    } else {
      iter.setHours(iter.getHours() + 1);
    }

    costeTotal += tarifaHora * fraccionHora;
  }

  return costeTotal;
}

export function calcularContadoresPeriodo(
  fechaInicio: Date,
  fechaFin: Date,
  ctx: MotorContexto
): Record<string, ResumenContadoresAgente> {
  const dias = eachDayOfInterval({ start: fechaInicio, end: fechaFin });
  const inicioStr = toFechaISO(fechaInicio);
  const finStr = toFechaISO(fechaFin);

  const resumen: Record<string, ResumenContadoresAgente> = {};
  for (const ag of ctx.agentes) {
    if (!ag.id) continue;
    resumen[ag.id] = {
      diasM: 0,
      diasT: 0,
      diasN: 0,
      diasTrabajados: 0,
      horasOrdinarias: 0,
      apConsumidos: 0,
      apRestantes: ag.asuntos_propios_total ?? 6,
      vacacionesConsumidas: 0,
      vacacionesRestantes: ag.dias_vacaciones_total ?? 22,
      bajasIT: 0,
      comisionesCS: 0,
      excedenciasEX: 0,
      juiciosJ: 0,
      horasExtras: 0,
      costeExtras: 0,
      festivosTrabajados: [],
      festivosEnLibranza: [],
    };
  }

  const matricesPorMes = new Map<string, Record<string, Record<string, CeldaResuelta>>>();
  const getMatrizMes = (dia: Date) => {
    const ym = `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}`;
    let m = matricesPorMes.get(ym);
    if (!m) {
      m = resolverMesCompleto(dia, ctx);
      matricesPorMes.set(ym, m);
    }
    return m;
  };

  for (const dia of dias) {
    const fStr = toFechaISO(dia);
    const festivoHoy = getFestivoEnFecha(fStr, ctx.config);
    const matrizMes = getMatrizMes(dia);
    for (const ag of ctx.agentes) {
      if (!ag.id) continue;
      const r = resumen[ag.id];
      const celda = matrizMes[ag.id]?.[fStr];
      if (!r || !celda) continue;

      if (festivoHoy) {
        if (TURNOS_TRABAJO_ORDINARIO.has(celda.valor)) {
          r.festivosTrabajados.push({
            fecha: fStr,
            nombre: festivoHoy.nombre,
            turno: celda.valor,
          });
        } else if (celda.valor === 'L') {
          r.festivosEnLibranza.push({
            fecha: fStr,
            nombre: festivoHoy.nombre,
            turno: 'L',
          });
        }
      }

      switch (celda.valor) {
        case 'M':
          r.diasM += 1;
          r.diasTrabajados += 1;
          r.horasOrdinarias += celda.horasOrdinarias;
          break;
        case 'T':
          r.diasT += 1;
          r.diasTrabajados += 1;
          r.horasOrdinarias += celda.horasOrdinarias;
          break;
        case 'N':
          r.diasN += 1;
          r.diasTrabajados += 1;
          r.horasOrdinarias += celda.horasOrdinarias;
          break;
        case 'AP':
          r.apConsumidos += 1;
          break;
        case 'V':
          r.vacacionesConsumidas += 1;
          break;
        case 'IT':
          r.bajasIT += 1;
          break;
        case 'CS':
          r.comisionesCS += 1;
          break;
        case 'EX':
          r.excedenciasEX += 1;
          break;
        case 'J':
          r.juiciosJ += 1;
          break;
      }
    }
  }

  for (const ag of ctx.agentes) {
    if (!ag.id) continue;
    const r = resumen[ag.id];
    r.apRestantes = (ag.asuntos_propios_total ?? 6) - r.apConsumidos;
    r.vacacionesRestantes = (ag.dias_vacaciones_total ?? 22) - r.vacacionesConsumidas;
  }

  if (ctx.extras) {
    for (const ex of ctx.extras) {
      const fExStr = ex.fecha_inicio.slice(0, 10);
      if (fExStr >= inicioStr && fExStr <= finStr && resumen[ex.id_agente]) {
        resumen[ex.id_agente].horasExtras += ex.horas_totales || 0;
        resumen[ex.id_agente].costeExtras += ex.coste_calculado || 0;
      }
    }
  }

  return resumen;
}
