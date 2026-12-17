// Ball by ball season simulator for the auction room.
// Two formats: 5-a-side with 10 overs (every player bowls 2), and 11-a-side with 20 overs.
'use strict';

function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r) {
  let u = 0, v = 0;
  while (u === 0) u = r();
  while (v === 0) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;

const FORMATS = {
  five: { size: 5, overs: 10, perBowler: 2, allOutAt: 5, loneBatter: true, xiOverseas: null },
  eleven: { size: 11, overs: 20, perBowler: 4, allOutAt: 10, loneBatter: false, xiOverseas: 4 },
};
const BOWLER_MIN = 58;

function filler(i) {
  return { id: 'filler' + i, name: 'Replacement player', role: 'AR', overseas: false, wk: false, bat: 42, bowl: 42, bt: null, filler: true };
}
const value = p => Math.max(p.bat, p.bowl) + 0.35 * Math.min(p.bat, p.bowl);
const bowlType = p => (p.bt === 'pace' || p.bt === 'spin') ? p.bt : null;

// Team balance used by the engine and shown to players.
function balance(xi, fmt) {
  const bats = xi.map(p => p.bat).sort((a, b) => b - a).slice(0, fmt.size === 5 ? 4 : 7);
  const bowlers = fmt.size === 5 ? xi : xi.slice().sort((a, b) => b.bowl - a.bowl).slice(0, 5);
  const types = new Set(bowlers.filter(p => p.bowl >= 50).map(bowlType).filter(Boolean));
  const mix = types.has('pace') && types.has('spin') ? 'both' : types.size === 1 ? [...types][0] : 'none';
  return { bat: Math.round(avg(bats)), bowl: Math.round(avg(bowlers.map(p => p.bowl))), wk: xi.some(p => p.wk), mix };
}

// Best 5 by brute force (squads are small); best 11 by a greedy pick under IPL rules.
function suggestXI(squad, fmtName) {
  const fmt = FORMATS[fmtName] || FORMATS.eleven;
  if (fmt.size === 5) {
    if (squad.length <= 5) return order(squad.slice());
    let best = null, bestScore = -1e9;
    const n = squad.length, pick = [];
    const rec = start => {
      if (pick.length === 5) {
        const xi = pick.map(i => squad[i]);
        const b = balance(xi, fmt);
        const score = b.bat * 1.0 + b.bowl * 1.1 + (b.wk ? 4 : 0) + (b.mix === 'both' ? 4 : b.mix === 'none' ? 0 : -3);
        if (score > bestScore) { bestScore = score; best = xi; }
        return;
      }
      for (let i = start; i < n; i++) { pick.push(i); rec(i + 1); pick.pop(); }
    };
    rec(0);
    return order(best);
  }
  return order(pickXI(squad).filter(p => !p.filler));
}
const order = xi => xi.slice().sort((a, b) => b.bat - a.bat);

function pickXI(squad) {
  const pool = squad.slice();
  let f = 0;
  while (pool.length < 11) pool.push(filler(f++));
  pool.sort((a, b) => value(b) - value(a));
  const xi = [];
  let os = 0;
  for (const p of pool) {
    if (xi.length >= 11) break;
    if (p.overseas && os >= 4) continue;
    xi.push(p); if (p.overseas) os++;
  }
  while (xi.length < 11) xi.push(filler(f++));
  const osCount = () => xi.filter(p => p.overseas).length;
  const bench = () => pool.filter(p => !xi.includes(p));
  const canSwap = (out, inn) => osCount() - (out.overseas ? 1 : 0) + (inn.overseas ? 1 : 0) <= 4;
  if (!xi.some(p => p.wk)) {
    const keeper = bench().filter(p => p.wk).sort((a, b) => value(b) - value(a));
    for (const k of keeper) {
      const outs = xi.filter(p => p.bowl < BOWLER_MIN).sort((a, b) => value(a) - value(b));
      const out = outs.find(o => canSwap(o, k)) || xi.slice().sort((a, b) => value(a) - value(b)).find(o => canSwap(o, k));
      if (out) { xi[xi.indexOf(out)] = k; break; }
    }
  }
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

// The team's own lineup when it still fits the squad; otherwise the suggested one.
function teamXI(t, fmt, fmtName) {
  const byId = new Map(t.squad.map(p => [p.id, p]));
  const need = Math.min(fmt.size, t.squad.length);
  const l = t.lineup;
  let xi = null, chosen = false;
  if (l && Array.isArray(l.xi)) {
    const got = l.xi.map(id => byId.get(id)).filter(Boolean);
    if (got.length === need && (!fmt.xiOverseas || got.filter(p => p.overseas).length <= fmt.xiOverseas)) { xi = got; chosen = true; }
  }
  if (!xi) xi = suggestXI(t.squad, fmtName);
  let f = 0;
  xi = xi.slice();
  while (xi.length < fmt.size) xi.push(filler(f++));
  return { xi, chosen, captain: chosen && l.captain && xi.some(p => p.id === l.captain) ? l.captain : null };
}

const BASE = {
  // dot, 1, 2, 3, 4, 6, wicket (per legal ball, even contest)
  pp:    [0.40, 0.30, 0.07, 0.01, 0.155, 0.062, 0.045],
  mid:   [0.35, 0.41, 0.08, 0.01, 0.098, 0.062, 0.042],
  death: [0.29, 0.31, 0.09, 0.01, 0.145, 0.108, 0.075],
};
const RUNS = [0, 1, 2, 3, 4, 6];
const phaseOf = (o, fmt) => {
  const pp = Math.round(fmt.overs * 0.3), death = fmt.overs - Math.round(fmt.overs * 0.25);
  return o < pp ? 'pp' : o >= death ? 'death' : 'mid';
};
// Pace has an edge in the powerplay and at the death, spin in the middle overs.
function phaseEdge(p, phase) {
  const t = bowlType(p);
  if (t === 'pace') return phase === 'mid' ? -3 : 4;
  if (t === 'spin') return phase === 'mid' ? 5 : -4;
  return 0;
}

// The captain spreads each bowler's overs across the phases; nobody bowls two in a row.
function bowlingPlan(team, fmt, r) {
  const xi = team.xi;
  let bowlers;
  if (fmt.size === 5) bowlers = xi.slice();
  else bowlers = xi.slice().sort((a, b) => b.eBowl - a.eBowl).slice(0, 6);
  const quota = new Map();
  let left = fmt.overs;
  for (const b of bowlers) { const q = Math.min(fmt.perBowler, left); quota.set(b, q); left -= q; }
  if (fmt.size === 11 && bowlers.length === 6 && r() < 0.35 && bowlers[5].eBowl >= BOWLER_MIN - 8) { quota.set(bowlers[4], 2); quota.set(bowlers[5], 2); }
  const rem = new Map(quota);
  const plan = [];
  let prev = null;
  for (let o = 0; o < fmt.overs; o++) {
    const phase = phaseOf(o, fmt);
    const oversLeft = fmt.overs - o;
    let cands = bowlers.filter(b => rem.get(b) > 0 && b !== prev);
    // Never leave a bowler who would then have to bowl back to back
    const forced = cands.filter(b => rem.get(b) * 2 - 1 >= oversLeft);
    if (forced.length) cands = forced;
    if (!cands.length) cands = bowlers.filter(b => rem.get(b) > 0);
    const w = cands.map(b => b.eBowl + phaseEdge(b, phase) * 2 + rem.get(b) * 3 + r() * 6);
    const b = cands[w.indexOf(Math.max(...w))];
    plan.push(b); rem.set(b, rem.get(b) - 1); prev = b;
  }
  return plan;
}

function innings(bat, bowl, target, ctx, r) {
  const { fmt, stats } = ctx;
  const order = bat.xi;
  const plan = bowlingPlan(bowl, fmt, r);
  const bowlMix = bowl.balance.mix === 'both' ? 2 : (bowl.balance.mix === 'pace' || bowl.balance.mix === 'spin') ? -2 : 0;
  const noKeeper = !bowl.balance.wk;
  let runs = 0, wk = 0, balls = 0;
  let s = 0, ns = 1, next = 2;
  const faced = new Map();
  const probs = new Array(7);
  const totalBalls = fmt.overs * 6;
  for (let o = 0; o < fmt.overs && wk < fmt.allOutAt; o++) {
    const bw = plan[o];
    const phase = phaseOf(o, fmt);
    const base = BASE[phase];
    let legal = 0;
    while (legal < 6 && wk < fmt.allOutAt) {
      // wides and no-balls; a team with no keeper gives away a few more
      if (r() < 0.032 + (noKeeper ? 0.012 : 0)) {
        runs += 1; rec(stats.bowl, bw, bowl.id).runs += 1;
        if (target && runs >= target) break;
        continue;
      }
      const lone = ns < 0;
      const b = order[s];
      const f = faced.get(b) || 0;
      const settle = -4 + 8 * Math.min(1, f / 12);          // new batters start shakier
      const bowlEff = bw.eBowl + phaseEdge(bw, phase) + bowlMix;
      const d = 1.5 * Math.tanh((b.eBat + settle - bowlEff) / 40);
      // chasing sides take more risk as the asking rate climbs
      let agg = 0;
      if (target) {
        const need = target - runs, ballsLeft = totalBalls - balls;
        const rrr = ballsLeft > 0 ? need * 6 / ballsLeft : 36;
        agg = clamp((rrr - 9) / 4, -0.4, 1.3);
      } else if (phase === 'death') agg = 0.3;
      if (lone) agg += 0.2;
      probs[0] = base[0] * Math.exp(-0.55 * d) * (1 - 0.18 * agg);
      probs[1] = base[1] * Math.exp(0.05 * d) * (1 - 0.1 * agg);
      probs[2] = base[2] * Math.exp(0.15 * d) * (noKeeper ? 1.15 : 1);
      probs[3] = base[3];
      probs[4] = base[4] * Math.exp(0.5 * d) * (1 + 0.35 * agg);
      probs[5] = base[5] * Math.exp(0.65 * d) * (1 + 0.55 * agg);
      probs[6] = base[6] * Math.exp(-0.75 * Math.max(d, -0.6)) * (1 + 0.4 * Math.max(0, agg)) * (noKeeper ? 0.9 : 1);
      const tot = probs.reduce((a, x) => a + x, 0);
      let x = r() * tot, k = 0;
      while (k < 6 && x >= probs[k]) { x -= probs[k]; k++; }
      legal++; balls++;
      faced.set(b, f + 1);
      const sb = rec(stats.bat, b, bat.id), sw = rec(stats.bowl, bw, bowl.id);
      sb.balls++; sw.balls++;
      if (k === 6) {
        wk++; sb.outs++; sw.wkts++;
        if (wk >= fmt.allOutAt) break;
        if (next < order.length) { s = next++; }
        else if (fmt.loneBatter) { s = ns; ns = -1; }       // last batter bats on alone
        else break;
      } else {
        const rr = RUNS[k];
        runs += rr; sb.runs += rr; sw.runs += rr;
        if (rr % 2 === 1 && ns >= 0) { const t = s; s = ns; ns = t; }
      }
      if (target && runs >= target) break;
    }
    if (target && runs >= target) break;
    if (ns >= 0) { const t = s; s = ns; ns = t; }
  }
  return { runs, wk, balls, allOut: wk >= fmt.allOutAt };
}
function rec(map, p, teamId) {
  let s = map.get(p.id);
  if (!s) { s = { team: teamId, runs: 0, balls: 0, outs: 0, wkts: 0, filler: !!p.filler }; map.set(p.id, s); }
  return s;
}

function applyForm(team, luck, r) {
  // a named captain steadies the side: team-wide swings are 10 percent smaller
  const teamForm = gauss(r) * 7 * luck * (team.captain ? 0.9 : 1);
  for (const p of team.xi) {
    const f = gauss(r) * 9 * luck + teamForm;
    p.eBat = clamp(p.bat + f, 3, 99);
    p.eBowl = clamp(p.bowl + f, 3, 99);
  }
}

function playMatch(A, B, aBatsFirst, ctx, r) {
  applyForm(A, ctx.luck, r); applyForm(B, ctx.luck, r);
  for (const t of [A, B]) for (const p of t.xi) rec(ctx.stats.games, p, t.id).runs += 1; // matches played
  const first = aBatsFirst ? A : B, second = aBatsFirst ? B : A;
  const i1 = innings(first, second, 0, ctx, r);
  const i2 = innings(second, first, i1.runs + 1, ctx, r);
  let winner, superOver = false, lastBall = false, oneRun = false;
  if (i2.runs > i1.runs) { winner = second; lastBall = i2.balls === ctx.fmt.overs * 6 && !i2.allOut; }
  else if (i2.runs < i1.runs) { winner = first; oneRun = i1.runs - i2.runs === 1; }
  else {
    superOver = true;
    const sa = first.balance, sb = second.balance;
    const edge = ((sa.bat + sa.bowl) - (sb.bat + sb.bowl)) / 200;
    winner = r() < 0.5 + edge ? first : second;
  }
  return { first, second, i1, i2, winner, loser: winner === first ? second : first, superOver, lastBall, oneRun };
}

/**
 * teams: [{id, name, squad: [player], lineup?}]   player: {id, name, bat, bowl, wk, overseas, bt}
 * opts: {format: 'five'|'eleven', gamesPerPair, luck (0..1), seed}
 */
function simulate(teams, opts) {
  const fmtName = FORMATS[opts.format] ? opts.format : 'eleven';
  const fmt = FORMATS[fmtName];
  let games = clamp(Math.round(opts.gamesPerPair || 100), 2, 400);
  if (games % 2) games++;                       // each team bats first in exactly half
  const luck = clamp(opts.luck == null ? 0.5 : opts.luck, 0, 1);
  const seed = (opts.seed >>> 0) || ((Math.random() * 2 ** 32) >>> 0);
  const r = makeRng(seed);
  const minPlayers = opts.minSquad || (fmt.size === 5 ? 5 : 1);
  const forfeited = teams.filter(t => t.squad.length < minPlayers).map(t => t.id);
  const T = teams.filter(t => !forfeited.includes(t.id)).map(t => {
    const x = teamXI(t, fmt, fmtName);
    const xi = x.xi.map(p => Object.assign({}, p));
    return { id: t.id, name: t.name, xi, chosen: x.chosen, captain: x.captain, balance: balance(xi, fmt), squad: t.squad };
  });
  const ctx = { fmt, luck, stats: { bat: new Map(), bowl: new Map(), games: new Map() } };
  const table = new Map(T.map(t => [t.id, { teamId: t.id, played: 0, won: 0, lost: 0, rf: 0, bf: 0, ra: 0, ba: 0 }]));
  const h2h = {};
  for (const t of T) { h2h[t.id] = {}; for (const u of T) if (u !== t) h2h[t.id][u.id] = 0; }
  let highest = null, lowest = null, superOvers = 0, lastBall = 0, oneRun = 0, matches = 0;
  const fullBalls = fmt.overs * 6;
  const record = m => {
    const { first, second, i1, i2, winner, loser } = m;
    const b1 = i1.allOut ? fullBalls : i1.balls, b2 = i2.allOut ? fullBalls : i2.balls;
    const add = (t, sc, fc, cc, bw) => { const x = table.get(t.id); x.played++; x.rf += sc; x.bf += fc; x.ra += cc; x.ba += bw; };
    add(first, i1.runs, b1, i2.runs, b2); add(second, i2.runs, b2, i1.runs, b1);
    table.get(winner.id).won++; table.get(loser.id).lost++;
    h2h[winner.id][loser.id]++;
    if (m.superOver) superOvers++;
    if (m.lastBall) lastBall++;
    if (m.oneRun) oneRun++;
    for (const [tm, inn, opp] of [[first, i1, second], [second, i2, first]]) {
      if (!highest || inn.runs > highest.runs) highest = { teamId: tm.id, vs: opp.id, runs: inn.runs, wk: inn.wk };
      if (inn.allOut || inn.balls >= fullBalls) if (!lowest || inn.runs < lowest.runs) lowest = { teamId: tm.id, vs: opp.id, runs: inn.runs, wk: inn.wk };
    }
  };
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++)
    for (let g = 0; g < games; g++) { matches++; record(playMatch(T[i], T[j], g % 2 === 0, ctx, r)); }

  const rows = T.map(t => {
    const x = table.get(t.id);
    const nrr = (x.bf ? x.rf / (x.bf / 6) : 0) - (x.ba ? x.ra / (x.ba / 6) : 0);
    return { teamId: t.id, played: x.played, won: x.won, lost: x.lost, points: x.won * 2,
      winPct: x.played ? Math.round(1000 * x.won / x.played) / 10 : 0,
      nrr: Math.round(nrr * 1000) / 1000, avgScore: x.played ? Math.round(10 * x.rf / x.played) / 10 : 0 };
  }).sort((a, b) => b.points - a.points || b.nrr - a.nrr);
  for (const id of forfeited) rows.push({ teamId: id, played: 0, won: 0, lost: 0, points: 0, winPct: 0, nrr: 0, avgScore: 0, forfeit: true });

  // Final: top two, best of 5. The higher seed bats first in games 1, 3 and 5.
  let final = null;
  if (T.length >= 2) {
    const A = T.find(t => t.id === rows[0].teamId), B = T.find(t => t.id === rows[1].teamId);
    const fs = { bat: new Map(), bowl: new Map(), games: new Map() };
    const fctx = { fmt, luck, stats: fs };
    const list = []; let wa = 0, wb = 0;
    for (let g = 0; wa < 3 && wb < 3; g++) {
      const m = playMatch(A, B, g % 2 === 0, fctx, r);
      if (m.winner === A) wa++; else wb++;
      list.push({ winner: m.winner.id, superOver: m.superOver,
        first: { teamId: m.first.id, runs: m.i1.runs, wk: m.i1.wk }, second: { teamId: m.second.id, runs: m.i2.runs, wk: m.i2.wk } });
    }
    final = { a: A.id, b: B.id, winsA: wa, winsB: wb, winner: wa > wb ? A.id : B.id, games: list };
  }

  const players = [];
  for (const [id, g] of ctx.stats.games) {
    if (g.filler) continue;
    const m = g.runs, b = ctx.stats.bat.get(id) || { runs: 0, balls: 0, outs: 0 }, w = ctx.stats.bowl.get(id) || { wkts: 0, balls: 0, runs: 0 };
    const runsPm = m ? b.runs / m : 0, wktsPm = m ? w.wkts / m : 0;
    players.push({ playerId: id, teamId: g.team, matches: m,
      runsPm: Math.round(10 * runsPm) / 10, wktsPm: Math.round(100 * wktsPm) / 100,
      sr: b.balls ? Math.round(1000 * b.runs / b.balls) / 10 : 0,
      avg: b.outs ? Math.round(10 * b.runs / b.outs) / 10 : b.runs,
      econ: w.balls ? Math.round(60 * w.runs / w.balls) / 10 : 0,
      impact: Math.round(10 * (runsPm + 20 * wktsPm)) / 10 });
  }
  players.sort((a, b) => b.impact - a.impact);

  const xiOut = {}, chosenOut = {}, balanceOut = {}, captainOut = {};
  for (const t of T) {
    xiOut[t.id] = t.xi.map(p => p.filler ? null : p.id);
    chosenOut[t.id] = t.chosen; balanceOut[t.id] = t.balance; captainOut[t.id] = t.captain;
  }
  const byRuns = players.slice().sort((a, b) => b.runsPm - a.runsPm).slice(0, 8);
  const byWkts = players.slice().sort((a, b) => b.wktsPm - a.wktsPm).slice(0, 8);
  return {
    ranAt: Date.now(), seed, luck, format: fmtName, gamesPerPair: games, matches,
    table: rows, h2h, xi: xiOut, chosen: chosenOut, captain: captainOut, balance: balanceOut,
    players, topBat: byRuns, topBowl: byWkts, final, forfeited,
    highest, lowest, superOvers, lastBall, oneRun,
    champion: final ? final.winner : rows.length ? rows[0].teamId : null,
  };
}

module.exports = { simulate, pickXI, suggestXI, balance, FORMATS };
