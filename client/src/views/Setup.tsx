import { useState } from 'react';
import { PressButton } from '@/components/ui/PressButton';
import { Card, Field, H2, Input } from '@/components/kit';
import { useR } from '@/lib/room';
import { keys } from '@/lib/store';
import { isFive, roomLink } from '@/lib/derive';
import { StretchSwitch } from '@/components/ui/StretchSwitch';
import { shareLink } from '@/App';

export default function Setup() {
  const { st, act, toast } = useR();
  const s = st.settings;
  const [f, setF] = useState({ name: st.name, purse: String(s.purse), os: String(s.maxOverseas), min: String(s.minSquad), max: String(s.maxSquad), picks: String(s.picksPerTeam) });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => { if (await act('settings', { name: f.name, settings: { purse: f.purse, maxOverseas: f.os, minSquad: f.min, maxSquad: f.max, picksPerTeam: f.picks } })) toast({ title: 'Setup saved', variant: 'success' }); };
  const five = isFive(st);
  const reveal = async (on: boolean) => { if (await act('settings', { settings: { hideRatings: !on } })) toast({ title: on ? 'Ratings now show on player cards' : 'Ratings hidden until the season', variant: 'success' }); };
  const adminLink = () => { const k = keys.get(st.code); if (!k.adminToken) return; const url = roomLink(st.code) + '#a=' + k.adminToken; navigator.clipboard.writeText(url).then(() => toast({ title: 'Auctioneer link copied', description: 'Keep it to yourself', variant: 'success' }), () => window.prompt('Copy this private link', url)); };
  return (
    <div className="mx-auto grid max-w-2xl gap-4">
      <Card className="grid gap-4">
        <H2>Room setup</H2>
        <Field label="Room name"><Input value={f.name} onChange={set('name')} maxLength={50} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Purse per team (Cr)"><Input type="number" inputMode="decimal" value={f.purse} onChange={set('purse')} /></Field>
          {!five && <Field label="Max overseas"><Input type="number" inputMode="numeric" value={f.os} onChange={set('os')} /></Field>}
          <Field label="Min squad"><Input type="number" inputMode="numeric" value={f.min} onChange={set('min')} /></Field>
          <Field label="Max squad"><Input type="number" inputMode="numeric" value={f.max} onChange={set('max')} /></Field>
        </div>
        {!five && <Field label="Rotation picks per team"><Input type="number" inputMode="numeric" min={1} max={5} value={f.picks} onChange={set('picks')} /></Field>}
        <PressButton onClick={save}>Save setup</PressButton>
      </Card>
      <Card className="grid gap-3">
        <H2>Reveal ratings</H2>
        <StretchSwitch key={String(s.hideRatings)} defaultChecked={!s.hideRatings} disabled={!!st.sim} onChange={reveal}
          label="Show batting and bowling ratings on player cards"
          description={st.sim ? 'The season has been played, so every rating is out.' : s.hideRatings ? 'Off. Everyone bids on IPL 2026 numbers alone, and ratings come out after the season.' : 'On. Everyone sees ratings during the auction.'} />
      </Card>
      <Card className="grid gap-3">
        <H2>Links</H2>
        <p className="text-sm text-text-secondary">Join link for your friends:</p>
        <p className="break-all rounded-xl bg-surface-hover px-3 py-2.5 text-[15px]">{roomLink(st.code)}</p>
        <div className="flex flex-wrap gap-2">
          <PressButton variant="secondary" onClick={() => shareLink(roomLink(st.code), 'Join ' + st.name, toast)}>Share the join link</PressButton>
          <PressButton variant="secondary" onClick={adminLink}>Copy the auctioneer link</PressButton>
        </div>
        <p className="text-sm text-text-muted">The auctioneer link lets another device run this auction. Keep it to yourself.</p>
      </Card>
    </div>
  );
}
