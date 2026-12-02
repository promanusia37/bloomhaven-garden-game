// Bloomhaven bootstrap: canvas setup, the animation loop, demo staging for
// screenshots (?demo=spring|summer|autumn|winter|harvest|water|mid) and a small
// test hook (window.__bloomhaven) so automated play-tests can drive the game.

import { createState, applyDemo } from './state.js';
import { draw, VIEW_W, VIEW_H } from './render.js';
import { attachInput } from './input.js';
import { startBirdsong, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW_W * dpr;
  canvas.height = VIEW_H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

fitCanvas();
window.addEventListener('resize', fitCanvas);

const state = createState();
const ui = { mouse: { x: -100, y: -100 }, mouseDown: false };

function announce() {
  const names = ['Spring', 'Summer', 'Autumn', 'Winter'];
  status.textContent = `Day ${state.day} of ${names[state.seasonIndex]}, year ${state.year}. ${state.coins} coins.`;
}

attachInput(canvas, state, ui, announce);

// Demo staging: ?demo=<name> drops straight into a mid-game garden so a
// screenshot shows beds, crops at every stage, inventories and the calendar.
const params = new URLSearchParams(window.location.search);
const demo = params.get('demo') || params.get('shot');
if (demo) {
  applyDemo(state, demo);
  unlockAudio();
} else {
  startBirdsong();
}

let last = performance.now();
function frame(now) {
  const dt = now - last;
  last = now;
  void dt;
  draw(ctx, state, ui, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__bloomhaven = {
  state,
  ui,
  version: '1.0.0',
};
