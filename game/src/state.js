// Bloomhaven game state: the garden, the wallet, the inventories and the rules
// that move a day forward. No rendering here — render.js draws what this holds.

import { CROPS, CROP_BY_ID, growthRate, stageOf } from './crops.js';
import { DAYS_PER_SEASON, seasonOf } from './seasons.js';

export const BED_COUNT = 6;
export const PLOTS_PER_BED = 4;
export const CAN_MAX = 12;
export const YEAR_DAYS = 40;

export function emptyPlot() {
  return { crop: null, growth: 0, watered: false, dryDays: 0, weed: false, wilted: false };
}

export function createState() {
  const plots = [];
  for (let i = 0; i < BED_COUNT * PLOTS_PER_BED; i++) plots.push(emptyPlot());
  return {
    screen: 'title', // title | play | paused | yearend
    seasonIndex: 0,
    day: 1,
    year: 1,
    coins: 42,
    earned: 0,
    harvests: 0,
    planted: 0,
    wateredCount: 0,
    seeds: { tomato: 3, carrot: 4, pumpkin: 2, sunflower: 3, strawberry: 2, corn: 2 },
    harvest: { tomato: 0, carrot: 0, pumpkin: 0, sunflower: 0, strawberry: 0, corn: 0 },
    canWater: CAN_MAX,
    tool: 'can', // 'can' | 'harvest' | 'seed:<id>'
    selectedSeed: 'tomato',
    plots,
    fx: [], // particles and floating texts, drawn by render.js
    toast: '',
    toastUntil: 0,
    muted: false,
    endless: false,
    finalScore: 0,
  };
}

export function season(state) {
  return seasonOf(state.seasonIndex);
}

export function plotReady(plot) {
  return plot.crop !== null && stageOf(plot.growth) === 4;
}

export function addFx(state, fx) {
  state.fx.push(fx);
}

export function showToast(state, text, now) {
  state.toast = text;
  state.toastUntil = now + 2600;
}

export function plantSeed(state, plotIndex, now) {
  const plot = state.plots[plotIndex];
  if (!plot || plot.crop || plot.weed) return { ok: false, why: plot && plot.weed ? 'Pull the weed first!' : 'Plot is taken' };
  const id = state.selectedSeed;
  if ((state.seeds[id] ?? 0) <= 0) return { ok: false, why: `No ${CROP_BY_ID[id].name} seeds — buy more!` };
  state.seeds[id] -= 1;
  plot.crop = id;
  plot.growth = 0;
  plot.watered = false;
  plot.dryDays = 0;
  plot.wilted = false;
  state.planted += 1;
  return { ok: true };
}

export function waterPlot(state, plotIndex) {
  const plot = state.plots[plotIndex];
  if (!plot) return { ok: false, why: '' };
  if (state.canWater <= 0) return { ok: false, why: 'Can is empty — refill at the well!' };
  if (plot.watered && plot.crop) return { ok: false, why: 'Already watered' };
  state.canWater -= 1;
  plot.watered = true;
  plot.dryDays = 0;
  if (plot.wilted) plot.wilted = false;
  state.wateredCount += 1;
  return { ok: true };
}

export function harvestPlot(state, plotIndex) {
  const plot = state.plots[plotIndex];
  if (!plot || !plotReady(plot)) return { ok: false, why: '' };
  const id = plot.crop;
  state.harvest[id] = (state.harvest[id] ?? 0) + 1;
  state.harvests += 1;
  Object.assign(plot, emptyPlot());
  return { ok: true, id };
}

export function pullWeed(state, plotIndex) {
  const plot = state.plots[plotIndex];
  if (!plot || !plot.weed) return { ok: false, why: '' };
  plot.weed = false;
  return { ok: true };
}

export function refillCan(state) {
  if (state.canWater >= CAN_MAX) return { ok: false, why: 'Can is already full' };
  state.canWater = CAN_MAX;
  return { ok: true };
}

export function buySeed(state, id) {
  const crop = CROP_BY_ID[id];
  if (!crop) return { ok: false, why: '' };
  if (state.coins < crop.seedPrice) return { ok: false, why: `Need ${crop.seedPrice} coins for ${crop.name} seeds` };
  state.coins -= crop.seedPrice;
  state.seeds[id] = (state.seeds[id] ?? 0) + 1;
  return { ok: true };
}

export function sellHarvest(state, id) {
  const count = state.harvest[id] ?? 0;
  if (count <= 0) return { ok: false, why: '' };
  const crop = CROP_BY_ID[id];
  state.harvest[id] = 0;
  state.coins += count * crop.sellPrice;
  state.earned += count * crop.sellPrice;
  return { ok: true, coins: count * crop.sellPrice, count };
}

export function sellAll(state) {
  let total = 0;
  let count = 0;
  for (const crop of CROPS) {
    const n = state.harvest[crop.id] ?? 0;
    if (n > 0) {
      total += n * crop.sellPrice;
      count += n;
      state.harvest[crop.id] = 0;
    }
  }
  if (count === 0) return { ok: false, why: 'Nothing to sell yet' };
  state.coins += total;
  state.earned += total;
  return { ok: true, coins: total, count };
}

function spawnWeeds(state) {
  const empty = state.plots.map((p, i) => ({ p, i })).filter(({ p }) => !p.crop && !p.weed);
  const n = Math.floor(Math.random() * 3); // 0..2 new weeds a day
  for (let k = 0; k < n && empty.length > 0; k++) {
    const pick = empty.splice(Math.floor(Math.random() * empty.length), 1)[0];
    pick.p.weed = true;
  }
}

export function endDay(state, now) {
  const s = season(state);
  for (const plot of state.plots) {
    if (plot.crop) {
      if (plot.watered) {
        plot.growth = Math.min(1, plot.growth + growthRate(CROP_BY_ID[plot.crop], s.id) / CROP_BY_ID[plot.crop].growDays);
        plot.watered = false;
      } else {
        plot.dryDays += 1;
        if (plot.dryDays >= 2) plot.wilted = true;
      }
    }
  }
  spawnWeeds(state);
  state.day += 1;
  if (state.day > DAYS_PER_SEASON) {
    state.day = 1;
    state.seasonIndex += 1;
    if (state.seasonIndex >= 4) {
      state.seasonIndex = 0;
      state.year += 1;
      if (!state.endless) {
        state.finalScore = state.earned + state.harvests * 10 + state.coins;
        state.screen = 'yearend';
        return { yearEnd: true };
      }
    }
  }
  return { yearEnd: false };
}

// Demo states for screenshots: a garden already mid-season, with crops at every
// stage, full-ish inventories and the watering can in hand. ?demo=spring etc.
export function applyDemo(state, name) {
  const seasonMap = { spring: 0, summer: 1, autumn: 2, winter: 3, harvest: 2, water: 1, mid: 0 };
  state.screen = 'play';
  state.seasonIndex = seasonMap[name] ?? 0;
  state.day = name === 'winter' ? 6 : name === 'harvest' ? 9 : name === 'water' ? 4 : 7;
  state.coins = name === 'winter' ? 128 : 86;
  state.earned = 214;
  state.harvests = 31;
  state.planted = 24;
  state.wateredCount = 18;
  state.canWater = name === 'water' ? 9 : 10;
  state.tool = 'can';
  state.selectedSeed = name === 'autumn' ? 'pumpkin' : 'tomato';
  state.seeds = { tomato: 4, carrot: 5, pumpkin: 3, sunflower: 4, strawberry: 3, corn: 2 };
  state.harvest = { tomato: 3, carrot: 5, pumpkin: 1, sunflower: 4, strawberry: 2, corn: 3 };
  // A fixed mixed-stage planting so every screenshot shows seed through ready.
  const plan = [
    ['tomato', 1], ['tomato', 0.45], ['tomato', 0.78], ['tomato', 1],
    ['carrot', 0.2], ['carrot', 0.6], ['carrot', 1], ['carrot', 0],
    ['pumpkin', 0.35], ['pumpkin', 0.7], ['pumpkin', 1], ['pumpkin', 0.15],
    ['sunflower', 1], ['sunflower', 0.5], ['sunflower', 0.85], ['sunflower', 0.3],
    ['strawberry', 0.6], ['strawberry', 1], ['strawberry', 0.25], ['strawberry', 0.9],
    ['corn', 0.4], ['corn', 0.8], ['corn', 1], ['corn', 0.1],
  ];
  state.plots.forEach((plot, i) => {
    const [crop, growth] = plan[i % plan.length];
    plot.crop = crop;
    plot.growth = growth;
    plot.watered = i % 3 !== 0;
    plot.weed = false;
    plot.wilted = false;
    plot.dryDays = 0;
  });
  if (name === 'water' || name === 'mid') state.plots[5].watered = true;
  if (name === 'harvest') {
    // One empty plot with a weed to pull, visible in the shot.
    Object.assign(state.plots[7], emptyPlot(), { weed: true });
  }
  if (name === 'winter') {
    Object.assign(state.plots[10], emptyPlot(), { weed: true });
    state.plots[3].growth = 0.6; // growing but wilted: shows the THIRSTY label
    state.plots[3].wilted = true;
  }
}
