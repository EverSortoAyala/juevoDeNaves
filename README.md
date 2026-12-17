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
- `Mouse`: mueve la nave directamente con el desplazamiento del mouse (escala con la sensibilidad de movimiento). Clic en partida para fijar el mouse al canvas (Pointer Lock); `Esc` para liberarlo.
- Movimiento direccional alternativo: `W`/`A`/`S`/`D`. Al tocar un borde, la nave reaparece en el borde opuesto.
- Giro: `Espacio` (reasignable) gira 15° por toque; si se mantiene apretada, repite el giro paso a paso. `←`/`→` giran de forma continua como alternativa.
- Disparo automático: la nave dispara sola mientras esté en partida. `E`: cambiar habilidad. `F`: activar habilidad.
- `Clic derecho` (acción "Habilidad (rápido/mantenido)"): clic rápido cambia de habilidad; mantener activa la seleccionada.
- `R`: volver al menú. Navegación del menú: `↑`/`↓`, `Enter` confirmar, `Esc` atrás.
- Todas las acciones se pueden reasignar a una tecla o a un botón del mouse (izquierdo, medio, derecho, atrás y adelante) desde **Configuración**.

## Menú
- Opciones: **Jugar**, **Niveles**, **Descansar**, **Configuración**.
- **Descansar** recupera la HP de la nave al máximo.

## Configuración
- Pantalla con una lista desplazable de todas las acciones agrupadas en **Movimiento**, **Habilidades**, **Menú** y **Ratón**.
- Para reasignar: seleccionar la acción con arriba/abajo y presionar Confirmar; luego presionar la tecla o el botón del mouse deseado. `Esc` cancela la captura.
- Si una tecla o botón ya estaba asignado a otra acción, se intercambian para evitar duplicados.
- **Sensibilidad de movimiento**: barra ajustable con `←`/`→` o arrastrándola con clic izquierdo (rango `0.25x` a `2.50x`). Escala cuánto mueve la nave el desplazamiento del mouse.
- **Restablecer valores** vuelve a los controles por defecto.
- La configuración se guarda automáticamente en `localStorage` (migra automáticamente configuraciones anteriores).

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
