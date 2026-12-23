---
name: spec-driven-development
description: >
  Aplica Spec-Driven Development (SDD) en proyectos de software. Utilizar
  cuando se solicite una funcionalidad nueva, un cambio importante o una
  refactorización que requiera requisitos, diseño, tareas e implementación
  verificable. Primero define y valida la especificación; después planifica,
  implementa y prueba los cambios.
---

# Spec-Driven Development

## 1. Objetivo

Desarrollar software a partir de especificaciones claras y verificables.
Evitar comenzar a programar con requisitos ambiguos o improvisados.

Principio: primero definir qué se construirá y cómo se comprobará; después
decidir cómo implementarlo y escribir el código.

## 2. Cuándo utilizar esta Skill

Activarla cuando se solicite:
- Una funcionalidad nueva.
- Un cambio que afecte varios archivos o sistemas.
- Una mejora importante de una funcionalidad existente.
- Una refactorización con impacto relevante.
- Un proyecto que necesite planificación y validación.

Para cambios pequeños y evidentes, no crear documentación innecesaria.
Aplicar el proceso proporcional al tamaño y riesgo del cambio.

## 3. Estructura de especificaciones

Guardar las especificaciones en `specs/<nombre-de-la-funcionalidad>/`.

Crear, según corresponda:

- `requirements.md`: problema, objetivos, alcance, reglas y criterios de aceptación.
- `design.md`: solución técnica, arquitectura, archivos o módulos afectados,
  datos, dependencias y riesgos.
- `tasks.md`: tareas pequeñas, ordenadas y comprobables.

No asumir que estas carpetas o archivos ya existen. Revisar el repositorio
y respetar su organización. Si el proyecto utiliza otra convención, seguirla.

## 4. Flujo obligatorio

### Fase 1: Inspeccionar

1. Revisar la estructura y tecnologías del proyecto.
2. Leer la documentación y el código relacionados.
3. Revisar `git status` y los cambios existentes.
4. Identificar pruebas, convenciones y limitaciones.
5. No sobrescribir ni descartar cambios del usuario.

### Fase 2: Definir requisitos

Documentar:
- Problema que se quiere resolver.
- Objetivo y resultado esperado.
- Alcance: qué se incluye y qué queda fuera.
- Comportamientos y reglas del sistema.
- Restricciones y casos límite.
- Criterios de aceptación verificables.

Si falta información que pueda cambiar significativamente la solución,
hacer una pregunta concreta. No inventar requisitos.

### Fase 3: Revisar la especificación

Comprobar que los requisitos sean claros, coherentes, completos y comprobables.
Detectar contradicciones, ambigüedades y requisitos fuera de alcance.

Presentar la especificación al usuario cuando el cambio sea importante.
No comenzar la implementación de una funcionalidad grande si sus requisitos
esenciales siguen sin estar definidos.

### Fase 4: Diseñar la solución

Describir:
- Componentes y módulos involucrados.
- Cómo se relacionan con el sistema actual.
- Archivos que probablemente se modificarán o crearán.
- Flujo de datos y comportamiento.
- Alternativas relevantes y decisión técnica.
- Riesgos, compatibilidad y estrategia de pruebas.

Respetar la arquitectura existente. No proponer una reescritura completa
si una modificación localizada resuelve el problema.

### Fase 5: Dividir en tareas

Crear `tasks.md` con tareas:
- Pequeñas, ordenadas y concretas.
- Vinculadas a uno o más requisitos.
- Con un resultado comprobable.
- Con pruebas asociadas cuando corresponda.

Indicar dependencias entre tareas. Evitar tareas vagas como «mejorar todo».

### Fase 6: Implementar

1. Ejecutar las tareas en el orden definido.
2. Trabajar en cambios pequeños y comprensibles.
3. Seguir las convenciones del proyecto.
4. No añadir funcionalidades que no estén en el alcance.
5. Explicar decisiones importantes y señalar cambios inesperados.
6. Actualizar `tasks.md` conforme se completen las tareas.

Si durante la implementación aparece un requisito nuevo o cambia el alcance,
detener esa parte, actualizar los documentos afectados y explicar el impacto
antes de continuar.

### Fase 7: Verificar

1. Crear o actualizar pruebas para los criterios de aceptación.
2. Ejecutar primero las pruebas relacionadas.
3. Ejecutar las pruebas generales disponibles cuando sea viable.
4. Revisar errores, regresiones y efectos secundarios.
5. Comprobar cada criterio de aceptación contra el comportamiento real.

No modificar ni eliminar pruebas únicamente para conseguir que pasen.
No afirmar que una prueba se ejecutó si no se ejecutó.
Si no existe infraestructura de pruebas adecuada, indicarlo y proponer
una comprobación alternativa sin presentarla como test automatizado.

### Fase 8: Cerrar y documentar

Antes de finalizar:
- Confirmar qué requisitos se cumplieron.
- Marcar las tareas como completadas, pendientes o bloqueadas.
- Actualizar la documentación si la implementación cambió el diseño.
- Informar archivos modificados y pruebas ejecutadas.
- Enumerar limitaciones y decisiones pendientes.

## 5. Reglas de seguridad y control

- No ejecutar `git reset --hard`, `git clean`, ni otros comandos destructivos.
- No borrar archivos ni cambios del usuario sin autorización.
- No hacer commits, push ni publicar cambios salvo que se solicite.
- No instalar dependencias sin justificar su necesidad.
- No ampliar el alcance por iniciativa propia.
- No ocultar errores ni declarar éxito con verificaciones pendientes.
- Si una operación puede perder datos, detenerse y pedir autorización.

## 6. Condiciones de finalización

Marcar el trabajo como **COMPLETADO** solo si:
1. Los requisitos acordados están implementados.
2. Los criterios de aceptación fueron verificados.
3. Las pruebas aplicables pasan.
4. La documentación refleja el resultado.

Usar **INCOMPLETO** si quedan tareas o verificaciones pendientes.
Usar **BLOQUEADO** si falta información, autorización o existe un impedimento.

## 7. Informe final

Presentar un resumen con:
- Objetivo y alcance.
- Documentos de especificación creados o actualizados.
- Decisiones técnicas principales.
- Tareas completadas y pendientes.
- Archivos modificados.
- Pruebas ejecutadas y sus resultados.
- Limitaciones o riesgos conocidos.
- Estado: COMPLETADO, INCOMPLETO o BLOQUEADO.

## Principio fundamental

La especificación guía el desarrollo, pero no sustituye el criterio técnico.
Si el código existente contradice la especificación o revela una limitación,
explicar la diferencia y actualizar el plan antes de realizar cambios importantes.
