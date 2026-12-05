# Estado del Proyecto - Cuadrante PL

## Logros de esta sesión
- **Documentación y Contexto Persistente (`SPEC.md`, `AGENTS.md`, `tasks/plan.md`, `tasks/todo.md`)**: Documentadas todas las reglas operativas reales de Jefatura, jerarquía de 5 niveles y arquitectura del motor único.
- **Motor Único Centralizado (`src/lib/scheduleEngine.ts`)**:
  - Jerarquía estricta de 5 niveles: Nivel 1 (Edición manual/Excel aislada por casilla sin mover turnos de compañeros) → Nivel 2 (Bajas/Comisiones/Excedencias de Plantilla y Ausencias) → Nivel 3 (Días/rangos sin servicio) → Nivel 4 (Vacaciones de verano y cobertura) → Nivel 5 (Ciclo base + reparto dinámico M/T).
  - Regla de 3 efectivos sin división (y festivos, sábados y domingos `< 4` efectivos): siempre en turno de **Tarde (`T`)**, nunca 3 en Mañana.
  - Cálculo de horas ordinarias, horas extras (`h` y `€`) y **Control de Festivos Oficiales** (trabajados vs. coincidentes con libranza semanal).
- **Catálogo Unificado de Ciclos Editables (`src/components/GestorCiclos.tsx`)**: Edición completa de los ciclos base (`Ciclo 7x7 Policial`, `Fijo de Mañana`, `Fijo de Tarde` — festivos, sábados, domingos, cómputo M/T) y creación libre de nuevos ciclos (`6x4` AUTO, `6x6`, `5x5`, `4x4`, `Q5`, secuencias).
- **Plantilla y Situaciones Especiales (`src/pages/Plantilla.tsx`)**: CRUD completo de Grupos Policiales, asignación libre de ciclo y turno preferente (`M`/`T`/`N`) por efectivo, exención individual de cambio de ciclo (`Semanas Fijas`), overrides individuales de festivos/fines de semana, asignaciones temporales acotadas por fechas, saldos anuales y columna de **Extras anuales (`h / €`)**.
- **Laboratorio de Simulaciones (`src/pages/Simulador.tsx`)**: Entorno aislado en Firestore (`simulaciones`) para preparar calendarios futuros (ej. 2027) con botón **Contraponer Grupos (Sin Huecos)**, fila de cobertura diaria `M/T` y horas ordinarias mensuales.
- **Panel Resumen (`src/pages/Dashboard.tsx`) y Cuadrante (`src/pages/Cuadrante.tsx`)**: Vista limpia centrada en el desglose anual por efectivo, control de festivos trabajados vs. en libranza con scroll completo, exportación para Intervención, menú lateral plegable y `H. Ord.` / `Extras Mes (h/€)`.

## Tareas pendientes para la próxima sesión
1. **Optimización visual del apartado Simulador (`src/pages/Simulador.tsx`)**: Compactar bloques y aprovechar mejor el ancho/alto de pantalla en las sub-pestañas de reglas y cuadrante simulado.
2. **Seguridad en Firestore (`firestore.rules`)**: Restringir lectura y escritura exclusivamente al correo administrador autorizado.
3. **Despliegue a Producción (`firebase deploy`)**: Compilar (`npm run build`) y publicar en Firebase Hosting una vez validados todos los ajustes en `localhost:3000`.
