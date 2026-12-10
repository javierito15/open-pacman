# SPEC 01 — Cuatro fantasmas con personalidades propias

> **Estado:** Implementado
> **Depende de:** —
> **Fecha:** 2026-12-10
> **Objetivo:** Añadir cuatro fantasmas con comportamientos distintos —uno persigue agresivamente por la ruta más corta— que salen de la pen escalonadamente.

## Por qué existe esta spec

Hoy hay solo dos fantasmas: `hunter` (distancia Manhattan) y `random`. Al añadir dos más sin un criterio de diseño, el juego se vuelve caótico y difícil de leer. Esta spec fija una personalidad concreta por fantasma, un mecanismo de salida de la pen que no sea una emboscada instantánea y una ruta claramente agresiva para uno de ellos.

## Alcance

**In:**

- Cuatro fantasmas con `kind` distinto: `chaser` (persigue), `ambusher` (embosca), `wanderer` (errático) y `shy` (tímido).
- El `chaser` calcula la ruta más corta real por el laberinto con BFS.
- Salida escalonada de la pen por tiempo, también después de perder una vida.
- Regla de salida forzada de la pen y bloqueo de reentrada una vez fuera.
- Colores clásicos asignados por orden: rojo, rosa, cian y naranja.
- Reinicio de personalidades y temporizadores al perder una vida.

**Fuera de alcance (para futuras specs):**

- Píldoras de poder, fantasmas asustados y puntuación por comerlos.
- Frutas y bonus.
- Ciclo de modos dispersión/persecución.
- Velocidades distintas por fantasma o aceleración tipo "Cruise Elroy".
- Persistencia de cualquier tipo.
- Sonido, sprites nuevos y nombres de fantasmas en el HUD.

## Modelo de datos

```js
// src/js/maze.js — el orden define el color en render.js
const GHOST_STARTS = [
  { x: 12, y: 14, kind: 'chaser',   delay: 0   }, // rojo, persigue
  { x: 13, y: 14, kind: 'ambusher', delay: 120 }, // rosa, embosca 4 celdas delante
  { x: 14, y: 14, kind: 'wanderer', delay: 240 }, // cian, errático
  { x: 15, y: 14, kind: 'shy',      delay: 360 }, // naranja, huye de cerca
];
```

```js
// src/js/game.js — cada elemento de game.ghosts
{
  x: 12,
  y: 14,
  dir: 'up',
  speed: 0.1,       // celdas/frame, igual para los cuatro
  kind: 'chaser',
  releaseIn: 0,     // frames que le quedan quieto dentro de la pen; 0 = libre
}
```

Convenciones:

- Posiciones en coordenadas de celda fraccionarias, origen arriba-izquierda.
- `releaseIn` se decrementa una vez por `update()`. A ~60 fps, 120 frames ≈ 2 s.
- Los cuatro empiezan alineados en celdas enteras dentro de la pen (filas 13–15, columnas 11–16).
- Distancias en celdas. Se usa Manhattan, igual que el código actual.

Comportamiento por `kind`:

| `kind`     | Comportamiento                                                                                                                                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `chaser`   | BFS desde su celda hasta la celda redondeada de Pac-Man; elige el primer paso de la ruta más corta.                                                                                                                                   |
| `ambusher` | Objetivo = celda de Pac-Man + 4 celdas en su dirección actual (aunque sea muro o quede fuera del tablero); elige la dirección que minimice Manhattan hasta ese objetivo.                                                                |
| `wanderer` | Elige al azar entre las direcciones válidas en cada intersección.                                                                                                                                                                     |
| `shy`      | Si la distancia Manhattan a Pac-Man es menor que 8, elige la dirección que maximice la distancia; si no, persigue con Manhattan como el `hunter` actual.                                                                               |

Reglas comunes:

- Ningún fantasma gira 180° salvo que no exista otra salida (callejón).
- Mientras el fantasma esté dentro de la pen (columnas 11–16, filas 12–15) usa BFS hacia la celda `(13, 11)` y no aplica su personalidad. Usar solo `y >= 12` no sirve: la fila del túnel también es la 14.
- Un fantasma ya fuera de la pen no puede volver a entrar: se descartan las opciones que apuntan a una celda de la pen.
- La puerta (tile `3`) es transitable para los fantasmas.

## Plan de implementación

1. En `src/js/maze.js`, sustituir `GHOST_STARTS` por las cuatro entradas con `kind` y `delay`. En `src/js/render.js`, reordenar `GHOST_COLORS` a `['#ff0000', '#ffb8ff', '#00ffff', '#ffb852']`. Manual: cargar la página y ver cuatro fantasmas con los colores correctos dentro de la pen, sin errores en consola.
2. En `src/js/game.js`, `createGame()` copia `delay` a `releaseIn` de cada fantasma. `resetPositions()` restaura `x`, `y`, `dir` y `releaseIn`. Manual: iniciar partida y perder una vida; los cuatro vuelven a la pen.
3. En `moveGhost()`, si `g.releaseIn > 0`, decrementarlo y no mover al fantasma. Manual: al empezar, solo el rojo se mueve; los otros tres esperan dentro de la pen.
4. Añadir el helper `inPen( g )` y la salida forzada: mientras esté en la pen, el fantasma usa BFS hacia `(13, 11)`. Filtrar en las opciones las direcciones que devuelven a la pen a un fantasma ya libre. Manual: los cuatro salen y ninguno vuelve a entrar.
5. Implementar `bfsStep( game, from, target )`: BFS por celdas transitables para fantasmas (pared `1` bloquea, puerta `3` no), con el túnel de la fila 14 conectando ambos bordes. Devuelve el primer `dir` de la ruta o `null` si no hay camino. Manual: el rojo llega a Pac-Man rodeando muros sin oscilar.
6. Implementar las cuatro personalidades en `decideGhost()` usando `ghostOptions()`, `bfsStep()` y los objetivos descritos. Eliminar las ramas antiguas `hunter`/`random`. Manual: jugar una partida completa y comprobar que se distinguen los cuatro comportamientos y que victoria/derrota siguen funcionando.

## Criterios de aceptación

- [ ] La página carga sin errores en la consola.
- [ ] Se dibujan exactamente cuatro fantasmas con colores rojo, rosa, cian y naranja.
- [ ] Al iniciar, el rojo sale de la pen de inmediato; rosa, cian y naranja esperan quietos y salen aproximadamente a los 2, 4 y 6 segundos.
- [ ] Tras perder una vida, los cuatro vuelven a la pen y repiten la salida escalonada.
- [ ] El `chaser` recorre el camino más corto hasta Pac-Man, incluso con muros entre medias, sin quedarse oscilando.
- [ ] El `ambusher` apunta unas cuatro celdas por delante de la dirección actual de Pac-Man, no a su posición.
- [ ] El `wanderer` elige giros al azar: en una misma intersección no siempre toma la misma dirección.
- [ ] El `shy` se aleja cuando Pac-Man está a menos de 8 celdas y se acerca cuando está más lejos.
- [ ] Ningún fantasma vuelve a entrar en la pen después de salir.
- [ ] Los cuatro se mueven a 0.1 celdas/frame, alinean en celdas enteras y no atraviesan muros.
- [ ] Comer dots, el score, las vidas y los estados de victoria/derrota siguen funcionando.

## Decisiones tomadas y descartadas

- **Sí:** cuatro personalidades clásicas (perseguidor, emboscador, errático, tímido). Cada fantasma se siente distinto sin añadir modos globales.
- **Sí:** BFS para el `chaser`. La distancia Manhattan se queda atascada detrás de muros y no parece una persecución agresiva.
- **No:** ciclo dispersión/persecución. Añade un temporizador y complica la verificación; queda para otra spec.
- **Sí:** salida escalonada con `releaseIn` (0/120/240/360 frames). Los cuatro saliendo a la vez desde la pen hacen el inicio injugable.
- **Sí:** salida forzada con BFS hacia `(13, 11)` mientras el fantasma esté en la caja de la pen (columnas 11–16, filas 12–15). Evita que el emboscador o el tímido oscilen dentro de la pen, que está cerrada por abajo. Un chequeo basado solo en `y >= 12` habría incluido todo el laberinto inferior y el túnel.
- **Sí:** bloquear la reentrada a la pen filtrando direcciones en las opciones del fantasma. No hace falta cambiar la firma de `isWall()`.
- **Sí:** todos a 0.1 celdas/frame. Mantiene el juego justo y conserva la alineación cada 10 frames.
- **No:** velocidad mayor para el `chaser`. La diferencia de comportamiento ya lo hace peligroso; una velocidad superior lo vuelve injusto.
- **Sí:** distancia Manhattan para emboscador y tímido. Es la medida que ya usa el código y basta para el objetivo.
- **No:** bloqueo de la puerta o colisiones entre fantasmas. Fuera de alcance.

## Riesgos

| Riesgo | Mitigación |
| ------ | ---------- |
| El BFS se ejecuta en cada decisión del `chaser` | Laberinto de 28×31 celdas y solo un fantasma lo usa; coste despreciable. |
| El escalonado se mide en frames y la tasa de refresco varía | El timing es aproximado y solo afecta a la sensación de dificultad. |
| El `chaser` con BFS puede resultar demasiado difícil | Mantener la misma velocidad y la espera de los otros tres; se ajusta en una spec futura si hace falta. |
| El objetivo del `ambusher` puede caer fuera del tablero o en un muro | Solo se usa para comparar distancias; el fantasma nunca se mueve a esa celda. |

## Lo que **no** entra en esta spec

- Poderes, fantasmas asustados y puntos por comerlos.
- Frutas y bonus.
- Ciclo dispersión/persecución.
- Velocidades distintas o "Cruise Elroy".
- Colisiones entre fantasmas.
- Nombres de fantasmas en el HUD.
- Sonido, sprites y animaciones nuevas.

Cada uno de esos puntos, si llega, irá en su propia spec.
