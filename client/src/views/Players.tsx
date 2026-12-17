import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { PressButton } from '@/components/ui/PressButton';
import { StretchSwitch } from '@/components/ui/StretchSwitch';
import { Badge, Card, Chip, Field, H2, Input, Row, Select, TeamTag } from '@/components/kit';
import { useR } from '@/lib/room';
import { ROLE, hidden, isFive, latestSales, statusOf, type Status } from '@/lib/derive';
import { headline } from '@/components/PlayerCard';
import type { Player } from '@/lib/types';

export function StatusTag({ pid }: { pid: string }) {
  const { st } = useR();
  const s = statusOf(st, pid);
  if (s.status === 'sold' && s.sale) return <TeamTag team={st.teams.find(t => t.id === s.sale!.teamId)} price={s.sale.price} />;
  if (s.status === 'unsold') return <Badge tone="bad">Unsold</Badge>;
  if (s.status === 'rotation') return <Badge tone="warn">{isFive(st) ? 'Round 2' : 'Back in rotation'}</Badge>;
  return null;
}

function PlayerSheet({ player, open, onOpenChange }: { player: Player | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { st, act, toast, setTab } = useR();
  const hide = hidden(st);
  const isNew = !player;
  const [f, setF] = useState({ name: '', role: 'BAT', overseas: false, wk: false, bat: '', bowl: '', bt: '' });
  const [lastId, setLastId] = useState<string | null | undefined>(undefined);
  if (open && lastId !== (player?.id ?? null)) {
    setLastId(player?.id ?? null);
    setF(player ? { name: player.name, role: player.role, overseas: player.overseas, wk: !!player.wk, bat: player.bat != null ? String(player.bat) : '', bowl: player.bowl != null ? String(player.bowl) : '', bt: player.bt || '' } : { name: '', role: 'BAT', overseas: false, wk: false, bat: '', bowl: '', bt: '' });
  }
  const save = async () => {
    const data = { name: f.name, role: f.role, overseas: f.overseas, wk: f.wk, bat: f.bat || undefined, bowl: f.bowl || undefined, bt: f.bt || null };
    const ok = isNew ? await act('addPlayer', data) : await act('editPlayer', { playerId: player!.id, ...data });
    if (ok) { toast({ title: isNew ? f.name + ' added' : 'Saved', variant: 'success' }); onOpenChange(false); setLastId(undefined); }
  };
  const remove = async () => {
    if (!player || !window.confirm(`Remove ${player.name} from this room's player list?`)) return;
    if (await act('removePlayer', { playerId: player.id })) { onOpenChange(false); setLastId(undefined); }
  };
  const block = async () => { if (player && await act('setCurrent', { playerId: player.id })) { onOpenChange(false); setTab('live'); } };
  return (
    <Sheet open={open} onOpenChange={o => { onOpenChange(o); if (!o) setLastId(undefined); }}>
      <SheetContent side="bottom">
        <SheetHeader><SheetTitle className="font-head text-xl font-medium">{isNew ? 'Add a player' : player!.name}</SheetTitle>
          <SheetDescription>{hide ? 'Ratings stay hidden until the season is played. A new player gets a rating from their role.' : 'Ratings run from 1 to 99. The season simulation uses them.'}</SheetDescription></SheetHeader>
        <SheetBody className="grid gap-4 pb-4">
          <Field label="Name"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} maxLength={40} placeholder="Player name" /></Field>
          <Field label="Role"><Select value={f.role} onChange={e => setF({ ...f, role: e.target.value })}>{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Bowling type"><Select value={f.bt} onChange={e => setF({ ...f, bt: e.target.value })}><option value="">Does not bowl much</option><option value="pace">Pace</option><option value="spin">Spin</option></Select></Field>
          {!hide && <div className="grid grid-cols-2 gap-3">
            <Field label="Batting"><Input type="number" inputMode="numeric" min={1} max={99} value={f.bat} onChange={e => setF({ ...f, bat: e.target.value })} placeholder="1 to 99" /></Field>
            <Field label="Bowling"><Input type="number" inputMode="numeric" min={1} max={99} value={f.bowl} onChange={e => setF({ ...f, bowl: e.target.value })} placeholder="1 to 99" /></Field>
          </div>}
          <StretchSwitch checked={f.overseas} onChange={v => setF({ ...f, overseas: v })} label="Overseas player" description="Counts toward the overseas limit and the 4 overseas cap in a playing XI." />
          <StretchSwitch checked={f.wk} onChange={v => setF({ ...f, wk: v })} label="Can keep wicket" description="A side with no keeper fields worse in the season." />
        </SheetBody>
        <SheetFooter className="flex-wrap justify-between pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          {!isNew ? <div className="flex gap-2"><PressButton variant="secondary" size="sm" onClick={block}>Put on the block</PressButton><PressButton variant="bad" size="sm" onClick={remove}>Remove</PressButton></div> : <span />}
          <PressButton onClick={save} disabled={!f.name.trim()}>{isNew ? 'Add player' : 'Save'}</PressButton>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export default function Players() {
  const { st, isAdmin } = useR();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [role, setRole] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Player | null>(null);
  const latest = latestSales(st);
  const all = useMemo(() => st.players.map(p => ({ p, s: statusOf(st, p.id, latest).status })), [st.players, st.sales, st.rotation]);
  const counts: Record<string, number> = { all: all.length, available: 0, sold: 0, unsold: 0, rotation: 0 };
  all.forEach(x => counts[x.s]++);
  const qq = q.trim().toLowerCase();
  const list = all.filter(x => (filter === 'all' || x.s === filter) && (role === 'all' || x.p.role === role) && (!qq || x.p.name.toLowerCase().includes(qq) || (x.p.lastTeam || '').toLowerCase() === qq));

  return (
    <div className="grid gap-4 md:grid-cols-[320px_1fr] md:items-start">
      <Card className="grid gap-3 md:sticky md:top-20">
        <div className="flex items-center justify-between"><H2>Players</H2><span className="text-sm text-text-muted">{list.length} shown</span></div>
        <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text-subtle" />
          <Input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Name, or a 2026 team like CSK" className="pl-10" /></div>
        <div className="flex flex-wrap gap-2">{([['all', 'All'], ['available', 'Not yet up'], ['sold', 'Sold'], ['unsold', 'Unsold'], ['rotation', isFive(st) ? 'Round 2' : 'In rotation']] as const).map(([k, l]) => <Chip key={k} on={filter === k} onClick={() => setFilter(k)}>{l} {counts[k]}</Chip>)}</div>
        <div className="flex flex-wrap gap-2">{[['all', 'Every role'], ['BAT', 'Batters'], ['WK', 'Keepers'], ['AR', 'All-rounders'], ['BOWL', 'Bowlers']].map(([k, l]) => <Chip key={k} on={role === k} onClick={() => setRole(k)}>{l}</Chip>)}</div>
        {isAdmin && <PressButton variant="secondary" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />Add a player</PressButton>}
        {isAdmin && <p className="text-xs text-text-muted">Tap a player to change ratings, role or overseas status, or to put them on the block.</p>}
      </Card>
      <Card className="py-1">
        {list.length ? list.slice(0, 300).map(({ p }) => (
          <Row key={p.id} className={isAdmin ? 'cursor-pointer' : ''} onClick={isAdmin ? () => { setEditing(p); setOpen(true); } : undefined} role={isAdmin ? 'button' : undefined} tabIndex={isAdmin ? 0 : undefined}>
            <div className="min-w-0 flex-1">
              <div className="truncate">{p.name}</div>
              <div className="truncate text-[13px] text-text-muted">{ROLE[p.role]}{p.overseas ? ', overseas' : ''}{p.lastTeam ? ', ' + p.lastTeam : ''}{p.bat != null ? `. Bat ${p.bat}, bowl ${p.bowl}` : headline(p).length ? '. 2026: ' + headline(p).map(x => `${x.v} ${x.l}`).join(', ') : ''}</div>
            </div>
            <StatusTag pid={p.id} />
          </Row>
        )) : <p className="py-4 text-sm text-text-muted">No players match.</p>}
        {list.length > 300 && <p className="py-3 text-sm text-text-muted">Showing the first 300. Search to narrow it down.</p>}
      </Card>
      {isAdmin && <PlayerSheet player={editing} open={open} onOpenChange={setOpen} />}
    </div>
  );
}
