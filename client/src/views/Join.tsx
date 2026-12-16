import { useState } from 'react';
import { PressButton } from '@/components/ui/PressButton';
import { Card, Dot, Field, H2, H3, Input, Kicker, LinkBtn, Row } from '@/components/kit';
import { useR } from '@/lib/room';
import { keys } from '@/lib/store';
import { COLORS, fmt } from '@/lib/derive';
import { cn } from '@/lib/utils';

export function ColorPicker({ value, onChange, taken = [] }: { value: string; onChange: (c: string) => void; taken?: string[] }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {COLORS.map(c => (
        <button key={c} type="button" aria-label={'Colour ' + c} onClick={() => onChange(c)}
          className={cn('focus-ring size-11 rounded-full ring-offset-2 ring-offset-surface transition', value.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-text-primary' : 'ring-1 ring-black/10', taken.includes(c) && value !== c && 'opacity-40')}
          style={{ background: c }} />
      ))}
      <label className="focus-ring relative grid size-11 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-border-hover text-xs text-text-secondary" title="Pick any colour">
        Any
        <input type="color" value={value} onChange={e => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Pick any colour" />
      </label>
    </div>
  );
}

export function TeamForm({ onDone, cta = 'Join the auction' }: { onDone?: () => void; cta?: string }) {
  const { st, req, toast, setWho } = useR();
  const taken = st.teams.map(t => t.color);
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('');
  const [color, setColor] = useState(COLORS.find(c => !taken.includes(c)) || COLORS[0]);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const m = await req({ t: 'joinTeam', name, owner, color });
      keys.set(st.code, { teamToken: m.teamToken });
      setWho(m.who);
      toast({ title: 'You are in', description: name + ' has ' + fmt(st.settings.purse) + ' to spend', variant: 'success' });
      onDone?.();
    } catch (e: any) { toast({ title: e.msg || 'Could not join', variant: 'error' }); }
    setBusy(false);
  };
  return (
    <div className="grid gap-4">
      <Field label="Team name"><Input value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="Gurgaon Gladiators" /></Field>
      <Field label="Your name"><Input value={owner} onChange={e => setOwner(e.target.value)} maxLength={30} placeholder="Optional" /></Field>
      <Field label="Team colour"><ColorPicker value={color} onChange={setColor} taken={taken} /></Field>
      <PressButton size="lg" fullWidth disabled={busy || !name.trim()} onClick={go}>{busy ? 'Joining' : cta}</PressButton>
    </div>
  );
}

export default function Join({ onWatch }: { onWatch: () => void }) {
  const { st } = useR();
  return (
    <div className="mx-auto grid max-w-lg gap-4">
      <div className="pt-2">
        <Kicker>Auctioneer: {st.auctioneer}</Kicker>
        <h1 className="mt-1 font-head text-3xl">Join {st.name}</h1>
        <p className="mt-2 text-text-secondary">{st.teams.length} {st.teams.length === 1 ? 'team is' : 'teams are'} in so far. Each team starts with {fmt(st.settings.purse)}.</p>
      </div>
      <Card><H2 className="mb-4">Your team</H2><TeamForm /></Card>
      <div className="text-center"><LinkBtn onClick={onWatch}>Just watch, without a team</LinkBtn></div>
      {st.teams.length > 0 && (
        <Card>
          <H3 className="mb-1">Teams in the room</H3>
          {st.teams.map(t => <Row key={t.id}><Dot color={t.color} /><span className="flex-1">{t.name}</span><span className="text-sm text-text-muted">{t.owner}</span></Row>)}
        </Card>
      )}
    </div>
  );
}
