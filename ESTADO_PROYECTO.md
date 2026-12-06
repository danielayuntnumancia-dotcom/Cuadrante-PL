# Estado del Proyecto — Cuadrante-PL

**Última actualización:** 06/12/2026  
**Repositorio:** `https://github.com/danielayuntnumancia-dotcom/Cuadrante-PL` (`main`)  
**Producción Firebase:** `https://cuadrantepl.web.app` (Proyecto `cuadrantepl`)

---

## Logros de esta sesión

1. **Mejoras de UX, Edición Rápida, Ficha de Agente y Modularización (Fases A–F):**
   - **Toasts, Confirmaciones y Deshacer:** Creado `src/components/ui/feedback.tsx` y montado en `src/App.tsx`, sustituyendo todos los `alert()` / `confirm()` nativos en `Cuadrante.tsx`, `Simulador.tsx`, `Plantilla.tsx` y `Configuracion.tsx`, con botón **Deshacer** en ediciones manuales, restaurar mes y borrado de ausencias/extras.
   - **Edición rápida y multi-selección en cuadrícula:** Creado `src/components/cuadrante/EditorCeldas.tsx` con soporte para selección múltiple (`Shift + clic` o arrastre), barra flotante inferior, atajos de teclado (`M`, `T`, `N`, `L`, `V`, `Supr`, `Esc`) y resaltado de la columna **HOY**.
   - **Edición directa de Horas Extras y Ausencias:** Botón de edición inline en ausencias y servicios extraordinarios con recálculo automático de horas e importe `€`.
   - **Ficha completa del Agente:** Creado `src/components/plantilla/FichaAgenteModal.tsx` accesible desde **Plantilla** y **Cuadrante**, con balance anual en vivo e historial de extras, ausencias y períodos.
   - **Modularización:** Extraídos subcomponentes en `src/components/cuadrante/`, `src/components/plantilla/`, `src/components/configuracion/`, `src/components/simulador/` y `src/lib/cuadranteExports.ts`.
   - **Seguridad:** Endurecidas `firestore.rules` y `ProtectedRoute` (`src/lib/authConfig.ts`, `src/App.tsx`) para permitir el acceso exclusivamente a `daniel.ayuntnumancia@gmail.com`.

2. **Ciclos Compuestos Plurisemanales y Selector de Ciclo Activo:**
   - Extendido `DefinicionCiclo` en `src/types/index.ts` (`type: 'simple' | 'compound'`, `pattern?: (0 | 1)[]`) y la proyección en `src/lib/scheduleEngine.ts`.
   - Creado `src/components/ciclos/EditorCicloCompuesto.tsx` dentro de `GestorCiclos.tsx` con presets (`Q3`, `Q5`, `3-2/3-2/2-2`, `4-2/4-3`), constructor por tramos, cuadrícula semanal editable de 7 columnas y resumen anual en vivo.
   - Añadido indicador y selector de ciclo activo en `Cuadrante.tsx` / `ModalCambioCiclo.tsx` y botón de activación en `Configuracion.tsx`, asegurando la continuidad entre diciembre y enero (`isInversionCicloActivaEnFecha`).

3. **Reglas Operativas de Cobertura y Equidad en `scheduleEngine.ts`:**
   - Garantía obligatoria de al menos **2 agentes en turno de Tarde (`T`) los viernes, sábados y domingos (`V/S/D`)**, con **libranza compensatoria automática entre lunes y jueves (`L–J`)** y reparto equitativo de descansos de fin de semana entre todos los agentes.
   - Unificado `calcularContadoresPeriodo` con `resolverMesCompleto` para que Simulador, Resumen, Plantilla y Ficha coincidan al 100 % con el cuadrante mensual.
   - Priorización de turno de Tarde cuando el turno de Mañana ya está cubierto (p. ej. por el Jefe de Policía) y la Tarde está vacía.

4. **Exportación Estilizada PDF y Excel (`xlsx-js-style`) + Selector de Año:**
   - Rediseñado `src/lib/cuadranteExports.ts` con título centrado, doble cabecera azul marino/rojo en festivos, columnas de festivos enmarcadas en rojo, paleta pastel de impresión y leyenda inferior con horarios reales.
   - Añadido `ModalExportar.tsx` para elegir **meses del año** (cada mes en hoja/página separada) y activar/desactivar **columnas de resumen** (`Mes M/T`, `H. Ord.`, `AP Disp.`, `Vac.`, `Extras`).
   - Añadida exportación PDF y Excel del **Desglose Individual por Efectivo** en `Dashboard.tsx` y unificado su selector de años.

5. **Verificación y Despliegue en Firebase:**
   - `npm run lint` (`tsc --noEmit`) y `npm run build` completados sin errores.
   - Desplegadas `firestore.rules` y Hosting (`dist/`) en `https://cuadrantepl.web.app`.

---

## Tareas pendientes para la próxima

- Validar en producción (`https://cuadrantepl.web.app`) el flujo diario con datos reales (especialmente ciclos `Q3`/`Q5`, exportaciones multi-mes y acceso autenticado).
- *(Opcional)* Valorar dividir el bundle JS (`code-splitting` en Vite) si se desea reducir la advertencia de tamaño de chunk en `npm run build`.
- *(Opcional)* Añadir un segundo correo autorizado en `firestore.rules` y `src/lib/authConfig.ts` únicamente si Jefatura necesitara otra cuenta de acceso.
