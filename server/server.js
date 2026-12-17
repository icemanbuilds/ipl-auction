'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { simulate, suggestXI, balance, FORMATS } = require('./sim');

const PORT = +process.env.PORT || 8787;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://icemanbuilds.github.io,http://localhost,http://127.0.0.1')
  .split(',').map(s => s.trim()).filter(Boolean);
const DEFAULT_PLAYERS = JSON.parse(fs.readFileSync(path.join(__dirname, 'players.json'), 'utf8'));
const POOL5 = JSON.parse(fs.readFileSync(path.join(__dirname, 'pool5.json'), 'utf8'));
// The full list borrows bowling type and 2026 numbers from the 30-player pool where names match.
for (const p of DEFAULT_PLAYERS) {
  const q = POOL5.find(x => x.name === p.name);
  if (q) { p.bt = q.bt; if (q.stats2026) p.stats2026 = q.stats2026; }
}

fs.mkdirSync(DATA_DIR, { recursive: true });

const rooms = new Map();          // code -> room
const clients = new Map();        // code -> Set(ws)
const saveTimers = new Map();

const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const token = () => crypto.randomBytes(18).toString('base64url');
const uid = p => p + crypto.randomBytes(5).toString('hex');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => {
  for (;;) {
    let c = '';
    for (let i = 0; i < 5; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!rooms.has(c) && !fs.existsSync(roomFile(c))) return c;
  }
};
const roomFile = c => path.join(DATA_DIR, c + '.json');
const clean = (s, n = 40) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const num = (x, lo, hi, def) => { const v = Number(x); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
const isColor = c => /^#[0-9a-fA-F]{6}$/.test(c);
const round2 = x => Math.round(x * 100) / 100;

function loadRoom(code) {
  if (!/^[A-Z0-9]{5}$/.test(code)) return null;
  if (rooms.has(code)) return rooms.get(code);
  try {
    const room = JSON.parse(fs.readFileSync(roomFile(code), 'utf8'));
    rooms.set(code, room);
    return room;
  } catch { return null; }
}
function saveRoom(room) {
  clearTimeout(saveTimers.get(room.code));
  saveTimers.set(room.code, setTimeout(() => {
    const f = roomFile(room.code);
    fs.writeFile(f + '.tmp', JSON.stringify(room), err => {
      if (err) return console.error('save failed', room.code, err.message);
      fs.rename(f + '.tmp', f, e => e && console.error('rename failed', e.message));
    });
  }, 250));
}

// ---------- derived state ----------
function fmtOf(room) { return room.settings.format === 'five' ? 'five' : 'eleven'; }
function publicState(room) {
  const { adminHash, ...rest } = room;
  const hide = room.settings.hideRatings && !room.sim;
  const players = hide ? room.players.map(({ bat, bowl, ...p }) => p) : room.players;
  const suggested = {};
  for (const t of room.teams) {
    const squad = squadOf(room, t.id);
    if (squad.length) suggested[t.id] = suggestXI(squad, fmtOf(room)).map(p => p.id);
  }
  return { ...rest, players, suggested, teams: room.teams.map(({ tokenHash, ...t }) => t) };
}
function playerStatus(room, pid) {
  const recs = room.sales.filter(s => s.playerId === pid);
  const last = recs[recs.length - 1];
  if (last && last.teamId) return { status: 'sold', sale: last };
  const picked = (room.rotation.released && Object.values(room.rotation.picks).some(a => a.includes(pid))) || !!room.round2;
  if (last && !last.teamId) {
    if (picked && last.round === 'main') return { status: 'rotation', sale: last };
    return { status: 'unsold', sale: last };
  }
  return { status: 'available' };
}
function teamSummary(room, teamId) {
  const team = room.teams.find(t => t.id === teamId);
  const bought = latestSales(room).filter(s => s.teamId === teamId);
  const spent = bought.reduce((a, s) => a + s.price, 0);
  const players = bought.map(s => room.players.find(p => p.id === s.playerId)).filter(Boolean);
  return {
    purse: round2(room.settings.purse + (team ? team.purseAdjust || 0 : 0)),
    spent: round2(spent),
    left: round2(room.settings.purse + (team ? team.purseAdjust || 0 : 0) - spent),
    count: players.length,
    overseas: players.filter(p => p.overseas).length,
  };
}
function latestSales(room) {
  const last = new Map();
  for (const s of room.sales) last.set(s.playerId, s);
  return [...last.values()];
}

// ---------- room actions ----------
function createRoom(msg) {
  const code = newCode();
  const adminToken = token();
  const s = msg.settings || {};
  const five = s.format !== 'eleven';
  const roll = () => crypto.randomInt(9) - 4;   // hidden luck roll, up to 4 either way
  const players = five
    ? POOL5.map(p => { const r = roll(); return { ...p, bat: Math.max(1, Math.min(99, p.bat + r)), bowl: Math.max(1, Math.min(99, p.bowl + r)) }; })
    : DEFAULT_PLAYERS.map(p => ({ ...p }));
  const room = {
    code,
    name: clean(msg.name, 50) || 'IPL Auction',
    auctioneer: clean(msg.auctioneer, 30) || 'Auctioneer',
    createdAt: Date.now(),
    adminHash: sha(adminToken),
    settings: five ? {
      format: 'five', purse: num(s.purse, 1, 1000, 20), maxSquad: num(s.maxSquad, 5, 40, 7), minSquad: num(s.minSquad, 1, 40, 5),
      maxOverseas: num(s.maxOverseas, 0, 40, 40), picksPerTeam: 2, minBid: 1, bidStep: 1, hideRatings: s.hideRatings !== false,
    } : {
      format: 'eleven',
      purse: num(s.purse, 1, 1000, 120),
      maxSquad: num(s.maxSquad, 11, 40, 25),
      minSquad: num(s.minSquad, 1, 40, 18),
      maxOverseas: num(s.maxOverseas, 0, 20, 8),
      picksPerTeam: num(s.picksPerTeam, 1, 5, 2),
      minBid: 0.2, bidStep: 0.25, hideRatings: s.hideRatings !== false,
    },
    teams: [],
    players,
    round2: false,
    sales: [],
    current: null,
    rotation: { open: false, released: false, picks: {} },
    selection: { open: false },
    sim: null,
    simSettings: { gamesPerPair: 100, luck: 0.5 },
    version: 1,
  };
  rooms.set(code, room);
  saveRoom(room);
  return { room, adminToken };
}

class ActErr extends Error { constructor(msg, canForce) { super(msg); this.canForce = !!canForce; } }
const must = (c, m) => { if (!c) throw new ActErr(m); };

function teamName(room, id) { const t = room.teams.find(t => t.id === id); return t ? t.name : 'a team'; }

function checkLimits(room, teamId, player, price, ignoreSaleId) {
  const sales = latestSales(room).filter(s => s.teamId === teamId && s.id !== ignoreSaleId && s.playerId !== player.id);
  const team = room.teams.find(t => t.id === teamId);
  const purse = room.settings.purse + (team.purseAdjust || 0);
  const spent = sales.reduce((a, s) => a + s.price, 0);
  const players = sales.map(s => room.players.find(p => p.id === s.playerId)).filter(Boolean);
  const issues = [];
  if (spent + price > purse + 1e-9) issues.push(`${team.name} has only ${round2(purse - spent)} Cr left`);
  if (players.length + 1 > room.settings.maxSquad) issues.push(`${team.name} already has ${players.length} players (max ${room.settings.maxSquad})`);
  if (player.overseas && players.filter(p => p.overseas).length + 1 > room.settings.maxOverseas) issues.push(`${team.name} already has ${room.settings.maxOverseas} overseas players`);
  return issues;
}

function squadOf(room, teamId) {
  return latestSales(room).filter(s => s.teamId === teamId).map(s => room.players.find(p => p.id === s.playerId)).filter(Boolean);
}
// Checks a playing side against the squad. The order given is the batting order.
function checkLineup(room, teamId, l) {
  const fmt = FORMATS[fmtOf(room)];
  const squad = squadOf(room, teamId);
  const inSquad = new Map(squad.map(p => [p.id, p]));
  const xi = [...new Set((l.xi || []).map(String))];
  const need = Math.min(fmt.size, squad.length);
  must(squad.length > 0, 'This team has no players yet');
  for (const id of xi) must(inSquad.has(id), 'A picked player is not in this squad any more');
  must(xi.length === need, need === fmt.size ? `Pick exactly ${fmt.size} players` : `Pick all ${need} players in the squad`);
  const players = xi.map(id => inSquad.get(id));
  if (fmt.xiOverseas) must(players.filter(p => p.overseas).length <= fmt.xiOverseas, `At most ${fmt.xiOverseas} overseas players can play`);
  const captain = l.captain && xi.includes(String(l.captain)) ? String(l.captain) : null;
  return { xi, captain };
}

// Prices, revealed ratings and the awards from the season.
function awards(room, sim) {
  const latest = latestSales(room);
  const price = new Map(), team = new Map();
  for (const s of latest) if (s.teamId) { price.set(s.playerId, s.price); team.set(s.playerId, s.teamId); }
  const stats = new Map(sim.players.map(p => [p.playerId, p]));
  const P = id => room.players.find(p => p.id === id);
  const revealed = [];
  for (const [pid, pr] of price) {
    const p = P(pid); if (!p) continue;
    const st = stats.get(pid);
    revealed.push({ playerId: pid, teamId: team.get(pid), price: pr, bat: p.bat, bowl: p.bowl,
      played: !!st, runsPm: st ? st.runsPm : 0, wktsPm: st ? st.wktsPm : 0, impact: st ? st.impact : 0,
      perCr: st && pr > 0 ? Math.round(10 * st.impact / pr) / 10 : 0 });
  }
  const played = revealed.filter(r => r.played);
  const by = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a))[0] || null;
  const mvp = by(played, r => r.impact);
  const bestValue = by(played, r => r.perCr);
  const pricey = played.filter(r => r.price > (room.settings.minBid || 0));
  const flop = by(pricey.length ? pricey : played, r => -r.perCr);
  const unsold = room.players.filter(p => !price.has(p.id) && latest.some(s => s.playerId === p.id && !s.teamId));
  const bu = by(unsold, p => Math.max(p.bat, p.bowl) + 0.3 * Math.min(p.bat, p.bowl));
  const bench = {};
  for (const t of room.teams) {
    const xi = new Set((sim.xi[t.id] || []).filter(Boolean));
    bench[t.id] = revealed.filter(r => r.teamId === t.id && !xi.has(r.playerId)).map(r => r.playerId);
  }
  return { revealed, mvp, bestValue, flop, bestUnsold: bu ? { playerId: bu.id, bat: bu.bat, bowl: bu.bowl } : null, bench };
}

function act(room, who, m) {
  room.selection = room.selection || { open: false };
  const admin = who.admin;
  const myTeam = who.teamId;
  const P = id => room.players.find(p => p.id === id);
  switch (m.type) {
    // ----- auctioneer -----
    case 'setCurrent': {
      must(admin, 'Only the auctioneer can do that');
      if (m.playerId == null) { room.current = null; return; }
      const p = P(m.playerId); must(p, 'Player not found');
      room.current = { playerId: p.id, since: Date.now(), bid: null };
      return;
    }
    case 'sell': case 'unsold': {
      must(admin, 'Only the auctioneer can do that');
      const p = P(m.playerId); must(p, 'Player not found');
      const st = playerStatus(room, p.id);
      must(st.status === 'available' || st.status === 'rotation' || (st.status === 'unsold' && m.force),
        st.status === 'sold' ? `${p.name} is already sold. Edit that entry in the log instead.` : `${p.name} already went unsold.`);
      const round = st.status === 'rotation' || (st.status === 'unsold' && m.force) ? 'rotation' : 'main';
      if (m.type === 'sell') {
        const team = room.teams.find(t => t.id === m.teamId); must(team, 'Pick a team');
        const price = round2(num(m.price, 0, 1000, NaN));
        must(Number.isFinite(price) && price > 0, 'Enter a price');
        const issues = checkLimits(room, team.id, p, price);
        if (issues.length && !m.force) throw new ActErr(issues.join('. ') + '.', true);
        var sale = { id: uid('s'), playerId: p.id, teamId: team.id, price, round, at: Date.now() };
      } else {
        var sale = { id: uid('s'), playerId: p.id, teamId: null, price: 0, round, at: Date.now() };
      }
      room.sales.push(sale);
      if (room.current && room.current.playerId === p.id) room.current = null;
      return { saleId: sale.id };
    }
    case 'editSale': {
      must(admin, 'Only the auctioneer can do that');
      const s = room.sales.find(x => x.id === m.saleId); must(s, 'Entry not found');
      const p = P(s.playerId);
      if (m.teamId) {
        const team = room.teams.find(t => t.id === m.teamId); must(team, 'Team not found');
        const price = round2(num(m.price, 0, 1000, NaN));
        must(Number.isFinite(price) && price > 0, 'Enter a price');
        const issues = checkLimits(room, team.id, p, price, s.id);
        if (issues.length && !m.force) throw new ActErr(issues.join('. ') + '.', true);
        s.teamId = team.id; s.price = price;
      } else { s.teamId = null; s.price = 0; }
      s.editedAt = Date.now();
      return;
    }
    case 'deleteSale': {
      must(admin, 'Only the auctioneer can do that');
      const i = room.sales.findIndex(x => x.id === m.saleId); must(i >= 0, 'Entry not found');
      room.sales.splice(i, 1);
      return;
    }
    case 'addPlayer': {
      must(admin, 'Only the auctioneer can do that');
      const name = clean(m.name, 40); must(name, 'Enter a name');
      must(room.players.length < 800, 'Player list is full');
      must(!room.players.some(p => p.name.toLowerCase() === name.toLowerCase()), `${name} is already in the list`);
      const role = ['BAT', 'BOWL', 'AR', 'WK'].includes(m.role) ? m.role : 'BAT';
      const defBat = { BAT: 65, WK: 62, AR: 58, BOWL: 15 }[role], defBowl = { BAT: 10, WK: 5, AR: 58, BOWL: 65 }[role];
      room.players.push({ id: uid('x'), name, lastTeam: clean(m.lastTeam, 6) || '', role, overseas: !!m.overseas, wk: role === 'WK' || !!m.wk,
        bat: num(m.bat, 1, 99, defBat), bowl: num(m.bowl, 1, 99, defBowl), bt: m.bt === 'pace' || m.bt === 'spin' ? m.bt : null, added: true });
      return;
    }
    case 'editPlayer': {
      must(admin, 'Only the auctioneer can do that');
      const p = P(m.playerId); must(p, 'Player not found');
      if (m.name != null) { const n = clean(m.name, 40); must(n, 'Enter a name'); p.name = n; }
      if (m.role && ['BAT', 'BOWL', 'AR', 'WK'].includes(m.role)) { p.role = m.role; if (m.role === 'WK') p.wk = true; }
      if (m.overseas != null) p.overseas = !!m.overseas;
      if (m.wk != null) p.wk = !!m.wk;
      if (p.role === 'WK') p.wk = true;
      if (m.bt !== undefined) p.bt = m.bt === 'pace' || m.bt === 'spin' ? m.bt : null;
      if (m.bat != null) p.bat = Math.round(num(m.bat, 1, 99, p.bat));
      if (m.bowl != null) p.bowl = Math.round(num(m.bowl, 1, 99, p.bowl));
      return;
    }
    case 'removePlayer': {
      must(admin, 'Only the auctioneer can do that');
      must(!room.sales.some(s => s.playerId === m.playerId), 'This player has a result in the log. Undo that first.');
      room.players = room.players.filter(p => p.id !== m.playerId);
      for (const k of Object.keys(room.rotation.picks)) room.rotation.picks[k] = room.rotation.picks[k].filter(x => x !== m.playerId);
      if (room.current && room.current.playerId === m.playerId) room.current = null;
      return;
    }
    case 'settings': {
      must(admin, 'Only the auctioneer can do that');
      const s = m.settings || {};
      if (m.name != null) room.name = clean(m.name, 50) || room.name;
      room.settings.purse = num(s.purse, 1, 1000, room.settings.purse);
      const five = fmtOf(room) === 'five';
      room.settings.maxSquad = num(s.maxSquad, five ? 5 : 11, 40, room.settings.maxSquad);
      room.settings.minSquad = num(s.minSquad, 1, 40, room.settings.minSquad);
      room.settings.maxOverseas = num(s.maxOverseas, 0, 40, room.settings.maxOverseas);
      if (s.hideRatings != null) room.settings.hideRatings = !!s.hideRatings;
      room.settings.picksPerTeam = num(s.picksPerTeam, 1, 5, room.settings.picksPerTeam);
      return;
    }
    case 'editTeam': {
      const team = room.teams.find(t => t.id === m.teamId); must(team, 'Team not found');
      must(admin || myTeam === team.id, 'You can only edit your own team');
      if (m.name != null) {
        const n = clean(m.name, 30); must(n, 'Enter a team name');
        must(!room.teams.some(t => t !== team && t.name.toLowerCase() === n.toLowerCase()), 'Another team has that name');
        team.name = n;
      }
      if (m.color != null) { must(isColor(m.color), 'Pick a colour'); team.color = m.color; }
      if (m.owner != null) team.owner = clean(m.owner, 30);
      if (m.purseAdjust != null) { must(admin, 'Only the auctioneer can change a purse'); team.purseAdjust = round2(num(m.purseAdjust, -1000, 1000, 0)); }
      return;
    }
    case 'removeTeam': {
      must(admin, 'Only the auctioneer can do that');
      must(!room.sales.some(s => s.teamId === m.teamId), 'This team has bought players. Undo those entries first.');
      room.teams = room.teams.filter(t => t.id !== m.teamId);
      delete room.rotation.picks[m.teamId];
      return;
    }
    case 'rotation': {
      must(admin, 'Only the auctioneer can do that');
      if (m.open != null) room.rotation.open = !!m.open;
      if (m.released != null) { room.rotation.released = !!m.released; if (m.released) room.rotation.open = false; }
      return;
    }
    case 'setPicks': {
      const teamId = admin && m.teamId ? m.teamId : myTeam;
      must(teamId && room.teams.some(t => t.id === teamId), 'Join as a team to pick players');
      must(admin || (room.rotation.open && !room.rotation.released), 'Rotation picks are closed right now');
      const ids = [...new Set((m.picks || []).map(String))];
      must(ids.length <= room.settings.picksPerTeam, `Pick up to ${room.settings.picksPerTeam} players`);
      for (const id of ids) {
        const p = P(id); must(p, 'Player not found');
        const st = playerStatus(room, id).status;
        must(st === 'unsold' || st === 'rotation', `${p.name} did not go unsold, so they can't come back in rotation`);
      }
      room.rotation.picks[teamId] = ids;
      return;
    }
    case 'selection': {
      must(admin, 'Only the auctioneer can do that');
      room.selection.open = !!m.open;
      return;
    }
    case 'setLineup': {
      const teamId = admin && m.teamId ? m.teamId : myTeam;
      const team = room.teams.find(t => t.id === teamId);
      must(team, 'Join as a team to pick your side');
      must(admin || room.selection.open, 'Team selection opens when the auctioneer ends the auction');
      must(admin || !(team.lineup && team.lineup.locked), 'Your side is locked. Ask the auctioneer to unlock it.');
      if (m.clear) { team.lineup = null; return; }
      if (m.locked === false && m.xi == null) { must(admin, 'Only the auctioneer can unlock a side'); if (team.lineup) team.lineup.locked = false; return; }
      const l = checkLineup(room, teamId, m);
      team.lineup = { ...l, locked: !!m.locked, updatedAt: Date.now() };
      return;
    }
    case 'lockAll': {
      must(admin, 'Only the auctioneer can do that');
      for (const t of room.teams) {
        const squad = squadOf(room, t.id);
        if (!squad.length) continue;
        let ok = false;
        if (t.lineup) { try { checkLineup(room, t.id, t.lineup); ok = true; } catch { ok = false; } }
        if (!ok) t.lineup = { xi: suggestXI(squad, fmtOf(room)).map(p => p.id), captain: null };
        t.lineup = { ...t.lineup, locked: true, updatedAt: Date.now() };
      }
      return;
    }
    case 'round2': {
      must(admin, 'Only the auctioneer can do that');
      room.round2 = !!m.open;
      return;
    }
    case 'bid': {
      must(admin, 'Only the auctioneer can do that');
      must(room.current, 'Bring up a player first');
      const team = m.teamId ? room.teams.find(t => t.id === m.teamId) : null;
      const price = round2(num(m.price, 0, 1000, 0));
      room.current.bid = team || price ? { teamId: team ? team.id : null, price } : null;
      return;
    }
    case 'simSettings': {
      must(admin, 'Only the auctioneer can do that');
      room.simSettings.gamesPerPair = Math.round(num(m.gamesPerPair, 2, 400, room.simSettings.gamesPerPair));
      room.simSettings.luck = num(m.luck, 0, 1, room.simSettings.luck);
      return;
    }
    case 'simulate': {
      must(admin, 'Only the auctioneer can do that');
      must(room.teams.length >= 2, 'You need at least 2 teams');
      if (m.gamesPerPair != null) room.simSettings.gamesPerPair = Math.round(num(m.gamesPerPair, 2, 400, 100));
      if (m.luck != null) room.simSettings.luck = num(m.luck, 0, 1, 0.5);
      const fmtName = fmtOf(room);
      if (fmtName === 'five' && !m.force) {
        const open = room.teams.filter(t => squadOf(room, t.id).length >= room.settings.minSquad && !(t.lineup && t.lineup.locked));
        if (open.length) throw new ActErr(`${open.map(t => t.name).join(', ')} ${open.length === 1 ? 'has' : 'have'} not locked a side yet. Run anyway with the suggested side for them`, true);
      }
      const sold = latestSales(room).filter(s => s.teamId);
      const teams = room.teams.map(t => ({
        id: t.id, name: t.name,
        squad: sold.filter(s => s.teamId === t.id).map(s => P(s.playerId)).filter(Boolean),
        lineup: t.lineup || null,
      }));
      const t0 = Date.now();
      room.sim = simulate(teams, { ...room.simSettings, format: fmtName, minSquad: fmtName === 'five' ? room.settings.minSquad : 1 });
      room.sim.awards = awards(room, room.sim);
      room.sim.ms = Date.now() - t0;
      return;
    }
    case 'clearSim': { must(admin, 'Only the auctioneer can do that'); room.sim = null; return; }
    default: throw new ActErr('Unknown action');
  }
}

// ---------- networking ----------
const server = http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('IPL auction live server');
});
const originOk = origin => !origin || ORIGINS.some(o => origin === o || origin.startsWith(o + ':'));
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024, verifyClient: info => originOk(info.origin) });

const createLog = new Map(); // ip -> [times]
function allowCreate(ip) {
  const now = Date.now();
  const arr = (createLog.get(ip) || []).filter(t => now - t < 3600e3);
  if (arr.length >= 15) return false;
  arr.push(now); createLog.set(ip, arr); return true;
}

function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function broadcast(room) {
  room.version = (room.version || 0) + 1;
  const msg = JSON.stringify({ t: 'state', state: publicState(room) });
  for (const ws of clients.get(room.code) || []) if (ws.readyState === 1) ws.send(msg);
  saveRoom(room);
}
function attach(ws, room) {
  if (ws.room && ws.room !== room.code) clients.get(ws.room)?.delete(ws);
  ws.room = room.code;
  if (!clients.has(room.code)) clients.set(room.code, new Set());
  clients.get(room.code).add(ws);
}
function identity(room, adminToken, teamToken) {
  const admin = !!adminToken && sha(adminToken) === room.adminHash;
  const team = teamToken ? room.teams.find(t => t.tokenHash === sha(teamToken)) : null;
  return { admin, teamId: team ? team.id : null };
}

wss.on('connection', (ws, req) => {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.who = { admin: false, teamId: null };
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (m.t === 'create') {
        if (!allowCreate(ip)) return send(ws, { t: 'err', reqId: m.reqId, msg: 'Too many rooms created. Try again later.' });
        const { room, adminToken } = createRoom(m);
        attach(ws, room);
        ws.who = { admin: true, teamId: null };
        send(ws, { t: 'created', reqId: m.reqId, code: room.code, adminToken });
        send(ws, { t: 'welcome', who: ws.who, state: publicState(room) });
        return;
      }
      if (m.t === 'hello') {
        const room = loadRoom(String(m.code || '').toUpperCase());
        if (!room) return send(ws, { t: 'noroom', reqId: m.reqId });
        attach(ws, room);
        ws.who = identity(room, m.adminToken, m.teamToken);
        send(ws, { t: 'welcome', reqId: m.reqId, who: ws.who, state: publicState(room) });
        return;
      }
      const room = ws.room && rooms.get(ws.room);
      if (!room) return send(ws, { t: 'err', reqId: m.reqId, msg: 'Not in a room' });
      if (m.t === 'joinTeam') {
        if (ws.who.teamId) return send(ws, { t: 'err', reqId: m.reqId, msg: 'You already have a team in this room' });
        const name = clean(m.name, 30);
        if (!name) return send(ws, { t: 'err', reqId: m.reqId, msg: 'Enter a team name' });
        if (room.teams.length >= 16) return send(ws, { t: 'err', reqId: m.reqId, msg: 'This room is full' });
        if (room.teams.some(t => t.name.toLowerCase() === name.toLowerCase())) return send(ws, { t: 'err', reqId: m.reqId, msg: 'Another team has that name' });
        const teamToken = token();
        const team = { id: uid('t'), name, owner: clean(m.owner, 30), color: isColor(m.color) ? m.color : '#1f4e79', tokenHash: sha(teamToken), purseAdjust: 0, joinedAt: Date.now() };
        room.teams.push(team);
        ws.who = { admin: ws.who.admin, teamId: team.id };
        send(ws, { t: 'joined', reqId: m.reqId, teamId: team.id, teamToken, who: ws.who });
        broadcast(room);
        return;
      }
      if (m.t === 'act') {
        const result = act(room, ws.who, m);
        send(ws, { t: 'ok', reqId: m.reqId, result: result || null });
        broadcast(room);
        return;
      }
    } catch (e) {
      if (e instanceof ActErr) return send(ws, { t: 'err', reqId: m.reqId, msg: e.message, canForce: e.canForce });
      console.error(e);
      send(ws, { t: 'err', reqId: m.reqId, msg: 'Something went wrong on the server' });
    }
  });
  ws.on('close', () => { if (ws.room) clients.get(ws.room)?.delete(ws); });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 25000);

// unload idle rooms from memory after 6h (they stay on disk)
setInterval(() => {
  for (const [code] of rooms) if (!(clients.get(code)?.size)) rooms.delete(code);
}, 6 * 3600e3);

server.listen(PORT, HOST, () => console.log(`IPL auction server on ${HOST}:${PORT}, data in ${DATA_DIR}`));

module.exports = { playerStatus, teamSummary };
