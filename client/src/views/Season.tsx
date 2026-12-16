import { useState } from 'react';
import { PressButton } from '@/components/ui/PressButton';
import { Card, Dot, Field, H2, H3, Input, Kicker, Notice } from '@/components/kit';
import { useR } from '@/lib/room';
import { readableInk } from '@/lib/derive';
import { cn } from '@/lib/utils';

export function HowItWorks() {
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center font-head text-lg">How the simulation works<span className="ml-auto text-text-muted transition group-open:rotate-45">+</span></summary>
      <div className="mt-2 grid gap-3 text-[15px] text-text-secondary">
        <p><b className="text-text-primary">Ratings.</b> Every player has a batting and a bowling rating from 1 to 99. The starting numbers are Claude's estimates of each player's T20 and IPL standing up to mid 2026. They are not official. The auctioneer can change any rating under More, then Players, before running the season.</p>
        <p><b className="text-text-primary">Playing XI.</b> Each team fields its best 11 with at most 4 overseas players, at least one wicketkeeper and five bowling options. A squad short of 11 gets replacement players rated 42.</p>
        <p><b className="text-text-primary">Every ball.</b> The batter's rating is set against the bowler's, with different odds for the powerplay, the middle overs and the death overs. A chasing side takes more risk as the required rate climbs. No bowler bowls more than 4 overs.</p>
        <p><b className="text-text-primary">Luck.</b> Before each match every player and each team gets a random swing in form, the pitch changes, and a toss decides who bats first. The luck setting scales those swings.</p>
        <p><b className="text-text-primary">Table.</b> 2 points for a win. A tie goes to a super over. Teams level on points are split by net run rate.</p>
      </div>
    </details>
  );
}

export default function Season() {
  const { st, isAdmin, act, toast } = useR();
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
    if (await act('simulate', { gamesPerPair: games, luck: luck / 100 })) toast({ title: 'Season done', description: 'The table is up for everyone', variant: 'success' });
    setBusy(false);
  };

  const controls = isAdmin && (
    <Card className="grid gap-4">
      <H2>Run the season</H2>
      <p className="text-text-secondary">Every team plays every other team the number of times below, ball by ball, with the best legal XI from its squad.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Games against each team"><Input type="number" inputMode="numeric" min={1} max={200} value={games} onChange={e => setGames(e.target.value)} /></Field>
        <Field label={`Luck: ${luck} out of 100`}>
          <input type="range" min={0} max={100} value={luck} onChange={e => setLuck(+e.target.value)} className="h-12 w-full accent-[var(--accent)]" aria-label="Luck" />
        </Field>
      </div>
      <p className="text-sm text-text-muted">At 0, players almost always play to their rating. At 100, form, pitch and toss swing results a lot.</p>
      <PressButton size="lg" fullWidth disabled={busy || st.teams.length < 2} onClick={run}>{busy ? 'Playing the season' : sim ? 'Run the season again' : 'Run the season'}</PressButton>
      {st.teams.length < 2 && <p className="text-sm text-text-muted">You need at least two teams.</p>}
    </Card>
  );

  if (!sim) return (
    <div className="grid gap-4 md:grid-cols-2 md:items-start">
      {controls}
      <Card className="grid gap-3"><H2>Season</H2><p className="text-text-secondary">When the auction is done, {st.auctioneer} runs the season here and everyone sees the points table.</p><HowItWorks /></Card>
    </div>
  );

  const champ = T(sim.champion); const top = sim.table[0];
  const ids = sim.table.map(r => r.teamId);
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr] lg:items-start">
      <div className="grid gap-4">
        <Card className="relative overflow-hidden" style={champ ? { background: champ.color, color: readableInk(champ.color), borderColor: 'transparent' } : undefined}>
          <Kicker className="text-current opacity-80">Top of the table after {sim.matches.toLocaleString('en-IN')} matches</Kicker>
          <p className="mt-1 font-head text-[clamp(2rem,8vw,3rem)] leading-tight">{champ?.name || 'Removed team'}</p>
          <p className="mt-1 opacity-85 num">{top.won} wins from {top.played} games. Luck was set to {Math.round(sim.luck * 100)}.</p>
        </Card>
        <Card className="px-0 pb-2 sm:px-0">
          <H3 className="mb-2 px-4 sm:px-5">Points table</H3>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left text-[15px] num">
              <colgroup><col /><col className="hidden w-14 sm:table-column" /><col className="w-11 sm:w-14" /><col className="w-11 sm:w-14" /><col className="w-14 sm:w-16" /><col className="w-[4.25rem] sm:w-20" /><col className="hidden w-14 sm:table-column" /></colgroup>
              <thead className="text-xs text-text-muted"><tr>{['Team', 'P', 'W', 'L', 'Win %', 'NRR', 'Avg'].map((h, k) => <th key={h} className={cn('px-1.5 py-2 font-normal first:pl-4 sm:px-3 sm:first:pl-5', (k === 1 || k === 6) && 'hidden sm:table-cell', k === 5 && 'pr-4 sm:pr-3')}>{h}</th>)}</tr></thead>
              <tbody>{sim.table.map((r, i) => (
                <tr key={r.teamId} className={cn('border-t border-border/70', i === 0 && 'bg-surface-hover')}>
                  <td className="py-2.5 pl-4 pr-1.5 sm:pl-5 sm:pr-3"><span className="flex min-w-0 items-center gap-2"><span className="w-4 shrink-0 text-text-muted">{i + 1}</span><Dot color={tc(r.teamId)} /><span className="truncate">{tn(r.teamId)}</span></span></td>
                  <td className="hidden px-3 sm:table-cell">{r.played}</td><td className="px-1.5 sm:px-3">{r.won}</td><td className="px-1.5 sm:px-3">{r.lost}</td><td className="px-1.5 sm:px-3">{r.winPct}</td>
                  <td className="px-1.5 pr-4 sm:px-3">{r.nrr > 0 ? '+' : ''}{r.nrr.toFixed(2)}</td><td className="hidden px-3 sm:table-cell">{r.avgScore}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </Card>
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
        <Card>
          <H3>Most runs</H3>
          <table className="mt-2 w-full text-left text-[15px] num"><thead className="text-xs text-text-muted"><tr><th className="py-1 font-normal">Player</th><th className="font-normal">Runs</th><th className="font-normal">Avg</th><th className="font-normal">SR</th></tr></thead>
            <tbody>{sim.topBat.map(b => <tr key={b.playerId} className="border-t border-border/70"><td className="py-2 pr-2"><span className="flex items-center gap-2"><Dot color={tc(b.teamId)} /><span className="truncate">{pn(b.playerId)}</span></span></td><td>{b.runs.toLocaleString('en-IN')}</td><td>{b.avg}</td><td>{b.sr}</td></tr>)}</tbody></table>
          <H3 className="mt-5">Most wickets</H3>
          <table className="mt-2 w-full text-left text-[15px] num"><thead className="text-xs text-text-muted"><tr><th className="py-1 font-normal">Player</th><th className="font-normal">Wickets</th><th className="font-normal">Econ</th></tr></thead>
            <tbody>{sim.topBowl.map(b => <tr key={b.playerId} className="border-t border-border/70"><td className="py-2 pr-2"><span className="flex items-center gap-2"><Dot color={tc(b.teamId)} /><span className="truncate">{pn(b.playerId)}</span></span></td><td>{b.wkts.toLocaleString('en-IN')}</td><td>{b.econ}</td></tr>)}</tbody></table>
          <p className="mt-3 text-sm text-text-muted">Highest total: {sim.highest ? `${sim.highest.runs}/${sim.highest.wk} by ${tn(sim.highest.teamId)}` : 'none'}. Lowest all out: {sim.lowest ? `${sim.lowest.runs} by ${tn(sim.lowest.teamId)}` : 'none'}.</p>
        </Card>
        <Card>
          <H3 className="mb-1">Playing XIs used</H3>
          {ids.map(id => {
            const s = sim.strength[id] || { bat: 0, bowl: 0 }; const xi = sim.xi[id] || []; const fill = xi.filter(x => !x).length;
            return <div key={id} className="border-b border-border/70 py-3 last:border-0">
              <p className="flex items-center gap-2"><Dot color={tc(id)} /><span className="flex-1">{tn(id)}</span><span className="text-sm text-text-muted num">bat {s.bat}, bowl {s.bowl}</span></p>
              <p className="mt-1 text-sm text-text-secondary">{xi.filter(Boolean).map(x => pn(x)).join(', ')}{fill ? `, plus ${fill} replacement ${fill > 1 ? 'players' : 'player'} because the squad is short of 11` : ''}</p>
            </div>;
          })}
        </Card>
        {controls}
        <Card><HowItWorks /></Card>
        {!isAdmin && <Notice>Only the auctioneer can run the season again.</Notice>}
      </div>
    </div>
  );
}
