// End to end test against a running server: node e2e.js ws://localhost:8787
const WebSocket = require('../server/node_modules/ws');
const URL_ = process.argv[2] || 'ws://localhost:8787';
const ORIGIN = process.argv[3] || 'http://localhost';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
function client() {
  return new Promise((res, rej) => {
    const ws = new WebSocket(URL_, { origin: ORIGIN });
    const c = { ws, n: 0, pend: new Map(), state: null, who: null, states: 0 };
    ws.on('message', d => {
      const m = JSON.parse(d);
      if (m.t === 'state' || m.t === 'welcome') { c.state = m.state; c.states++; }
      if (m.who) c.who = m.who;
      const p = m.reqId != null && c.pend.get(m.reqId);
      if (p) { c.pend.delete(m.reqId); m.t === 'err' ? p.rej(m) : p.res(m); }
    });
    c.req = o => new Promise((r, j) => { const id = ++c.n; o.reqId = id; c.pend.set(id, { res: r, rej: j }); ws.send(JSON.stringify(o)); setTimeout(() => j({ msg: 'timeout' }), 20000); });
    c.act = (type, d = {}) => c.req({ t: 'act', type, ...d });
    ws.on('open', () => res(c)); ws.on('error', rej);
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function fiveTest() {
  console.log('-- 5-a-side mode --');
  const A = await client();
  const cr = await A.req({ t: 'create', name: 'Five room', auctioneer: 'Ayushman', settings: {} });
  await wait(100);
  const st = () => A.state;
  ok(st().settings.format === 'five' && st().settings.purse === 20 && st().settings.maxSquad === 7 && st().settings.minSquad === 5, '5-a-side is the default: 20 Cr, squads of 5 to 7');
  ok(st().players.length === 30 && st().players.every(p => p.bat === undefined && p.bowl === undefined), '30 players, ratings hidden from everyone');
  ok(st().players.filter(p => p.stats2026).length >= 28, 'player cards carry IPL 2026 numbers');
  await A.act('settings', { settings: { hideRatings: false } }); await wait(80);
  ok(st().players.every(p => typeof p.bat === 'number'), 'reveal ratings mode shows them during the auction');
  await A.act('settings', { settings: { hideRatings: true } }); await wait(80);
  ok(st().players.every(p => p.bat === undefined), 'turning the mode off hides them again');
  const names = ['Abhinav', 'Srijan', 'Deepak', 'Devansh'];
  const T = [];
  for (const n of names) { const c = await client(); await c.req({ t: 'hello', code: cr.code }); const j = await c.req({ t: 'joinTeam', name: n, owner: n, color: '#335577' }); T.push({ c, id: j.teamId, tok: j.teamToken }); }
  await wait(150);
  const id = n => st().players.find(p => p.name === n).id;
  await A.act('setCurrent', { playerId: id('Virat Kohli') });
  await A.act('bid', { teamId: T[1].id, price: 3 });
  await wait(80);
  ok(T[2].c.state.current.bid && T[2].c.state.current.bid.teamId === T[1].id && T[2].c.state.current.bid.price === 3, 'live bid shows for everyone');
  let denied = false; try { await T[0].c.act('bid', { teamId: T[0].id, price: 4 }); } catch { denied = true; }
  ok(denied, 'only the auctioneer moves the bid');
  // 7 each for teams 0 to 2, 5 for team 3; leave the rest unsold
  const order = st().players.map(p => p.id);
  let k = 0;
  const plan = [7, 7, 7, 5];
  for (let t = 0; t < 4; t++) for (let i = 0; i < plan[t]; i++) await A.act('sell', { playerId: order[k++], teamId: T[t].id, price: i === 0 ? 4 : 2 });
  let full = null; try { await A.act('sell', { playerId: order[29], teamId: T[0].id, price: 1 }); } catch (e) { full = e; }
  for (; k < 30; k++) await A.act('unsold', { playerId: order[k] });
  await wait(100);
  ok(full && full.canForce && /max 7/.test(full.msg), 'an 8th player warns: ' + (full && full.msg));
  await A.act('round2', { open: true });
  await wait(80);
  const back = order.slice(26).filter(pid => { const last = [...st().sales].reverse().find(s => s.playerId === pid); return last && !last.teamId; });
  ok(back.length === 4, 'round 2 puts the unsold players back up');
  await A.act('sell', { playerId: order[26], teamId: T[3].id, price: 1 });
  await wait(80);
  const r2 = st().sales.filter(s => s.playerId === order[26]);
  ok(r2.length === 2 && r2[1].teamId === T[3].id && r2[1].round === 'rotation', 'round 2 sale recorded at 1 Cr');
  // team selection
  denied = false; try { await T[0].c.act('setLineup', { xi: st().suggested[T[0].id] }); } catch { denied = true; }
  ok(denied, 'sides are closed until the auction ends');
  await A.act('selection', { open: true });
  const sq0 = st().sales.filter(s => s.teamId === T[0].id).map(s => s.playerId);
  let wrong = null; try { await T[0].c.act('setLineup', { xi: sq0.slice(0, 4) }); } catch (e) { wrong = e; }
  ok(wrong && /exactly 5/.test(wrong.msg), 'a side of 4 is refused: ' + (wrong && wrong.msg));
  const mine = sq0.slice(2, 7).reverse();
  await T[0].c.act('setLineup', { xi: mine, captain: mine[0], locked: true });
  await wait(80);
  ok(st().teams.find(t => t.id === T[0].id).lineup.locked, 'owner locks a side of 5 with a batting order');
  denied = false; try { await T[0].c.act('setLineup', { xi: sq0.slice(0, 5) }); } catch { denied = true; }
  ok(denied, 'a locked side cannot be changed by the owner');
  let gate = null; try { await A.act('simulate', {}); } catch (e) { gate = e; }
  ok(gate && gate.canForce, 'season waits until every side is locked: ' + (gate && gate.msg));
  await A.act('lockAll');
  await wait(80);
  ok(st().teams.every(t => t.lineup && t.lineup.locked), 'auctioneer locks the rest with the suggested side');
  const t0 = Date.now();
  await A.act('simulate', {});
  await wait(200);
  const sim = T[1].c.state.sim;
  ok(sim && sim.format === 'five' && sim.gamesPerPair === 100 && sim.table.every(r => r.played === 300), '100 games per pair, 300 each, in ' + (Date.now() - t0) + ' ms');
  ok(sim.final && Math.max(sim.final.winsA, sim.final.winsB) === 3 && sim.champion === sim.final.winner, 'best of 5 final decides the champion');
  ok(sim.xi[T[0].id].join() === mine.join(), 'the season used the locked side and batting order');
  ok(sim.awards && sim.awards.mvp && sim.awards.bestValue && sim.awards.flop && sim.awards.bestUnsold, 'awards: MVP, best value, biggest flop, best unsold');
  ok(sim.awards.bench[T[0].id].length === 2, 'bench check lists the 2 who sat out');
  ok(T[1].c.state.players.every(p => typeof p.bat === 'number'), 'ratings revealed after the season');
  const avgs = sim.table.map(r => r.avgScore);
  ok(avgs.every(a => a > 70 && a < 140), '10 over scores look real: ' + avgs.join(', '));
  for (const t of T) t.c.ws.close();
  A.ws.close();
}
(async () => {
  const A = await client();
  const cr = await A.req({ t: 'create', name: 'Test room', auctioneer: 'Ayushman', settings: { format: 'eleven', hideRatings: false, purse: 120, maxOverseas: 8, minSquad: 18, maxSquad: 25, picksPerTeam: 2 } });
  ok(cr.code && cr.code.length === 5 && cr.adminToken, 'room created ' + cr.code);
  await wait(100);
  ok(A.state && A.state.players.length === 249, 'room has 249 players');
  const B = await client(); await B.req({ t: 'hello', code: cr.code });
  const jb = await B.req({ t: 'joinTeam', name: 'Gurgaon Gladiators', owner: 'Rahul', color: '#1f4e79' });
  const C = await client(); await C.req({ t: 'hello', code: cr.code });
  const jc = await C.req({ t: 'joinTeam', name: 'Delhi Dons', owner: 'Priya', color: '#8a1c1c' });
  await wait(150);
  ok(A.state.teams.length === 2, 'two teams joined, auctioneer sees both');
  const tB = jb.teamId, tC = jc.teamId;
  // non admin cannot sell
  let denied = false; try { await B.act('sell', { playerId: 'p1', teamId: tB, price: 5 }); } catch (e) { denied = true; }
  ok(denied, 'a team cannot record a sale');
  const P = A.state.players;
  const byName = n => P.find(p => p.name === n).id;
  await A.act('setCurrent', { playerId: byName('Jasprit Bumrah') });
  await wait(80); ok(B.state.current && B.state.current.playerId === byName('Jasprit Bumrah'), 'teams see who is on the block');
  await A.act('sell', { playerId: byName('Jasprit Bumrah'), teamId: tB, price: 18 });
  await A.act('sell', { playerId: byName('Virat Kohli'), teamId: tC, price: 21 });
  await A.act('unsold', { playerId: byName('Rinku Singh') });
  await A.act('unsold', { playerId: byName('Shivam Dube') });
  await wait(100);
  ok(C.state.sales.length === 4, 'everyone sees 4 results');
  // edit: move Kohli to B at 20
  const ks = A.state.sales.find(s => s.playerId === byName('Virat Kohli'));
  await A.act('editSale', { saleId: ks.id, teamId: tB, price: 20 });
  await wait(80);
  const ks2 = C.state.sales.find(s => s.id === ks.id);
  ok(ks2.teamId === tB && ks2.price === 20 && ks2.editedAt, 'edit moves a sale to another team and price');
  // undo
  await A.act('deleteSale', { saleId: ks.id });
  await wait(80); ok(!B.state.sales.some(s => s.id === ks.id), 'undo removes the result');
  // purse limit warning
  let warned = null; try { await A.act('sell', { playerId: byName('Rishabh Pant'), teamId: tC, price: 130 }); } catch (e) { warned = e; }
  ok(warned && warned.canForce, 'over purse sale warns and can be forced: ' + (warned && warned.msg));
  // fill teams so simulation is meaningful
  const avail = () => { const sold = new Set(A.state.sales.map(s => s.playerId)); return A.state.players.filter(p => !sold.has(p.id)); };
  const pool = avail().sort((a, b) => Math.max(b.bat, b.bowl) - Math.max(a.bat, a.bowl));
  let i = 0;
  for (const t of [tB, tC]) { let os = 0, n = 0; for (const p of pool) { if (n >= 14) break; if (p._used) continue; if (p.overseas && os >= 6) continue; p._used = 1; if (p.overseas) os++; n++; await A.act('sell', { playerId: p.id, teamId: (i++ % 2 ? tB : tC), price: 1 }); } }
  await wait(150);
  // rotation
  denied = false; try { await B.act('setPicks', { picks: [byName('Rinku Singh')] }); } catch (e) { denied = true; }
  ok(denied, 'picks are refused while rotation is closed');
  await A.act('rotation', { open: true });
  await B.act('setPicks', { picks: [byName('Rinku Singh'), byName('Shivam Dube')] });
  let tooMany = false; try { await C.act('setPicks', { picks: [byName('Rinku Singh'), byName('Shivam Dube'), byName('Jasprit Bumrah')] }); } catch (e) { tooMany = true; }
  ok(tooMany, 'more than 2 picks or a sold player is refused');
  await C.act('setPicks', { picks: [byName('Shivam Dube')] });
  await A.act('rotation', { released: true });
  await wait(80);
  ok(B.state.rotation.released && B.state.rotation.picks[tB].length === 2, 'rotation list released with picks');
  await A.act('sell', { playerId: byName('Rinku Singh'), teamId: tC, price: 4, round: 'rotation', force: true });
  await wait(80);
  const rs = A.state.sales.filter(s => s.playerId === byName('Rinku Singh'));
  ok(rs.length === 2 && rs[1].teamId === tC && rs[1].round === 'rotation', 'rotation round sale recorded');
  // ratings edit
  await A.act('editPlayer', { playerId: byName('Jasprit Bumrah'), bowl: 99 });
  await wait(50); ok(A.state.players.find(p => p.name === 'Jasprit Bumrah').bowl === 99, 'auctioneer edits a rating');
  // simulate
  const t0 = Date.now();
  await A.act('simulate', { gamesPerPair: 100, luck: 0.5 });
  await wait(150);
  const sim = B.state.sim;
  ok(sim && sim.table.length === 2 && sim.table[0].played === 100 && sim.champion, 'season simulated, 100 games each, champion ' + (sim && B.state.teams.find(t => t.id === sim.champion).name) + ' in ' + (Date.now() - t0) + ' ms');
  // reconnect with admin token keeps admin
  const D = await client(); const w = await D.req({ t: 'hello', code: cr.code, adminToken: cr.adminToken });
  ok(w.who && w.who.admin, 'auctioneer link restores control on another device');
  const E = await client(); const w2 = await E.req({ t: 'hello', code: cr.code, teamToken: jb.teamToken });
  ok(w2.who && w2.who.teamId === tB, 'team link restores the team on another phone');
  const F = await client(); const w3 = await F.req({ t: 'hello', code: 'ZZZZZ' }).catch(e => e);
  ok(F.ws.readyState === 1, 'unknown room handled');
  await fiveTest();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); console.log('ROOM', cr.code, 'ADMIN', cr.adminToken);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERROR', e); process.exit(1); });
