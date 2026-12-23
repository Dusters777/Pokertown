/* The line the train runs on. One station per blind level, named after the poker hands in order. */
export const STATIONS = ['Ante Springs', 'Blind Canyon', 'High Card Hollow', 'Pair Oaks', 'Two Pair Creek', 'Trips Crossing',
  'Straight Fork', 'Flush Harbor', 'Boatman\u2019s Ferry', 'Quad Peaks', 'Royal Summit', 'Broadway Junction', 'River Bend', 'Pokertown'];
export const stationName = lvl => STATIONS[lvl % STATIONS.length];

/* What passes the windows on each leg.
   pine: forest, snow: snowfields and snowfall, water: open water, city: lit windows far off, high: mountain height */
const LEGS = [
  {pine: .55, snow: 0,  water: 0,  city: .05, high: .75},
  {pine: .35, snow: .1, water: 0,  city: 0,   high: 1.15},
  {pine: .9,  snow: .2, water: 0,  city: 0,   high: .9},
  {pine: 1,   snow: .4, water: 0,  city: .1,  high: .9},
  {pine: .7,  snow: .6, water: .6, city: 0,   high: 1},
  {pine: .9,  snow: 1,  water: 0,  city: .15, high: 1.2},
  {pine: .6,  snow: .8, water: 0,  city: 0,   high: 1.3},
  {pine: .2,  snow: 0,  water: 1,  city: .7,  high: .5},
  {pine: .5,  snow: 0,  water: 1,  city: .2,  high: .7},
  {pine: .8,  snow: 1,  water: 0,  city: 0,   high: 1.45},
  {pine: .4,  snow: 1,  water: 0,  city: .1,  high: 1.5},
  {pine: .3,  snow: .1, water: 0,  city: 1,   high: .4},
  {pine: .5,  snow: 0,  water: 1,  city: .8,  high: .4},
  {pine: .1,  snow: 0,  water: 0,  city: 1.4, high: .3},
];
/* progress is counted in levels, so 1.5 is half way between the second and third station.
   `night` runs 0 = sunset, 1 = deep night, 2 = sunrise. */
export function legAt(progress){
  const i = Math.floor(progress), f = progress - i, a = LEGS[i % LEGS.length], b = LEGS[(i + 1) % LEGS.length], out = {};
  const u = f * f * (3 - 2 * f);
  for (const k in a) out[k] = a[k] + (b[k] - a[k]) * u;
  const lap = (progress % 14) / 14;
  out.night = lap < .16 ? lap / .16 : lap < .8 ? 1 : 1 + (lap - .8) / .2;
  return out;
}
