// Bloomhaven renderer: every pixel of the garden, HUD, calendar and tool belt,
// drawn on one canvas. Layout is fixed at 1280x720 and scaled to the window.

import { CROPS, CROP_BY_ID, stageOf, STAGE_NAMES } from './crops.js';
import { SEASONS, seasonOf, inSeasonCrops } from './seasons.js';
import { CAN_MAX, season, plotReady } from './state.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

// ---- layout ---------------------------------------------------------------

export const TOP_BAR = { x: 0, y: 0, w: 1280, h: 54 };
export const LEFT_PANEL = { x: 8, y: 62, w: 188, h: 650 };
export const RIGHT_PANEL = { x: 1084, y: 62, w: 188, h: 650 };
export const GARDEN = { x: 204, y: 62, w: 872, h: 650 };

const BED_W = 272;
const BED_H = 192;
const BED_X = [216, 504, 792];
const BED_Y = [76, 288];
const PLOT_W = 120;
const PLOT_H = 78;

export function plotRect(index) {
  const bed = Math.floor(index / 4);
  const inBed = index % 4;
  const col = inBed % 2;
  const row = Math.floor(inBed / 2);
  return {
    x: BED_X[bed % 3] + 12 + col * 128,
    y: BED_Y[Math.floor(bed / 3)] + 14 + row * 86,
    w: PLOT_W,
    h: PLOT_H,
  };
}

export function plotAt(x, y) {
  for (let i = 0; i < 24; i++) {
    const r = plotRect(i);
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}

export const WELL_RECT = { x: 232, y: 556, w: 150, h: 120 };
export const POND_RECT = { x: 856, y: 540, w: 208, h: 140 };
export const END_DAY_RECT = { x: 1006, y: 10, w: 118, h: 34 };
export const SOUND_RECT = { x: 1132, y: 10, w: 34, h: 34 };
export const PAUSE_RECT = { x: 1174, y: 10, w: 34, h: 34 };
export const SELL_ALL_RECT = { x: 1096, y: 522, w: 164, h: 30 };

export function seedRowRect(i) {
  return { x: 16, y: 96 + i * 46, w: 172, h: 42 };
}
export function buyRect(i) {
  return { x: 138, y: 100 + i * 46, w: 46, h: 34 };
}
export function toolRect(kind) {
  return kind === 'can' ? { x: 16, y: 384, w: 172, h: 46 } : { x: 16, y: 436, w: 172, h: 46 };
}
export function harvestRowRect(i) {
  return { x: 1092, y: 402 + i * 19, w: 172, h: 18 };
}

// ---- small drawing helpers ------------------------------------------------

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(255,251,235,0.94)') {
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,20,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, s, x, y, size, color, weight = '600', align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

// Word-wrap a line into the panel width, drawing each wrapped line below the last.
function wrapText(ctx, s, x, y, maxW, size, color) {
  ctx.font = `700 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  const words = s.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, cy, size, color, '700');
      line = word;
      cy += size + 4;
    } else {
      line = trial;
    }
  }
  if (line) text(ctx, line, x, cy, size, color, '700');
  return cy;
}

// A small dark pill behind a status label so it stays readable over the crop.
function pillLabel(ctx, label, cx, y, size, color) {
  ctx.font = `800 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = 'rgba(43,32,12,0.78)';
  rr(ctx, cx - w / 2, y - size - 2, w, size + 7, 7);
  ctx.fill();
  text(ctx, label, cx, y, size, color, '800', 'center');
}

function leaf(ctx, x, y, len, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -len / 2, len * 0.32, len / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function coinIcon(ctx, x, y, r) {
  ctx.fillStyle = '#f7c948';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#b8860b';
  ctx.font = `bold ${Math.round(r * 1.1)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('¢', x, y + 1);
}

// ---- crop sprites -----------------------------------------------------------

function drawCrop(ctx, crop, stage, cx, baseY, scale, wilted, t) {
  const s = scale;
  ctx.save();
  ctx.translate(cx, baseY);
  if (wilted) {
    ctx.globalAlpha = 0.75;
    ctx.rotate(0.12);
  }
  const leafCol = wilted ? '#8a9a6a' : crop.leaf;
  const sway = Math.sin(t / 900 + cx) * 2 * s;
  if (stage === 0) {
    ctx.fillStyle = '#5a3a22';
    for (const [dx, dy] of [[-8, -2], [6, -4], [0, -8]]) {
      ctx.beginPath();
      ctx.arc(dx * s, dy * s, 3 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (stage === 1) {
    ctx.strokeStyle = leafCol;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-2 * s, -12 * s, -6 * s, -16 * s);
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(2 * s, -12 * s, 6 * s, -16 * s);
    ctx.stroke();
    leaf(ctx, -6 * s, -16 * s, 9 * s, -0.9, leafCol);
    leaf(ctx, 6 * s, -16 * s, 9 * s, 0.9, leafCol);
  } else if (stage === 2) {
    ctx.strokeStyle = leafCol;
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway, -18 * s, sway * 1.5, -26 * s);
    ctx.stroke();
    for (const [dx, dy, a] of [[-12, -18, -0.8], [12, -18, 0.8], [-6, -26, -0.4], [7, -26, 0.4], [0, -30, 0]]) {
      leaf(ctx, dx * s + sway * 0.4, dy * s, 13 * s, a, leafCol);
    }
  } else if (stage === 3) {
    ctx.strokeStyle = leafCol;
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway, -22 * s, sway * 1.5, -34 * s);
    ctx.stroke();
    for (const [dx, dy, a] of [[-14, -22, -0.8], [14, -22, 0.8], [-8, -32, -0.4], [9, -32, 0.4], [0, -38, 0]]) {
      leaf(ctx, dx * s + sway * 0.4, dy * s, 14 * s, a, leafCol);
    }
    ctx.fillStyle = crop.color;
    for (const [dx, dy] of [[-10, -34], [10, -36], [0, -42]]) {
      ctx.beginPath();
      ctx.arc(dx * s + sway * 0.5, dy * s, 4.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawMature(ctx, crop, sway, s, wilted);
  }
  ctx.restore();
}

function drawMature(ctx, crop, sway, s, wilted) {
  const fruit = wilted ? '#9a8a7a' : crop.color;
  const leafCol = wilted ? '#8a9a6a' : crop.leaf;
  ctx.strokeStyle = leafCol;
  ctx.lineWidth = 5 * s;
  if (crop.id === 'sunflower') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway, -26 * s, sway * 1.6, -52 * s);
    ctx.stroke();
    leaf(ctx, -12 * s, -30 * s, 15 * s, -0.8, leafCol);
    leaf(ctx, 12 * s, -24 * s, 15 * s, 0.8, leafCol);
    const hx = sway * 1.6;
    const hy = -56 * s;
    ctx.fillStyle = '#f7c948';
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(hx + Math.cos(a) * 13 * s, hy + Math.sin(a) * 13 * s, 7 * s, 4 * s, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6b4a2f';
    ctx.beginPath();
    ctx.arc(hx, hy, 10 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (crop.id === 'corn') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway, -26 * s, sway * 1.4, -52 * s);
    ctx.stroke();
    leaf(ctx, -14 * s, -26 * s, 18 * s, -0.9, leafCol);
    leaf(ctx, 14 * s, -32 * s, 18 * s, 0.9, leafCol);
    leaf(ctx, -8 * s, -44 * s, 14 * s, -0.5, leafCol);
    ctx.fillStyle = fruit;
    ctx.save();
    ctx.translate(-10 * s + sway * 0.5, -38 * s);
    ctx.rotate(0.25);
    rr(ctx, -5 * s, -12 * s, 10 * s, 24 * s, 5 * s);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = fruit;
    ctx.save();
    ctx.translate(11 * s + sway * 0.5, -30 * s);
    ctx.rotate(-0.25);
    rr(ctx, -5 * s, -12 * s, 10 * s, 24 * s, 5 * s);
    ctx.fill();
    ctx.restore();
  } else if (crop.id === 'pumpkin') {
    for (const [dx, dy, a] of [[-16, -12, -0.7], [16, -12, 0.7], [0, -20, 0]]) leaf(ctx, dx * s, dy * s, 15 * s, a, leafCol);
    ctx.fillStyle = fruit;
    ctx.beginPath();
    ctx.ellipse(0, -14 * s, 20 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = crop.dark;
    ctx.lineWidth = 2 * s;
    for (const off of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.ellipse(off * s, -14 * s, 4 * s, 14 * s, 0, -Math.PI / 2.4, Math.PI / 2.4);
      ctx.stroke();
    }
    ctx.strokeStyle = leafCol;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(0, -28 * s);
    ctx.quadraticCurveTo(4 * s, -36 * s, 10 * s, -34 * s);
    ctx.stroke();
  } else if (crop.id === 'carrot') {
    leaf(ctx, -8 * s, -18 * s, 16 * s, -0.5, leafCol);
    leaf(ctx, 0, -22 * s, 18 * s, 0, leafCol);
    leaf(ctx, 8 * s, -18 * s, 16 * s, 0.5, leafCol);
    ctx.fillStyle = fruit;
    ctx.beginPath();
    ctx.moveTo(-8 * s, -10 * s);
    ctx.lineTo(8 * s, -10 * s);
    ctx.lineTo(0, 8 * s);
    ctx.closePath();
    ctx.fill();
  } else {
    // Tomato and strawberry: leafy bush with round fruit.
    for (const [dx, dy, a] of [[-16, -14, -0.8], [16, -14, 0.8], [-8, -26, -0.4], [9, -26, 0.4], [0, -30, 0]]) {
      leaf(ctx, dx * s + sway * 0.4, dy * s, 15 * s, a, leafCol);
    }
    const spots = crop.id === 'strawberry'
      ? [[-12, -16], [10, -20], [0, -10], [14, -8], [-4, -26]]
      : [[-13, -14], [12, -18], [0, -12], [15, -6], [-5, -24]];
    ctx.fillStyle = fruit;
    for (const [dx, dy] of spots) {
      ctx.beginPath();
      ctx.arc(dx * s + sway * 0.4, dy * s, (crop.id === 'strawberry' ? 5 : 6.5) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(-14 * s, -16 * s, 2 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWeed(ctx, cx, baseY, t) {
  const sway = Math.sin(t / 700 + cx) * 1.5;
  ctx.strokeStyle = '#3f7d2c';
  ctx.lineWidth = 2.5;
  for (const a of [-0.7, -0.3, 0, 0.35, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + Math.sin(a) * 8 + sway, baseY - 14, cx + Math.sin(a) * 14 + sway, baseY - 24 - Math.abs(a) * 4);
    ctx.stroke();
  }
}

function drawWateringCan(ctx, x, y, scale, tilt = -0.15) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  // Body
  ctx.fillStyle = '#3f8fd2';
  rr(ctx, -16, -10, 30, 22, 6);
  ctx.fill();
  ctx.strokeStyle = '#1f5f9e';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Spout
  ctx.strokeStyle = '#1f5f9e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(12, -4);
  ctx.lineTo(26, -16);
  ctx.stroke();
  ctx.fillStyle = '#7fb8e8';
  ctx.beginPath();
  ctx.arc(28, -18, 5, 0, Math.PI * 2);
  ctx.fill();
  // Handle
  ctx.strokeStyle = '#1f5f9e';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(-16, 1, 10, Math.PI * 0.6, Math.PI * 1.5);
  ctx.stroke();
  // Water drops from the rose
  ctx.fillStyle = '#7ec8f7';
  for (const [dx, dy] of [[30, -10], [35, -4], [26, -4]]) {
    ctx.beginPath();
    ctx.arc(dx, dy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---- main draw --------------------------------------------------------------

export function draw(ctx, state, ui, t) {
  const s = season(state);
  drawSky(ctx, s, t);
  drawTopBar(ctx, state, t);
  drawLeftPanel(ctx, state);
  drawRightPanel(ctx, state);
  drawGarden(ctx, state, ui, t);
  drawFx(ctx, state, t);
  drawCursorTool(ctx, state, ui, t);
  drawToast(ctx, state, t);
  if (state.screen === 'title') drawTitle(ctx, state, t);
  if (state.screen === 'paused') drawPaused(ctx);
  if (state.screen === 'yearend') drawYearEnd(ctx, state);
}

function drawSky(ctx, s, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, s.skyTop);
  grad.addColorStop(0.55, s.skyBot);
  grad.addColorStop(1, s.grassDark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting clouds over the garden
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 3; i++) {
    const cx = ((t / 60 + i * 430) % 1500) - 120;
    const cy = 70 + i * 24;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26, cy + 4, 30, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTopBar(ctx, state, t) {
  ctx.fillStyle = 'rgba(43,66,32,0.92)';
  ctx.fillRect(0, 0, VIEW_W, TOP_BAR.h);
  leaf(ctx, 26, 30, 16, -0.7, '#8fd06a');
  leaf(ctx, 26, 30, 16, 0.5, '#6db84e');
  text(ctx, 'BLOOMHAVEN', 48, 33, 24, '#fff8e0', '800');
  text(ctx, 'Four Seasons Garden', 250, 33, 12, '#cfe8b0', '600');
  // Day + season, centred
  const s = season(state);
  text(ctx, `Day ${state.day} of ${s.name}`, 620, 33, 20, '#ffffff', '800', 'center');
  text(ctx, `Year ${state.year} · ${state.day}/10`, 620, 48, 11, '#cfe8b0', '600', 'center');
  // Season dots
  for (let i = 0; i < 4; i++) {
    const x = 730 + i * 26;
    ctx.fillStyle = i === state.seasonIndex ? SEASONS[i].accent : 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(x, 27, i === state.seasonIndex ? 9 : 7, 0, Math.PI * 2);
    ctx.fill();
    if (i === state.seasonIndex) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  // Coins
  coinIcon(ctx, 852, 27, 12);
  text(ctx, `${state.coins}¢`, 870, 34, 20, '#ffd23d', '800');
  // End Day button
  ctx.fillStyle = '#ff9f2e';
  rr(ctx, END_DAY_RECT.x, END_DAY_RECT.y, END_DAY_RECT.w, END_DAY_RECT.h, 8);
  ctx.fill();
  ctx.strokeStyle = '#b25f0a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, 'End Day ▶', END_DAY_RECT.x + 59, END_DAY_RECT.y + 23, 15, '#3a2400', '800', 'center');
  // Sound + pause
  for (const [rect, label] of [[SOUND_RECT, state.muted ? '✕' : '♪'], [PAUSE_RECT, 'II']]) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    text(ctx, label, rect.x + 17, rect.y + 24, 15, '#fff', '800', 'center');
  }
  void t;
}

function drawLeftPanel(ctx, state) {
  panel(ctx, LEFT_PANEL.x, LEFT_PANEL.y, LEFT_PANEL.w, LEFT_PANEL.h);
  text(ctx, 'SEED SHOP', 20, 88, 15, '#5a3a1a', '800');
  text(ctx, 'click a row to pick · BUY for +1', 20, 104, 10, '#8a6a45', '600');
  CROPS.forEach((crop, i) => {
    const r = seedRowRect(i);
    const selected = state.tool === `seed:${crop.id}`;
    ctx.fillStyle = selected ? '#ffe9a8' : i % 2 ? '#f7efdc' : '#fffaf0';
    rr(ctx, r.x, r.y, r.w, r.h, 7);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#e07840';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = crop.color;
    ctx.beginPath();
    ctx.arc(r.x + 14, r.y + 21, 8, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, crop.name, r.x + 28, r.y + 19, 14, '#3a2a12', '700');
    text(ctx, `${crop.growDays}d · ${crop.sellPrice}¢`, r.x + 28, r.y + 35, 10, '#8a6a45', '600');
    text(ctx, `×${state.seeds[crop.id] ?? 0}`, r.x + 96, r.y + 27, 14, '#3a2a12', '800');
    const b = buyRect(i);
    ctx.fillStyle = state.coins >= crop.seedPrice ? '#58a34a' : '#b0a890';
    rr(ctx, b.x, b.y, b.w, b.h, 6);
    ctx.fill();
    text(ctx, `${crop.seedPrice}¢`, b.x + 23, b.y + 22, 12, '#fff', '800', 'center');
    text(ctx, crop.key, r.x + 4, r.y + 13, 9, '#b08a5a', '700');
  });
  // Tools (stacked, full width so labels never clip)
  text(ctx, 'TOOLS', 20, 378, 15, '#5a3a1a', '800');
  const canR = toolRect('can');
  const harR = toolRect('harvest');
  for (const [rect, kind, label, sub] of [
    [canR, 'can', 'Watering Can', `W · ${state.canWater}/${CAN_MAX} water`],
    [harR, 'harvest', 'Harvest Tool', 'H · click a ripe crop'],
  ]) {
    const selected = state.tool === kind;
    ctx.fillStyle = selected ? '#cfe8ff' : '#f7efdc';
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.strokeStyle = selected ? '#2f7fd0' : 'rgba(90,60,20,0.3)';
    ctx.lineWidth = selected ? 2.5 : 1.5;
    ctx.stroke();
    if (kind === 'can') drawWateringCan(ctx, rect.x + 26, rect.y + 24, 0.85, -0.1);
    else {
      ctx.fillStyle = '#b07a3a';
      rr(ctx, rect.x + 14, rect.y + 26, 26, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#e63956';
      ctx.beginPath();
      ctx.arc(rect.x + 22, rect.y + 24, 5, 0, Math.PI * 2);
      ctx.arc(rect.x + 32, rect.y + 22, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, label, rect.x + 52, rect.y + 20, 13, '#3a2a12', '700');
    text(ctx, sub, rect.x + 52, rect.y + 37, 11, '#8a6a45', '600');
  }
  // Water meter
  text(ctx, 'CAN WATER', 20, 508, 11, '#5a3a1a', '800');
  ctx.fillStyle = '#d8cbb0';
  rr(ctx, 20, 516, 164, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#3f8fd2';
  const wfrac = state.canWater / CAN_MAX;
  if (wfrac > 0) {
    rr(ctx, 20, 516, Math.max(12, 164 * wfrac), 12, 6);
    ctx.fill();
  }
  text(ctx, 'Refill at the stone well →', 20, 548, 11, '#2f6fb0', '700');
  text(ctx, 'Space = End Day', 20, 572, 11, '#8a6a45', '600');
  text(ctx, 'M = sound · P = pause', 20, 590, 11, '#8a6a45', '600');
  text(ctx, 'Ripe crops glow —', 20, 616, 11, '#8a6a45', '600');
  text(ctx, 'click them to harvest.', 20, 632, 11, '#8a6a45', '600');
  text(ctx, 'Weeds steal the plot:', 20, 658, 11, '#8a6a45', '600');
  text(ctx, 'click a weed to pull it.', 20, 674, 11, '#8a6a45', '600');
}

function drawRightPanel(ctx, state) {
  panel(ctx, RIGHT_PANEL.x, RIGHT_PANEL.y, RIGHT_PANEL.w, RIGHT_PANEL.h);
  const s = season(state);
  text(ctx, 'SEASON CALENDAR', 1096, 88, 15, '#5a3a1a', '800');
  SEASONS.forEach((seasonDef, i) => {
    const y = 100 + i * 52;
    const current = i === state.seasonIndex;
    ctx.fillStyle = current ? '#fff3c4' : '#f7efdc';
    rr(ctx, 1092, y, 172, 46, 8);
    ctx.fill();
    if (current) {
      ctx.strokeStyle = seasonDef.accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.fillStyle = seasonDef.accent;
    ctx.beginPath();
    ctx.arc(1106, y + 14, 7, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, seasonDef.name, 1118, y + 19, 13, '#3a2a12', '800');
    // Day dots
    for (let d = 0; d < 10; d++) {
      const dx = 1118 + d * 14;
      const done = current ? d < state.day : i < state.seasonIndex;
      ctx.fillStyle = done ? seasonDef.accent : 'rgba(90,60,20,0.25)';
      ctx.beginPath();
      ctx.arc(dx, y + 34, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (current) text(ctx, 'NOW', 1258, y + 19, 10, seasonDef.accent, '800', 'right');
  });
  text(ctx, `Day ${state.day} of ${s.name} — ${10 - state.day} days left`, 1096, 322, 12, '#5a3a1a', '800');
  text(ctx, s.leaf, 1096, 338, 11, '#8a6a45', '600');
  const good = inSeasonCrops(CROPS, s.id);
  const seasonLine = good.length > 0 ? `In season: ${good.map((c) => c.name).join(', ')}` : 'In season: none — plant hardy crops';
  wrapText(ctx, seasonLine, 1096, 356, 168, 11, '#2f7d32');
  // Harvest basket
  text(ctx, 'HARVEST BASKET', 1096, 398, 13, '#5a3a1a', '800');
  const anyHarvest = CROPS.some((crop) => (state.harvest[crop.id] ?? 0) > 0);
  if (!anyHarvest) {
    text(ctx, 'Empty — harvest a ripe crop!', 1096, 420, 11, '#b0a890', '600');
  } else {
    CROPS.forEach((crop, i) => {
      const n = state.harvest[crop.id] ?? 0;
      const r = harvestRowRect(i);
      ctx.fillStyle = crop.color;
      ctx.beginPath();
      ctx.arc(r.x + 6, r.y + 9, 5, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, crop.name, r.x + 16, r.y + 13, 11, n > 0 ? '#3a2a12' : '#b0a890', '700');
      text(ctx, `×${n}  ·  ${crop.sellPrice}¢ ea`, r.x + 172, r.y + 13, 11, n > 0 ? '#3a2a12' : '#b0a890', '700', 'right');
    });
  }
  ctx.fillStyle = '#e07840';
  rr(ctx, SELL_ALL_RECT.x, SELL_ALL_RECT.y, SELL_ALL_RECT.w, SELL_ALL_RECT.h, 8);
  ctx.fill();
  text(ctx, 'SELL ALL HARVEST', SELL_ALL_RECT.x + 82, SELL_ALL_RECT.y + 20, 13, '#fff', '800', 'center');
  // Score strip
  text(ctx, `Earned: ${state.earned}¢  ·  Harvests: ${state.harvests}`, 1096, 568, 11, '#5a3a1a', '700');
  text(ctx, `Planted: ${state.planted}  ·  Watered: ${state.wateredCount}`, 1096, 586, 11, '#8a6a45', '600');
  text(ctx, 'Year ends after Winter', 1096, 614, 11, '#8a6a45', '600');
  text(ctx, 'Day 10 — then your score!', 1096, 630, 11, '#8a6a45', '600');
  text(ctx, 'Goal: a full, happy year.', 1096, 658, 11, '#2f7d32', '700');
  text(ctx, 'Bloomhaven — grown by you.', 1096, 674, 10, '#b0a890', '600');
}

function drawGarden(ctx, state, ui, t) {
  const s = season(state);
  // Grass
  ctx.fillStyle = s.grass;
  rr(ctx, GARDEN.x, GARDEN.y, GARDEN.w, GARDEN.h, 14);
  ctx.fill();
  // Mow stripes
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 5; i++) ctx.fillRect(GARDEN.x, GARDEN.y + i * 130, GARDEN.w, 65);
  // Fence
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(GARDEN.x + 14, GARDEN.y + 8);
  ctx.lineTo(GARDEN.x + GARDEN.w - 14, GARDEN.y + 8);
  ctx.moveTo(GARDEN.x + 14, GARDEN.y + GARDEN.h - 8);
  ctx.lineTo(GARDEN.x + GARDEN.w - 14, GARDEN.y + GARDEN.h - 8);
  ctx.stroke();
  ctx.fillStyle = '#a8845a';
  for (let x = GARDEN.x + 20; x < GARDEN.x + GARDEN.w - 10; x += 54) {
    ctx.fillRect(x, GARDEN.y + 2, 6, 14);
    ctx.fillRect(x, GARDEN.y + GARDEN.h - 16, 6, 14);
  }
  // Beds + plots
  for (let bed = 0; bed < 6; bed++) {
    const bx = BED_X[bed % 3];
    const by = BED_Y[Math.floor(bed / 3)];
    ctx.fillStyle = '#8a6a3a';
    rr(ctx, bx - 4, by - 4, BED_W + 8, BED_H + 8, 10);
    ctx.fill();
    ctx.fillStyle = s.soil;
    rr(ctx, bx, by, BED_W, BED_H, 8);
    ctx.fill();
    for (let k = 0; k < 4; k++) {
      const idx = bed * 4 + k;
      drawPlot(ctx, state, idx, t, ui);
    }
  }
  drawWell(ctx, state, t);
  drawPond(ctx, t);
  drawCritters(ctx, state, t);
}

function drawPlot(ctx, state, index, t, ui) {
  const r = plotRect(index);
  const plot = state.plots[index];
  const hovered = ui.mouse.x >= r.x && ui.mouse.x < r.x + r.w && ui.mouse.y >= r.y && ui.mouse.y < r.y + r.h;
  // Soil mound
  ctx.fillStyle = plot.watered ? '#4a2f1c' : '#7d5a38';
  rr(ctx, r.x, r.y, r.w, r.h, 9);
  ctx.fill();
  ctx.fillStyle = plot.watered ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.10)';
  rr(ctx, r.x + 4, r.y + 4, r.w - 8, 10, 5);
  ctx.fill();
  // Watered sparkle
  if (plot.watered) {
    ctx.fillStyle = 'rgba(126,200,247,0.9)';
    for (const [dx, dy] of [[14, 12], [r.w - 18, 16], [r.w / 2, 10]]) {
      ctx.beginPath();
      ctx.arc(r.x + dx, r.y + dy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const cx = r.x + r.w / 2;
  const baseY = r.y + r.h - 12;
  if (plot.weed) drawWeed(ctx, cx - 18, baseY, t);
  if (plot.crop) {
    const crop = CROP_BY_ID[plot.crop];
    const stage = stageOf(plot.growth);
    drawCrop(ctx, crop, stage, cx, baseY, 1, plot.wilted, t);
    if (stage === 4) {
      // Ripe glow
      const pulse = 0.5 + 0.3 * Math.sin(t / 300);
      ctx.strokeStyle = `rgba(255,210,61,${pulse})`;
      ctx.lineWidth = 3;
      rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 8);
      ctx.stroke();
      pillLabel(ctx, 'READY!', cx, r.y + 15, 11, '#ffd23d');
    } else {
      // Growth bar
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      rr(ctx, r.x + 18, r.y + r.h - 9, r.w - 36, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = '#8fd06a';
      rr(ctx, r.x + 18, r.y + r.h - 9, Math.max(5, (r.w - 36) * plot.growth), 5, 2.5);
      ctx.fill();
    }
    if (plot.wilted) pillLabel(ctx, 'THIRSTY!', cx, r.y + 15, 11, '#ffb0a0');
  } else if (!plot.weed) {
    text(ctx, '· · ·', cx, baseY - 8, 14, 'rgba(255,255,255,0.35)', '700', 'center');
  }
  if (plot.weed) pillLabel(ctx, 'WEED — click to pull', cx, r.y + 15, 10, '#d8ffd0');
  if (hovered && state.screen === 'play') {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    rr(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 8);
    ctx.stroke();
  }
}

function drawWell(ctx, state, t) {
  const r = WELL_RECT;
  text(ctx, 'STONE WELL', r.x + 75, r.y + 12, 12, '#2c4a2e', '800', 'center');
  // Stone base
  ctx.fillStyle = '#9a9a92';
  ctx.beginPath();
  ctx.ellipse(r.x + 75, r.y + 78, 52, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6f6f68';
  ctx.beginPath();
  ctx.ellipse(r.x + 75, r.y + 72, 44, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2f5f8f';
  ctx.beginPath();
  ctx.ellipse(r.x + 75, r.y + 70, 34, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  // Roof posts + roof
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(r.x + 34, r.y + 22, 8, 52);
  ctx.fillRect(r.x + 108, r.y + 22, 8, 52);
  ctx.fillStyle = '#c65a3a';
  ctx.beginPath();
  ctx.moveTo(r.x + 22, r.y + 26);
  ctx.lineTo(r.x + 75, r.y + 2);
  ctx.lineTo(r.x + 128, r.y + 26);
  ctx.closePath();
  ctx.fill();
  // Bucket + rope
  ctx.strokeStyle = '#e8e0c0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(r.x + 75, r.y + 6);
  ctx.lineTo(r.x + 75, r.y + 52);
  ctx.stroke();
  ctx.fillStyle = '#8a6a3a';
  ctx.fillRect(r.x + 65, r.y + 52, 20, 12);
  // Hint when can is low
  if (state.canWater <= 3) {
    const pulse = 0.6 + 0.4 * Math.sin(t / 250);
    text(ctx, 'CLICK TO REFILL!', r.x + 75, r.y + 116, 12, `rgba(255,240,180,${pulse})`, '800', 'center');
  } else {
    text(ctx, 'click to refill the can', r.x + 75, r.y + 116, 11, 'rgba(255,255,255,0.75)', '600', 'center');
  }
}

function drawPond(ctx, t) {
  const r = POND_RECT;
  text(ctx, 'THE POND', r.x + 104, r.y + 12, 12, '#2c4a2e', '800', 'center');
  ctx.fillStyle = '#4a90c2';
  ctx.beginPath();
  ctx.ellipse(r.x + 104, r.y + 76, 96, 50, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6fb3e0';
  ctx.beginPath();
  ctx.ellipse(r.x + 104, r.y + 72, 84, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const ry = r.y + 56 + i * 18;
    const phase = (t / 900 + i * 1.7) % 1;
    ctx.beginPath();
    ctx.ellipse(r.x + 104, ry, 30 + phase * 40, 6 + phase * 3, 0, 0, Math.PI * 2);
    ctx.globalAlpha = 0.6 * (1 - phase);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Reeds
  ctx.strokeStyle = '#2f7d32';
  ctx.lineWidth = 3;
  for (const [dx, h] of [[-88, 26], [-78, 34], [86, 30], [76, 22]]) {
    ctx.beginPath();
    ctx.moveTo(r.x + 104 + dx, r.y + 100);
    ctx.lineTo(r.x + 104 + dx, r.y + 100 - h);
    ctx.stroke();
  }
}

function drawCritters(ctx, state, t) {
  // Butterflies drift over the beds
  const spots = [
    { x: 300 + Math.sin(t / 1600) * 40, y: 130 + Math.cos(t / 1100) * 14, c: '#ff8fb3' },
    { x: 700 + Math.cos(t / 1400) * 50, y: 340 + Math.sin(t / 1300) * 16, c: '#ffd23d' },
    { x: 950 + Math.sin(t / 1800) * 36, y: 170 + Math.cos(t / 1500) * 12, c: '#b388ff' },
  ];
  for (const b of spots) {
    const flap = Math.sin(t / 90) * 0.5;
    ctx.fillStyle = b.c;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(flap * 0.3);
    ctx.beginPath();
    ctx.ellipse(-5, 0, 6, 4, -0.5, 0, Math.PI * 2);
    ctx.ellipse(5, 0, 6, 4, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // A bee circles the sunflowers
  const bx = 620 + Math.cos(t / 800) * 60;
  const by = 330 + Math.sin(t / 800) * 24;
  ctx.fillStyle = '#f7c948';
  ctx.beginPath();
  ctx.arc(bx, by, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2a12';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(bx - 2, by - 4);
  ctx.lineTo(bx - 2, by + 4);
  ctx.moveTo(bx + 2, by - 4);
  ctx.lineTo(bx + 2, by + 4);
  ctx.stroke();
  void state;
}

function drawFx(ctx, state, t) {
  const now = t;
  state.fx = state.fx.filter((f) => now < f.until);
  for (const f of state.fx) {
    const p = 1 - (f.until - now) / f.life;
    if (f.kind === 'drop') {
      ctx.fillStyle = `rgba(126,200,247,${1 - p})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y + p * 26, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === 'spark') {
      ctx.fillStyle = `rgba(255,210,61,${1 - p})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y - p * 22, 3 + (1 - p) * 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === 'float') {
      ctx.globalAlpha = 1 - p;
      text(ctx, f.label, f.x, f.y - p * 30, 15, f.color, '800', 'center');
      ctx.globalAlpha = 1;
    }
  }
}

function drawCursorTool(ctx, state, ui, t) {
  if (state.screen !== 'play' || ui.mouse.x < 0) return;
  const { x, y } = ui.mouse;
  if (state.tool === 'can') {
    drawWateringCan(ctx, x + 14, y - 6, 1.05, -0.12);
    if (ui.mouseDown) {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = 'rgba(126,200,247,0.9)';
        ctx.beginPath();
        ctx.arc(x + 40 + i * 7, y + 14 + ((t / 40 + i * 9) % 18), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (state.tool === 'harvest') {
    ctx.fillStyle = '#b07a3a';
    rr(ctx, x - 2, y + 2, 30, 18, 5);
    ctx.fill();
    ctx.fillStyle = '#e63956';
    ctx.beginPath();
    ctx.arc(x + 8, y, 5, 0, Math.PI * 2);
    ctx.arc(x + 20, y - 2, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (state.tool.startsWith('seed:')) {
    const crop = CROP_BY_ID[state.tool.slice(5)];
    if (crop) {
      ctx.fillStyle = '#fffaf0';
      rr(ctx, x - 4, y - 6, 22, 28, 4);
      ctx.fill();
      ctx.strokeStyle = '#8a6a45';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = crop.color;
      ctx.beginPath();
      ctx.arc(x + 7, y + 8, 6, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, crop.name, x + 24, y + 12, 12, '#3a2a12', '700');
    }
  }
}

function drawToast(ctx, state, t) {
  if (!state.toast || t > state.toastUntil) return;
  const w = ctx.measureText(state.toast).width + 36;
  ctx.fillStyle = 'rgba(43,66,32,0.92)';
  rr(ctx, VIEW_W / 2 - w / 2, VIEW_H - 52, w, 32, 16);
  ctx.fill();
  text(ctx, state.toast, VIEW_W / 2, VIEW_H - 30, 14, '#fff8e0', '700', 'center');
}

function drawTitle(ctx, state, t) {
  ctx.fillStyle = 'rgba(20,40,18,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 290, 90, 700, 540, 'rgba(255,251,235,0.97)');
  leaf(ctx, 430, 160, 34, -0.7, '#6db84e');
  leaf(ctx, 430, 160, 34, 0.5, '#8fd06a');
  text(ctx, 'BLOOMHAVEN', 640, 178, 58, '#2f6b2f', '800', 'center');
  text(ctx, '— Four Seasons Garden —', 640, 212, 20, '#8a6a45', '700', 'center');
  text(ctx, 'Plant it. Water it. Watch it bloom through', 640, 262, 16, '#3a2a12', '600', 'center');
  text(ctx, 'Spring, Summer, Autumn and Winter.', 640, 286, 16, '#3a2a12', '600', 'center');
  const lines = [
    '1–6  pick a seed   ·   click a plot to plant it',
    'W  watering can   ·   click a plot to water it',
    'H  harvest tool   ·   click a glowing ripe crop',
    'Click a weed to pull it  ·  refill the can at the well',
    'SPACE ends the day — crops grow only when watered',
    'In-season crops grow twice as fast. Sell harvests,',
    'buy more seeds, and finish a full year of gardening!',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 330 + i * 26, 15, '#5a3a1a', '600', 'center'));
  const pulse = 0.65 + 0.35 * Math.sin(t / 350);
  ctx.fillStyle = `rgba(88,163,74,${pulse})`;
  rr(ctx, 490, 530, 300, 52, 12);
  ctx.fill();
  text(ctx, 'CLICK TO START  ▶', 640, 564, 20, '#fff', '800', 'center');
  text(ctx, 'Original game · art, music and sounds made for Bloomhaven', 640, 612, 11, '#b0a890', '600', 'center');
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(20,40,18,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'PAUSED', 640, 350, 52, '#fff8e0', '800', 'center');
  text(ctx, 'Press P or click to keep gardening', 640, 396, 18, '#d8e8c0', '600', 'center');
}

function drawYearEnd(ctx, state) {
  ctx.fillStyle = 'rgba(20,40,18,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 340, 130, 600, 460, 'rgba(255,251,235,0.97)');
  text(ctx, 'A FULL YEAR IN BLOOMHAVEN!', 640, 200, 34, '#2f6b2f', '800', 'center');
  text(ctx, 'Spring, Summer, Autumn, Winter — you gardened them all.', 640, 236, 16, '#8a6a45', '600', 'center');
  const rows = [
    ['Coins earned', `${state.earned}¢`],
    ['Crops harvested', `${state.harvests}`],
    ['Seeds planted', `${state.planted}`],
    ['Times watered', `${state.wateredCount}`],
    ['Coins in pocket', `${state.coins}¢`],
    ['FINAL SCORE', `${state.finalScore}`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 290 + i * 38;
    const big = i === rows.length - 1;
    text(ctx, label, 420, y, big ? 20 : 16, big ? '#2f6b2f' : '#5a3a1a', big ? '800' : '600');
    text(ctx, value, 860, y, big ? 20 : 16, big ? '#2f6b2f' : '#3a2a12', '800', 'right');
  });
  text(ctx, 'Press ENTER to keep gardening (endless mode)', 640, 546, 16, '#2f7d32', '700', 'center');
}
