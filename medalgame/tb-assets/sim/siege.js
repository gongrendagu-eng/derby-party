// a wave attacks a base built by the CPU (back + engineer) for `build` seconds. measures crystal damage
// usage: node siege.js '{"wave":["orc","orc","healer"],"eng":["web","bog","curse"],"bal":{},"n":20,"build":150}'
const SIMPATH = require('path').join(__dirname, '..', 'tb-sim.js');
const cfg = JSON.parse(process.argv[2]);
let dmg = 0, kills = 0, surv = 0, towersLost = 0; const n = cfg.n || 20;
for (let i = 0; i < n; i++) {
  delete require.cache[require.resolve(SIMPATH)];
  const S = require(SIMPATH); Object.assign(S.BAL, cfg.bal || {});
  if (S.ROLE_POOL.front.indexOf('lancer') < 0) S.ROLE_POOL.front.push('lancer');
  const humans = Array(16).fill(true); for (let k = 4; k < 8; k++) humans[k] = false;
  const decks = []; decks[5] = cfg.back || ['archer', 'cannon', 'mage']; decks[6] = cfg.eng || ['spike', 'freeze', 'barrel'];
  const G = S.newGame({ mode: 'team', seed: 900 + i, map: S.MAP_ORDER[i % 8], spectate: true, items: false, prep: 30, timeLimit: 99999, humans, decks, strat: [null, { hold: 1e9 }, null, null] });
  while (G.t < (cfg.build || 150)) S.stepGame(S.STEP);
  G.teams[0].target = 1; const fa = G.players[0]; fa.deck = { def: [], atk: S.UNIT_ORDER.concat(['lancer']) }; fa.gold = 1e6;
  const c0 = G.teams[1].crystal.hp; const tw0 = G.players[5].st.lost + G.players[6].st.lost;
  cfg.wave.forEach((k, j) => S.sendUnit(fa, k));
  const t0 = G.t;
  while (G.t - t0 < (cfg.dur || 70) && G.units.some(u => u.team === 0) && G.teams[1].alive) S.stepGame(S.STEP);
  dmg += c0 - Math.max(0, G.teams[1].crystal.hp); kills += G.teams[1].alive ? 0 : 1; surv += G.units.filter(u => u.team === 0).length / cfg.wave.length;
  towersLost += G.players[5].st.lost + G.players[6].st.lost - tw0;
}
console.log(JSON.stringify({ wave: cfg.wave.join('+'), eng: (cfg.eng || []).join(','), bal: cfg.bal || {}, cryDmg: Math.round(dmg / n), towersLost: +(towersLost / n).toFixed(1), surv: +(surv / n).toFixed(2) }));
