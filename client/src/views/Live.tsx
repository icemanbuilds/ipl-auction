import { useEffect, useMemo, useState } from 'react';
import { PlayerCard } from '@/components/PlayerCard';
import { Minus, Plus, Shuffle } from 'lucide-react';
import { PressButton } from '@/components/ui/PressButton';
import { Combobox } from '@/components/ui/combobox';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Badge, Card, Chip, Dot, H3, Kicker, LinkBtn, Notice, Row, TeamTag } from '@/components/kit';
import { useR } from '@/lib/room';
import { ROLE, fmt, hidden, isFive, latestSales, maxBid, r2, statusOf, teamInfo } from '@/lib/derive';
import type { Player, Sale } from '@/lib/types';
import { cn } from '@/lib/utils';

export { PlayerBadges as RoleBadges } from '@/components/PlayerCard';

export function SaleRow({ s }: { s: Sale }) {
  const { st } = useR();
  const p = st.players.find(x => x.id === s.playerId);
  const t = s.teamId ? st.teams.find(x => x.id === s.teamId) : undefined;
  return (
    <Row>
      <div className="min-w-0 flex-1">
        <div className="truncate">{p ? p.name : 'Removed player'}</div>
        <div className="truncate text-[13px] text-text-muted">{p ? ROLE[p.role] : ''}{p?.overseas ? ', overseas' : ''}{s.round === 'rotation' ? ', rotation round' : ''}{s.editedAt ? ', edited' : ''}</div>
      </div>
      {s.teamId ? <TeamTag team={t} price={s.price} /> : <Badge tone="bad">Unsold</Badge>}
    </Row>
  );
}

function Purses() {
  const { st, who, setTab } = useR();
  const latest = latestSales(st);
  if (!st.teams.length) return <Notice>No teams yet. Tap the room code at the top to send the join link to your friends.</Notice>;
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between"><H3>Purses</H3><LinkBtn onClick={() => setTab('squads')}>See squads</LinkBtn></div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-2 xl:grid-cols-3">
        {st.teams.map(t => {
          const i = teamInfo(st, t, latest);
          const pct = i.purse > 0 ? Math.min(100, Math.max(0, (100 * i.spent) / i.purse)) : 0;
          return (
            <div key={t.id} className={cn('relative overflow-hidden rounded-xl border bg-surface-hover p-3', t.id === who.teamId ? 'border-text-primary/60' : 'border-border')}>
              <div className="absolute inset-y-0 left-0 w-1" style={{ background: t.color }} />
              <div className="truncate pl-1.5 text-sm">{t.name}</div>
              <div className="pl-1.5 font-head text-xl num">
                {i.left >= 1 || i.left <= 0 ? <><span>₹</span><AnimatedNumber value={i.left} decimals={i.left % 1 ? 2 : 0} useGrouping={false} className="font-head" /><span className="text-base"> Cr</span></> : fmt(i.left)}
              </div>
              <div className="pl-1.5 text-xs text-text-muted num">{i.count}/{st.settings.maxSquad} players{isFive(st) ? '' : `, ${i.os}/${st.settings.maxOverseas} overseas`}</div>
              {(() => { const m = maxBid(st, i); return <div className={cn('pl-1.5 text-xs num', m.value == null ? 'text-bad' : 'text-text-secondary')}>{m.value == null ? m.label : 'Max bid ' + m.label}</div>; })()}
              <div className="mt-2 ml-1.5 h-1 rounded-full bg-border"><div className="h-1 rounded-full" style={{ width: pct + '%', background: t.color }} /></div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function AuctioneerPanel({ teamId, setTeamId, price, setPrice }: { teamId: string | null; setTeamId: (t: string | null) => void; price: string; setPrice: (p: string) => void }) {
  const { st, act, setTab } = useR();
  const latest = latestSales(st);
  const cur = st.current ? st.players.find(p => p.id === st.current!.playerId) : undefined;
  const options = useMemo(() => st.players.map(p => {
    const s = statusOf(st, p.id, latest).status;
    const tag = s === 'sold' ? 'Sold' : s === 'unsold' ? 'Unsold' : s === 'rotation' ? 'Back in rotation' : '';
    return { value: p.id, label: p.name, description: [ROLE[p.role], p.overseas ? 'Overseas' : '', p.lastTeam ? '2026: ' + p.lastTeam : '', tag].filter(Boolean).join(', '), keywords: [p.lastTeam || ''], disabled: s === 'sold', _s: s };
  }).sort((a, b) => Number(a._s === 'sold' || a._s === 'unsold') - Number(b._s === 'sold' || b._s === 'unsold')), [st.players, st.sales, st.rotation]);
  const left = options.filter(o => o._s === 'available' || o._s === 'rotation');
  const status = cur ? statusOf(st, cur.id, latest).status : null;

  const bring = (id: string | null) => { if (!id) return; setTeamId(null); setPrice(''); act('setCurrent', { playerId: id }); };
  const random = () => {
    const rot = left.filter(o => o._s === 'rotation');
    const pool = rot.length ? rot : left;
    if (!pool.length) return;
    bring(pool[Math.floor(Math.random() * pool.length)].value);
  };
  const bump = (v: number) => { const x = Math.max(0, r2((parseFloat(price) || 0) + v)); setPrice(x ? String(x) : ''); };
  const five = isFive(st);
  const step = st.settings.bidStep || 0.25, base = st.settings.minBid || 0.2;

  return (
    <Card className="grid gap-4">
      <Kicker>Auctioneer controls</Kicker>
      <div>
        <p className="mb-1.5 text-sm text-text-secondary">{cur ? 'Bring up a different player' : 'Bring up a player'} ({left.length} left)</p>
        <div className="flex gap-2">
          <Combobox className="min-w-0 flex-1" options={options} value={cur?.id ?? null} onValueChange={bring} placeholder="Search a player" searchPlaceholder="Name or 2026 team, like MI" emptyText="No match. Add the player from More, then Players." aria-label="Bring up a player" />
          <PressButton variant="secondary" size="icon" onClick={random} aria-label="Bring up a random player"><Shuffle className="size-5" /></PressButton>
        </div>
      </div>
      {cur && status === 'sold' && <Notice>{cur.name} is already sold. Fix it from the log if that was a mistake.</Notice>}
      {cur && status === 'unsold' && <Notice>{cur.name} went unsold earlier. Selling now counts as a rotation round sale.</Notice>}
      {cur && status !== 'sold' && (
        <>
          <div>
            <p className="mb-1.5 text-sm text-text-secondary">Leading team</p>
            {st.teams.length ? (
              <div className="grid grid-cols-2 gap-2">
                {st.teams.map(t => {
                  const i = teamInfo(st, t, latest);
                  const on = teamId === t.id;
                  return (
                    <button key={t.id} type="button" onClick={() => setTeamId(on ? null : t.id)}
                      className={cn('focus-ring min-h-14 rounded-xl border px-3 py-2 text-left transition-colors', on ? 'border-text-primary bg-surface-raised' : 'border-border bg-surface hover:border-border-hover')}
                      style={on ? { boxShadow: `inset 4px 0 0 ${t.color}` } : undefined}>
                      <span className="flex items-center gap-2"><Dot color={t.color} /><span className="truncate text-[15px]">{t.name}</span></span>
                      <span className="block truncate text-xs text-text-muted num">{(() => { const m = maxBid(st, i); return m.value == null ? m.label : fmt(i.left) + ' left'; })()}, {i.count} players</span>
                    </button>
                  );
                })}
              </div>
            ) : <Muted2>No teams have joined yet.</Muted2>}
          </div>
          <div>
            <p className="mb-1.5 text-sm text-text-secondary">{five ? `Bid in crore. Bids start at ${fmt(base)} and go up ${fmt(step)} at a time.` : 'Price in crore. 0.5 means 50 lakh.'}</p>
            <div className="flex items-stretch gap-2">
              <PressButton variant="secondary" size="icon" className="h-14 w-14" onClick={() => bump(-step)} aria-label={'Lower by ' + fmt(step)}><Minus className="size-5" /></PressButton>
              <input type="number" inputMode="decimal" step="0.05" min="0" value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" aria-label="Price in crore"
                className="h-14 min-w-0 flex-1 rounded-xl border border-border bg-surface text-center font-head text-2xl outline-none num focus:border-accent" />
              <PressButton variant="secondary" size="icon" className="h-14 w-14" onClick={() => setPrice(String(r2(Math.max(base, (parseFloat(price) || 0) + step))))} aria-label={'Raise by ' + fmt(step)}><Plus className="size-5" /></PressButton>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {five ? <>
                <Chip onClick={() => setPrice(String(base))}>Start at {fmt(base)}</Chip>
                {[1, 2, 5].map(v => <Chip key={v} onClick={() => bump(v)}>+{v} Cr</Chip>)}
              </> : [0.2, 0.5, 1, 2, 5].map(v => <Chip key={v} onClick={() => bump(v)}>+{v >= 1 ? v + ' Cr' : v * 100 + ' L'}</Chip>)}
              <Chip onClick={() => setPrice('')}>Clear</Chip>
            </div>
          </div>
        </>
      )}
      {cur && <div><LinkBtn onClick={() => act('setCurrent', { playerId: null })}>Take {cur.name} off the block</LinkBtn></div>}
      {!cur && <p className="text-sm text-text-muted">Pick a player above or tap the shuffle button. To fix an earlier result, open More, then Log.</p>}
    </Card>
  );
}
const Muted2 = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-text-muted">{children}</p>;

export default function Live() {
  const { st, isAdmin, who, act, req, toast, setTab } = useR();
  const latest = latestSales(st);
  const cur = st.current ? st.players.find(p => p.id === st.current!.playerId) : undefined;
  const [teamId, setTeamId] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  useEffect(() => { const b = st.current?.bid; setTeamId(b?.teamId ?? null); setPrice(b && b.price ? String(b.price) : ''); }, [st.current?.playerId]);
  // The auctioneer's bid shows on everyone's card.
  useEffect(() => {
    if (!isAdmin || !st.current) return;
    const b = st.current.bid; const p = parseFloat(price) || 0;
    if ((b?.teamId ?? null) === teamId && (b?.price || 0) === p) return;
    const h = setTimeout(() => { req({ t: 'act', type: 'bid', teamId, price: p }).catch(() => {}); }, 250);
    return () => clearTimeout(h);
  }, [teamId, price, isAdmin, st.current?.playerId]);
  const status = cur ? statusOf(st, cur.id, latest) : null;
  const recent = st.sales.slice(-8).reverse();
  const me = st.teams.find(t => t.id === who.teamId);

  const undo = (saleId: string) => () => { req({ t: 'act', type: 'deleteSale', saleId }).catch(e => toast({ title: e.msg || 'Could not undo', variant: 'error' })); };
  const sell = async () => {
    if (!cur) return;
    if (!teamId) return toast({ title: 'Pick the team that bought ' + cur.name, variant: 'warning' });
    const p = parseFloat(price);
    if (!(p > 0)) return toast({ title: 'Enter the price', variant: 'warning' });
    const team = st.teams.find(t => t.id === teamId)!;
    try {
      const m = await req({ t: 'act', type: 'sell', playerId: cur.id, teamId, price: p, force: status?.status === 'unsold' ? true : undefined });
      toast({ title: `${cur.name} to ${team.name}`, description: 'for ' + fmt(p), variant: 'success', onUndo: m.result?.saleId ? undo(m.result.saleId) : undefined });
    } catch (e: any) {
      if (e.canForce && window.confirm(e.msg + '\n\nSell anyway?')) {
        if (await act('sell', { playerId: cur.id, teamId, price: p, force: true })) toast({ title: `${cur.name} to ${team.name}`, description: 'for ' + fmt(p), variant: 'success' });
      } else if (!e.canForce) toast({ title: e.msg, variant: 'error' });
    }
  };
  const unsold = async () => {
    if (!cur) return;
    try {
      const m = await req({ t: 'act', type: 'unsold', playerId: cur.id, force: status?.status === 'unsold' ? true : undefined });
      toast({ title: cur.name + ' unsold', variant: 'default', onUndo: m.result?.saleId ? undo(m.result.saleId) : undefined });
    } catch (e: any) { toast({ title: e.msg, variant: 'error' }); }
  };
  const selTeam = teamId ? st.teams.find(t => t.id === teamId) : undefined;
  const showBar = isAdmin && cur && status?.status !== 'sold';

  return (
    <div className="grid gap-4 md:grid-cols-[1.15fr_1fr] md:items-start">
      <div className="grid gap-4">
        {cur ? (() => {
          const b = isAdmin ? { teamId, price: parseFloat(price) || 0 } : st.current?.bid;
          const sale = status?.status === 'sold' ? status.sale : undefined;
          return <PlayerCard p={cur} base={st.settings.minBid} showRatings={!hidden(st)} round2={status?.status === 'rotation'}
            bid={b ? { team: st.teams.find(t => t.id === b.teamId), price: b.price } : null}
            sold={sale ? { team: st.teams.find(t => t.id === sale.teamId), price: sale.price } : null} unsold={status?.status === 'unsold'} />;
        })() : (
          <Card className="relative overflow-hidden">
            <div className="rainbow absolute inset-x-0 top-0 h-1" />
            <Kicker>On the block</Kicker>
            <p className="mt-2 text-text-secondary">Waiting for {st.auctioneer} to bring up the next player.</p>
          </Card>
        )}
        {!isAdmin && me && (() => { const i = teamInfo(st, me, latest); return (
          <Card className="flex items-center gap-3" style={{ boxShadow: `inset 4px 0 0 ${me.color}` }}><Dot color={me.color} className="size-4" /><div className="flex-1"><div className="text-sm text-text-secondary">Your purse</div><div className="font-head text-2xl num">{fmt(i.left)}</div></div><div className="text-right text-sm text-text-muted num">{i.count}/{st.settings.maxSquad} players<br />{(() => { const m = maxBid(st, i); return m.value == null ? m.label : 'Max bid ' + m.label; })()}</div></Card>
        ); })()}
        {isAdmin && <AuctioneerPanel teamId={teamId} setTeamId={setTeamId} price={price} setPrice={setPrice} />}
      </div>
      <div className="grid gap-4">
        <Purses />
        <Card>
          <div className="mb-1 flex items-center justify-between"><H3>Latest results</H3><LinkBtn onClick={() => setTab('log')}>Full log</LinkBtn></div>
          {recent.length ? recent.map(s => <SaleRow key={s.id} s={s} />) : <p className="py-2 text-sm text-text-muted">Nothing sold yet.</p>}
        </Card>
      </div>
      {showBar && (
        <div className="fixed inset-x-0 z-30 px-3" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 5.25rem)' }}>
          <div className="mx-auto grid max-w-md grid-cols-[1fr_auto] gap-2 rounded-2xl border border-border bg-surface/95 p-2 shadow-[0_10px_30px_rgba(20,24,40,0.16)] backdrop-blur-md">
            <PressButton variant="good" size="lg" onClick={sell} className="min-w-0 overflow-hidden"
              aria-label={selTeam ? `Sold to ${selTeam.name}${parseFloat(price) > 0 ? ' for ' + fmt(parseFloat(price)) : ''}` : 'Sold'}>
              <span className="flex min-w-0 flex-col items-center leading-tight">
                <span>{parseFloat(price) > 0 ? `Sold for ${fmt(parseFloat(price))}` : 'Sold'}</span>
                {selTeam && <span className="max-w-full truncate text-xs opacity-85">to {selTeam.name}</span>}
              </span>
            </PressButton>
            <PressButton variant="bad" size="lg" onClick={unsold}>Unsold</PressButton>
          </div>
        </div>
      )}
    </div>
  );
}
