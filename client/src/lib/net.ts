import { useEffect, useRef, useState, useCallback } from 'react';
import type { RoomState, Who } from './types';
import { keys } from './store';

export type Conn = 'connecting' | 'on' | 'off' | 'noserver';
export interface ReqError { msg: string; canForce?: boolean }

async function serverUrl(): Promise<string | null> {
  const q = new URLSearchParams(location.search).get('server');
  if (q) return q;
  try {
    const r = await fetch('server.json?t=' + Date.now(), { cache: 'no-store' });
    const j = await r.json();
    if (j.url) return j.url;
  } catch { /* no file */ }
  return null;
}

export function useRoom(code: string | null) {
  const [conn, setConn] = useState<Conn>('connecting');
  const [state, setState] = useState<RoomState | null>(null);
  const [who, setWho] = useState<Who>({ admin: false, teamId: null });
  const [noroom, setNoroom] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const pending = useRef(new Map<number, { res: (m: any) => void; rej: (e: ReqError) => void }>());
  const n = useRef(0);
  const codeRef = useRef(code);
  codeRef.current = code;

  useEffect(() => {
    let stop = false, backoff = 500, timer: any, url: string | null = null;
    const connect = async () => {
      if (stop) return;
      if (!url) url = await serverUrl();
      if (!url) { setConn('noserver'); timer = setTimeout(connect, 10000); return; }
      setConn('connecting');
      let sock: WebSocket;
      try { sock = new WebSocket(url); } catch { retry(); return; }
      ws.current = sock;
      sock.onopen = () => {
        backoff = 500; setConn('on');
        const c = codeRef.current;
        if (c) { const k = keys.get(c); sock.send(JSON.stringify({ t: 'hello', code: c, adminToken: k.adminToken, teamToken: k.teamToken })); }
      };
      sock.onmessage = ev => {
        let m: any; try { m = JSON.parse(ev.data); } catch { return; }
        const p = m.reqId != null && pending.current.get(m.reqId);
        if (p) { pending.current.delete(m.reqId); m.t === 'err' ? p.rej(m) : p.res(m); }
        if (m.t === 'state') setState(m.state);
        else if (m.t === 'welcome') { setState(m.state); setWho(m.who); setNoroom(false); }
        else if (m.t === 'noroom') setNoroom(true);
        else if (m.t === 'joined') setWho(m.who);
      };
      sock.onclose = () => {
        if (ws.current === sock) ws.current = null;
        setConn('off');
        for (const [, p] of pending.current) p.rej({ msg: 'The connection dropped. Try again.' });
        pending.current.clear();
        retry();
      };
    };
    const retry = () => { if (stop) return; timer = setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 8000); };
    connect();
    const vis = () => { if (document.visibilityState === 'visible' && (!ws.current || ws.current.readyState > 1)) { clearTimeout(timer); backoff = 500; connect(); } };
    document.addEventListener('visibilitychange', vis);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', vis); ws.current?.close(); };
  }, []);

  // when the room code changes on an open socket, say hello again
  useEffect(() => {
    if (code && ws.current && ws.current.readyState === 1) {
      const k = keys.get(code);
      ws.current.send(JSON.stringify({ t: 'hello', code, adminToken: k.adminToken, teamToken: k.teamToken }));
    }
  }, [code]);

  const req = useCallback((obj: Record<string, unknown>) => new Promise<any>((res, rej) => {
    const s = ws.current;
    if (!s || s.readyState !== 1) return rej({ msg: 'Not connected yet. Reconnecting now.' });
    const id = ++n.current;
    pending.current.set(id, { res, rej });
    s.send(JSON.stringify({ ...obj, reqId: id }));
    setTimeout(() => { if (pending.current.has(id)) { pending.current.delete(id); rej({ msg: 'The server did not answer. Try again.' }); } }, 20000);
  }), []);

  return { conn, state, who, setWho, noroom, req };
}
