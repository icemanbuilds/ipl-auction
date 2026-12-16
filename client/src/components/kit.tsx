import React from 'react';
import { cn } from '@/lib/utils';
import { readableInk, fmt } from '@/lib/derive';
import type { Team } from '@/lib/types';

export function Card({ className, ...p }: React.ComponentProps<'section'>) {
  return <section className={cn('rounded-2xl border border-border bg-surface p-4 sm:p-5', className)} {...p} />;
}
export function Kicker({ className, ...p }: React.ComponentProps<'p'>) {
  return <p className={cn('text-[13px] tracking-wide text-text-muted', className)} {...p} />;
}
export function H2({ className, ...p }: React.ComponentProps<'h2'>) {
  return <h2 className={cn('font-head text-xl', className)} {...p} />;
}
export function H3({ className, ...p }: React.ComponentProps<'h3'>) {
  return <h3 className={cn('font-head text-lg', className)} {...p} />;
}
export function Muted({ className, ...p }: React.ComponentProps<'p'>) {
  return <p className={cn('text-sm text-text-secondary', className)} {...p} />;
}
export function Label({ className, ...p }: React.ComponentProps<'label'>) {
  return <label className={cn('mb-1.5 block text-sm text-text-secondary', className)} {...p} />;
}
export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn('h-12 w-full rounded-xl border border-border bg-surface px-3.5 outline-none transition-colors placeholder:text-text-subtle hover:border-border-hover focus:border-accent', className)} {...p} />
));
export function Select({ className, ...p }: React.ComponentProps<'select'>) {
  return <select className={cn('h-12 w-full rounded-xl border border-border bg-surface px-3 outline-none focus:border-accent', className)} {...p} />;
}
export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <div><Label>{label}</Label>{children}{hint && <p className="mt-1 text-xs text-text-muted">{hint}</p>}</div>;
}
export function Chip({ on, className, ...p }: React.ComponentProps<'button'> & { on?: boolean }) {
  return <button type="button" className={cn('focus-ring inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm transition-colors', on ? 'border-accent bg-accent text-accent-ink' : 'border-border bg-surface text-text-secondary hover:border-border-hover', className)} {...p} />;
}
export function LinkBtn({ className, ...p }: React.ComponentProps<'button'>) {
  return <button type="button" className={cn('focus-ring inline-flex min-h-10 items-center text-sm text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent', className)} {...p} />;
}
export function Dot({ color, className }: { color: string; className?: string }) {
  return <span className={cn('inline-block size-3 shrink-0 rounded-full ring-1 ring-black/10', className)} style={{ background: color }} />;
}
export function TeamTag({ team, price, className }: { team?: Team; price?: number; className?: string }) {
  const c = team?.color || '#777';
  return <span className={cn('inline-flex max-w-[60%] shrink-0 items-center gap-1 truncate rounded-full px-2.5 py-1 text-[13px] num', className)} style={{ background: c, color: readableInk(c) }}>
    <span className="truncate">{team?.name || 'Removed team'}</span>{price != null && <span className="opacity-85">{fmt(price)}</span>}
  </span>;
}
export function Badge({ tone = 'plain', className, ...p }: React.ComponentProps<'span'> & { tone?: 'plain' | 'os' | 'bad' | 'warn' | 'good' }) {
  const t = { plain: 'border-border text-text-secondary', os: 'border-accent/30 text-accent', bad: 'border-bad/30 text-bad', warn: 'border-warn/40 text-warn', good: 'border-good/30 text-good' }[tone];
  return <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs', t, className)} {...p} />;
}
export function Row({ className, ...p }: React.ComponentProps<'div'>) {
  return <div className={cn('flex min-h-12 items-center gap-3 border-b border-border/70 py-2.5 last:border-b-0', className)} {...p} />;
}
export function Notice({ className, ...p }: React.ComponentProps<'div'>) {
  return <div className={cn('rounded-2xl border border-dashed border-border-hover bg-surface-hover px-4 py-3 text-sm text-text-secondary', className)} {...p} />;
}
