import { useState } from 'react';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { PressButton } from '@/components/ui/PressButton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Badge, Card, Field, H2, Input, LinkBtn, Notice } from '@/components/kit';
import { ColorPicker, TeamForm } from './Join';
import { useR } from '@/lib/room';
import { keys } from '@/lib/store';
import { ROLE, ROLE_ORDER, ROLE_PLURAL, ROLE_TONE, fmt, isFive, latestSales, maxBid, roomLink, statusOf, teamInfo } from '@/lib/derive';
import { headline } from '@/components/PlayerCard';
import type { Team } from '@/lib/types';

function copyPrivate(url: string, toast: ReturnType<typeof useR>['toast']) {
  navigator.clipboard.writeText(url).then(
    () => toast({ title: 'Private link copied', description: 'Open it only on your own devices', variant: 'success' }),
    () => window.prompt('Copy this private link', url));
}

function TeamSheet({ team, onClose }: { team: Team | null; onClose: () => void }) {
  const { st, act, isAdmin, who, toast } = useR();
  const [name, setName] = useState(''); const [color, setColor] = useState(''); const [adj, setAdj] = useState('0');
  const [lastId, setLastId] = useState<string | null>(null);
  if (team && lastId !== team.id) { setLastId(team.id); setName(team.name); setColor(team.color); setAdj(String(team.purseAdjust || 0)); }
  if (!team && lastId) setLastId(null);
  const save = async () => {
    if (!team) return;
    const d: Record<string, unknown> = { teamId: team.id, name, color };
    if (isAdmin) d.purseAdjust = adj;
    if (await act('editTeam', d)) { toast({ title: 'Team saved', variant: 'success' }); onClose(); }
  };
  const remove = async () => { if (team && window.confirm(`Remove ${team.name} from the room? Their purchases stay in the log.`)) { if (await act('removeTeam', { teamId: team.id })) onClose(); } };
  return (
    <Sheet open={!!team} onOpenChange={o => !o && onClose()}>
      <SheetContent side="bottom">
        <SheetHeader><SheetTitle className="font-head text-xl font-medium">Edit team</SheetTitle></SheetHeader>
        <SheetBody className="grid gap-4 pb-4">
          <Field label="Team name"><Input value={name} onChange={e => setName(e.target.value)} maxLength={30} /></Field>
          <Field label="Team colour"><ColorPicker value={color || '#1E3A5F'} onChange={setColor} /></Field>
          {isAdmin && <Field label={`Purse change in Cr, added to ${fmt(st.settings.purse)}`} hint="Use a minus number to take money away, for example a penalty."><Input type="number" inputMode="decimal" step="0.05" value={adj} onChange={e => setAdj(e.target.value)} /></Field>}
          {team && team.id === who.teamId && <LinkBtn onClick={() => { const k = keys.get(st.code); if (k.teamToken) copyPrivate(roomLink(st.code) + '#t=' + k.teamToken, toast); }}>Copy a link to use this team on another phone</LinkBtn>}
        </SheetBody>
        <SheetFooter className="justify-between pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          {isAdmin ? <PressButton variant="bad" size="sm" onClick={remove}>Remove team</PressButton> : <span />}
          <PressButton onClick={save}>Save</PressButton>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export default function Squads() {
  const { st, isAdmin, who, toast } = useR();
  const latest = latestSales(st);
  const [edit, setEdit] = useState<Team | null>(null);
  const [addOwn, setAddOwn] = useState(false);
  const me = st.teams.find(t => t.id === who.teamId);
  const teams = [...st.teams].sort((a, b) => Number(b.id === who.teamId) - Number(a.id === who.teamId));
  return (
    <div className="grid gap-4">
      {isAdmin && !me && (addOwn
        ? <Card><H2 className="mb-4">Your own team</H2><TeamForm cta="Add my team" onDone={() => setAddOwn(false)} /></Card>
        : <div><LinkBtn onClick={() => setAddOwn(true)}>Playing too? Add your own team</LinkBtn></div>)}
      {!st.teams.length && <Notice>No teams yet. Tap the room code at the top to send the join link.</Notice>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {teams.map(t => {
          const i = teamInfo(st, t, latest);
          const pct = i.purse > 0 ? Math.min(100, Math.max(0, (100 * i.spent) / i.purse)) : 0;
          const short = i.count < st.settings.minSquad;
          return (
            <Card key={t.id} className="relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: t.color }} />
              <div className="flex items-start gap-3 pt-1">
                <div className="min-w-0 flex-1">
                  <H2 className="truncate">{t.name}</H2>
                  <p className="text-sm text-text-muted">{t.owner}{t.id === who.teamId ? (t.owner ? ', ' : '') + 'your team' : ''}</p>
                </div>
                <div className="text-right">
                  <div className="font-head text-xl num">{i.left >= 1 ? <>₹<AnimatedNumber value={i.left} decimals={i.left % 1 ? 2 : 0} useGrouping={false} className="font-head" /> Cr</> : fmt(i.left)}</div>
                  <div className="text-xs text-text-muted">left of {fmt(i.purse)}</div>
                </div>
              </div>
              <div className="mt-3 h-1.5 rounded-full bg-border"><div className="h-1.5 rounded-full" style={{ width: pct + '%', background: t.color }} /></div>
              <p className="mt-2 text-sm num">{i.count}/{st.settings.maxSquad} players{isFive(st) ? '' : `, ${i.os}/${st.settings.maxOverseas} overseas`}{short && <span className="text-warn">. Needs {st.settings.minSquad - i.count} more{isFive(st) ? ' or the team forfeits' : ' for the minimum'}</span>}</p>
              {(() => { const m = maxBid(st, i); return <p className={'text-sm num ' + (m.value == null ? 'text-bad' : 'text-text-secondary')}>{m.value == null ? m.label : 'Max bid ' + m.label}</p>; })()}
              <div className="mt-3">
                {ROLE_ORDER.map(r => {
                  const xs = i.players.filter(x => x.p.role === r);
                  if (!xs.length) return null;
                  return <div key={r} className="mt-2">
                    <p className="text-xs tracking-wide" style={{ color: ROLE_TONE[r] }}>{ROLE_PLURAL[r]}</p>
                    {xs.map(x => <div key={x.s.id} className="flex min-h-9 items-center gap-2 border-b border-border/60 py-1 last:border-0">
                      <span className="min-w-0 flex-1 truncate">{x.p.name}</span>{x.p.overseas && <Badge tone="os">OS</Badge>}<span className="text-sm text-text-secondary num">{fmt(x.s.price)}</span></div>)}
                  </div>;
                })}
                {!i.players.length && <p className="text-sm text-text-muted">No players yet.</p>}
              </div>
              {(t.id === who.teamId || isAdmin) && <div className="mt-2"><LinkBtn onClick={() => setEdit(t)}>Edit team</LinkBtn></div>}
            </Card>
          );
        })}
      </div>
      <StillToCome />
      {isAdmin && <div><LinkBtn onClick={() => { const k = keys.get(st.code); if (k.adminToken) copyPrivate(roomLink(st.code) + '#a=' + k.adminToken, toast); }}>Copy a link to run the auction from another device</LinkBtn></div>}
      <TeamSheet team={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function StillToCome() {
  const { st } = useR();
  const latest = latestSales(st);
  const left = st.players.filter(p => { const s = statusOf(st, p.id, latest).status; return s === 'available' || s === 'rotation'; });
  const unsold = st.players.filter(p => statusOf(st, p.id, latest).status === 'unsold');
  if (!left.length && !unsold.length) return null;
  return (
    <Card>
      <H2>Still to come</H2>
      <p className="mt-1 text-sm text-text-secondary">{left.length ? `${left.length} player${left.length === 1 ? '' : 's'} not yet up.` : 'Every player has been up once.'}{unsold.length ? ` ${unsold.length} went unsold.` : ''}</p>
      <div className="mt-3 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {left.map(p => {
          const h = headline(p);
          return <div key={p.id} className="flex min-h-10 items-center gap-2 border-b border-border/60 py-1.5">
            <span className="size-2 shrink-0 rounded-full" style={{ background: ROLE_TONE[p.role] }} />
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            <span className="shrink-0 text-xs text-text-muted num">{h.length ? h.map(x => `${x.v} ${x.l}`).join(', ') : ROLE[p.role]}</span>
          </div>;
        })}
      </div>
      {!!unsold.length && <p className="mt-3 text-sm text-text-muted">Unsold: {unsold.map(p => p.name).join(', ')}</p>}
    </Card>
  );
}
