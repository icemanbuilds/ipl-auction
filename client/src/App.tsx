import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import { useRoom, type ReqError } from '@/lib/net';
import { keys } from '@/lib/store';
import { RoomProvider, type RoomApi, type ToastMsg } from '@/lib/room';
import { isFive, roomLink, readableInk } from '@/lib/derive';
import { PillNavigation } from '@/components/ui/PillNavigation';
import { UndoToast } from '@/components/ui/UndoToast';
import { Notice } from '@/components/kit';
import { cn } from '@/lib/utils';
import Home from '@/views/Home';
import Join from '@/views/Join';
import Live from '@/views/Live';
import Players from '@/views/Players';
import Squads from '@/views/Squads';
import Rotation from '@/views/Rotation';
import Lineups from '@/views/Lineups';
import Season from '@/views/Season';
import Log from '@/views/Log';
import Setup from '@/views/Setup';

function initialCode() {
  const params = new URLSearchParams(location.search);
  const code = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code && location.hash.length > 1) {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('a')) keys.set(code, { adminToken: h.get('a')! });
    if (h.get('t')) keys.set(code, { teamToken: h.get('t')! });
    history.replaceState(null, '', location.pathname + location.search);
  }
  return code || null;
}

export async function shareLink(url: string, title: string, toast: RoomApi['toast']) {
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e: any) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast({ title: 'Link copied', variant: 'success' }); }
  catch { window.prompt('Copy this link', url); }
}

export default function App() {
  const [code, setCode] = useState<string | null>(initialCode);
  const { conn, state, who, setWho, noroom, req } = useRoom(code);
  const [tab, setTabState] = useState('live');
  const [watch, setWatch] = useState(false);
  const [toastMsg, setToastMsg] = useState<ToastMsg | null>(null);
  const tid = useRef(0);

  useEffect(() => { const f = () => location.reload(); window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f); }, []);

  const toast = useCallback((t: Omit<ToastMsg, 'id'>) => setToastMsg({ ...t, id: ++tid.current }), []);
  const setTab = useCallback((t: string) => { setTabState(t); window.scrollTo({ top: 0 }); }, []);
  const act = useCallback(async (type: string, data: Record<string, unknown> = {}): Promise<boolean> => {
    try { await req({ t: 'act', type, ...data }); return true; }
    catch (e) {
      const err = e as ReqError;
      if (err.canForce) {
        if (window.confirm(err.msg + '\n\nGo ahead anyway?')) return act(type, { ...data, force: true });
        return false;
      }
      toast({ title: err.msg || 'That did not work', variant: 'error' });
      return false;
    }
  }, [req, toast]);

  const api = useMemo<RoomApi | null>(() => state ? { st: state, who, isAdmin: who.admin, act, req, toast, setTab, setWho } : null, [state, who, act, req, toast, setTab, setWho]);

  const created = (c: string) => { setCode(c); history.pushState(null, '', '?room=' + c); setTabState('live'); };

  const toastEl = toastMsg && (
    <UndoToast key={toastMsg.id} open title={toastMsg.title} description={toastMsg.description} variant={toastMsg.variant || 'info'}
      onUndo={toastMsg.onUndo} undoLabel="Undo" restoredMessage="Undone" duration={toastMsg.onUndo ? 7000 : 3200}
      onDismiss={() => setToastMsg(m => (m && m.id === toastMsg.id ? null : m))} />
  );

  if (!code) return <>{<Home conn={conn} req={req} onCreated={created} toast={toast} />}{toastEl}</>;

  if (noroom) return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <h1 className="font-head text-3xl">Room not found</h1>
      <p className="mt-3 text-text-secondary">There is no auction room with the code {code}. Check the link with your auctioneer, or start a new room.</p>
      <a className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-accent px-5 text-accent-ink" href={location.pathname}>Go to the start page</a>
    </main>
  );

  if (!api) return (
    <main className="mx-auto grid min-h-dvh max-w-lg place-items-center px-6 text-center">
      <div>
        <p className="font-head text-2xl">{conn === 'noserver' ? 'The live server is not set up yet' : 'Connecting to the room'}</p>
        <p className="mt-2 text-sm text-text-secondary">{conn === 'noserver' ? 'Ask your auctioneer to try again in a few minutes.' : conn === 'off' ? 'Trying again. Check your internet if this takes long.' : 'One moment.'}</p>
      </div>
    </main>
  );

  const st = api.st;
  const me = st.teams.find(t => t.id === who.teamId);
  const needsJoin = !who.teamId && !who.admin && !watch;

  const main = needsJoin ? 'join' : tab;
  const views: Record<string, React.ReactNode> = {
    join: <Join onWatch={() => setWatch(true)} />,
    live: <Live />, players: <Players />, squads: <Squads />, rotation: <Rotation />, lineups: <Lineups />, season: <Season />, log: <Log />,
    setup: who.admin ? <Setup /> : <Live />,
  };
  const more = ['players', 'rotation', 'log', 'setup'];
  const navItems = [
    { id: 'live', label: 'Live' }, { id: 'squads', label: 'Squads' }, { id: 'lineups', label: 'Sides' }, { id: 'season', label: 'Season' },
    { id: 'more', label: 'More', children: [{ id: 'players', label: 'Players' }, { id: 'rotation', label: isFive(st) ? 'Round 2' : 'Rotation' }, { id: 'log', label: 'Log' }, ...(who.admin ? [{ id: 'setup', label: 'Setup' }] : [])] },
  ];
  const adminBar = who.admin && tab === 'live' && !!st.current;

  return (
    <RoomProvider value={api}>
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="rainbow h-1" aria-hidden />
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <span title={conn === 'on' ? 'Live' : 'Reconnecting'} className={cn('size-2.5 shrink-0 rounded-full', conn === 'on' ? 'bg-good' : conn === 'off' ? 'bg-bad' : 'bg-warn')} />
          <h1 className="min-w-0 flex-1 truncate font-head text-lg">{st.name}</h1>
          {me ? <span className="max-w-[35%] truncate rounded-full px-2.5 py-1 text-[13px]" style={{ background: me.color, color: readableInk(me.color) }}>{me.name}</span>
            : who.admin ? <span className="rounded-full border border-border px-2.5 py-1 text-[13px] text-text-secondary">Auctioneer</span> : null}
          <button type="button" onClick={() => shareLink(roomLink(st.code), 'Join ' + st.name, toast)} className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm tracking-widest num" aria-label="Share the join link">
            {st.code}<Share2 className="size-4 text-text-secondary" />
          </button>
        </div>
      </header>
      {conn !== 'on' && <div className="mx-auto max-w-6xl px-4 pt-3"><Notice>Reconnecting. Changes will show again in a moment.</Notice></div>}
      <main className={cn('mx-auto max-w-6xl px-4 pt-4', needsJoin ? 'pb-16' : adminBar ? 'pb-nav-admin' : 'pb-nav')}>{views[main]}</main>
      {!needsJoin && (
        <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pointer-events-none">
          <div className="mx-auto max-w-md pointer-events-auto">
            <PillNavigation className="w-full flex-col-reverse" items={navItems}
              value={more.includes(tab) ? 'more' : tab} subValue={more.includes(tab) ? tab : undefined}
              onChange={(id, sub) => setTab(id === 'more' ? (sub || 'players') : id)} />
          </div>
        </nav>
      )}
      {toastEl}
    </RoomProvider>
  );
}
