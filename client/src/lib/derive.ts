import type { Player, RoomState, Sale, Team } from './types';

export const ROLE: Record<string, string> = { BAT: 'Batter', BOWL: 'Bowler', AR: 'All-rounder', WK: 'Wicketkeeper' };
export const ROLE_PLURAL: Record<string, string> = { WK: 'Wicketkeepers', BAT: 'Batters', AR: 'All-rounders', BOWL: 'Bowlers' };
export const ROLE_ORDER = ['WK', 'BAT', 'AR', 'BOWL'];
export const COLORS = ['#2563EB', '#DC2626', '#D97706', '#7C3AED', '#059669', '#EA580C', '#0891B2', '#DB2777', '#1F2937', '#65A30D', '#4F46E5', '#0D9488'];

export const r2 = (x: number) => Math.round(x * 100) / 100;
export const fmt = (p: number) => { p = +p || 0; return p >= 1 ? '₹' + +p.toFixed(2) + ' Cr' : '₹' + Math.round(p * 100) + ' L'; };

export type Status = 'available' | 'sold' | 'unsold' | 'rotation';

export function latestSales(st: RoomState) { const m = new Map<string, Sale>(); for (const s of st.sales) m.set(s.playerId, s); return m; }

export function statusOf(st: RoomState, pid: string, latest = latestSales(st)): { status: Status; sale?: Sale } {
  const last = latest.get(pid);
  if (last && last.teamId) return { status: 'sold', sale: last };
  const picked = (st.rotation.released && Object.values(st.rotation.picks).some(a => a.includes(pid))) || !!st.round2;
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
  if (h.length !== 6) return '#FFFFFF';
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.4 ? '#14151A' : '#FFFFFF';
}

export const roomLink = (code: string) => location.origin + location.pathname + '?room=' + code;

export const isFive = (st: RoomState) => st.settings.format === 'five';
export const hidden = (st: RoomState) => !!st.settings.hideRatings && !st.sim;

// Most a team can bid now: the purse left, unless the squad is full.
export function maxBid(st: RoomState, i: TeamInfo): { label: string; value: number | null } {
  if (i.count >= st.settings.maxSquad) return { label: 'Full', value: null };
  if (i.left < (st.settings.minBid || 0.2) - 1e-9) return { label: 'Out of money', value: null };
  return { label: fmt(i.left), value: i.left };
}

// IPL 2026 team colours, used as accents.
export const IPL: Record<string, { name: string; c: string; c2: string }> = {
  CSK: { name: 'Chennai Super Kings', c: '#F2C200', c2: '#1A4B8F' },
  MI: { name: 'Mumbai Indians', c: '#0A4EA2', c2: '#D1AB3E' },
  RCB: { name: 'Royal Challengers Bengaluru', c: '#D11D27', c2: '#1B1B1B' },
  KKR: { name: 'Kolkata Knight Riders', c: '#3A225D', c2: '#D4AF37' },
  SRH: { name: 'Sunrisers Hyderabad', c: '#F26522', c2: '#1B1B1B' },
  RR: { name: 'Rajasthan Royals', c: '#E7298A', c2: '#254AA5' },
  DC: { name: 'Delhi Capitals', c: '#17479E', c2: '#D71920' },
  PBKS: { name: 'Punjab Kings', c: '#D71920', c2: '#A7A9AC' },
  GT: { name: 'Gujarat Titans', c: '#1B2A4A', c2: '#B8975A' },
  LSG: { name: 'Lucknow Super Giants', c: '#0057B8', c2: '#F37021' },
};
export const ROLE_TONE: Record<string, string> = { BAT: '#2563EB', BOWL: '#059669', AR: '#7C3AED', WK: '#D97706' };
