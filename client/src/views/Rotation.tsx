import { useEffect, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { PressButton } from '@/components/ui/PressButton';
import { Card, Dot, H2, H3, Input, Row } from '@/components/kit';
import { RoleBadges } from './Live';
import { StatusTag } from './Players';
import { useR } from '@/lib/room';
import { ROLE, isFive, latestSales, statusOf } from '@/lib/derive';
import { headline } from '@/components/PlayerCard';
import { cn } from '@/lib/utils';

function Round2() {
  const { st, isAdmin, act, setTab } = useR();
  const latest = latestSales(st);
  const list = st.players.filter(p => { const x = statusOf(st, p.id, latest).status; return x === 'unsold' || x === 'rotation'; });
  const open = !!st.round2;
  return (
    <div className="mx-auto grid max-w-2xl gap-4">
      <Card className="grid gap-3">
        <H2>Round 2</H2>
        <p className="text-text-secondary">Every player who went unsold comes back once, starting at 1 Cr.</p>
        <p className="font-head text-lg">{open ? 'Round 2 is on.' : 'Round 2 has not started.'}</p>
        {isAdmin && <div className="flex flex-wrap gap-2">
          {!open ? <PressButton disabled={!list.length} onClick={() => act('round2', { open: true })}>Put the unsold players back up at 1 Cr</PressButton>
            : <PressButton variant="secondary" onClick={() => act('round2', { open: false })}>Close round 2</PressButton>}
        </div>}
      </Card>
      <Card>
        <H3 className="mb-1">{list.length ? `${open ? 'Still to go' : 'Unsold so far'}, ${list.length}` : 'Nobody is unsold'}</H3>
        {list.map(p => {
          const s = statusOf(st, p.id, latest).status;
          const h = headline(p);
          return <Row key={p.id}>
            <div className="min-w-0 flex-1"><div className="truncate">{p.name}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2"><RoleBadges p={p} />{h.length > 0 && <span className="text-[13px] text-text-muted">{h.map(x => `${x.v} ${x.l}`).join(', ')}</span>}</div></div>
            {isAdmin && open && s === 'rotation' && <PressButton size="sm" onClick={async () => { if (await act('setCurrent', { playerId: p.id })) setTab('live'); }}>Up next</PressButton>}
          </Row>;
        })}
      </Card>
    </div>
  );
}

export default function Rotation() {
  const { st } = useR();
  return isFive(st) ? <Round2 /> : <RotationRound />;
}

function RotationRound() {
  const { st, isAdmin, who, act, toast, setTab } = useR();
  const R = st.rotation;
  const n = st.settings.picksPerTeam;
  const me = st.teams.find(t => t.id === who.teamId);
  const latest = latestSales(st);
  const mine = (me && R.picks[me.id]) || [];
  const [draft, setDraft] = useState<string[]>(mine);
  const [q, setQ] = useState('');
  useEffect(() => { setDraft(mine); }, [mine.join(',')]);
  const unsold = st.players.filter(p => statusOf(st, p.id, latest).status === 'unsold');
  const shown = unsold.filter(p => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const all = [...new Set(Object.values(R.picks).flat())];
  const toggle = (id: string) => {
    if (draft.includes(id)) setDraft(draft.filter(x => x !== id));
    else if (draft.length >= n) toast({ title: `You can pick ${n}. Remove one first.`, variant: 'warning' });
    else setDraft([...draft, id]);
  };
  const statusLine = R.released ? 'The rotation list is out. These players are back in the auction pool.' : R.open ? 'Picks are open.' : 'Picks are closed for now.';

  return (
    <div className="grid gap-4 md:grid-cols-2 md:items-start">
      <div className="grid gap-4">
        <Card className="grid gap-3">
          <H2>Rotation round</H2>
          <p className="text-text-secondary">Each team names {n} unsold {n > 1 ? 'players' : 'player'} to bring back. When the auctioneer releases the list, those players go under the hammer again.</p>
          <p className="font-head text-lg">{statusLine}</p>
          {isAdmin && (
            <div className="flex flex-wrap gap-2">
              {!R.released ? <>
                <PressButton variant={R.open ? 'secondary' : 'primary'} onClick={() => act('rotation', { open: !R.open })}>{R.open ? 'Close picks' : 'Open picks'}</PressButton>
                <PressButton variant="secondary" onClick={() => { if (window.confirm('Release the rotation list? Picks close and these players go back into the pool.')) act('rotation', { released: true }); }}>Release the list</PressButton>
              </> : <PressButton variant="secondary" onClick={() => act('rotation', { released: false })}>Take the list back</PressButton>}
            </div>
          )}
        </Card>
        {me && R.open && !R.released && (
          <Card className="grid gap-3">
            <H3>Your picks, {draft.length} of {n}</H3>
            {unsold.length ? <>
              <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text-subtle" /><Input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search unsold players" className="pl-10" /></div>
              <div className="max-h-[50dvh] overflow-y-auto">
                {shown.map(p => {
                  const on = draft.includes(p.id);
                  return <button key={p.id} type="button" onClick={() => toggle(p.id)} className="focus-ring flex min-h-12 w-full items-center gap-3 border-b border-border/70 py-2 text-left last:border-0">
                    <span className={cn('grid size-6 shrink-0 place-items-center rounded-md border', on ? 'border-accent bg-accent text-accent-ink' : 'border-border-hover')}>{on && <Check className="size-4" />}</span>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span><span className="text-[13px] text-text-muted">{ROLE[p.role]}{p.overseas ? ', OS' : ''}</span>
                  </button>;
                })}
              </div>
              <PressButton onClick={async () => { if (await act('setPicks', { picks: draft })) toast({ title: 'Picks saved', variant: 'success' }); }}>Save my picks</PressButton>
            </> : <p className="text-sm text-text-muted">No unsold players yet.</p>}
          </Card>
        )}
        <Card>
          <H3 className="mb-1">Picks by team</H3>
          {st.teams.length ? st.teams.map(t => {
            const ids = R.picks[t.id] || [];
            return <Row key={t.id}><Dot color={t.color} /><div className="min-w-0 flex-1"><div className="truncate">{t.name}</div><div className="text-[13px] text-text-muted">{ids.length ? ids.map(id => st.players.find(p => p.id === id)?.name).filter(Boolean).join(', ') : 'No picks yet'}</div></div></Row>;
          }) : <p className="text-sm text-text-muted">No teams yet.</p>}
        </Card>
      </div>
      {all.length > 0 && (
        <Card>
          <H3 className="mb-1">Rotation list, {all.length} {all.length === 1 ? 'player' : 'players'}</H3>
          {all.map(id => {
            const p = st.players.find(x => x.id === id); if (!p) return null;
            const s = statusOf(st, id, latest).status;
            return <Row key={id}>
              <div className="min-w-0 flex-1"><div className="truncate">{p.name}</div><div className="mt-0.5"><RoleBadges p={p} /></div></div>
              <StatusTag pid={id} />
              {isAdmin && s === 'rotation' && <PressButton size="sm" onClick={async () => { if (await act('setCurrent', { playerId: id })) setTab('live'); }}>Up next</PressButton>}
            </Row>;
          })}
        </Card>
      )}
    </div>
  );
}
