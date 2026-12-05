# Lista de Tareas (Cuadrante-PL)

## Fase 1: Motor Único, Control Manual en Cuadrante y Servidor Local
- [x] Crear `SPEC.md` y `AGENTS.md` con las reglas operativas confirmadas.
- [x] **Tarea 1.1:** Ampliar contratos en `src/types/index.ts` (`RegimenTurno`, `regimen_turno`, `exento_cambio_ciclo`, `dias_vacaciones_total`).
- [x] **Tarea 1.2:** Implementar `src/lib/scheduleEngine.ts` con los 5 niveles de prioridad, Jefe L-V Mañana, conciliación familiar, cobertura estival, días sin servicio y contadores.
- [x] **Tarea 1.3:** Actualizar `src/pages/Cuadrante.tsx` para usar `scheduleEngine`, mostrar turnos manuales/importados, habilitar edición manual (celda o rango) + borrado de ausencias/extras, mostrar contadores por agente y unificar exportaciones (Excel, PDF, Sheets).
- [x] **Tarea 1.4:** Verificar `npm run lint` sin errores propios y levantar `npm run dev` en `http://localhost:3000`.

### Checkpoint Fase 1
- [x] `tsc --noEmit` limpio en todos los módulos modificados/creados
- [x] `http://localhost:3000` accesible y operativo para revisión del usuario

---

## Fase 2: Gestión de Grupos, Turno L-V Libre, Conciliación y Simulador
- [x] **Tarea 2.1:** Añadir CRUD de Grupos Policiales (`nombre`, `patron_inicio`) y eliminar creación automática de datos demo en `Plantilla.tsx`.
- [x] **Tarea 2.2:** Añadir en `Plantilla.tsx` selectores libres para cualquier agente: `regimen_turno` (`7x7 Grupo` / `Fijo L-V Mañana` / `Fijo L-V Tarde`), botón `exento_cambio_ciclo` (semanas fijas en uno o varios agentes) y saldos anuales.
- [x] **Tarea 2.3:** Añadir opción "Sin bloque mensual fijo" en vacaciones de grupo (`Configuracion.tsx`) y crear el módulo `Simulador.tsx` para preparar calendarios futuros (2027) o ensayar cambios en el año vigente.

### Checkpoint Fase 2
- [x] Revisión inicial del usuario en `http://localhost:3000`
- [x] **Tarea 2.4:** Implementar Catálogo Unificado de Ciclos Editables (`7x7`, `Fijo Mañana`, `Fijo Tarde` + creación libre con festivos/fines de semana) y las 4 situaciones especiales individuales por agente (turno fijo M/T en 7x7, asignaciones temporales por fecha, exenciones individuales de festivos/finde e inicio de ciclo propio).

---

## Fase 3: Saldos Anuales e Informe de Horas Extras (Intervención)
- [x] **Tarea 3.1:** Actualizar `src/pages/Dashboard.tsx` con contadores anuales exactos (`AP`, `Vacaciones`, `Bajas`, desglose de `Horas Extras y €` exportable a Excel para Intervención).
- [x] **Tarea 3.2:** Limpiar tipado en `google-workspace.ts` y verificar `tsc --noEmit` con `0` errores globales.

---

## Fase 4: Seguridad Firestore y Despliegue a Producción (Solo tras OK en Localhost)
- [ ] **Tarea 4.1:** Restringir `firestore.rules` al correo de Google autorizado por el usuario.
- [ ] **Tarea 4.2:** Ejecutar `npm run build` y `firebase deploy`.
