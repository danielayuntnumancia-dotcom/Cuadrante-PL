# SPEC: Cuadrante Policial (Cuadrante-PL)

## 1. Objetivo y Alcance
Panel de control integral para la planificación, ajuste diario, control de saldos e informes económicos del cuadrante anual de la Policía Local (Ayuntamiento de Numancia de la Sagra).

- **Usuario:** Administrador único (Jefatura), autenticado mediante Google Auth. La plantilla recibe los cuadrantes exportados (PDF, Excel, Google Sheets).
- **Principio Rector:** **Reglas generales automáticas + Control manual total.** Ningún parámetro de Configuración o Plantilla puede ser decorativo: todo cambio se refleja de inmediato en el motor de cálculo, contadores y exportaciones.
- **Fuera de alcance:** Portal de autogestión para agentes, solicitudes de permisos multiusuario o turno ordinario fijo de Noche (las noches se gestionan mediante horas extraordinarias o asignaciones manuales puntuales).

---

## 2. Reglas de Negocio del Motor Único (`scheduleEngine`)

### 2.1 Gestión de Grupos y Plantilla
1. **Grupos Policiales (`grupos`):**
   - El sistema debe permitir crear, renombrar, editar `patron_inicio` (fecha inicio de los 7 días de trabajo del ciclo 7x7) y eliminar grupos sin inyectar datos demo automáticos.
   - **Prioridad absoluta al grupo asignado (`id_grupo`)** en la ficha de cada agente.
2. **Catálogo Unificado de Ciclos Editables (`catalogo_ciclos`) y Situaciones Especiales por Agente:**
   - **Catálogo de Ciclos (`DefinicionCiclo`)**: Incluye de serie los 3 ciclos base **100% editables** (`Ciclo 7x7 Grupo`, `Fijo de Mañana`, `Fijo de Tarde`) y permite crear cualquier ciclo adicional (`6x6`, `5x5`, `4x4`, `6x4`, `Q5`, secuencias personalizadas, fines de semana, etc.).
   - En cualquier ciclo (existente o nuevo) se puede editar su cadencia (`bloques X×Y`, `días de la semana L..D` o `secuencia día a día`), el turno asignado (`AUTO M/T`, `M`, `T`, `N`), si **trabaja festivos oficiales**, si **trabaja sábados/domingos** y si **suma efectivo al reparto M/T (`≥ 4`)**.
   - **Situaciones Especiales Individuales por Agente:**
     - Selección libre de cualquier ciclo del catálogo o seguimiento del ciclo de su grupo.
     - **Exención de Cambio de Ciclo (`exento_cambio_ciclo`)** en uno o varios agentes (mantiene semanas fijas).
     - **Bloqueo individual de turno (`turno_fijo_preferente`: `'AUTO' | 'M' | 'T' | 'N'`)** para conciliación o segunda actividad dentro de un ciclo 7x7, compensando automáticamente los turnos del resto de compañeros.
     - **Exenciones individuales de festivos, sábados y domingos**, y **fecha de inicio de ciclo individual opcional** (`patron_inicio_individual`).
     - **Asignaciones Temporales por Fechas (`asignaciones_temporales`)**: Cambios de grupo (permutas), de ciclo o de turno acotados entre `fecha_desde` y `fecha_hasta` para no alterar meses históricos anteriores.

### 2.3 Módulo Simulador de Calendarios (`simulaciones`)
- Entorno aislado en memoria y persistido en la colección `simulaciones` de Firestore que **nunca modifica los datos vigentes** hasta que el administrador pulse expresamente *Aplicar al Cuadrante Oficial*.
- Permite clonar la plantilla/reglas actuales para preparar años futuros (ej. 2027) o ensayar cambios en el año en curso (reasignar grupos, probar quién lleva `fijo_lv_manana`/`fijo_lv_tarde`, quién lleva `exento_cambio_ciclo`, fechas `patron_inicio`, cambios de ciclo, vigencias, reglas `<4`/`≥4`, vacaciones y ajustes manuales), visualizando contadores anuales de equilibrio (`M`, `T`, horas, `V`) y exportando el borrador a PDF o Excel.

### 2.2 Jerarquía Estricta de Resolución por Celda (Prioridad 1 a 5)
Para cada `(agente, fecha)`, el estado se resuelve en este orden exacto (el primer nivel que aplique gana):

1. **Nivel 1 — Cambio Manual Puntual / Importación Excel (`turnos_importados`)**:
   - Si existe un valor manual/importado (`M`, `T`, `N`, `L`, `V`, `AP`, `IT`, `CS`, `EX`, `J`, `SS`, etc.), prevalece sobre cualquier regla automática **únicamente sobre la casilla de ese efectivo**, sin desplazar ni alterar el turno automático de sus compañeros ese día.
   - En la interfaz muestra un indicador sutil de "forzado manual" y permite **restaurar al cálculo automático** borrando el valor manual (por celda o rango de fechas).
2. **Nivel 2 — Situación Administrativa (`periodos_estado`) y Ausencias (`ausencias_justificadas`)**:
   - Evalúa dinámicamente `getEstadoAgenteEnFecha` (`Baja Médica` → `IT`, `Comisión de Servicio` → `CS`, `Excedencia` → `EX`) y los registros de `ausencias_justificadas` (`IT`, `CS`, `EX`, `AP`, `J`, `V`).
   - **Impacto operativo automático:** Todo agente con ausencia o baja activa en la fecha `D` **no cuenta como efectivo operativo** en `D`, reajustando al instante el reparto `M`/`T` del resto de compañeros.
3. **Nivel 3 — Fechas o Rangos sin Servicio Ordinario (`dias_sin_servicio_detallados`)**:
   - Suspende el turno ordinario automático en ese día o intervalo de fechas (ej. Fiestas Patronales, Nochevieja), pintando estado `SS` (Sin Servicio Ordinario) con su motivo, listo para cubrirse con servicios extraordinarios o asignaciones manuales de Nivel 1.
4. **Nivel 4 — Plan de Vacaciones de Verano por Grupo (`plan_vacaciones`) y Cobertura**:
   - Los agentes cuyo grupo esté en su período vacacional asignado reciben `V` (salvo situación prevalente de Nivel 1 o 2, o que tengan vacaciones individuales distintas).
   - **Cobertura del grupo operativo:** Si otro grupo está de vacaciones y `division_semanal_vacaciones` está activa:
     - Con `≥ min_agentes_division_mt` operativos: se divide entre **Pareja 1 (Semanas 1 y 3)** y **Pareja 2 (Semanas 2 y 4)** con los turnos configurados.
     - Con `< min_agentes_division_mt` operativos: trabajan juntos en su semana natural con `turno_grupo_reducido`.
5. **Nivel 5 — Cálculo Automático Diario 7x7 + Reparto Dinámico `M` / `T` con Jefe**:
   - Se calcula el conjunto real de **efectivos operativos que trabajan en la fecha `D`**:
     - Agentes `7x7_grupo` en día de trabajo (aplicando vigencias/cambio de ciclo solo si `!agente.exento_cambio_ciclo`) + agentes `fijo_lv_manana` si `D` es Lunes-Viernes no festivo, excluyendo ausentes/bajas/vacaciones (Niveles 2-4).
   - **Si total operativos en `D` `≥ min_agentes_division_mt` (por defecto 4)**:
     - Se divide el servicio para garantizar patrullas equilibradas (`M` y `T`, mínimo binomio 2+2 cuando hay 4 efectivos).
     - Los efectivos `fijo_lv_manana` (Jefe) ocupan plaza fija en `M`.
     - Los agentes `7x7_grupo` operativos completan las plazas restantes de `M` y `T` (ej. de L-V con Jefe + 3 agentes = 4 efectivos: Jefe + 1 agente en `M` [total 2] y 2 agentes en `T` [total 2]), **rotando equitativamente cada ciclo de 14 días** (y respetando `rotacion_mt_invertida`) para repartir mañanas y tardes entre todos los integrantes del grupo.
   - **Si total operativos en `D` `< min_agentes_division_mt` (ej. Sábado, Domingo o Festivo sin el apoyo L-V)**:
     - **1 único efectivo (cualquier día, incluido festivo, sábado o domingo):** su turno será siempre **Mañana (`M`)** *(mínimo 2 efectivos para turno de tarde o noche)*.
     - **2 o 3 efectivos en festivo, sábado o domingo:** trabajan juntos en **Tarde (`T`)**.
     - **3 efectivos en laborable (L-V no festivo):** trabajan juntos en **Tarde (`T`)** *(nunca 3 en Mañana)*.
     - **2 efectivos en laborable (L-V no festivo):** se usa `reglas_turnos.turnos_dias_sin_division[diaSemana]`.

---

## 3. Contadores, Informes y Exportaciones
- **Saldos Anuales por Agente (filtrados por el año visualizado):**
  - **Asuntos Propios (`AP`):** Días consumidos (contando cada día natural/efectivo del rango o celdas `AP`), total anual (`asuntos_propios_total`, por defecto 6) y saldo disponible.
  - **Vacaciones (`V`):** Total de días de vacaciones computados en el año (`dias_vacaciones_total` configurable por agente, ej. 22 días hábiles o mes natural, mostrando días marcados con `V`).
  - **Bajas y Permisos (`IT`, `CS`, `EX`, `J`):** Días acumulados por tipo.
  - **Control de Festivos Oficiales:** Listado exacto por agente de los días festivos trabajados (`M`, `T`, `N`) y de los festivos que han coincidido con su libranza semanal (`L`).
  - **Horas Extraordinarias (`servicios_extraordinarios`):** Horas totales y coste (€) desglosado por agente (mensual en Cuadrante y anual en Plantilla y Resumen) según matriz de tarifas (diurna/nocturna 22:00–06:00, laborable vs festivo/fin de semana) listo para Intervención.
- **Fuente Única en Exportaciones:** El motor `scheduleEngine` alimenta por igual la tabla visual de `Cuadrante`, la exportación **Excel**, **PDF** y **Google Sheets**.
- **Configuración Multi-Año (`configuracion/anual` y `configuracion/anual_{año}`):** Permite preparar años futuros (ej. 2027: 14 festivos, días sin servicio, vacaciones, horarios y tarifas) de forma independiente sin alterar el año vigente. Tanto el Cuadrante como el Resumen y el Simulador cargan automáticamente la configuración del año correspondiente si existe.

---

## 4. Stack Tecnológico, Comandos y Estructura
- **Stack:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, componentes `shadcn/ui` (`@radix-ui/*`), iconos `lucide-react`, `date-fns`, Firebase 12 (Auth + Firestore), `xlsx`, `jspdf` + `jspdf-autotable`.
- **Comandos:**
  - Desarrollo local: `npm run dev` (`http://localhost:3000`)
  - Verificación de tipos: `npm run lint` (`tsc --noEmit`)
  - Compilación producción: `npm run build` (`vite build`)
  - Tests unitarios (motor de turnos): `npm test` (Vitest)
- **Estructura objetivo:**
  - `src/types/index.ts` → Contratos de datos tipados.
  - `src/lib/scheduleEngine.ts` → Motor puro y determinista de resolución de turnos y contadores (0 dependencias de React/Firebase).
  - `src/lib/__tests__/scheduleEngine.test.ts` → Suite de tests de todos los casos operativos (Jefe L-V, <4 S-D, bajas, conciliación, verano, manual).
  - `src/components/ui/` → Componentes reutilizables `shadcn/ui`.
  - `src/pages/` → Vistas modulares (`Dashboard`, `Cuadrante`, `Plantilla`, `Configuracion`).

---

## 5. Estrategia de Verificación y Límites (Boundaries)
- **Siempre:** Verificar `npm run lint`, pasar tests del motor y **probar en `http://localhost:3000`** antes de tocar producción.
- **Preguntar siempre antes (Regla Global):** Cualquier creación/edición de archivos, ejecución de comandos en terminal, cambios de esquema o despliegue a Firebase (`firebase deploy`).
- **Nunca:** Desplegar a Firebase sin validación previa del usuario en `localhost`, introducir datos demo sin permiso, dejar reglas de Firestore abiertas a correos no autorizados o duplicar lógica de turnos fuera de `scheduleEngine.ts`.

---

## 6. Criterios de Éxito Verificables
- [ ] El motor resuelve idénticamente en UI, Excel, PDF y Sheets los 5 niveles de prioridad.
- [ ] Con Jefe (`fijo_lv_manana`) + 3 agentes activos en un grupo: L-V asigna 2 `M` (Jefe + 1 agente rotatorio) y 2 `T`; S-D asigna a los 3 agentes juntos el turno de día sin división.
- [ ] Si 1 de esos 3 agentes entra en Baja (`IT`) en Plantilla, de L-V bajan a 3 efectivos totales y dejan de dividirse automáticamente.
- [ ] Un agente marcado con `exento_cambio_ciclo` mantiene sus semanas pares tras el cambio de ciclo de agosto y computa con el grupo con el que coincide trabajando.
- [ ] Desde el Cuadrante se puede forzar/limpiar manualmente cualquier celda o rango de fechas, gestionar ausencias y horas extras, y consultar saldos reales de `AP`, `V` y `€` de extras.
- [ ] `firestore.rules` restringe lectura/escritura exclusivamente al correo administrador autorizado.
