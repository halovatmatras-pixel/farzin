import { Chess } from './vendor/chess.js';

export const MATE = 100000;
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// Centipawns from white's view: material + a little centre/advancement bonus.
function evaluate(game) {
  let s = 0;
  for (let i = 0; i < 120; i++) {
    if (i & 0x88) { i += 7; continue; } // 0x88 board: skip the off-board half
    const p = game._board[i];
    if (!p) continue;
    const r = i >> 4, f = i & 15; // r 0 = 8th rank
    const centre = 3.5 - Math.max(Math.abs(3.5 - r), Math.abs(3.5 - f)); // 0..3
    const adv = p.color === 'w' ? 6 - r : r - 1;
    const bonus = p.type === 'p' ? adv * 8 + centre * 6
      : p.type === 'k' ? -centre * 15
      : p.type === 'r' ? 0 : centre * 10;
    s += (p.color === 'w' ? 1 : -1) * (VAL[p.type] + bonus);
  }
  return s;
}

// shortcut: plain alpha-beta, no quiescence or repetition check, so it is a club-level
// sparring partner, not an analysis engine. Upgrade to Stockfish WASM (GPL) when strength matters.
function search(game, depth, alpha, beta, ply) {
  const inCheck = game.inCheck();
  const sign = game.turn() === 'w' ? 1 : -1;
  if (depth <= 0 && !inCheck) return sign * evaluate(game);
  // chess.js internals (file is vendored, so pinned): public move() regenerates every legal move per call.
  const moves = game._moves();
  if (!moves.length) return inCheck ? ply - MATE : 0;
  if (depth <= 0) return sign * evaluate(game);
  moves.sort((a, b) => (b.captured ? VAL[b.captured] : 0) - (a.captured ? VAL[a.captured] : 0));
  for (const m of moves) {
    game._makeMove(m);
    const score = -search(game, depth - 1, -beta, -alpha, ply + 1);
    game._undoMove();
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return alpha;
}

// Best move for the side to move, or null when the game is over. score is from white's view.
export function bestMove(fen, depth) {
  const game = new Chess(fen);
  const sign = game.turn() === 'w' ? 1 : -1;
  let best = null, alpha = -Infinity;
  const moves = game.moves({ verbose: true }).sort((a, b) => (b.captured ? 1 : 0) - (a.captured ? 1 : 0));
  for (const m of moves) {
    game.move(m);
    const score = -search(game, depth - 1, -Infinity, -alpha, 1);
    game.undo();
    if (score > alpha) { alpha = score; best = m; }
  }
  return best && { from: best.from, to: best.to, promotion: best.promotion, san: best.san, score: sign * alpha };
}

if (typeof WorkerGlobalScope !== 'undefined') {
  onmessage = (e) => postMessage({ id: e.data.id, result: bestMove(e.data.fen, e.data.depth) });
}
