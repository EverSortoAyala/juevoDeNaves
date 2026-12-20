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
- Los puntos que dan los enemigos se reducen un 8% acumulativo por cada Nivel del HUD (cada 300 puntos): nivel 1 da el 100%, nivel 2 el 92%, nivel 3 el 84,64%, etc. Se redondea hacia abajo con un mínimo de 1 punto. Afecta tanto al puntaje como a la carga de la barra del robot.
- Aparecen menos enemigos a la vez (límites de spawn).
- Estructura de cada nivel: enemigos → jefe original en 2 fases → fase de fusión → jefe fusionado → victoria.
- Nivel 1: jefe original en 2 fases. Fase 1: Barco pirata. Fase 2: Esqueleto con espada espacial montado en la luna. Al caer su fase 2 se paga su recompensa y comienza la fase de fusión.
- Nivel 2 (Marino Espacial): enemigos animales marinos. Tiburón: embiste tras un aviso. Pez espada: embiste más rápido y más lejos que el tiburón tras un aviso más corto. Pulpo: lanza un tentáculo que agarra la nave y la ralentiza unos segundos (indicador azul alrededor de la nave y aviso en el HUD). Orca: persigue a la nave de forma continua. Pez con cañón en la espalda: esquiva las balas cercanas y dispara con su cañón. Medusas espaciales: salen muchas a la vez y explotan al tocarlas o al recibir disparos (daño en área). Adorno: una nave hundida en el fondo marino.
- Nivel 2: jefe original en 2 fases (aparece a los 600 puntos, como el nivel 1). Fase 1: Pingüino con parche en su ojo derecho y bigote (dispara hielo y se desliza embistiendo). Fase 2: Caballito de mar con 2 cañones de agua (chorros dobles y ráfaga de burbujas). Con cada fase aparece un submarino destructible que lanza misiles apuntados. Durante el jefe siguen saliendo enemigos (tiburones, peces espada, pulpos, orcas, peces con cañón y medusas) con topes reducidos. Al caer su fase 2 se paga su recompensa y comienza la fase de fusión.
- Fase de fusión: no termina por tiempo, sino cuando la barra Robot llega a 2000. Se muestra `FUSIÓN DE ENEMIGOS: XX%` y salen oleadas más densas (Nivel 1: hasta 7 asteroides, 3 satélites, 2 gusanos y 4 naves; Nivel 2: hasta 7 cazadores y 12 medusas). Al llenarse la barra, el Robot se transforma (1,2 s) mientras los enemigos y proyectiles restantes convergen hacia un núcleo (1,8 s) sin dar puntaje extra; después aparece el jefe fusionado con el Robot ya activo. Durante la convergencia y el jefe fusionado no salen enemigos normales.
- Nivel 1, jefe fusionado: **Titán Pirata Fusionado** (2600 de vida, 500 puntos). Ataca con anillos de proyectiles rocosos, andanadas de cañón apuntadas y látigos espirales.
- Nivel 2, jefe fusionado: **Leviatán Marino Fusionado** (2800 de vida, 600 puntos). Ataca con anillos de burbujas, cañones de agua, misiles y tentáculos abisales.
- Jefes con habilidades: todos los jefes (originales y fusionados, en ambos niveles) activan cada cierto tiempo un poder al azar durante ~4.5 s: Escudo (bloquea disparos), Velocidad (×1.5 en movimiento y cadencia), Disparos (más proyectiles), Nave ×3 (dos clones que también disparan) o Salud (cura ~15% si está por debajo del 70%). La habilidad activa y su tiempo se muestran bajo la barra del jefe.
- Los asteroides se parten en fragmentos más pequeños al ser destruidos.
- Partículas de explosión al destruir asteroides.

## Robot (una vez por partida)
- La barra **Robot** del HUD empieza vacía y se llena al destruir enemigos con los puntos que conceden, hasta un límite fijo de 2000. La fase de fusión posterior al jefe original usa esta misma barra como medidor: al llenarse a 2000 se desencadena la convergencia y la aparición del jefe fusionado.
- Al llenarse se reproduce una animación de transformación de 1,2 s (sin bloquear el movimiento ni el disparo). Después la nave se convierte en robot durante 30 s.
- Mientras es robot: +10% de daño (las balas pasan de 20 a 22, incluidas las escoltas de Nave ×3) y −4% de velocidad de movimiento, tanto con teclado como con mouse. El giro, la cadencia de disparo y el radio de colisión no cambian.
- El aspecto depende del nivel elegido: robot espacial en el Nivel 1 y robot marino en el Nivel 2. El color del robot indica la vida (verde, amarillo o rojo).
- Al agotarse el tiempo vuelve la nave normal y la barra queda como **Robot: usado** hasta la siguiente partida. Los tiempos se pausan mientras la nave está explotando.
- La barra muestra la carga (`Robot: 1240/2000`), la transformación (`Robot: transformando...`), el tiempo restante (`Robot: 27.4s`) o el estado usado.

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
- Nivel 1: asteroides, satélites, gusanos espaciales, otras naves enemigas, jefe original (barco pirata y esqueleto lunar) y jefe fusionado Titán Pirata Fusionado.
- Nivel 2: tiburones, peces espada, pulpos, orcas, peces con cañón, medusas, submarino, jefe original (pingüino y caballito de mar) y jefe fusionado Leviatán Marino Fusionado. El fondo cambia a un tema marino espacial.

## Puntaje y comportamiento
- Satélites: movimiento lineal, pero cada 300 puntos deben ir más rápido.
- Asteroide grande: 20 puntos.
- Asteroide mediano: 10 puntos.
- Asteroide chico: 10 puntos.
- Gusanos espaciales: ondulan de esquina a esquina, de diferentes colores. 10 puntos.
- Otras naves enemigas: pueden disparar daño. 5 puntos.
- Nivel 1: jefe original 200 puntos (al caer su fase 2, al iniciar la fusión) y jefe fusionado Titán Pirata Fusionado 500 puntos.
- Nivel 2: tiburón 15 puntos, pez espada 25 puntos, pulpo 15 puntos, orca 20 puntos, pez con cañón 20 puntos, medusa 5 puntos y submarino 40 puntos. Jefe pingüino 250 puntos y caballito de mar 300 puntos (al caer su fase 2, al iniciar la fusión); jefe fusionado Leviatán Marino Fusionado 600 puntos.
- Todos esos valores son la base en el Nivel 1 del HUD; a partir de ahí se aplica la reducción acumulativa del 8% por nivel indicada en las reglas.
