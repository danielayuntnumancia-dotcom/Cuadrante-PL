# Plan de Implementación: Reparación Integral y Panel de Control Total (Cuadrante-PL)

## Resumen Ejecutivo
Unificar toda la lógica dispersa e incompleta de turnos en un único motor puro (`src/lib/scheduleEngine.ts`) que implemente la jerarquía estricta de 5 niveles definida en `SPEC.md`, soporte al Oficial-Jefe en turno fijo L-V Mañana completando binomios 2M/2T, soporte exención individual de cambio de ciclo (conciliación familiar), respete todas las reglas de `Configuracion.tsx` y `Plantilla.tsx`, y ofrezca control manual total por celda/rango verificable en `http://localhost:3000` antes de desplegar a Firebase.

## Decisiones de Arquitectura
1. **Fuente Única de Verdad (`src/lib/scheduleEngine.ts`):** Cero lógica duplicada en vistas o exportadores. `Cuadrante.tsx`, `Plantilla.tsx`, `Dashboard.tsx`, Excel, PDF y Google Sheets consumen el mismo resultado resuelto día a día.
2. **Resolución por Día Completo (`resolverDia`):** Como el reparto `M`/`T` depende de cuántos efectivos operativos trabajan realmente cada fecha (incluyendo Jefe L-V y agentes exentos de cambio de ciclo, y descontando bajas/ausencias/manuales), el motor evalúa primero las disponibilidades de toda la plantilla en la fecha `D` y luego reparte `M` y `T`.
3. **Aritmética de Calendario sin Errores DST:** Uso exclusivo de `differenceInCalendarDays` sobre cadenas `YYYY-MM-DD` locales para evitar desfases de 1 día en los cambios de hora de marzo y octubre.
4. **Validación Local Primero:** Servidor `npm run dev` en `http://localhost:3000`; prohibido `firebase deploy` hasta confirmación final del usuario.

## Fases de Trabajo
- **Fase 1:** Contratos de tipos (`src/types/index.ts`), motor central (`src/lib/scheduleEngine.ts`), conexión completa en `Cuadrante.tsx` (edición manual celda/rango, borrado de ausencias/extras, contadores mensuales por fila, exportaciones idénticas) y servidor `localhost:3000`.
- **Fase 2:** Gestión completa de Grupos (`patron_inicio`, crear/renombrar/eliminar, eliminar creación demo automática), selector de Régimen (`7x7 Grupo` vs `Fijo L-V Mañana`) y casilla `Exento de cambio de ciclo` + cupo de Vacaciones en `Plantilla.tsx` y `Configuracion.tsx`.
- **Fase 3:** Panel de saldos anuales reales (`AP`, `Vacaciones`, `Bajas`, informe de `Horas Extras / €` para Intervención) en `Dashboard.tsx` y `Plantilla.tsx`, más suite de tests del motor.
- **Fase 4:** Blindaje de `firestore.rules` con lista blanca del correo administrador, `npm run build` y `firebase deploy` tras validación del usuario en `localhost:3000`.

## Riesgos y Mitigación
| Riesgo | Impacto | Mitigación |
|---|---|---|
| Datos existentes en Firestore sin nuevos campos (`regimen_turno`, `exento_cambio_ciclo`) | Medio | Valores por defecto retrocompatibles (`'7x7_grupo'`, `false`, `22` días). |
| Desfase horario UTC vs Local al parsear fechas | Alto | Formateo local `YYYY-MM-DD` y `differenceInCalendarDays`. |
| Cambios en producción antes de verificar | Alto | Probar exclusivamente en `http://localhost:3000` hasta orden explícita de despliegue. |
