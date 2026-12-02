// Bloomhaven season calendar: four seasons, ten days each, one forty-day year.
// Each season repaints the garden (sky, grass, soil) and changes which crops thrive.

export const SEASONS = [
  { id: 'spring', name: 'Spring', days: 10, skyTop: '#6ec1f2', skyBot: '#dff5c9', grass: '#7cc35f', grassDark: '#5da347', soil: '#6b4a2f', accent: '#ff8fb3', leaf: 'fresh green shoots' },
  { id: 'summer', name: 'Summer', days: 10, skyTop: '#2f9df0', skyBot: '#cfeef7', grass: '#4da63f', grassDark: '#3d8a31', soil: '#7a5230', accent: '#ffd23d', leaf: 'long sunny days' },
  { id: 'autumn', name: 'Autumn', days: 10, skyTop: '#e8a35c', skyBot: '#f7e3b0', grass: '#a8a04a', grassDark: '#8a8340', soil: '#6e4526', accent: '#e07840', leaf: 'golden leaves fall' },
  { id: 'winter', name: 'Winter', days: 10, skyTop: '#8fb0d4', skyBot: '#e9eff5', grass: '#b7c8a4', grassDark: '#9db18c', soil: '#5d4030', accent: '#7fb3e8', leaf: 'frost on the beds' },
];

export const DAYS_PER_SEASON = 10;

export function seasonOf(index) {
  return SEASONS[((index % 4) + 4) % 4];
}

export function dayOfYear(seasonIndex, dayInSeason) {
  return seasonIndex * DAYS_PER_SEASON + dayInSeason;
}

export function inSeasonCrops(crops, seasonId) {
  return crops.filter((c) => c.seasons.includes(seasonId));
}

export function outOfSeasonCrops(crops, seasonId) {
  return crops.filter((c) => !c.seasons.includes(seasonId));
}
