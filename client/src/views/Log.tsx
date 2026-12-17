import { useState } from 'react';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { PressButton } from '@/components/ui/PressButton';
import { Badge, Card, Field, H2, Input, Row, Select, TeamTag } from '@/components/kit';
import { useR } from '@/lib/room';
import type { Sale } from '@/lib/types';

export default function Log() {
  const { st, isAdmin, act, toast } = useR();
  const [edit, setEdit] = useState<Sale | null>(null);
  const [team, setTeam] = useState(''); const [price, setPrice] = useState('');
  const open = (s: Sale) => { setEdit(s); setTeam(s.teamId || ''); setPrice(s.price ? String(s.price) : ''); };
  const sales = st.sales.slice().reverse();
  const P = (id: string) => st.players.find(p => p.id === id);
  const save = async () => { if (edit && await act('editSale', { saleId: edit.id, teamId: team || null, price })) { toast({ title: 'Fixed', variant: 'success' }); setEdit(null); } };
  const undo = async () => { if (edit && window.confirm('Undo this result? The player goes back into the pool.')) { if (await act('deleteSale', { saleId: edit.id })) { toast({ title: 'Result undone', variant: 'success' }); setEdit(null); } } };
  return (
    <Card className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between"><H2>Auction log</H2><span className="text-sm text-text-muted">{st.sales.length} results</span></div>
      {isAdmin && <p className="mt-1 text-sm text-text-muted">Tap a result to fix the team or price, or to undo it.</p>}
      <div className="mt-2">
        {sales.length ? sales.map(s => {
          const p = P(s.playerId); const t = s.teamId ? st.teams.find(x => x.id === s.teamId) : undefined;
          return <Row key={s.id} className={isAdmin ? 'cursor-pointer' : ''} onClick={isAdmin ? () => open(s) : undefined} role={isAdmin ? 'button' : undefined} tabIndex={isAdmin ? 0 : undefined}>
            <div className="min-w-0 flex-1"><div className="truncate">{p ? p.name : 'Removed player'}</div>
              <div className="text-[13px] text-text-muted">{new Date(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{s.round === 'rotation' ? (st.settings.format === 'five' ? ', round 2' : ', rotation round') : ''}{s.editedAt ? ', edited' : ''}</div></div>
            {s.teamId ? <TeamTag team={t} price={s.price} /> : <Badge tone="bad">Unsold</Badge>}
          </Row>;
        }) : <p className="py-3 text-sm text-text-muted">Nothing yet.</p>}
      </div>
      <Sheet open={!!edit} onOpenChange={o => !o && setEdit(null)}>
        <SheetContent side="bottom">
          <SheetHeader><SheetTitle className="font-head text-xl font-medium">Fix {edit ? P(edit.playerId)?.name || 'this result' : ''}</SheetTitle>
            <SheetDescription>Everyone in the room sees the change straight away.</SheetDescription></SheetHeader>
          <SheetBody className="grid gap-4 pb-4">
            <Field label="Result"><Select value={team} onChange={e => setTeam(e.target.value)}><option value="">Unsold</option>{st.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
            {team && <Field label="Price in crore"><Input type="number" inputMode="decimal" step="0.05" min={0} value={price} onChange={e => setPrice(e.target.value)} /></Field>}
            <p className="text-sm text-text-muted">Undo puts the player back in the pool as if they were never auctioned.</p>
          </SheetBody>
          <SheetFooter className="justify-between pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <PressButton variant="bad" size="sm" onClick={undo}>Undo this result</PressButton>
            <PressButton onClick={save}>Save fix</PressButton>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </Card>
  );
}
