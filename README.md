# Juego de Naves (HTML5 Canvas)

Juego de naves en HTML5, sin frameworks (sin React, Node, Bun).

## Descripción
- La lógica del motor está en `index.js` (jugador, menú, poderes, colisiones, HUD).
- Cada nivel vive en su propio script dentro de `levels/` (`level1.js`, `level2.js`, ...) y se registra en `window.GameLevels`; `index.html` carga `powers.js`, los niveles y luego `index.js`.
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
- Nivel 2 (Marino Espacial): enemigos animales marinos. Tiburón: embiste tras un aviso. Pez espada: embiste más rápido y más lejos que el tiburón tras un aviso más corto. Pulpo: lanza un tentáculo que agarra la nave y la ralentiza unos segundos (indicador azul alrededor de la nave y aviso en el HUD). Orca: persigue a la nave de forma continua. Pez con cañón en la espalda: esquiva las balas cercanas y dispara con su cañón. Medusas espaciales: salen muchas a la vez y explotan al tocarlas o al recibir disparos (daño en área). Adorno: una nave hundida en el fondo marino.
- Nivel 2: jefe en 2 fases (aparece a los 600 puntos, como el nivel 1). Fase 1: Pingüino con parche en su ojo derecho y bigote (dispara hielo y se desliza embistiendo). Fase 2: Caballito de mar con 2 cañones de agua (chorros dobles y ráfaga de burbujas). Con cada fase aparece un submarino destructible que lanza misiles apuntados. Durante el jefe siguen saliendo enemigos (tiburones, peces espada, pulpos, orcas, peces con cañón y medusas) con topes reducidos.
- Jefes con habilidades: todos los jefes (nivel 1 y nivel 2) activan cada cierto tiempo un poder al azar durante ~4.5 s: Escudo (bloquea disparos), Velocidad (×1.5 en movimiento y cadencia), Disparos (más proyectiles), Nave ×3 (dos clones que también disparan) o Salud (cura ~15% si está por debajo del 70%). La habilidad activa y su tiempo se muestran bajo la barra del jefe.
- Los asteroides se parten en fragmentos más pequeños al ser destruidos.
- Partículas de explosión al destruir asteroides.

## Poderes (caen en bolitas, se activan al tocar)
- Definidos en `powers.js` (archivo separado).
- Cada poder tiene forma, color y palpitación propias: cruz verde (salud), escudo cian (escudo), doble proyectil ámbar (disparos), rayo magenta (velocidad), tres naves violetas (Nave ×3) y tres carriles verde menta (Ruta Segura). El mismo icono se muestra en los slots de habilidad.
- Probabilidad al soltar un poder: salud 10%, escudo 25%, disparos 15%, velocidad 15%, nave ×3 15%, ruta segura 20%.
- `Salud`: recupera HP.
- `Escudo`: invulnerabilidad temporal.
- `Disparos`: disparo doble temporal.
- `Velocidad`: aumenta la velocidad temporal.
- `Nave ×3`: poder temporal (8 s); aparecen dos naves escolta que siguen el apuntado y disparan junto a la nave principal. Solo la nave principal recibe daño. Se combina con `Disparos` (cada nave dispara doble).
- `Ruta Segura`: poder temporal (8 s); dibuja en rojo punteado la trayectoria futura (~1.6 s) de cada bala enemiga y resalta en verde los carriles verticales por donde no pasan disparos cerca de la altura de la nave. El carril seguro más cercano se marca más fuerte, con una guía y una flecha hacia dónde moverse.

## Indicador de habilidades (marco del juego)
- El tiempo restante de `Escudo`, `Disparos`, `Velocidad`, `Nave ×3` y `Ruta Segura` se muestra en el marco del canvas, sin textos dentro del área de juego.
- Al activarse una habilidad, la punta inferior izquierda se enciende como una mecha y avanza por abajo, derecha y arriba hasta la esquina superior izquierda.
- El color cambia con el tiempo restante: verde (>60%), amarillo (30%-60%) y rojo (<30%).
- Si hay varias habilidades temporales activas, el marco muestra la que acaba primero. `Salud` es instantánea y no usa el marco.

## Obstáculos / enemigos
- Nivel 1: asteroides, satélites, gusanos espaciales, otras naves enemigas y jefe final.
- Nivel 2: tiburones, peces espada, pulpos, orcas, peces con cañón, medusas, submarino y jefe final (pingüino y caballito de mar). El fondo cambia a un tema marino espacial.

## Puntaje y comportamiento
- Satélites: movimiento lineal, pero cada 300 puntos deben ir más rápido.
- Asteroide grande: 20 puntos.
- Asteroide mediano: 10 puntos.
- Asteroide chico: 10 puntos.
- Gusanos espaciales: ondulan de esquina a esquina, de diferentes colores. 10 puntos.
- Otras naves enemigas: pueden disparar daño. 5 puntos.
- Nivel 2: tiburón 15 puntos, pez espada 25 puntos, pulpo 15 puntos, orca 20 puntos, pez con cañón 20 puntos, medusa 5 puntos y submarino 40 puntos. Jefe pingüino 250 puntos y caballito de mar 300 puntos.
