import { Badge } from '@/components/kit';
import { IPL, ROLE, ROLE_TONE, fmt, readableInk } from '@/lib/derive';
import type { Player, Team } from '@/lib/types';
import { cn } from '@/lib/utils';

export function RoleBadge({ p }: { p: Player }) {
  const c = ROLE_TONE[p.role] || '#4A4F5C';
  return <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs" style={{ background: c + '14', color: c, boxShadow: `inset 0 0 0 1px ${c}40` }}>{ROLE[p.role] || p.role}</span>;
}
export function PlayerBadges({ p }: { p: Player }) {
  return <span className="inline-flex flex-wrap gap-1.5">
    <RoleBadge p={p} />
    {p.overseas && <Badge tone="os">Overseas</Badge>}
    {p.wk && p.role !== 'WK' && <Badge>Keeps wicket</Badge>}
    {p.bt && <Badge>{p.bt === 'pace' ? 'Pace bowler' : 'Spin bowler'}</Badge>}
  </span>;
}

// The numbers that matter most for this kind of player.
export function headline(p: Player): { v: number; l: string }[] {
  const s = p.stats2026;
  if (!s) return [];
  const out: { v: number; l: string }[] = [];
  const batFirst = p.role === 'BAT' || p.role === 'WK' || p.role === 'AR';
  const bowlToo = p.role === 'BOWL' || p.role === 'AR';
  if (batFirst && s.runs != null) out.push({ v: s.runs, l: 'runs' });
  if (bowlToo && s.wkts != null) out.push({ v: s.wkts, l: s.wkts === 1 ? 'wicket' : 'wickets' });
  return out;
}

interface Props {
  p: Player; base?: number; showRatings?: boolean; round2?: boolean;
  bid?: { team?: Team; price: number } | null; sold?: { team?: Team; price: number } | null; unsold?: boolean;
}

export function PlayerCard({ p, base, showRatings, round2, bid, sold, unsold }: Props) {
  const ipl = p.lastTeam ? IPL[p.lastTeam] : undefined;
  const c = ipl?.c || '#4338CA', c2 = ipl?.c2 || '#7C3AED';
  const nums = headline(p);
  const lead = sold?.team || bid?.team;
  return (
    <section aria-label={'On the block: ' + p.name} className="relative overflow-hidden rounded-3xl border border-border bg-surface shadow-[0_14px_40px_rgba(20,24,40,0.08)]">
      <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${c}, ${c2})` }} />
      <div className="p-4 sm:p-5">
        <div className="flex items-center gap-2">
          {ipl ? <span className="rounded-full px-2.5 py-0.5 text-xs tracking-wide" style={{ background: c, color: readableInk(c) }}>{p.lastTeam}</span>
            : <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-text-muted">New</span>}
          <span className="min-w-0 flex-1 truncate text-[13px] text-text-muted">{ipl ? ipl.name + ' in 2026' : 'No IPL 2026 team'}</span>
          {round2 && <Badge tone="warn">Round 2</Badge>}
        </div>
        <h2 className="mt-3 font-head text-[clamp(2rem,9vw,2.9rem)] leading-[1.02]">{p.name}</h2>
        <div className="mt-2.5"><PlayerBadges p={p} /></div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {nums.map(n => (
            <div key={n.l} className="rounded-2xl px-3 py-2.5" style={{ background: c + '0F', boxShadow: `inset 3px 0 0 ${c}` }}>
              <div className="font-head text-2xl leading-none num">{n.v}</div>
              <div className="mt-1 text-xs text-text-muted">{n.l} in IPL 2026</div>
            </div>
          ))}
          {showRatings && p.bat != null && <>
            <div className="rounded-2xl bg-surface-hover px-3 py-2.5"><div className="font-head text-2xl leading-none num">{p.bat}</div><div className="mt-1 text-xs text-text-muted">batting rating</div></div>
            <div className="rounded-2xl bg-surface-hover px-3 py-2.5"><div className="font-head text-2xl leading-none num">{p.bowl}</div><div className="mt-1 text-xs text-text-muted">bowling rating</div></div>
          </>}
          {!nums.length && !showRatings && <div className="col-span-2 rounded-2xl bg-surface-hover px-3 py-2.5 text-sm text-text-muted">No IPL 2026 numbers for this player.</div>}
        </div>
        {!showRatings && <p className="mt-2 text-xs text-text-subtle">Ratings stay hidden until the season is played.</p>}
      </div>

      <div className={cn('border-t border-border px-4 py-3.5 sm:px-5')} style={lead ? { background: lead.color + '10' } : undefined}>
        {sold ? (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1"><div className="text-xs text-text-muted">Sold to</div><div className="truncate font-head text-xl" style={{ color: sold.team?.color }}>{sold.team?.name || 'a team'}</div></div>
            <div className="font-head text-3xl num">{fmt(sold.price)}</div>
          </div>
        ) : unsold ? (
          <div className="text-text-secondary">Went unsold.</div>
        ) : bid && bid.price > 0 ? (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-text-muted">Current bid</div>
              {bid.team ? <div className="flex items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ background: bid.team.color }} /><span className="truncate text-[15px]">{bid.team.name}</span></div>
                : <div className="text-[15px] text-text-secondary">No team yet</div>}
            </div>
            <div key={bid.price + (bid.team?.id || '')} className="bid-pop font-head text-4xl num" style={{ color: bid.team?.color || 'var(--text-primary)' }}>{fmt(bid.price)}</div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1 text-sm text-text-secondary">No bids yet</div>
            {base != null && <div className="text-right"><div className="text-xs text-text-muted">Starts at</div><div className="font-head text-xl num">{fmt(base)}</div></div>}
          </div>
        )}
      </div>
    </section>
  );
}
