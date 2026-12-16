import { useState } from 'react';
import { PressButton } from '@/components/ui/PressButton';
import { Card, Field, H2, Input, Kicker } from '@/components/kit';
import { keys } from '@/lib/store';
import type { Conn } from '@/lib/net';
import type { RoomApi } from '@/lib/room';

export default function Home({ conn, req, onCreated, toast }: { conn: Conn; req: RoomApi['req']; onCreated: (c: string) => void; toast: RoomApi['toast'] }) {
  const [f, setF] = useState({ name: '', auc: '', purse: '120', os: '8', min: '18', max: '25', picks: '2' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const create = async () => {
    setBusy(true);
    try {
      const m = await req({ t: 'create', name: f.name, auctioneer: f.auc, settings: { purse: f.purse, maxOverseas: f.os, minSquad: f.min, maxSquad: f.max, picksPerTeam: f.picks } });
      keys.set(m.code, { adminToken: m.adminToken });
      onCreated(m.code);
    } catch (e: any) { toast({ title: e.msg || 'Could not create the room', variant: 'error' }); }
    setBusy(false);
  };
  const join = () => {
    const c = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length === 5) location.href = '?room=' + c;
    else toast({ title: 'Room codes have 5 letters or numbers', variant: 'warning' });
  };

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 pt-[calc(env(safe-area-inset-top)+2.5rem)]">
      <div className="max-w-xl">
        <Kicker>With your friends, live</Kicker>
        <h1 className="mt-2 font-head text-[clamp(2.2rem,8vw,3.4rem)] leading-[1.05]">IPL Auction Room</h1>
        <p className="mt-3 text-[17px] text-text-secondary">Start a room and send the link. Everyone sees each sale, every purse and every squad as it happens. When the auction ends, play a full season to see whose team comes out on top.</p>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-[1.4fr_1fr] md:items-start">
        <Card className="grid gap-4">
          <H2>Start a room</H2>
          <Field label="Room name"><Input value={f.name} onChange={set('name')} placeholder="Saturday mega auction" maxLength={50} /></Field>
          <Field label="Your name, as the auctioneer"><Input value={f.auc} onChange={set('auc')} placeholder="Ayushman" maxLength={30} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Purse per team (Cr)"><Input type="number" inputMode="decimal" value={f.purse} onChange={set('purse')} min={1} /></Field>
            <Field label="Max overseas"><Input type="number" inputMode="numeric" value={f.os} onChange={set('os')} min={0} /></Field>
            <Field label="Min squad"><Input type="number" inputMode="numeric" value={f.min} onChange={set('min')} min={1} /></Field>
            <Field label="Max squad"><Input type="number" inputMode="numeric" value={f.max} onChange={set('max')} min={11} /></Field>
          </div>
          <Field label="Rotation picks per team"><Input type="number" inputMode="numeric" value={f.picks} onChange={set('picks')} min={1} max={5} /></Field>
          <p className="text-sm text-text-muted">The room starts with the 249 players from the IPL 2026 squads. You can add, edit or remove players once you are in.</p>
          <PressButton size="lg" fullWidth disabled={conn !== 'on' || busy} onClick={create}>
            {conn === 'on' ? (busy ? 'Creating the room' : 'Create room') : conn === 'noserver' ? 'The live server is not set up yet' : 'Connecting to the live server'}
          </PressButton>
        </Card>
        <Card className="grid gap-4">
          <H2>Join a room</H2>
          <p className="text-sm text-text-secondary">Got a link from your auctioneer? Open it. Or type the 5 letter room code.</p>
          <Input value={code} onChange={e => setCode(e.target.value)} onKeyDown={e => e.key === 'Enter' && join()} placeholder="Room code, like K7Q2M" maxLength={5} className="uppercase tracking-widest" autoCapitalize="characters" />
          <PressButton variant="secondary" size="lg" fullWidth onClick={join}>Join</PressButton>
        </Card>
      </div>
    </main>
  );
}
