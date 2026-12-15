import test from 'node:test';
import assert from 'node:assert/strict';
import { bestMove, MATE } from '../www/engine.js';

test('finds mate in one', () => {
  const r = bestMove('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 2);
  assert.equal(r.san, 'Ra8#');
  assert.ok(r.score > MATE - 10);
});

test('takes a hanging queen', () => {
  const r = bestMove('rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', 1);
  assert.equal(r.san, 'Nxh4');
});

test('score is from white\'s view when black is to move', () => {
  assert.ok(bestMove('4k3/8/8/8/8/8/8/3QK3 b - - 0 1', 2).score > 500);
});

test('returns null when the game is over', () => {
  assert.equal(bestMove('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', 2), null);
});

test('depth 3 is fast enough for a phone', () => {
  const t = performance.now();
  bestMove('r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 8', 3);
  const ms = performance.now() - t;
  console.log(`depth 3 middlegame: ${ms.toFixed(0)} ms`);
  assert.ok(ms < 3000);
});
