// one-on-one skirmish on an empty map: side A (team 0) units vs side B (team 1) units, both heading for each other's crystal
// usage: node duel.js '{"a":["dragon"],"b":["lancer","lancer"],"t":180,"bal":{...},"n":30}'
const SIMPATH = process.env.SIMPATH || require('path').join(__dirname, '..', 'tb-sim.js');
const cfg = JSON.parse(process.argv[2]);
let aWin = 0, bWin = 0, aLeft = 0, bLeft = 0, cryA = 0, cryB = 0, tEnd = 0;
for (let i = 0; i < (cfg.n || 20); i++) {
  delete require.cache[require.resolve(SIMPATH)];
  const S = require(SIMPATH); Object.assign(S.BAL, cfg.bal || {});
  if (cfg.ut) for (const k in cfg.ut) Object.assign(S.UT[k], cfg.ut[k]);
  if (S.ROLE_POOL.front.indexOf('lancer') < 0) S.ROLE_POOL.front.push('lancer');
  const G = S.newGame({ mode: 'team', seed: 500 + i, map: 'snow', spectate: true, items: false, prep: 0, timeLimit: 99999, humans: Array(16).fill(true) });
  G.t = cfg.t || 0;
  G.teams[0].target = 1; G.teams[1].target = 0;
  const fa = G.players[0], fb = G.players[4];
  fa.deck = { def: [], atk: S.UNIT_ORDER.concat(['lancer']) }; fb.deck = { def: [], atk: S.UNIT_ORDER.concat(['lancer']) };
  fa.gold = fb.gold = 1e6;
  const send = (p, list, delay) => list.forEach(k => S.sendUnit(p, k));
  send(fa, cfg.a); send(fb, cfg.b);
  const t0 = G.t; const cA0 = G.teams[0].crystal.hp, cB0 = G.teams[1].crystal.hp;
  while (G.t - t0 < (cfg.dur || 60)) {
    S.stepGame(S.STEP);
    const ua = G.units.filter(u => u.team === 0).length, ub = G.units.filter(u => u.team === 1).length;
    if (!ua || !ub) break;
  }
  const ua = G.units.filter(u => u.team === 0), ub = G.units.filter(u => u.team === 1);
  if (!ub.length && ua.length) aWin++; else if (!ua.length && ub.length) bWin++;
  aLeft += ua.reduce((s, u) => s + u.hp / u.max, 0); bLeft += ub.reduce((s, u) => s + u.hp / u.max, 0);
  cryB += cB0 - G.teams[1].crystal.hp; cryA += cA0 - G.teams[0].crystal.hp; tEnd += G.t - t0;
}
const n = cfg.n || 20;
console.log(JSON.stringify({ a: cfg.a.join('+'), b: cfg.b.join('+'), t: cfg.t || 0, bal: cfg.bal || {}, aWin: Math.round(aWin / n * 100), bWin: Math.round(bWin / n * 100), aLeft: +(aLeft / n).toFixed(2), bLeft: +(bLeft / n).toFixed(2), sec: Math.round(tEnd / n) }));
