// usage: node run.js '<json config>'  -> prints JSON summary
// config: {name, n, bal, tune, strat:{name:...}, special:'turtle', others:'default', decks:{special:[..], others:[..]}, level}
const path = require('path');
const SIMPATH = process.env.SIMPATH || require('path').join(__dirname, '..', 'tb-sim.js');
const { fork } = require('child_process');
const STRATS = {
  default: {},
  turtle: { hold: 150, claimP: 0.08, backExtra: 6, want: { front: 0, back: 300, eng: 150 }, wantAfter: { front: 500, back: 120, eng: 100 } },
  turtle2: { hold: 210, claimP: 0.08, backExtra: 6, want: { front: 0, back: 300, eng: 150 }, wantAfter: { front: 500, back: 120, eng: 100 } },
  dragon: { only: 'dragon', want: { front: 450, back: 150, eng: 100 } },
  dragonheal: { only: 'dragon', pair: 'healer', want: { front: 500, back: 150, eng: 100 } },
  expand: { claimP: 0.95, mineP: 0.5, want: { front: 200, back: 180, eng: 300 } },
  lancer: { only: 'lancer', want: { front: 450, back: 150, eng: 100 } },
  lancerOnly: { want: { front: 300, back: 150, eng: 100 } },
  turtledragon: { hold: 150, claimP: 0.08, backExtra: 6, only: 'dragon', want: { front: 0, back: 300, eng: 150 }, wantAfter: { front: 600, back: 120, eng: 100 } },
  holdOnly: { hold: 150, want: { front: 0 } },
  defOnly: { backExtra: 6, want: { back: 300, eng: 150 } },
  orc: { only: 'orc', pair: 'healer', want: { front: 450, back: 150, eng: 100 } }
};
const DECKS = { default: ['goblin', 'skeleton', 'orc'], dragon: ['dragon', 'goblin', 'skeleton'], dragonheal: ['dragon', 'healer', 'goblin'], turtledragon: ['dragon', 'goblin', 'skeleton'], lancer: ['lancer', 'goblin', 'skeleton'], orc: ['orc', 'healer', 'goblin'] };
function one(cfg, seed, pos) {
  delete require.cache[require.resolve(SIMPATH)];
  const S = require(SIMPATH);
  Object.assign(S.BAL, cfg.bal || {});
  for (const k in (cfg.tune || {})) S.TUNE[k] = cfg.tune[k];
  if (S.ROLE_POOL.front.indexOf('lancer') < 0) S.ROLE_POOL.front.push('lancer');
  if (cfg.ut) for (const k in cfg.ut) Object.assign(S.UT[k], cfg.ut[k]);
  if (cfg.teamcfg) Object.assign(S.TEAM_CFG, cfg.teamcfg);
  if (cfg.tt) for (const k in cfg.tt) Object.assign(S.TT[k], cfg.tt[k]);
  const strat = [], decks = [];
  for (let t = 0; t < 4; t++) {
    const nm = t === pos ? (cfg.special || 'default') : (cfg.others || 'default');
    strat[t] = STRATS[nm];
    const dk = t === pos ? (cfg.specialDeck || DECKS[nm] || DECKS.default) : (cfg.othersDeck || DECKS[nm] || DECKS.default);
    decks[t * 4] = dk.slice();
    const bk = t === pos ? cfg.specialBack : cfg.othersBack; if (bk) decks[t * 4 + 1] = bk.slice();
    const ek = t === pos ? cfg.specialEng : cfg.othersEng; if (ek) decks[t * 4 + 2] = ek.slice();
  }
  const maps = S.MAP_ORDER;
  const G = S.runGame({ mode: 'team', seed, map: maps[seed % maps.length], spectate: true, cpuLevel: cfg.level != null ? cfg.level : 1, prep: 30, strat, decks });
  const r = G.result, rk = r.ranks.find(x => x.team === pos);
  const sp = G.players.filter(p => p.team === pos);
  const others = G.players.filter(p => p.team !== pos);
  const fr = G.players[pos * 4];
  const blocks = t => { let n = 0; for (const o of G.terr.own) if (o === t) n++; return n; };
  const sent = {}; for (const p of G.players) if (p.st.sentBy) for (const k in p.st.sentBy) sent[k] = (sent[k] || 0) + p.st.sentBy[k];
  const firstOthers = others.filter(p => p.role === 'front' && p.st.first != null).map(p => p.st.first);
  return {
    rank: rk.rank, win: rk.rank === 1 ? 1 : 0, alive: rk.alive ? 1 : 0, frac: rk.frac,
    killed: G.teams.filter(t => !t.alive).length, time: r.time, byTime: r.reason === 'time' ? 1 : 0,
    blocksS: G.teams[pos].alive ? blocks(pos) : null,
    blocksO: G.teams.filter(t => t.id !== pos && t.alive).map(t => blocks(t.id)),
    dmgS: sp.reduce((a, p) => a + p.st.structDmg, 0), sent,
    firstS: fr.st.first, firstO: firstOthers.length ? firstOthers.reduce((a, b) => a + b) / firstOthers.length : null,
    kills: sp.reduce((a, p) => a + p.st.kills, 0)
  };
}
if (process.argv[2] === '--worker') {
  process.on('message', ({ cfg, jobs }) => { const out = jobs.map(([s, p]) => one(cfg, s, p)); process.send(out); process.exit(0); });
} else {
  const cfg = JSON.parse(process.argv[2]); const n = cfg.n || 80, base = cfg.seed0 || 1000;
  const jobs = []; for (let i = 0; i < n; i++) jobs.push([base + i, i % 4]);
  const W = 2, parts = [[], []]; jobs.forEach((j, i) => parts[i % W].push(j));
  let res = [], done = 0;
  parts.forEach(pt => { const w = fork(__filename, ['--worker']); w.send({ cfg, jobs: pt }); w.on('message', m => { res = res.concat(m); if (++done === W) summary(res); }); });
  function avg(a) { a = a.filter(x => x != null); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; }
  function summary(R) {
    const sent = {}; R.forEach(r => { for (const k in r.sent) sent[k] = (sent[k] || 0) + r.sent[k] / R.length; });
    const o = {
      name: cfg.name, n: R.length, special: cfg.special || 'default',
      avgRank: +avg(R.map(r => r.rank)).toFixed(2), win: +(avg(R.map(r => r.win)) * 100).toFixed(0), survive: +(avg(R.map(r => r.alive)) * 100).toFixed(0),
      killed: +avg(R.map(r => r.killed)).toFixed(2), time: +avg(R.map(r => r.time)).toFixed(0), byTime: +(avg(R.map(r => r.byTime)) * 100).toFixed(0),
      blocksS: +avg(R.map(r => r.blocksS)).toFixed(1), blocksO: +avg([].concat(...R.map(r => r.blocksO))).toFixed(1),
      firstS: +avg(R.map(r => r.firstS)).toFixed(0), firstO: +avg(R.map(r => r.firstO)).toFixed(0),
      sent: Object.fromEntries(Object.entries(sent).map(([k, v]) => [k, +v.toFixed(1)]))
    };
    console.log(JSON.stringify(o));
  }
}
