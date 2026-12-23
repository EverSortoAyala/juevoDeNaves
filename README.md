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
  - En las carreras de la Fase 2 de cada nivel no hay envolvimiento: la nave se mueve en las 4 direcciones dentro de la pista, mira hacia la meta y el disparo automático sigue activo.
- Giro: `Espacio` (reasignable) gira 15° por toque; si se mantiene apretada, repite el giro paso a paso. `←`/`→` giran de forma continua como alternativa.
- Disparo automático: la nave dispara sola mientras esté en partida. `E`: siguiente habilidad. `F`: activar habilidad. `1`-`8`: elegir casillero directo.
- `Clic izquierdo rápido` (en partida): avanza al siguiente casillero de habilidad (mantenerlo no hace nada extra; el clic también fija el mouse con Pointer Lock). Si el clic izquierdo se asigna a otra acción en Configuración, esa asignación tiene prioridad.
- `Clic derecho` (acción "Habilidad (atrás / mantener activa)"): clic rápido retrocede al casillero anterior; mantenerlo activa la habilidad seleccionada.
- Robot humanoide (rango 3): `J` puñetazo, `K` patada, `Shift izquierdo` saltar, `C` agacharse (mantener). Todas son reasignables.
- `R`: volver al menú. Navegación del menú: `↑`/`↓`, `Enter` confirmar, `Esc` atrás.
- Todas las acciones se pueden reasignar a una tecla o a un botón del mouse (izquierdo, medio, derecho, atrás y adelante) desde **Configuración**.

## Menú
- Opciones: **Jugar**, **Niveles**, **Descansar**, **Configuración**.
- **Descansar** recupera la HP de la nave al máximo.

## Configuración
- Pantalla con una lista desplazable de todas las acciones agrupadas en **Movimiento**, **Habilidades**, **Robot (rango 3)**, **Menú** y **Ratón**.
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
- Los puntos que dan los enemigos se reducen un 8% acumulativo por cada Nivel del HUD (cada 300 puntos): nivel 1 da el 100%, nivel 2 el 92%, nivel 3 el 84,64%, etc. Se redondea hacia abajo con un mínimo de 1 punto. Afecta tanto al puntaje como a la carga de la barra de rango (barra del robot).
- Hay más enemigos que antes en todas las fases (topes y cadencias aumentados); el Nivel 2 es más denso que el Nivel 1.
- Estructura de cada nivel: **Fase 1** (escenario de combate actual) → **Fase 2** (carrera de esquiva con escenario nuevo) → **Fase 3** (guarida del jefe: jefe original en 2 formas → fase de fusión → jefe fusionado → victoria). Cada fase cambia el fondo del escenario dentro del mismo nivel y muestra un cartel con su nombre.
- **Nivel 1, Pirata Espacial:**
  - Fase 1: espacio pirata con asteroides, satélites, gusanos y naves enemigas (hasta 9 asteroides, 4 satélites, 2 gusanos y 5 naves a la vez).
  - Fase 2 (al llegar a 600 puntos): **Gran Carrera Espacial**. La nave avanza automáticamente cada vez más rápido por un circuito con parallax; se mueve arriba/abajo/izquierda/derecha, dispara automáticamente y debe esquivar puertas de energía con hueco, rocas y minas que suben y bajan, además de naves rivales que disparan y pueden destruirse. Se muestra el progreso de meta, la velocidad y una cuenta atrás inicial. Al cruzar la meta empieza la Fase 3.
  - Fase 3: guarida del jefe con fondo de nebulosa roja. Forma 1: Barco Pirata. Forma 2: Esqueleto con espada espacial montado en la luna. Durante el jefe salen escoltas (hasta 4 asteroides, 1 satélite y 2 naves). Al caer su forma 2 se paga su recompensa y comienza la fase de fusión.
- **Nivel 2, Marino Espacial:**
  - Fase 1: arrecife marino con tiburones, peces espada, pulpos, orcas, peces con cañón, medusas y el pecio decorativo. Tiburón: embiste tras un aviso. Pez espada: embiste más rápido y más lejos tras un aviso más corto. Pulpo: lanza un tentáculo que agarra y ralentiza la nave (indicador azul y aviso en el HUD); solo el escudo de poder o el robot humanoide con barra impiden el agarre. Orca: persigue de forma continua. Pez con cañón: esquiva balas cercanas y contraataca. Medusas: salen muchas a la vez y explotan al tocarlas o recibir disparos (daño en área). Topes aumentados: hasta 9 cazadores y 16 medusas.
  - Fase 2 (al llegar a 600 puntos): **Corriente Abisal**. Carrera submarina por un cañón con corales, fuentes termales y flechas de corriente; la corriente empuja la nave hacia arriba o abajo cambiando de sentido. Hay arrecifes con hueco deslizante, erizos oscilantes, medusas que suben y bajan (destructibles) y morenas rivales que disparan. El indicador `Corriente ↑/↓` muestra el empuje actual. Al cruzar la meta empieza la Fase 3.
  - Fase 3: fosa del Leviatán con fondo de huesos gigantes y plancton luminoso. Forma 1: Pingüino con parche en su ojo derecho y bigote (dispara hielo y se desliza embistiendo). Forma 2: Caballito de mar con 2 cañones de agua (chorros dobles y ráfaga de burbujas). Con cada forma aparece un submarino destructible que lanza misiles apuntados. Durante el jefe siguen saliendo enemigos (hasta 5 cazadores y 7 medusas). Al caer su forma 2 se paga su recompensa y comienza la fase de fusión.
- Fase de fusión: no termina por tiempo, sino cuando la barra de rango (barra del robot) llega a 8000. Se muestra `FUSIÓN DE ENEMIGOS: XX%` y salen oleadas más densas (Nivel 1: hasta 12 asteroides, 6 satélites, 3 gusanos y 7 naves; Nivel 2: hasta 10 cazadores y 20 medusas). Al llenarse la barra se desencadena la fusión (y el rango 3 de robot humanoide): los enemigos y proyectiles restantes convergen hacia un núcleo (1,8 s) sin dar puntaje extra; después aparece el jefe fusionado. Durante la convergencia y el jefe fusionado no salen enemigos normales. Como la barra también es la defensa de los rangos, recibir golpes durante la fusión puede vaciarla y retrasar la convergencia hasta volver a llenarla.
- Nivel 1, jefe fusionado: **Titán Pirata Fusionado** (2600 de vida, 500 puntos). Ataca con anillos de proyectiles rocosos, andanadas de cañón apuntadas y látigos espirales.
- Nivel 2, jefe fusionado: **Leviatán Marino Fusionado** (2800 de vida, 600 puntos). Ataca con anillos de burbujas, cañones de agua, misiles y tentáculos abisales.
- Jefes con habilidades: todos los jefes (originales y fusionados, en ambos niveles) activan cada cierto tiempo un poder al azar durante ~4.5 s: Escudo (bloquea disparos), Velocidad (×1.5 en movimiento y cadencia), Disparos (más proyectiles), Nave ×3 (dos clones que también disparan) o Salud (cura ~15% si está por debajo del 70%). La habilidad activa y su tiempo se muestran bajo la barra del jefe.
- Los asteroides se parten en fragmentos más pequeños al ser destruidos.
- Partículas de explosión al destruir asteroides.

## Rangos (barra de rango)
- La barra de rango del HUD es la misma barra de **0 a 8000** de siempre: empieza vacía y se llena al destruir enemigos. Cada punto concedido al puntaje suma **×4** a la barra (así se llena pese a la reducción acumulativa del 8 % del puntaje). La fase de fusión posterior al jefe original usa esta misma barra como medidor: al llenarse a 8000 se desencadena la convergencia y la aparición del jefe fusionado.
- Los rangos suben automáticamente, de uno en uno, con su propia animación de transformación (1 s) y sin bloquear el movimiento ni el disparo:
  - **Rango 0 - Nave:** nave normal.
  - **Rango 1 - Escudo** (200 puntos y 800 de barra): aro de escudo cian; la barra absorbe el daño recibido.
  - **Rango 2 - Cañón** (400 puntos y 1600 de barra): la nave dispara doble automáticamente (dos proyectiles); combinado con el poder `Disparos` dispara tres.
  - **Rango 3 - Robot humanoide** (barra llena a 8000): la nave se convierte en un robot humanoide animado (espacial en el Nivel 1, marino en el Nivel 2) y conserva el disparo automático doble; combinado con el poder `Disparos` dispara tres. El robot puede:
    - **Puñetazo** (`J`, reasignable): golpe rápido en arco corto (alcance 56 px, 30 de daño, recarga 0,26 s).
    - **Patada** (`K`, reasignable): golpe más lento, largo y ancho (alcance 74 px, 54 de daño, recarga 0,58 s, mayor empuje).
    - **Combos**: encadenar puñetazos y patadas dentro de 1 s sube el contador visible `COMBO x2`/`x3` sobre el robot (el segundo golpe encadenado hace +15 % de daño). El tercer golpe encadenado es un **remate** que cierra la cadena y deja 0,45 s de recuperación: si se lanza con puñetazo es el **Gancho** (alcance 64 px, arco de 115°, 62 de daño) y si se lanza con patada es la **Patada giratoria** (alcance 86 px, arco de 172°, 90 de daño y gran empuje).
    - **Barrida** (agachado + puñetazo): golpe bajo de arco amplio (alcance 66 px, arco de 137°, 40 de daño, recarga 0,42 s); no forma parte de la cadena de combo.
    - **Saltar** (`Shift izquierdo`, reasignable): salto de 0,50 s (recarga 1,05 s); mientras está en el aire no recibe daño y no parpadea.
    - **Agacharse** (mantener `C`, reasignable): reduce el radio de colisión de 18 a 11, la velocidad al 45 % y el daño recibido un 40 % (tanto a la barra como a la vida).
    - **Sensación de impacto**: al conectar un golpe hay una breve pausa de impacto (hit-stop), sacudida de cámara, estela de barrido, onda expansiva, chispas direccionales y números de daño flotantes; los remates muestran su nombre sobre el robot.
    - **Equilibrio contra jefes**: el cuerpo a cuerpo inflige un 20 % menos de daño a los jefes (×0,8). El poder `Robot` sigue sumando su +10 % a los golpes del humanoide.
- **La barra es defensa:** en los rangos 1 a 3, cada golpe recibido descuenta de la barra `daño × 10` en lugar de la vida. El poder `Escudo` sigue bloqueando el golpe por completo. Tras recibir un golpe hay 0,28 s de gracia en los que no se acumulan más impactos; el contacto con un jefe solo daña una vez cada 0,9 s. Si un golpe deja la barra en 0, no quita vida: se pierde el rango (vuelve la nave base, con animación de rotura) y la barra queda vacía; hay que volver a llenarla y cumplir los umbrales de puntaje para recuperar los rangos. El rango y la barra se conservan al reaparecer y se reinician al empezar una partida o cambiar de nivel.
- El HUD muestra `Rango: <nombre> <carga>/8000`, las marcas de 800 y 1600, el aviso `Rango: transformando a ...` y `¡Rango perdido!`; con el robot activo aparece una pista con sus teclas.

## Poder Robot
- El antiguo robot automático ahora es un poder que cae como bolita (icono de robot cian/blanco, etiqueta `RB`) con 9 % de probabilidad. Se guarda en un casillero de habilidad como los demás y se activa con `F` (o el gesto de habilidad).
- Al activarlo se reproduce la animación de ensamblaje de 1,2 s y después la nave se transforma en el robot del nivel activo (espacial en el Nivel 1, marino en el Nivel 2) durante 30 s.
- Mientras es robot: +10 % de daño (las balas pasan de 20 a 22, incluidas las escoltas de Nave ×3 y los golpes del robot humanoide) y −4 % de velocidad de movimiento, tanto con teclado como con mouse. El giro, la cadencia de disparo y el radio de colisión no cambian. El color del robot indica la vida (verde, amarillo o rojo).
- El tiempo restante se muestra en el marco del juego, como los demás poderes temporales. Los tiempos se pausan mientras la nave está explotando. Si el rango 3 (robot humanoide) está activo, se ve el humanoide y se conservan las bonificaciones del poder mientras dure.

## Poderes (caen en bolitas, se activan al tocar)
- Definidos en `powers.js` (archivo separado).
- **Slots de habilidad**: hay 8 casilleros fijos, uno por tipo de poder (Salud, Escudo, Disparos, Velocidad, Nave ×3, Láser, Robot y Melodía), siempre visibles en la parte inferior del HUD (los vacíos muestran su icono atenuado). Cada casillero guarda hasta 3 copias del mismo poder; los poderes se activan de una en una. Las teclas `1`-`8` (fila superior o teclado numérico) eligen directamente el casillero (1 = Salud … 8 = Melodía), `E` avanza al siguiente casillero y `F` (o mantener el gesto de habilidad) activa el seleccionado. Con el mouse en partida: un **clic izquierdo rápido** avanza al siguiente casillero y un **clic derecho rápido** retrocede al anterior (ambos circulares); mantener apretado el clic derecho (umbral de 400 ms) activa el poder seleccionado sin cambiar de casillero. Si se asigna el clic izquierdo a otra acción en Configuración, esa asignación tiene prioridad.
- Cada poder tiene forma, color y palpitación propias: cruz verde (salud), escudo cian (escudo), doble proyectil ámbar (disparos), rayo magenta (velocidad), tres naves violetas (Nave ×3), haz láser rojo (Láser), robot cian/blanco (Robot) y nota musical dorada (Melodía). El mismo icono se muestra en los slots de habilidad.
- Probabilidad de soltar un poder al destruir un enemigo: 18 %, con 1 s de espera entre drops (las medusas del Nivel 2 tienen la mitad: 9 %). Reparto por tipo: salud 8%, escudo 20%, disparos 13%, velocidad 13%, nave ×3 13%, láser 20%, robot 9%, melodía 4%.
- `Salud`: recupera HP.
- `Escudo`: invulnerabilidad temporal.
- `Disparos`: disparo doble temporal.
- `Velocidad`: poder temporal (8 s) que duplica la cadencia de disparo (×2). No cambia la velocidad de movimiento y se aplica igual con la nave, los rangos 1-3 y el poder Robot; no se acumula.
- `Nave ×3`: poder temporal (8 s); aparecen dos naves escolta que siguen el apuntado y disparan junto a la nave principal. Solo la nave principal recibe daño. Se combina con `Disparos` (cada nave dispara doble).
- `Láser`: poder temporal (2 s); dispara un haz recto continuo desde la nave hasta el borde de la pantalla que atraviesa a todos los enemigos que toca, con daño por tick (~0,18 s, 20 por tick) y un 20 % menos contra los jefes (×0,8).
- `Robot`: poder temporal (30 s) que transforma la nave en el robot del nivel con la animación de ensamblaje (ver **Poder Robot**).
- `Melodía`: poder temporal (17 s) que hace salir naves musicales de derecha a izquierda. Tras 0,6 s de espera sale una nave cada 0,5 s (32 naves en total); cada una lleva una nota de un hook original de 16 notas a 120 BPM que se repite dos veces: `A4 C5 E5 A5 | G5 E5 C5 D5 | E5 G5 A5 G5 | E5 D5 C5 E5`. El carril vertical de la nave depende de la altura de la nota. Las naves son inofensivas, no dan puntos ni sueltan poderes y se destruyen de un disparo que no se consume (la bala sigue su trayectoria); al destruirlas suena su nota (sintetizada con Web Audio API, sin archivos externos) y aparece un glifo `♪`/`♫` que sube y se desvanece. Si una nave cruza el borde sin ser destruida, su nota se omite. Al agotarse el tiempo desaparecen las naves restantes; si se vuelve a activar, la melodía se reinicia desde la primera nota.

## Indicador de habilidades (marco del juego)
- El tiempo restante de `Escudo`, `Disparos`, `Velocidad`, `Nave ×3`, `Láser`, `Robot` y `Melodía` se muestra en el marco del canvas, sin textos dentro del área de juego.
- Al activarse una habilidad, la punta inferior izquierda se enciende como una mecha y avanza por abajo, derecha y arriba hasta la esquina superior izquierda.
- El color cambia con el tiempo restante: verde (>60%), amarillo (30%-60%) y rojo (<30%).
- Si hay varias habilidades temporales activas, el marco muestra la que acaba primero. `Salud` es instantánea y no usa el marco.

## Obstáculos / enemigos
- Nivel 1: asteroides, satélites, gusanos espaciales, otras naves enemigas; en la Fase 2 puertas de energía, rocas y minas oscilantes y naves rivales; en la Fase 3 jefe original (barco pirata y esqueleto lunar), jefe fusionado Titán Pirata Fusionado y escoltas.
- Nivel 2: tiburones, peces espada, pulpos, orcas, peces con cañón, medusas y submarino; en la Fase 2 arrecifes con hueco, erizos oscilantes, medusas y morenas rivales; en la Fase 3 jefe original (pingüino y caballito de mar), jefe fusionado Leviatán Marino Fusionado y escoltas. Los fondos cambian según la fase: arrecife, cañón abisal y fosa del Leviatán.

## Puntaje y comportamiento
- Satélites: movimiento lineal, pero cada 300 puntos deben ir más rápido.
- Asteroide grande: 20 puntos.
- Asteroide mediano: 10 puntos.
- Asteroide chico: 10 puntos.
- Gusanos espaciales: ondulan de esquina a esquina, de diferentes colores. 10 puntos.
- Otras naves enemigas: pueden disparar daño. 5 puntos.
- Nivel 1: jefe original 200 puntos (al caer su forma 2, al iniciar la fusión) y jefe fusionado Titán Pirata Fusionado 500 puntos.
- Nivel 2: tiburón 15 puntos, pez espada 25 puntos, pulpo 15 puntos, orca 20 puntos, pez con cañón 20 puntos, medusa 5 puntos y submarino 40 puntos. Jefe pingüino 250 puntos y caballito de mar 300 puntos (al caer su forma 2, al iniciar la fusión); jefe fusionado Leviatán Marino Fusionado 600 puntos.
- En las carreras de la Fase 2: naves rivales del Nivel 1 y morenas del Nivel 2 dan 5 y 10 puntos respectivamente; las medusas de la Corriente Abisal dan 5 puntos. Los obstáculos fijos no dan puntos.
- Todos esos valores son la base en el Nivel 1 del HUD; a partir de ahí se aplica la reducción acumulativa del 8% por nivel indicada en las reglas.
