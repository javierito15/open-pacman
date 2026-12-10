// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame

const GHOST_EXIT = { x: 13, y: 11 }; // celda justo encima de la puerta de la pen
const SHY_DISTANCE = 8;              // celdas a partir de las que el timido persigue

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
      releaseIn: g.delay,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1)
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

// Un fantasma esta en la pen (o en su puerta) mientras siga dentro de su caja.
function inPen( g ) {
  return g.y >= 12 && g.y <= 15 && g.x >= 11 && g.x <= 16;
}

// Celdas de la pen: interior (filas 13-15) y puerta (fila 12, cols 13-14).
function isPenCell( x, y ) {
  return y >= 12 && y <= 15 && x >= 11 && x <= 16;
}

// Direcciones validas en una interseccion.
//   - nunca 180 grados salvo que sea un callejon
//   - un fantasma ya libre no puede volver a entrar en la pen
function ghostOptions( game, g ) {
  const grid = game.grid;
  const options = Object.keys( DIRS ).filter( ( dir ) => {
    if ( dir === OPPOSITE[ g.dir ] ) return false;
    if ( !canMove( grid, g.x, g.y, dir, 'ghost' ) ) return false;
    if ( !inPen( g ) ) {
      const d = DIRS[ dir ];
      if ( isPenCell( Math.round( g.x ) + d.x, Math.round( g.y ) + d.y ) ) return false;
    }
    return true;
  } );
  if ( options.length ) return options;
  // Sin salida (callejon): permitir el giro de 180.
  const back = OPPOSITE[ g.dir ];
  return canMove( grid, g.x, g.y, back, 'ghost' ) ? [ back ] : [];
}

// Normaliza la columna al cruzar el tunel de la fila 14.
function wrapCellX( x, y, width ) {
  if ( y === TUNNEL_ROW ) {
    if ( x < 0 ) return width - 1;
    if ( x >= width ) return 0;
  }
  return x;
}

// Primer paso (direccion) de la ruta mas corta entre dos celdas.
// Devuelve null si el destino es la celda actual o no hay camino.
function bfsStep( game, from, target ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;
  const dirs = Object.keys( DIRS );
  const sx = Math.round( from.x );
  const sy = Math.round( from.y );
  const tx = Math.round( target.x );
  const ty = Math.round( target.y );
  if ( sx === tx && sy === ty ) return null;

  const key = ( x, y ) => x + ',' + y;
  const seen = new Set( [ key( sx, sy ) ] );
  const queue = [];

  for ( const dir of dirs ) {
    if ( !canMove( grid, sx, sy, dir, 'ghost' ) ) continue;
    const d = DIRS[ dir ];
    const nx = wrapCellX( sx + d.x, sy, width );
    const ny = sy + d.y;
    if ( seen.has( key( nx, ny ) ) ) continue;
    seen.add( key( nx, ny ) );
    queue.push( { x: nx, y: ny, first: dir } );
  }

  for ( let head = 0; head < queue.length; head++ ) {
    const cell = queue[ head ];
    if ( cell.x === tx && cell.y === ty ) return cell.first;
    for ( const dir of dirs ) {
      if ( !canMove( grid, cell.x, cell.y, dir, 'ghost' ) ) continue;
      const d = DIRS[ dir ];
      const nx = wrapCellX( cell.x + d.x, cell.y, width );
      const ny = cell.y + d.y;
      if ( seen.has( key( nx, ny ) ) ) continue;
      seen.add( key( nx, ny ) );
      queue.push( { x: nx, y: ny, first: cell.first } );
    }
  }
  return null;
}

function manhattan( ax, ay, bx, by ) {
  return Math.abs( ax - bx ) + Math.abs( ay - by );
}

// Elige la direccion que minimiza ('min') o maximiza ('max') la distancia
// Manhattan desde la celda vecina hasta el objetivo.
function pickByDistance( g, choices, tx, ty, mode ) {
  let best = choices[ 0 ];
  let bestDist = mode === 'max' ? -Infinity : Infinity;
  for ( const dir of choices ) {
    const d = DIRS[ dir ];
    const dist = manhattan( g.x + d.x, g.y + d.y, tx, ty );
    if ( mode === 'max' ? dist > bestDist : dist < bestDist ) {
      bestDist = dist;
      best = dir;
    }
  }
  return best;
}

// Decide la direccion de un fantasma al llegar al centro de una celda.
// Todas las personalidades salen de la pen antes de aplicarse.
function decideGhost( game, g ) {
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );
  const choices = ghostOptions( game, g );
  if ( !choices.length ) return;

  if ( inPen( g ) ) {
    const step = bfsStep( game, g, GHOST_EXIT );
    g.dir = step && choices.includes( step ) ? step : choices[ 0 ];
    return;
  }

  if ( g.kind === 'chaser' ) {
    // Persecucion agresiva: ruta mas corta real por el laberinto.
    const step = bfsStep( game, g, { x: px, y: py } );
    g.dir = step && choices.includes( step ) ? step : pickByDistance( g, choices, px, py, 'min' );
  } else if ( g.kind === 'ambusher' ) {
    // Apunta 4 celdas por delante de Pac-Man, aunque el objetivo caiga en un muro.
    const pd = DIRS[ p.dir ] || { x: 0, y: 0 };
    g.dir = pickByDistance( g, choices, px + pd.x * 4, py + pd.y * 4, 'min' );
  } else if ( g.kind === 'shy' ) {
    // Huye cuando esta cerca; persigue cuando esta lejos.
    const mode = manhattan( g.x, g.y, px, py ) < SHY_DISTANCE ? 'max' : 'min';
    g.dir = pickByDistance( g, choices, px, py, mode );
  } else {
    // Erratico.
    g.dir = choices[ Math.floor( Math.random() * choices.length ) ];
  }
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  // Aun esperando su turno dentro de la pen: no se mueve.
  if ( g.releaseIn > 0 ) {
    g.releaseIn--;
    return;
  }

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
    g.releaseIn = GHOST_STARTS[ i ].delay;
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( const g of game.ghosts ) {
    if ( collides( game.pacman, g ) ) {
      game.lives--;
      if ( game.lives <= 0 ) {
        game.state = 'lost';
        return;
      }
      resetPositions( game );
      break;
    }
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
