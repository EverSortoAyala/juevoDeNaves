---
name: combat-balancer
description: >
  Especialista en balance de combate. Utilizar al crear o modificar
  enemigos, jefes, poderes o habilidades. Analiza las estadísticas
  existentes, ajusta el daño, evalúa los combates y crea tests
  automatizados. Prioriza una dificultad elevada, justa y desafiante.
---

# Combat Balancer

## 1. Objetivo

Mantener un sistema de combate difícil, estratégico y justo.

Principios:
- Priorizar una dificultad elevada.
- Evitar enemigos demasiado débiles o invencibles.
- Mantener diferencias entre enemigos normales y jefes.
- Evitar habilidades que eliminen el desafío.
- Premiar la estrategia y habilidad del jugador.
- No modificar estadísticas arbitrariamente.

## 2. Activación

Utilizar esta Skill cuando:
- Se cree o modifique un enemigo o jefe.
- Se cree o modifique un poder o habilidad.
- Se alteren estadísticas que afecten al combate.
- Se detecten desequilibrios en el sistema de combate.

## 3. Investigación obligatoria

Antes de modificar código, consultar los archivos existentes relacionados con:

- Enemigos y jefes.
- Poderes y habilidades.
- Estadísticas del jugador.
- Sistemas de daño, defensa y vida.
- Dificultad y enfriamiento.
- Tests existentes.

Identificar cómo se calcula y aplica el daño, las relaciones entre estadísticas y las mecánicas de combate.

No asumir rutas, fórmulas ni valores. Descubrirlos en el proyecto.

## 4. Criterios de balance

Evaluar, cuando existan:

- Daño por ataque y DPS.
- Vida y defensa.
- Velocidad y frecuencia de ataque.
- Alcance.
- Enfriamiento de habilidades.
- Tiempo de combate.
- Capacidad de supervivencia del jugador.

Comparar valores anteriores y propuestos. Justificar los cambios y evitar porcentajes arbitrarios.

## 5. Procedimiento obligatorio

### Fase 1: Diagnóstico
- Revisar el estado del repositorio.
- Identificar archivos y sistemas afectados.
- Analizar estadísticas y mecánicas actuales.
- Detectar riesgos y posibles regresiones.

### Fase 2: Diseño
- Definir los valores propuestos.
- Justificar cada modificación.
- Mantener la dificultad elevada y justa.

### Fase 3: Implementación
- Crear o modificar el elemento solicitado.
- Respetar la arquitectura existente.
- Reutilizar sistemas y fórmulas actuales.
- Evitar cambios innecesarios o incompatibilidades.

### Fase 4: Pruebas de combate

Evaluar el elemento contra:

1. Enemigos normales: daño, resistencia y frecuencia de ataques.
2. Grupos de enemigos: daño acumulado y ataques simultáneos.
3. Jefes: daño, patrones, fases y habilidades especiales.

Comprobar que los combates sean desafiantes sin resultar injustos.

Si no existe un simulador de combate, utilizar las pruebas disponibles y reconocer esa limitación. No afirmar que se realizaron pruebas de jugabilidad que no se ejecutaron.

### Fase 5: Tests automatizados

Crear un test específico en la carpeta `tests/`.

- Identificar y respetar el framework existente.
- Utilizar nombres descriptivos.
- No sobrescribir tests.
- Comprobar daño, estadísticas e interacciones relevantes.
- Verificar que no existan regresiones.
- Evaluar el comportamiento real del código.

Nunca modificar o eliminar tests únicamente para conseguir que pasen.

### Fase 6: Validación

Ejecutar:
- El test nuevo.
- Los tests relacionados con el combate.
- La suite completa cuando sea viable.

Verificar que las modificaciones funcionen y no afecten negativamente otros sistemas.

### Fase 7: Correcciones controladas

Si existen errores:

1. Analizar la causa.
2. Corregir el problema.
3. Ejecutar nuevamente las pruebas afectadas.
4. Verificar que no aparezcan regresiones.

Límites:
- Máximo 3 ciclos de corrección.
- Establecer tiempos máximos para las pruebas.
- No repetir operaciones indefinidamente.
- No modificar estadísticas aleatoriamente.
- No ocultar errores.

Si después de 3 ciclos los tests siguen fallando, detenerse e informar. No declarar el trabajo completado.

## 6. Restricciones

- No ejecutar operaciones destructivas de Git.
- No eliminar archivos sin autorización.
- No sobrescribir cambios del usuario.
- No modificar sistemas ajenos al combate.
- No aumentar daño indiscriminadamente.
- No facilitar el juego para hacer pasar los tests.
- No declarar pruebas ejecutadas si no se ejecutaron.

## 7. Condiciones de finalización

Declarar COMPLETADO únicamente cuando:

1. La modificación esté implementada.
2. El balance esté justificado.
3. Se hayan evaluado los escenarios disponibles.
4. El test correspondiente esté creado en `tests/`.
5. El test nuevo pase.
6. Las pruebas relacionadas pasen.
7. No existan regresiones conocidas sin resolver.

Si alguna condición falla, informar y marcar como INCOMPLETO o BLOQUEADO.

## 8. Informe final

Presentar:

- Resumen de la modificación.
- Estadísticas anteriores y nuevas.
- Justificación del balance.
- Enemigos y jefes evaluados.
- Tests creados y resultados.
- Errores o limitaciones encontradas.
- Estado final: COMPLETADO, INCOMPLETO o BLOQUEADO.

## Principio fundamental

Mantener un combate difícil, estratégico y justo. Los enemigos deben representar amenazas reales y las habilidades del jugador deben ser poderosas sin eliminar el desafío.
