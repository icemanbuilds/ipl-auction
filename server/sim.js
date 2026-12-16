'use strict';
// Season simulator: every team plays every other team N times, ball by ball.
// Ratings are 1-99 for batting and bowling. Luck (0..1) scales random form,
// pitch conditions and the toss.

function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r) {
  let u = 0, v = 0;
  while (!u) u = r();
  while (!v) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const BOWLER_MIN = 58;     // a bowl rating at or above this counts as a frontline bowling option
const MAX_OVERSEAS_XI = 4;

function filler(i) {
  return { id: 'filler' + i, name: 'Replacement player', role: 'AR', overseas: false, wk: false, bat: 42, bowl: 42, filler: true };
}
const value = p => Math.max(p.bat, p.bowl) + 0.35 * Math.min(p.bat, p.bowl);

// Best playing XI under IPL rules: at most 4 overseas, a wicketkeeper, 5 bowling options.
function pickXI(squad) {
  const pool = squad.slice();
  let f = 0;
  while (pool.length < 11) pool.push(filler(f++));
  pool.sort((a, b) => value(b) - value(a));
  const xi = [];
  let os = 0;
  for (const p of pool) {
    if (xi.length >= 11) break;
    if (p.overseas && os >= MAX_OVERSEAS_XI) continue;
    xi.push(p); if (p.overseas) os++;
  }
  // If overseas cap left us short, top up with fillers.
  while (xi.length < 11) xi.push(filler(f++));
  const osCount = () => xi.filter(p => p.overseas).length;
  const bench = () => pool.filter(p => !xi.includes(p));
  const canSwap = (out, inn) => osCount() - (out.overseas ? 1 : 0) + (inn.overseas ? 1 : 0) <= MAX_OVERSEAS_XI;

  // Wicketkeeper
  if (!xi.some(p => p.wk)) {
    const keeper = bench().filter(p => p.wk).sort((a, b) => value(b) - value(a));
    for (const k of keeper) {
      const outs = xi.filter(p => p.bowl < BOWLER_MIN).sort((a, b) => value(a) - value(b));
      const out = outs.find(o => canSwap(o, k)) || xi.slice().sort((a, b) => value(a) - value(b)).find(o => canSwap(o, k));
      if (out) { xi[xi.indexOf(out)] = k; break; }
    }
  }
  // Five bowling options
  let guard = 0;
  while (xi.filter(p => p.bowl >= BOWLER_MIN).length < 5 && guard++ < 6) {
    const cand = bench().filter(p => p.bowl >= BOWLER_MIN).sort((a, b) => b.bowl - a.bowl);
    if (!cand.length) break;
    const keepers = xi.filter(p => p.wk).length;
    const outs = xi.filter(p => p.bowl < BOWLER_MIN && !(p.wk && keepers <= 1)).sort((a, b) => value(a) - value(b));
    let done = false;
    for (const c of cand) {
      const out = outs.find(o => canSwap(o, c));
      if (out) { xi[xi.indexOf(out)] = c; done = true; break; }
    }
    if (!done) break;
  }
  return xi;
}

const BASE = {
  // dot, 1, 2, 3, 4, 6, wicket  (per legal ball, average matchup)
  pp:    [0.38, 0.29, 0.07, 0.01, 0.170, 0.070, 0.042],
  mid:   [0.33, 0.40, 0.08, 0.01, 0.110, 0.072, 0.040],
  death: [0.27, 0.29, 0.09, 0.01, 0.160, 0.125, 0.075],
};
const RUNS = [0, 1, 2, 3, 4, 6];

function bowlingPlan(xi, r) {
  let bowlers = xi.slice().sort((a, b) => b.eBowl - a.eBowl);
  bowlers = bowlers.slice(0, 6);
  const quota = new Map();
  let left = 20;
  for (const b of bowlers) {
    const q = Math.min(4, left);
    quota.set(b, q); left -= q;
  }
  // Sometimes share the 5th bowler's overs with the 6th
  if (bowlers.length === 6 && r() < 0.35 && bowlers[5].eBowl >= BOWLER_MIN - 8) {
    quota.set(bowlers[4], 2); quota.set(bowlers[5], 2);
  }
  // Order: best two bowlers keep 2 overs each for the death (16-20) where possible
  const rem = new Map(quota);
  const order = [];
  let prev = null;
  const best = bowlers.slice(0, 3);
  for (let o = 0; o < 20; o++) {
    let cands = bowlers.filter(b => rem.get(b) > 0 && b !== prev);
    if (!cands.length) cands = bowlers.filter(b => rem.get(b) > 0);
    const deathLeft = 20 - o;
    const w = cands.map(b => {
      let x = rem.get(b) * 2 + b.eBowl / 25;
      if (o >= 15 && best.includes(b)) x += 4;
      if (o < 15 && best.includes(b) && rem.get(b) <= 2 && deathLeft > 5) x -= 3;
      return Math.max(0.2, x + r());
    });
    let i = w.indexOf(Math.max(...w));
    const b = cands[i];
    // Never leave a bowler with more remaining overs than remaining slots allow without back-to-back
    order.push(b); rem.set(b, rem.get(b) - 1); prev = b;
  }
  return order;
}

function innings(bat, bowl, target, luck, pitch, r, stats) {
  const order = bat.xi.slice().sort((a, b) => b.eBat - a.eBat);
  const plan = bowlingPlan(bowl.xi, r);
  let runs = 0, wk = 0, balls = 0;
  let s = 0, ns = 1, next = 2;
  const probs = new Array(7);
  for (let o = 0; o < 20 && wk < 10; o++) {
    const bw = plan[o];
    const phase = o < 6 ? 'pp' : o < 15 ? 'mid' : 'death';
    const base = BASE[phase];
    let legal = 0;
    while (legal < 6 && wk < 10) {
      // extras
      if (r() < 0.035) { runs += 1; if (target && runs >= target) break; continue; }
      const b = order[s];
      const d = (b.eBat - bw.eBowl) / 25;
      let aggr = 0;
      if (target) {
        const ballsLeft = 120 - balls;
        const need = target - runs;
        const rrr = need * 6 / Math.max(1, ballsLeft);
        aggr = clamp((rrr - 9) / 4, -0.6, 1.6);
      }
      if (wk >= 7) aggr -= 0.3;
      const bound = Math.exp(0.45 * d + 0.25 * aggr) * pitch;
      probs[0] = base[0] * Math.exp(-0.2 * d - 0.15 * aggr);
      probs[1] = base[1];
      probs[2] = base[2];
      probs[3] = base[3];
      probs[4] = base[4] * bound;
      probs[5] = base[5] * bound;
      probs[6] = base[6] * Math.exp(-0.55 * d + 0.35 * aggr) / Math.sqrt(pitch);
      let tot = 0; for (let i = 0; i < 7; i++) tot += probs[i];
      let x = r() * tot, k = 0;
      while (k < 6 && x > probs[k]) { x -= probs[k]; k++; }
      legal++; balls++;
      const bs = stats.bat.get(b.id) || stats.bat.set(b.id, { runs: 0, balls: 0, outs: 0, inns: 0, team: bat.id }).get(b.id);
      if (bs.lastMatch !== stats.match) { bs.inns++; bs.lastMatch = stats.match; }
      bs.balls++;
      const ws = stats.bowl.get(bw.id) || stats.bowl.set(bw.id, { wkts: 0, balls: 0, runs: 0, team: bowl.id }).get(bw.id);
      ws.balls++;
      if (k === 6) {
        wk++; bs.outs++; ws.wkts++;
        s = next++;
        if (wk >= 10) break;
      } else {
        const rr = RUNS[k];
        runs += rr; bs.runs += rr; ws.runs += rr;
        if (rr % 2 === 1) { const t = s; s = ns; ns = t; }
      }
      if (target && runs >= target) break;
    }
    if (target && runs >= target) break;
    const t = s; s = ns; ns = t; // change ends
  }
  return { runs, wk, balls, allOut: wk >= 10 };
}

function applyForm(team, luck, r) {
  const teamForm = gauss(r) * 8 * luck;
  for (const p of team.xi) {
    const f = gauss(r) * 9 * luck + teamForm;
    p.eBat = clamp(p.bat + f, 5, 99);
    p.eBowl = clamp(p.bowl + f, 5, 99);
  }
}

function strength(xi) {
  const bat = xi.map(p => p.bat).sort((a, b) => b - a).slice(0, 7).reduce((a, b) => a + b, 0) / 7;
  const bowl = xi.map(p => p.bowl).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0) / 5;
  return { bat: Math.round(bat), bowl: Math.round(bowl) };
}

/**
 * teams: [{id, name, squad: [player]}]  player: {id, name, bat, bowl, wk, overseas}
 * opts: {gamesPerPair, luck (0..1), seed}
 */
function simulate(teams, opts) {
  const games = clamp(Math.round(opts.gamesPerPair || 100), 1, 200);
  const luck = clamp(opts.luck == null ? 0.5 : opts.luck, 0, 1);
  const seed = (opts.seed >>> 0) || ((Math.random() * 2 ** 32) >>> 0);
  const r = makeRng(seed);
  const T = teams.map(t => ({ id: t.id, name: t.name, xi: pickXI(t.squad).map(p => Object.assign({}, p)) }));
  const table = new Map(T.map(t => [t.id, { teamId: t.id, played: 0, won: 0, lost: 0, superOvers: 0, rf: 0, bf: 0, ra: 0, ba: 0 }]));
  const h2h = {};
  for (const t of T) { h2h[t.id] = {}; for (const u of T) if (u !== t) h2h[t.id][u.id] = 0; }
  const stats = { bat: new Map(), bowl: new Map(), match: 0 };
  let highest = null, lowest = null;

  for (let i = 0; i < T.length; i++) {
    for (let j = i + 1; j < T.length; j++) {
      for (let g = 0; g < games; g++) {
        stats.match++;
        const A = T[i], B = T[j];
        applyForm(A, luck, r); applyForm(B, luck, r);
        const pitch = clamp(1 + gauss(r) * 0.08 * (0.4 + luck), 0.75, 1.3);
        const tossA = r() < 0.5;
        const chase = r() < 0.6;
        const first = (tossA === chase) ? B : A; // toss winner chooses to chase -> other bats first
        const second = first === A ? B : A;
        const i1 = innings(first, second, 0, luck, pitch, r, stats);
        const i2 = innings(second, first, i1.runs + 1, luck, pitch, r, stats);
        let winner;
        if (i2.runs > i1.runs) winner = second;
        else if (i2.runs < i1.runs) winner = first;
        else {
          // super over: stronger side slightly favoured
          const sa = strength(first.xi), sb = strength(second.xi);
          const edge = ((sa.bat + sa.bowl) - (sb.bat + sb.bowl)) / 200;
          winner = r() < 0.5 + edge ? first : second;
          table.get(first.id).superOvers++; table.get(second.id).superOvers++;
        }
        const loser = winner === first ? second : first;
        const rec = (team, scored, faced, conc, bowled) => {
          const t = table.get(team.id);
          t.played++; t.rf += scored; t.bf += faced; t.ra += conc; t.ba += bowled;
        };
        const b1 = i1.allOut ? 120 : i1.balls, b2 = i2.allOut ? 120 : i2.balls;
        rec(first, i1.runs, b1, i2.runs, b2);
        rec(second, i2.runs, b2, i1.runs, b1);
        table.get(winner.id).won++; table.get(loser.id).lost++;
        h2h[winner.id][loser.id]++;
        for (const [tm, inn] of [[first, i1], [second, i2]]) {
          if (!highest || inn.runs > highest.runs) highest = { teamId: tm.id, runs: inn.runs, wk: inn.wk };
          if (!inn.allOut && inn.balls < 120) continue; // only completed innings count for lowest
          if (!lowest || inn.runs < lowest.runs) lowest = { teamId: tm.id, runs: inn.runs, wk: inn.wk };
        }
      }
    }
  }
  const rows = [...table.values()].map(t => {
    const nrr = (t.bf ? t.rf / (t.bf / 6) : 0) - (t.ba ? t.ra / (t.ba / 6) : 0);
    return {
      teamId: t.teamId, played: t.played, won: t.won, lost: t.lost, points: t.won * 2,
      winPct: t.played ? Math.round(1000 * t.won / t.played) / 10 : 0,
      nrr: Math.round(nrr * 1000) / 1000,
      avgScore: t.played ? Math.round(t.rf / t.played) : 0,
      superOvers: t.superOvers,
    };
  }).sort((a, b) => b.points - a.points || b.nrr - a.nrr);

  const xiOut = {}, strengthOut = {};
  for (const t of T) {
    xiOut[t.id] = t.xi.map(p => p.filler ? null : p.id);
    strengthOut[t.id] = strength(t.xi);
  }
  const topBat = [...stats.bat.entries()].filter(([id]) => !id.startsWith('filler'))
    .map(([id, s]) => ({ playerId: id, teamId: s.team, runs: s.runs, inns: s.inns, avg: s.outs ? Math.round(10 * s.runs / s.outs) / 10 : s.runs, sr: s.balls ? Math.round(1000 * s.runs / s.balls) / 10 : 0 }))
    .sort((a, b) => b.runs - a.runs).slice(0, 8);
  const topBowl = [...stats.bowl.entries()].filter(([id]) => !id.startsWith('filler'))
    .map(([id, s]) => ({ playerId: id, teamId: s.team, wkts: s.wkts, econ: s.balls ? Math.round(60 * s.runs / s.balls) / 10 : 0, overs: Math.floor(s.balls / 6) }))
    .sort((a, b) => b.wkts - a.wkts).slice(0, 8);

  return {
    ranAt: Date.now(), seed, luck, gamesPerPair: games, matches: stats.match,
    table: rows, h2h, xi: xiOut, strength: strengthOut, topBat, topBowl,
    highest, lowest, champion: rows.length ? rows[0].teamId : null,
  };
}

module.exports = { simulate, pickXI };
