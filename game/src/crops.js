// Bloomhaven crop catalogue: every crop's price, schedule and favourite seasons.
// Growth is measured in watered days; a crop planted out of season grows half as fast,
// so the calendar on the right of the screen is a real planting decision, not decoration.

export const CROPS = [
  { id: 'tomato',     name: 'Tomato',    key: '1', seedPrice: 6,  sellPrice: 14, growDays: 4, seasons: ['summer', 'spring'], color: '#e23b2e', dark: '#a81f16', leaf: '#2f7d32' },
  { id: 'carrot',     name: 'Carrot',    key: '2', seedPrice: 4,  sellPrice: 9,  growDays: 3, seasons: ['spring', 'autumn', 'winter'], color: '#f07818', dark: '#b6540c', leaf: '#3f9e4d' },
  { id: 'pumpkin',    name: 'Pumpkin',   key: '3', seedPrice: 10, sellPrice: 26, growDays: 6, seasons: ['autumn'],            color: '#f08c1e', dark: '#b25f0a', leaf: '#2e7d32' },
  { id: 'sunflower',  name: 'Sunflower', key: '4', seedPrice: 5,  sellPrice: 12, growDays: 3, seasons: ['summer'],            color: '#f7c948', dark: '#c79a12', leaf: '#3d8b40' },
  { id: 'strawberry', name: 'Strawberry',key: '5', seedPrice: 8,  sellPrice: 18, growDays: 4, seasons: ['spring'],            color: '#e63956', dark: '#a91c33', leaf: '#2f8f3a' },
  { id: 'corn',       name: 'Corn',      key: '6', seedPrice: 7,  sellPrice: 16, growDays: 5, seasons: ['summer'],            color: '#f2d13d', dark: '#b89a10', leaf: '#4a9e3f' },
];

export const CROP_BY_ID = Object.fromEntries(CROPS.map((c) => [c.id, c]));

export const STAGE_NAMES = ['Seed', 'Sprout', 'Growing', 'Budding', 'Ready to harvest'];

// Growth 0..1 maps to a visible stage; stage 4 is the only harvestable one.
export function stageOf(growth) {
  if (growth <= 0) return 0;
  if (growth < 0.34) return 1;
  if (growth < 0.67) return 2;
  if (growth < 1) return 3;
  return 4;
}

export function growthRate(crop, seasonId) {
  return crop.seasons.includes(seasonId) ? 1 : 0.5;
}
