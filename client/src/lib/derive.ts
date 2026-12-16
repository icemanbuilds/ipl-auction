import type { Player, RoomState, Sale, Team } from './types';

export const ROLE: Record<string, string> = { BAT: 'Batter', BOWL: 'Bowler', AR: 'All-rounder', WK: 'Wicketkeeper' };
export const ROLE_PLURAL: Record<string, string> = { WK: 'Wicketkeepers', BAT: 'Batters', AR: 'All-rounders', BOWL: 'Bowlers' };
export const ROLE_ORDER = ['WK', 'BAT', 'AR', 'BOWL'];
export const COLORS = ['#1E3A5F', '#8A1C1C', '#C9961A', '#5B2A86', '#1D5C3A', '#D9581B', '#0B7A8A', '#B8336A', '#2B2B2B', '#6D4C41', '#3F6FD8', '#6E9C2F'];

export const r2 = (x: number) => Math.round(x * 100) / 100;
export const fmt = (p: number) => { p = +p || 0; return p >= 1 ? '₹' + +p.toFixed(2) + ' Cr' : '₹' + Math.round(p * 100) + ' L'; };

export type Status = 'available' | 'sold' | 'unsold' | 'rotation';

export function latestSales(st: RoomState) { const m = new Map<string, Sale>(); for (const s of st.sales) m.set(s.playerId, s); return m; }

export function statusOf(st: RoomState, pid: string, latest = latestSales(st)): { status: Status; sale?: Sale } {
  const last = latest.get(pid);
  if (last && last.teamId) return { status: 'sold', sale: last };
  const picked = st.rotation.released && Object.values(st.rotation.picks).some(a => a.includes(pid));
  if (last && !last.teamId) return { status: picked && last.round === 'main' ? 'rotation' : 'unsold', sale: last };
  return { status: 'available' };
}

export interface TeamInfo { purse: number; spent: number; left: number; players: { p: Player; s: Sale }[]; count: number; os: number }
export function teamInfo(st: RoomState, team: Team, latest = latestSales(st)): TeamInfo {
  const pmap = new Map(st.players.map(p => [p.id, p]));
  const bought = [...latest.values()].filter(s => s.teamId === team.id);
  const purse = st.settings.purse + (team.purseAdjust || 0);
  const spent = bought.reduce((a, s) => a + s.price, 0);
  const players = bought.map(s => ({ p: pmap.get(s.playerId)!, s })).filter(x => x.p);
  return { purse: r2(purse), spent: r2(spent), left: r2(purse - spent), players, count: players.length, os: players.filter(x => x.p.overseas).length };
}

export function readableInk(hex: string) {
  const h = hex.replace('#', '');
  if (h.length !== 6) return '#FFFDF8';
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.4 ? '#1C1A16' : '#FFFDF8';
}

export const roomLink = (code: string) => location.origin + location.pathname + '?room=' + code;
