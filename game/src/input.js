// Bloomhaven input: mouse clicks on plots, panels and buttons, plus the
// keyboard shortcuts. Hit-testing reuses the rects render.js lays out.

import { CROPS, CROP_BY_ID } from './crops.js';
import {
  plotAt, seedRowRect, buyRect, toolRect, harvestRowRect,
  WELL_RECT, POND_RECT, END_DAY_RECT, SOUND_RECT, PAUSE_RECT, SELL_ALL_RECT,
} from './render.js';
import {
  plantSeed, waterPlot, harvestPlot, pullWeed, refillCan, buySeed,
  sellHarvest, sellAll, endDay, plotReady,
} from './state.js';
import {
  soundPlant, soundWater, soundHarvest, soundCoin, soundWeed, soundError,
  soundDay, setMuted, isMuted, unlockAudio,
} from './audio.js';

function inside(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

function burst(state, x, y, kind, label, color, now) {
  for (let i = 0; i < 6; i++) {
    state.fx.push({
      kind,
      x: x + (Math.random() - 0.5) * 30,
      y: y + (Math.random() - 0.5) * 10,
      life: 500 + Math.random() * 300,
      until: now + 500 + Math.random() * 300,
    });
  }
  if (label) state.fx.push({ kind: 'float', label, x, y: y - 8, color, life: 1100, until: now + 1100 });
}

export function attachInput(canvas, state, ui, onStateChange) {
  const now = () => performance.now();

  function doEndDay() {
    const res = endDay(state, now());
    soundDay();
    if (res.yearEnd) {
      onStateChange();
      return;
    }
    const s = state;
    showToast(s, `Day ${s.day} of ${['Spring', 'Summer', 'Autumn', 'Winter'][s.seasonIndex]} — crops grew where watered`, now());
    onStateChange();
  }

  function showToast(s, text) {
    s.toast = text;
    s.toastUntil = now() + 2600;
  }

  function handleClick(x, y) {
    unlockAudio();
    if (state.screen === 'title') {
      state.screen = 'play';
      onStateChange();
      return;
    }
    if (state.screen === 'yearend') {
      state.screen = 'play';
      state.endless = true;
      onStateChange();
      return;
    }
    if (state.screen === 'paused') {
      state.screen = 'play';
      onStateChange();
      return;
    }
    if (inside(SOUND_RECT, x, y)) {
      setMuted(!isMuted());
      state.muted = isMuted();
      return;
    }
    if (inside(PAUSE_RECT, x, y)) {
      state.screen = 'paused';
      onStateChange();
      return;
    }
    if (inside(END_DAY_RECT, x, y)) {
      doEndDay();
      return;
    }
    if (inside(SELL_ALL_RECT, x, y)) {
      const res = sellAll(state);
      if (res.ok) {
        soundCoin();
        burst(state, 1178, 500, 'spark', `+${res.coins}¢`, '#ffd23d', now());
        showToast(state, `Sold ${res.count} crops for ${res.coins} coins!`);
      } else {
        soundError();
        showToast(state, res.why);
      }
      onStateChange();
      return;
    }
    if (inside(WELL_RECT, x, y)) {
      const res = refillCan(state);
      if (res.ok) {
        soundWater();
        burst(state, 307, 620, 'drop', 'Can refilled!', '#7ec8f7', now());
      } else {
        soundError();
        showToast(state, res.why);
      }
      onStateChange();
      return;
    }
    // Seed shop rows + BUY buttons
    for (let i = 0; i < CROPS.length; i++) {
      if (inside(buyRect(i), x, y)) {
        const res = buySeed(state, CROPS[i].id);
        if (res.ok) {
          soundCoin();
          showToast(state, `Bought 1 ${CROPS[i].name} seed for ${CROPS[i].seedPrice}¢`);
        } else {
          soundError();
          showToast(state, res.why);
        }
        onStateChange();
        return;
      }
      if (inside(seedRowRect(i), x, y)) {
        state.selectedSeed = CROPS[i].id;
        state.tool = `seed:${CROPS[i].id}`;
        soundPlant();
        onStateChange();
        return;
      }
    }
    // Tool belt
    if (inside(toolRect('can'), x, y)) {
      state.tool = 'can';
      onStateChange();
      return;
    }
    if (inside(toolRect('harvest'), x, y)) {
      state.tool = 'harvest';
      onStateChange();
      return;
    }
    // Harvest rows: click one to sell that crop's basket
    for (let i = 0; i < CROPS.length; i++) {
      if (inside(harvestRowRect(i), x, y)) {
        const res = sellHarvest(state, CROPS[i].id);
        if (res.ok) {
          soundCoin();
          burst(state, 1178, 380 + i * 20, 'spark', `+${res.coins}¢`, '#ffd23d', now());
          showToast(state, `Sold ${res.count} ${CROPS[i].name} for ${res.coins} coins!`);
        }
        onStateChange();
        return;
      }
    }
    // Garden plots
    const plotIndex = plotAt(x, y);
    if (plotIndex >= 0) {
      const plot = state.plots[plotIndex];
      const r = { x, y };
      if (plot.weed) {
        pullWeed(state, plotIndex);
        soundWeed();
        burst(state, x, y, 'spark', 'Weed pulled!', '#8fd06a', now());
        onStateChange();
        return;
      }
      if (plotReady(plot)) {
        const res = harvestPlot(state, plotIndex);
        if (res.ok) {
          soundHarvest();
          burst(state, x, y - 10, 'spark', `+1 ${CROP_BY_ID[res.id].name}`, '#ffd23d', now());
          showToast(state, `Harvested a ${CROP_BY_ID[res.id].name}! Sell it in the basket →`);
        }
        onStateChange();
        return;
      }
      if (state.tool === 'can') {
        const res = waterPlot(state, plotIndex);
        if (res.ok) {
          soundWater();
          burst(state, x, y, 'drop', null, null, now());
        } else {
          soundError();
          if (res.why) showToast(state, res.why);
        }
        onStateChange();
        return;
      }
      if (state.tool.startsWith('seed:')) {
        const res = plantSeed(state, plotIndex, now());
        if (res.ok) {
          soundPlant();
          burst(state, x, y - 6, 'spark', null, null, now());
        } else {
          soundError();
          showToast(state, res.why);
        }
        onStateChange();
        return;
      }
      if (state.tool === 'harvest') {
        if (!plot.crop) {
          soundError();
          showToast(state, 'Nothing ripe here — plant and water first!');
        }
        onStateChange();
        return;
      }
      void r;
    }
    void POND_RECT;
  }

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 1280;
    const y = ((e.clientY - rect.top) / rect.height) * 720;
    ui.mouseDown = true;
    ui.mouse.x = x;
    ui.mouse.y = y;
    handleClick(x, y);
  });
  canvas.addEventListener('pointerup', () => {
    ui.mouseDown = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    ui.mouse.x = ((e.clientX - rect.left) / rect.width) * 1280;
    ui.mouse.y = ((e.clientY - rect.top) / rect.height) * 720;
  });
  canvas.addEventListener('pointerleave', () => {
    ui.mouse.x = -100;
    ui.mouse.y = -100;
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (state.screen === 'title' && (key === 'enter' || key === ' ')) {
      state.screen = 'play';
      unlockAudio();
      onStateChange();
      return;
    }
    if (state.screen === 'yearend' && key === 'enter') {
      state.screen = 'play';
      state.endless = true;
      onStateChange();
      return;
    }
    if (key === 'p' || key === 'escape') {
      if (state.screen === 'play') state.screen = 'paused';
      else if (state.screen === 'paused') state.screen = 'play';
      onStateChange();
      return;
    }
    if (state.screen !== 'play') return;
    if (key >= '1' && key <= '6') {
      const crop = CROPS[Number(key) - 1];
      state.selectedSeed = crop.id;
      state.tool = `seed:${crop.id}`;
      soundPlant();
    } else if (key === 'w' || key === '0') {
      state.tool = 'can';
    } else if (key === 'h') {
      state.tool = 'harvest';
    } else if (key === ' ') {
      e.preventDefault();
      doEndDay();
    } else if (key === 'm') {
      setMuted(!isMuted());
      state.muted = isMuted();
    } else if (key === 'r') {
      const res = refillCan(state);
      if (res.ok) soundWater();
      else soundError();
    }
    onStateChange();
  });
}
