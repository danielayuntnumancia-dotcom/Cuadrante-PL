# AGENTS.md — Guía de Contexto Rápido (Cuadrante-PL)

> **Instrucción para el Agente:** Lee este archivo y `SPEC.md` al inicio de cada sesión (junto con `.git/config` y `.firebaserc`). Contienen la verdad operativa completa del proyecto para evitar releer archivos gigantes innecesariamente.

## 1. Identidad del Proyecto
- **Repositorio:** `https://github.com/danielayuntnumancia-dotcom/Cuadrante-PL`
- **Firebase Project ID:** `cuadrantepl` (Hosting en `dist`, Firestore con reglas en `firestore.rules`)
- **Propósito:** Panel de control de uso exclusivo de Jefatura para gestionar el cuadrante anual 7x7 de la Policía Local, con soporte para Oficial-Jefe fijo L-V Mañana, exención individual de cambio de ciclo (conciliación familiar), cobertura estival, overrides manuales/Excel y control de saldos (`AP`, `V`, `IT/CS/EX/J` y coste `€` de Horas Extraordinarias).

## 2. Flujo de Trabajo Obligatorio
1. **Confirmación Previa Estricta:** Explicar siempre qué archivos exactos se van a crear/modificar y qué comandos exactos se van a ejecutar; esperar confirmación explícita del usuario antes de actuar.
2. **Validación en Localhost Primero:** Todo cambio funcional o visual se verifica primero levantando `npm run dev` en `http://localhost:3000`. **PROHIBIDO ejecutar `firebase deploy`** hasta que el usuario confirme en `localhost` que todo funciona como necesita.
3. **Motor Centralizado (`src/lib/scheduleEngine.ts`):** Toda la lógica de "¿quién trabaja hoy?", "¿qué turno M/T lleva?", "¿está de baja/vacaciones/manual?" y el cálculo de contadores debe vivir en un único módulo puro y testeado, consumido tanto por `Cuadrante.tsx` como por `Dashboard.tsx`, `Plantilla.tsx` y los exportadores (Excel, PDF, Sheets).

## 3. Estándares de UI y Código
- **Componentes:** Catálogo `shadcn/ui` (`src/components/ui/`) sobre Tailwind CSS 4. Evitar modales/controles HTML ad-hoc cuando exista equivalente en `shadcn/ui`.
- **Iconos:** Exclusivamente `lucide-react`.
- **Diseño:** Modo oscuro accesible (contraste WCAG), denso y limpio orientado a panel de control policial.
- **Tamaño de archivos:** Mantener componentes enfocados y modulares (evitar vistas monolíticas > 500–800 líneas extrayendo subcomponentes y helpers).

## 4. Comandos Clave
- `npm run dev` — Servidor local en `http://localhost:3000` *(en Windows requiere ejecutarse fuera del sandbox si el usuario debe abrirlo desde su navegador)*.
- `npm run lint` — Chequeo estático TypeScript (`tsc --noEmit`).
- `npm run build` — Build de producción en `dist/`.

## 5. Mapa de Colecciones Firestore
- `grupos`: `{ nombre, patron_inicio, fecha_cambio_ciclo?, cambio_ciclo_activo?, rotacion_mt_invertida?, vigencias? }`
- `agentes`: `{ nombre, placa, id_grupo, categoria, regimen_turno?, exento_cambio_ciclo?, asuntos_propios_total, dias_vacaciones_total?, periodos_estado? }`
- `configuracion/anual`: `ConfiguracionAnual` (horarios M/T/N, 14 festivos, días/rangos sin servicio, reglas M/T `<4` y `≥4`, plan vacaciones y coberturas, matriz tarifas extras).
- `turnos_importados`: `{ id_agente, mes_anio: 'YYYY-MM', turnos: Record<'DD', string> }` (almacena tanto importaciones Excel como ediciones manuales de Nivel 1).
- `ausencias_justificadas`: `{ id_agente, fecha_inicio, fecha_fin, tipo: 'IT'|'CS'|'EX'|'AP'|'J'|'V', computa_horas, motivo? }`
- `servicios_extraordinarios`: `{ id_agente, fecha_inicio, fecha_fin, horas_totales, motivo, coste_calculado }`
