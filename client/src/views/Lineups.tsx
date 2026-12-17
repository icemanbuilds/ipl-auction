import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Lock } from 'lucide-react';
import { PressButton } from '@/components/ui/PressButton';
import { Badge, Card, Chip, Dot, H2, H3, Notice, Row } from '@/components/kit';
import { PlayerBadges } from '@/components/PlayerCard';
import { useR } from '@/lib/room';
import { isFive, latestSales, teamInfo } from '@/lib/derive';
import type { Player, Team } from '@/lib/types';
import { cn } from '@/lib/utils';

const bowls = (p: Player) => p.role === 'BOWL' || p.role === 'AR' || !!p.bt;

export function sideWarnings(side: Player[], five: boolean) {
  const out: string[] = [];
  if (!side.length) return out;
  if (!side.some(p => p.wk)) out.push('No wicketkeeper. Catches and stumpings will go down more often.');
  const types = new Set(side.filter(bowls).map(p => p.bt).filter(Boolean));
  if (types.size === 1) out.push(`Only ${[...types][0]} bowling. A side with both pace and spin does better.`);
  if (!five && side.filter(p => p.overseas).length > 4) out.push('More than 4 overseas players. Only 4 can play.');
  return out;
}

function Editor({ team }: { team: Team }) {
  const { st, isAdmin, act, toast } = useR();
  const five = isFive(st);
  const size = five ? 5 : 11;
  const squad = useMemo(() => teamInfo(st, team, latestSales(st)).players.map(x => x.p), [st, team]);
  const byId = (id: string) => squad.find(p => p.id === id);
  const saved = team.lineup?.xi?.filter(byId) || [];
  const start = saved.length ? saved : (st.suggested?.[team.id] || []).filter(byId);
  const [xi, setXi] = useState<string[]>(start);
  const [cap, setCap] = useState<string | null>(team.lineup?.captain || null);
  useEffect(() => { setXi(start); setCap(team.lineup?.captain || null); }, [team.id, team.lineup?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const locked = !!team.lineup?.locked;
  const canEdit = isAdmin || (!locked && !!st.selection?.open);
  const need = Math.min(size, squad.length);
  const side = xi.map(byId).filter(Boolean) as Player[];
  const bench = squad.filter(p => !xi.includes(p.id));
  const warn = sideWarnings(side, five);
  const short = five && squad.length < st.settings.minSquad;

  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= xi.length) return; const n = xi.slice(); [n[i], n[j]] = [n[j], n[i]]; setXi(n); };
  const out = (id: string) => { setXi(xi.filter(x => x !== id)); if (cap === id) setCap(null); };
  const into = (id: string) => { if (xi.length >= need) { toast({ title: `Your side has ${need}. Take someone out first.`, variant: 'warning' }); return; } setXi([...xi, id]); };
  const save = async (lock: boolean) => {
    if (lock && !isAdmin && !window.confirm('Lock this side? Only the auctioneer can unlock it after this.')) return;
    if (await act('setLineup', { teamId: team.id, xi, captain: cap, locked: lock })) toast({ title: lock ? 'Side locked' : 'Side saved', variant: 'success' });
  };
  const useSuggested = () => { const s = (st.suggested?.[team.id] || []).filter(byId); if (s.length) { setXi(s); setCap(null); } };

  if (!squad.length) return <Card><H3>{team.name}</H3><p className="mt-1 text-sm text-text-muted">No players bought yet.</p></Card>;

  return (
    <Card className="grid gap-3" style={{ boxShadow: `inset 0 3px 0 ${team.color}` }}>
      <div className="flex items-center gap-2">
        <Dot color={team.color} /><H2 className="min-w-0 flex-1 truncate">{team.name}</H2>
        {locked ? <Badge tone="good"><Lock className="mr-1 inline size-3" />Locked</Badge> : <Badge>{xi.length} of {need}</Badge>}
      </div>
      {short && <Notice>This squad has {squad.length} players. A squad under {st.settings.minSquad} forfeits every game of the season.</Notice>}
      <div>
        <H3 className="mb-1">Playing {need}, in batting order</H3>
        {side.map((p, i) => (
          <Row key={p.id}>
            <span className="w-5 shrink-0 text-center text-sm text-text-muted num">{i + 1}</span>
            <div className="min-w-0 flex-1"><div className="break-words">{p.name}{cap === p.id && <span className="ml-1.5 text-[13px] text-accent">captain</span>}</div><div className="mt-0.5"><PlayerBadges p={p} /></div>
            {canEdit && <div className="mt-2 flex items-center gap-1.5">
              <button type="button" aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="focus-ring grid size-10 place-items-center rounded-lg border border-border disabled:opacity-30"><ArrowUp className="size-4" /></button>
              <button type="button" aria-label={`Move ${p.name} down`} disabled={i === side.length - 1} onClick={() => move(i, 1)} className="focus-ring grid size-10 place-items-center rounded-lg border border-border disabled:opacity-30"><ArrowDown className="size-4" /></button>
              <button type="button" onClick={() => setCap(cap === p.id ? null : p.id)} className={cn('focus-ring min-h-10 rounded-lg border px-2.5 text-[13px]', cap === p.id ? 'border-accent bg-accent text-accent-ink' : 'border-border text-text-secondary')}>Captain</button>
              <button type="button" onClick={() => out(p.id)} className="focus-ring min-h-10 rounded-lg border border-border px-2.5 text-[13px] text-text-secondary">Bench</button>
            </div>}
            </div>
          </Row>
        ))}
        {!side.length && <p className="text-sm text-text-muted">Nobody picked yet.</p>}
      </div>
      {bench.length > 0 && <div>
        <H3 className="mb-1">Bench</H3>
        {bench.map(p => (
          <Row key={p.id}>
            <div className="min-w-0 flex-1"><div className="break-words text-text-secondary">{p.name}</div><div className="mt-0.5"><PlayerBadges p={p} /></div></div>
            {canEdit && <PressButton size="sm" variant="secondary" onClick={() => into(p.id)}>Bring in</PressButton>}
          </Row>
        ))}
      </div>}
      {warn.map(w => <Notice key={w}>{w}</Notice>)}
      {canEdit && <div className="flex flex-wrap gap-2">
        <PressButton variant="secondary" onClick={useSuggested}>Use the suggested side</PressButton>
        <PressButton variant="secondary" disabled={xi.length !== need} onClick={() => save(false)}>Save</PressButton>
        <PressButton disabled={xi.length !== need} onClick={() => save(true)}>Lock {isAdmin ? 'this' : 'my'} side</PressButton>
        {isAdmin && locked && <PressButton variant="secondary" onClick={() => act('setLineup', { teamId: team.id, locked: false })}>Unlock</PressButton>}
      </div>}
      {!canEdit && !locked && <p className="text-sm text-text-muted">Team selection opens when {st.auctioneer} ends the auction.</p>}
      {!canEdit && locked && <p className="text-sm text-text-muted">Your side is locked in for the season.</p>}
    </Card>
  );
}

export default function Lineups() {
  const { st, isAdmin, who, act } = useR();
  const open = !!st.selection?.open;
  const me = st.teams.find(t => t.id === who.teamId);
  const [pick, setPick] = useState<string | null>(null);
  const editing = isAdmin ? st.teams.find(t => t.id === pick) || st.teams[0] : me;
  const lockedCount = st.teams.filter(t => t.lineup?.locked).length;
  const state = (t: Team) => t.lineup?.locked ? 'Locked' : t.lineup ? 'Picking' : 'Not started';

  return (
    <div className="grid gap-4 md:grid-cols-[1.3fr_1fr] md:items-start">
      <div className="grid gap-4">
        <Card className="grid gap-3">
          <H2>Team selection</H2>
          <p className="text-text-secondary">Each owner picks a playing {isFive(st) ? 5 : 11} and a batting order from their squad. The rest sit on the bench. The season starts once every side is locked.</p>
          {!open && <p className="font-head text-lg">Selection opens when the auction ends.</p>}
          {isAdmin && <div className="flex flex-wrap gap-2">
            {!open ? <PressButton onClick={() => { if (window.confirm('End the auction and open team selection?')) act('selection', { open: true }); }}>End the auction and open team selection</PressButton>
              : <PressButton variant="secondary" onClick={() => act('selection', { open: false })}>Close selection</PressButton>}
            {open && lockedCount < st.teams.length && <PressButton variant="secondary" onClick={() => { if (window.confirm('Lock every side? Teams that have not picked get the suggested side.')) act('lockAll'); }}>Lock every side</PressButton>}
          </div>}
        </Card>
        {isAdmin && st.teams.length > 1 && <div className="flex flex-wrap gap-2">{st.teams.map(t => <Chip key={t.id} on={editing?.id === t.id} onClick={() => setPick(t.id)}>{t.name}</Chip>)}</div>}
        {editing ? <Editor key={editing.id} team={editing} /> : <Card><p className="text-text-secondary">{st.teams.length ? 'You are watching. Owners pick their sides here.' : 'No teams yet.'}</p></Card>}
      </div>
      <Card>
        <H3 className="mb-1">Sides, {lockedCount} of {st.teams.length} locked</H3>
        {st.teams.map(t => <Row key={t.id}><Dot color={t.color} /><div className="min-w-0 flex-1 truncate">{t.name}</div><Badge tone={t.lineup?.locked ? 'good' : 'plain'}>{state(t)}</Badge></Row>)}
      </Card>
    </div>
  );
}
