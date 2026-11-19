---
ubicacion: taller
nombre: El taller
seccion: Cómo trabajo con IA
bajada: 'Uso agentes de código para acelerar el desarrollo, con specs claras, revisión de cada PR y tests y CI antes de producción.'
orden: 8
---

Los agentes de código son mi forma de trabajar, no mi profesión. La diferencia está en cómo:

1. **Contexto antes que código.** Brief de producto, guía de desarrollo y un archivo de reglas para los agentes (AGENTS.md) con lo no negociable: arquitectura por features, seguridad multi-tenant, testing.
2. **Tareas bien detalladas.** Cada una con alcance, criterios de aceptación y lo que no hay que tocar, para que el agente pueda trabajar solo.
3. **Varios agentes a la vez.** Cada uno en su git worktree y su rama, con una tarea independiente; yo orquesto y destrabo.
4. **Verificar, corregir, revisar.** Lint, typecheck, tests y gates de CI; después reviso cada PR y corrijo antes de mergear.
5. **Memoria del proyecto.** Las decisiones quedan escritas, así el próximo agente no las rehace.
6. **Las herramientas también las armo yo.** Servidores MCP propios, Supabase con RLS y migraciones, CI y crons configurados de cero.
