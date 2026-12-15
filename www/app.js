import { Chess } from './vendor/chess.js';
import { MATE } from './engine.js';

const $ = (id) => document.getElementById(id);
// shortcut: pieces are font glyphs, so their shape varies a little per platform. Upgrade to an own SVG set for a fixed look.
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const NAME = { k: 'shoh', q: 'farzin', r: 'rux', b: 'fil', n: 'ot', p: 'piyoda' };
const ANALYSIS_DEPTH = 4;

let game = new Chess();
let flipped = false, selected = null, hint = null, thinking = false, reqId = 0;

const worker = new Worker('./engine.js', { type: 'module' });
const boardEl = $('board');
for (let i = 0; i < 64; i++) boardEl.append(Object.assign(document.createElement('button'), { type: 'button' }));

const analysis = () => $('mode').value === 'analysis';
const botTurn = () => !analysis() && game.turn() !== $('side').value;
const squareAt = (i) => { const j = flipped ? 63 - i : i; return 'abcdefgh'[j % 8] + (8 - (j >> 3)); };

function statusText() {
  if (game.isCheckmate()) return `Mot! ${game.turn() === 'w' ? 'Qoralar' : 'Oqlar'} yutdi`;
  if (game.isStalemate()) return 'Pat — durang';
  if (game.isDraw()) return 'Durang';
  if (thinking && botTurn()) return 'Bot o‘ylayapti…';
  return `${game.turn() === 'w' ? 'Oqlar' : 'Qoralar'} yurishi${game.inCheck() ? ' — shoh!' : ''}`;
}

function render() {
  const last = game.history({ verbose: true }).at(-1);
  const targets = selected ? game.moves({ square: selected, verbose: true }).map((m) => m.to) : [];
  const checkSq = game.inCheck() && game.findPiece({ type: 'k', color: game.turn() })[0];

  [...boardEl.children].forEach((el, i) => {
    const sq = squareAt(i), p = game.get(sq);
    const dark = (sq.charCodeAt(0) + +sq[1]) % 2 === 0;
    el.dataset.sq = sq;
    el.dataset.file = i >= 56 ? sq[0] : '';
    el.dataset.rank = i % 8 === 0 ? sq[1] : '';
    el.className = [
      'sq', dark ? 'dark' : 'light', p && `pc-${p.color}`,
      sq === selected && 'selected', targets.includes(sq) && (p ? 'capture' : 'target'),
      last && (sq === last.from || sq === last.to) && 'last',
      hint && (sq === hint.from || sq === hint.to) && 'best', sq === checkSq && 'check',
    ].filter(Boolean).join(' ');
    el.textContent = p ? GLYPH[p.type] + '︎' : '';
    el.setAttribute('aria-label', p ? `${sq}, ${p.color === 'w' ? 'oq' : 'qora'} ${NAME[p.type]}` : sq);
  });

  $('status').textContent = statusText();

  const h = game.history();
  $('moves').replaceChildren(...Array.from({ length: Math.ceil(h.length / 2) }, (_, i) =>
    Object.assign(document.createElement('li'), { textContent: `${h[2 * i]} ${h[2 * i + 1] ?? ''}` })));
  $('moves').scrollTop = $('moves').scrollHeight;

  $('eval').hidden = !analysis();
  $('side').disabled = $('level').disabled = analysis();
  // A finished game shows its result, not the stale score of the position before it.
  const over = game.isGameOver();
  const s = hint ? hint.score : game.isCheckmate() ? (game.turn() === 'w' ? -MATE : MATE) : over ? 0 : null;
  if (s === null) $('evalText').textContent = '…';
  else {
    $('evalFill').style.width = `${50 + 50 * Math.tanh(s / 400)}%`;
    $('evalText').textContent = over ? (s ? (s > 0 ? '1–0' : '0–1') : '½–½')
      : Math.abs(s) > MATE - 1000 ? `${s > 0 ? '+' : '−'}M${Math.ceil((MATE - Math.abs(s)) / 2)}`
      : `${s > 0 ? '+' : ''}${(s / 100).toFixed(1)}`;
  }
  $('hint').textContent = !analysis() ? '' : hint ? `Eng yaxshi yurish: ${hint.san}` : thinking ? 'Hisoblanmoqda…' : '';
}

// Called after every position change: asks the engine for the bot's move or for the analysis line.
function think() {
  hint = null;
  selected = null;
  reqId++;
  thinking = !game.isGameOver() && (analysis() || botTurn());
  if (thinking) worker.postMessage({ id: reqId, fen: game.fen(), depth: analysis() ? ANALYSIS_DEPTH : +$('level').value });
  render();
}

worker.onmessage = ({ data }) => {
  if (data.id !== reqId || !data.result) return; // answer for a position we already left
  thinking = false;
  if (analysis()) { hint = data.result; render(); } else { game.move(data.result); think(); }
};

const askPromotion = () => new Promise((resolve) => {
  const d = $('promo');
  d.returnValue = '';
  d.onclose = () => resolve(d.returnValue);
  d.showModal();
});

boardEl.addEventListener('click', async (e) => {
  const sq = e.target.dataset.sq;
  if (!sq || game.isGameOver() || botTurn()) return;
  const moves = selected ? game.moves({ square: selected, verbose: true }).filter((m) => m.to === sq) : [];
  if (moves.length) {
    let promotion;
    if (moves[0].promotion && !(promotion = await askPromotion())) return; // picker dismissed
    game.move({ from: selected, to: sq, promotion });
    think();
  } else {
    const p = game.get(sq);
    selected = p && p.color === game.turn() && sq !== selected ? sq : null;
    render();
  }
});

$('new').onclick = () => { game = new Chess(); flipped = !analysis() && $('side').value === 'b'; think(); };
$('undo').onclick = () => { game.undo(); if (botTurn()) game.undo(); think(); };
$('flip').onclick = () => { flipped = !flipped; render(); };
$('mode').onchange = think;
$('side').onchange = () => { flipped = $('side').value === 'b'; think(); };

$('copy').onclick = async () => {
  await navigator.clipboard.writeText(game.pgn());
  $('copy').textContent = 'Nusxalandi ✓';
  setTimeout(() => { $('copy').textContent = 'PGN'; }, 1500);
};

$('load').onclick = () => { $('loadErr').textContent = ''; $('loadDlg').showModal(); };
$('loadOk').onclick = (e) => {
  const text = $('loadText').value.trim(), g = new Chess();
  try {
    if (!text) throw new Error('empty');
    try { g.load(text); } catch { g.loadPgn(text); }
  } catch {
    e.preventDefault(); // keep the dialog open
    $('loadErr').textContent = 'FEN yoki PGN noto‘g‘ri';
    return;
  }
  game = g;
  think();
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
think();
