import { useState } from 'react';
import { PressButton } from '@/components/ui/PressButton';
import { Badge, Card, Dot, Field, H2, H3, Input, Kicker, Notice } from '@/components/kit';
import { useR } from '@/lib/room';
import { fmt, isFive } from '@/lib/derive';
import type { Revealed } from '@/lib/types';
import { cn } from '@/lib/utils';

export function HowItWorks({ five }: { five: boolean }) {
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center font-head text-lg">How the season works<span className="ml-auto text-text-muted transition group-open:rotate-45">+</span></summary>
      <div className="mt-2 grid gap-3 text-[15px] text-text-secondary">
        {five ? <>
          <p><b className="text-text-primary">Ratings.</b> Every player has a batting and a bowling rating from 1 to 99, plus a hidden roll of up to 4 either way when the room starts. Nobody sees them until the season is played, unless the auctioneer turns on Reveal ratings.</p>
          <p><b className="text-text-primary">Sides.</b> Each team plays the 5 its owner locked, in that batting order. Ten overs a side, and all five bowl 2 overs each. A squad under 5 forfeits.</p>
          <p><b className="text-text-primary">Every ball.</b> Batter against bowler, with different odds in the powerplay, the middle overs and the death. Pace does better early and late, spin in the middle. New batters take a few balls to settle, chases get riskier as the rate climbs, and a side with no keeper drops more chances.</p>
          <p><b className="text-text-primary">Luck.</b> Before each game every player gets a form roll, and a steady captain softens a bad day. The luck setting scales those swings.</p>
          <p><b className="text-text-primary">Table and final.</b> 2 points a win, ties go to a super over, and net run rate splits teams level on points. The top two then play a best of 5 final for the title.</p>
        </> : <>
          <p><b className="text-text-primary">Ratings.</b> Every player has a batting and a bowling rating from 1 to 99. The auctioneer can change any rating under More, then Players.</p>
          <p><b className="text-text-primary">Playing XI.</b> Each team plays its locked XI, or its best 11 with at most 4 overseas players. A squad short of 11 gets replacement players.</p>
          <p><b className="text-text-primary">Every ball.</b> Batter against bowler, with different odds for the powerplay, the middle overs and the death. No bowler bowls more than 4 overs.</p>
          <p><b className="text-text-primary">Table and final.</b> 2 points a win, ties go to a super over, net run rate splits teams level on points, and the top two play a best of 5 final.</p>
        </>}
      </div>
    </details>
  );
}

export default function Season() {
  const { st, isAdmin, act, toast } = useR();
  const five = isFive(st);
  const sim = st.sim; const ss = st.simSettings;
  const [games, setGames] = useState(String(ss.gamesPerPair));
  const [luck, setLuck] = useState(Math.round(ss.luck * 100));
  const [busy, setBusy] = useState(false);
  const T = (id: string) => st.teams.find(t => t.id === id);
  const tn = (id: string) => T(id)?.name || 'Removed team';
  const tc = (id: string) => T(id)?.color || '#777';
  const pn = (id: string | null) => (id && st.players.find(p => p.id === id)?.name) || 'Removed player';
  const run = async () => {
    setBusy(true);
    if (await act('simulate', { gamesPerPair: games, luck: luck / 100 })) toast({ title: 'Season done', description: 'Results are up for everyone', variant: 'success' });
    setBusy(false);
  };
  const waiting = st.teams.filter(t => !t.lineup?.locked);

  const controls = isAdmin && (
    <Card className="grid gap-4">
      <H2>Run the season</H2>
      <p className="text-text-secondary">Every team plays every other team the number of times below, ball by ball, then the top two play a best of 5 final.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Games against each team"><Input type="number" inputMode="numeric" min={2} max={400} value={games} onChange={e => setGames(e.target.value)} /></Field>
        <Field label={`Luck: ${luck} out of 100`}>
          <input type="range" min={0} max={100} value={luck} onChange={e => setLuck(+e.target.value)} className="h-12 w-full accent-[var(--accent)]" aria-label="Luck" />
        </Field>
      </div>
      <p className="text-sm text-text-muted">At 0, players almost always play to their rating. At 100, form swings results a lot.</p>
      {five && waiting.length > 0 && <Notice>{waiting.map(t => t.name).join(', ')} {waiting.length === 1 ? 'has' : 'have'} not locked a side yet. The season waits for every side, or you can run it with the suggested side for them.</Notice>}
      <PressButton size="lg" fullWidth disabled={busy || st.teams.length < 2} onClick={run}>{busy ? 'Playing the season' : sim ? 'Run the season again' : 'Run the season'}</PressButton>
      {st.teams.length < 2 && <p className="text-sm text-text-muted">You need at least two teams.</p>}
    </Card>
  );

  if (!sim) return (
    <div className="grid gap-4 md:grid-cols-2 md:items-start">
      {controls}
      <Card className="grid gap-3"><H2>Season</H2><p className="text-text-secondary">When every side is locked, {st.auctioneer} runs the season here. Everyone then sees the table, the final, the awards and every rating.</p><HowItWorks five={five} /></Card>
    </div>
  );

  const champ = T(sim.champion);
  const F = sim.final;
  const ids = sim.table.map(r => r.teamId);
  const A = sim.awards;
  const forf = new Set(sim.forfeited || []);
  const bench = (tid: string) => new Set(A?.bench?.[tid] || []);
  const award = (label: string, r: Revealed | null | undefined, line: (r: Revealed) => string) => r && (
    <div className="border-b border-border/70 py-2.5 last:border-0">
      <p className="text-[13px] text-text-muted">{label}</p>
      <p className="flex items-center gap-2"><Dot color={tc(r.teamId)} /><span className="truncate font-head text-lg">{pn(r.playerId)}</span></p>
      <p className="text-sm text-text-secondary num">{line(r)}</p>
    </div>
  );
  const per = (r: Revealed) => `${r.runsPm} runs and ${r.wktsPm} wickets a game`;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr] lg:items-start">
      <div className="grid gap-4">
        <Card className="relative overflow-hidden pt-6">
          <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: champ?.color || 'var(--accent)' }} />
          <Kicker>Champions</Kicker>
          <p className="mt-1 font-head text-[clamp(2rem,8vw,3rem)] leading-tight" style={{ color: champ?.color }}>{champ?.name || 'Removed team'}</p>
          {F ? <>
            <p className="mt-1 text-text-secondary num">Won the best of 5 final {Math.max(F.winsA, F.winsB)} to {Math.min(F.winsA, F.winsB)} against {tn(F.winner === F.a ? F.b : F.a)}.</p>
            <div className="mt-3 grid gap-1.5">
              {F.games.map((g, k) => <div key={k} className="flex items-center gap-2 rounded-xl bg-surface-hover px-3 py-2 text-sm num">
                <span className="w-14 shrink-0 self-start text-text-muted">Game {k + 1}</span>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  {[g.first, g.second].map(x => <span key={x.teamId} className={cn('flex items-center gap-2', x.teamId === g.winner ? 'text-text-primary' : 'text-text-muted')}><Dot color={tc(x.teamId)} /><span className="min-w-0 flex-1 truncate">{tn(x.teamId)}</span><span>{x.runs}/{x.wk}</span></span>)}
                </span>
                {g.superOver && <Badge tone="warn">Super over</Badge>}
              </div>)}
            </div>
          </> : <p className="mt-1 text-text-secondary">Top of the table.</p>}
          <p className="mt-3 text-sm text-text-muted num">{sim.matches.toLocaleString('en-IN')} league games, {sim.gamesPerPair} against each team, luck at {Math.round(sim.luck * 100)}.</p>
        </Card>
        <Card className="px-0 pb-2 sm:px-0">
          <H3 className="mb-2 px-4 sm:px-5">Points table</H3>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left text-[15px] num">
              <colgroup><col /><col className="w-11 sm:w-14" /><col className="w-11 sm:w-14" /><col className="w-12 sm:w-14" /><col className="w-[4.25rem] sm:w-20" /><col className="hidden w-14 sm:table-column" /></colgroup>
              <thead className="text-xs text-text-muted"><tr>{['Team', 'W', 'L', 'Pts', 'NRR', 'Avg'].map((h, k) => <th key={h} className={cn('px-1.5 py-2 font-normal first:pl-4 sm:px-3 sm:first:pl-5', k === 5 && 'hidden sm:table-cell', k === 4 && 'pr-4 sm:pr-3')}>{h}</th>)}</tr></thead>
              <tbody>{sim.table.map((r, i) => (
                <tr key={r.teamId} className={cn('border-t border-border/70', i < 2 && 'bg-surface-hover')}>
                  <td className="py-2.5 pl-4 pr-1.5 sm:pl-5 sm:pr-3"><span className="flex min-w-0 items-center gap-2"><span className="w-4 shrink-0 text-text-muted">{i + 1}</span><Dot color={tc(r.teamId)} /><span className="truncate">{tn(r.teamId)}</span>{forf.has(r.teamId) && <Badge tone="bad">Forfeit</Badge>}</span></td>
                  <td className="px-1.5 sm:px-3">{r.won}</td><td className="px-1.5 sm:px-3">{r.lost}</td><td className="px-1.5 sm:px-3">{r.points}</td>
                  <td className="px-1.5 pr-4 sm:px-3">{Math.abs(r.nrr) < 0.005 ? '0.00' : (r.nrr > 0 ? '+' : '') + r.nrr.toFixed(2)}</td><td className="hidden px-3 sm:table-cell">{r.avgScore}</td>
                </tr>))}</tbody>
            </table>
          </div>
          {sim.table.length > 1 && <p className="px-4 pt-2 text-sm text-text-muted sm:px-5">The top two play the final.</p>}
        </Card>
        {A && <Card>
          <H3 className="mb-1">Awards</H3>
          {award('Most valuable player', A.mvp, per)}
          {award('Best value for money', A.bestValue, r => `${per(r)}, bought for ${fmt(r.price)}`)}
          {award('Biggest flop', A.flop, r => `${per(r)}, bought for ${fmt(r.price)}`)}
          {A.bestUnsold && <div className="border-b border-border/70 py-2.5 last:border-0">
            <p className="text-[13px] text-text-muted">Best player nobody bought</p>
            <p className="truncate font-head text-lg">{pn(A.bestUnsold.playerId)}</p>
            <p className="text-sm text-text-secondary num">Bat {A.bestUnsold.bat}, bowl {A.bestUnsold.bowl}</p>
          </div>}
          <div className="grid grid-cols-2 gap-2 pt-3 text-sm num">
            {sim.highest && <div className="rounded-xl bg-surface-hover p-3"><p className="text-text-muted">Highest total</p><p className="font-head text-xl">{sim.highest.runs}/{sim.highest.wk}</p><p className="truncate text-text-secondary">{tn(sim.highest.teamId)}</p></div>}
            {sim.lowest && <div className="rounded-xl bg-surface-hover p-3"><p className="text-text-muted">Lowest total</p><p className="font-head text-xl">{sim.lowest.runs}/{sim.lowest.wk}</p><p className="truncate text-text-secondary">{tn(sim.lowest.teamId)}</p></div>}
            <div className="rounded-xl bg-surface-hover p-3"><p className="text-text-muted">Super overs</p><p className="font-head text-xl">{sim.superOvers ?? 0}</p></div>
            <div className="rounded-xl bg-surface-hover p-3"><p className="text-text-muted">Last ball wins</p><p className="font-head text-xl">{sim.lastBall ?? 0}</p></div>
            <div className="col-span-2 rounded-xl bg-surface-hover p-3"><p className="text-text-muted">Won by 1 run</p><p className="font-head text-xl">{sim.oneRun ?? 0}</p></div>
          </div>
        </Card>}
        <Card className="px-0 sm:px-0">
          <div className="px-4 sm:px-5"><H3>Head to head</H3><p className="text-sm text-text-muted">Wins for the team on the left against the team on top, out of {sim.gamesPerPair}.</p></div>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-center text-sm num">
              <thead><tr><th className="sticky left-0 bg-surface" />{ids.map(id => <th key={id} className="px-2 py-2" title={tn(id)}><Dot color={tc(id)} /></th>)}</tr></thead>
              <tbody>{ids.map(a => <tr key={a} className="border-t border-border/70">
                <td className="sticky left-0 max-w-[10rem] bg-surface py-2 pl-4 pr-2 text-left sm:pl-5"><span className="flex min-w-0 items-center gap-2"><Dot color={tc(a)} /><span className="truncate">{tn(a)}</span></span></td>
                {ids.map(b => <td key={b} className="px-2.5">{a === b ? <span className="text-text-subtle">.</span> : sim.h2h[a]?.[b] ?? 0}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
        </Card>
      </div>
      <div className="grid gap-4">
        {sim.players && sim.players.length > 0 && <Card>
          <H3>Player rankings</H3>
          <p className="text-sm text-text-muted">Impact counts runs a game plus 20 for each wicket a game.</p>
          <table className="mt-2 w-full text-left text-[15px] num"><thead className="text-xs text-text-muted"><tr><th className="py-1 font-normal">Player</th><th className="font-normal">Runs</th><th className="font-normal">Wkts</th><th className="font-normal">Impact</th></tr></thead>
            <tbody>{sim.players.slice(0, 12).map((b, k) => <tr key={b.playerId} className="border-t border-border/70"><td className="py-2 pr-2"><span className="flex min-w-0 items-center gap-2"><span className="w-5 shrink-0 text-text-muted">{k + 1}</span><Dot color={tc(b.teamId)} /><span className="truncate">{pn(b.playerId)}</span></span></td><td>{b.runsPm}</td><td>{b.wktsPm}</td><td>{b.impact}</td></tr>)}</tbody></table>
          <p className="mt-2 text-sm text-text-muted">Runs and wickets are per game.</p>
        </Card>}
        {A && <Card>
          <H3 className="mb-1">Squads, ratings revealed</H3>
          {ids.map(id => {
            const rows = A.revealed.filter(r => r.teamId === id).sort((a, b) => b.impact - a.impact);
            const b = bench(id); const bal = sim.balance?.[id];
            return <div key={id} className="border-b border-border/70 py-3 last:border-0">
              <p className="flex items-center gap-2"><Dot color={tc(id)} /><span className="flex-1 truncate font-head text-lg">{tn(id)}</span>{bal && <span className="text-sm text-text-muted num">bat {bal.bat}, bowl {bal.bowl}</span>}</p>
              <div className="mt-1 grid gap-1 text-sm num">
                <div className="flex gap-2 text-xs text-text-muted"><span className="flex-1">Player</span><span className="w-14 text-right">Price</span><span className="w-9 text-right">Bat</span><span className="w-9 text-right">Bowl</span></div>
                {rows.map(r => <div key={r.playerId} className={cn('flex items-center gap-2', b.has(r.playerId) && 'text-text-muted')}>
                  <span className="min-w-0 flex-1 truncate">{pn(r.playerId)}{b.has(r.playerId) && ', bench'}</span>
                  <span className="w-14 text-right">{fmt(r.price)}</span>
                  <span className="w-9 text-right">{r.bat}</span><span className="w-9 text-right">{r.bowl}</span>
                </div>)}
              </div>
            </div>;
          })}
        </Card>}
        {controls}
        <Card><HowItWorks five={five} /></Card>
        {!isAdmin && <Notice>Only the auctioneer can run the season again.</Notice>}
      </div>
    </div>
  );
}
