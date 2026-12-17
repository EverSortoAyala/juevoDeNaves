# Juego de Naves (HTML5 Canvas)

Juego de naves en HTML5, sin frameworks (sin React, Node, Bun).

## Descripción
- La lógica debe estar en un archivo JS (`index.js`).
- El código debe estar comentado y documentado solo en lo más importante.

## Tecnología
- HTML5 Canvas
- JavaScript ES6
- Sin frameworks

## Ejecutar
- Abrir `index.html` en el navegador (doble clic).

## Controles
- `Mouse`: mover la nave y apuntar (el triángulo sigue al cursor). Clic en partida para fijar el mouse al canvas; `Esc` para liberarlo.
- `Clic derecho rápido`: cambiar de habilidad (3 slots).
- `Clic derecho mantenido`: activar la habilidad seleccionada.
- Todas las teclas son configurables desde **Configuración**. Valores por defecto: `Espacio` disparo (continuo al mantener), `E` cambiar habilidad, `A` activar habilidad, `R` volver al menú, `↑`/`↓` navegar, `Enter` confirmar, `Esc` atrás.

## Menú
- Opciones: **Jugar**, **Niveles**, **Descansar**, **Configuración**.
- **Descansar** recupera la HP de la nave al máximo.

## Configuración
- Pantalla donde el jugador elige la tecla de cada acción: disparar, cambiar habilidad, activar habilidad, volver al menú y navegación del menú (arriba, abajo, confirmar y atrás).
- Para reasignar: seleccionar la acción con arriba/abajo y presionar Confirmar; luego presionar la tecla deseada. `Esc` cancela la captura.
- Si una tecla ya estaba asignada a otra acción, se intercambian para evitar duplicados.
- **Sensibilidad del ratón**: barra ajustable con `←`/`→` o arrastrándola con clic izquierdo (rango `0.25x` a `2.50x`). Afecta al cursor virtual con Pointer Lock, por lo que cambia movimiento y puntería.
- **Restablecer valores** vuelve a los controles por defecto.
- La configuración se guarda automáticamente en `localStorage`.

## Reglas del juego
- 3 vidas con invencibilidad temporal al reaparecer (parpadeo).
- Vida máxima de la nave del jugador: 500 HP (configurable en `index.js`).
- La nave indica su vida por color: verde (>60%), amarillo (30%-60%), rojo (<30%).
- Daño proporcional (nave/enemigos/jefe) configurado en `index.js`.
- Los enemigos empiezan lentos y aumentan velocidad al subir de nivel (cada 300 puntos).
- Aparecen menos enemigos a la vez (límites de spawn).
- Nivel 1: jefe en 2 fases. Fase 1: Barco pirata. Fase 2: Esqueleto con espada espacial montado en la luna.
- Los asteroides se parten en fragmentos más pequeños al ser destruidos.
- Partículas de explosión al destruir asteroides.

## Poderes (caen en bolitas, se activan al tocar)
- Definidos en `powers.js` (archivo separado).
- Cada poder tiene forma, color y palpitación propias: cruz verde (salud), escudo cian (escudo), doble proyectil ámbar (disparos), rayo magenta (velocidad) y tres naves violetas (Nave ×3). El mismo icono se muestra en los slots de habilidad.
- Probabilidad al soltar un poder: salud 10%, escudo 35%, disparos 20%, velocidad 20%, nave ×3 15%.
- `Salud`: recupera HP.
- `Escudo`: invulnerabilidad temporal.
- `Disparos`: disparo doble temporal.
- `Velocidad`: aumenta la velocidad temporal.
- `Nave ×3`: poder temporal (8 s); aparecen dos naves escolta que siguen el apuntado y disparan junto a la nave principal. Solo la nave principal recibe daño. Se combina con `Disparos` (cada nave dispara doble).

## Indicador de habilidades (marco del juego)
- El tiempo restante de `Escudo`, `Disparos`, `Velocidad` y `Nave ×3` se muestra en el marco del canvas, sin textos dentro del área de juego.
- Al activarse una habilidad, la punta inferior izquierda se enciende como una mecha y avanza por abajo, derecha y arriba hasta la esquina superior izquierda.
- El color cambia con el tiempo restante: verde (>60%), amarillo (30%-60%) y rojo (<30%).
- Si hay varias habilidades temporales activas, el marco muestra la que acaba primero. `Salud` es instantánea y no usa el marco.

## Obstáculos / enemigos
- Asteroides
- Satélites
- Gusanos espaciales
- Otras naves enemigas
- Jefe final

## Puntaje y comportamiento
- Satélites: movimiento lineal, pero cada 300 puntos deben ir más rápido.
- Asteroide grande: 20 puntos.
- Asteroide mediano: 10 puntos.
- Asteroide chico: 10 puntos.
- Gusanos espaciales: ondulan de esquina a esquina, de diferentes colores. 10 puntos.
- Otras naves enemigas: pueden disparar daño. 5 puntos.
