export type Role = 'BAT' | 'BOWL' | 'AR' | 'WK';
export interface Player { id: string; name: string; role: Role; overseas: boolean; wk?: boolean; bat: number; bowl: number; lastTeam?: string; custom?: boolean }
export interface Team { id: string; name: string; owner?: string; color: string; purseAdjust?: number; joinedAt?: number }
export interface Sale { id: string; playerId: string; teamId: string | null; price: number; round: 'main' | 'rotation'; at: number; editedAt?: number }
export interface Settings { purse: number; maxSquad: number; minSquad: number; maxOverseas: number; picksPerTeam: number }
export interface TableRow { teamId: string; played: number; won: number; lost: number; points: number; winPct: number; nrr: number; avgScore: number; superOvers: number }
export interface Sim {
  ranAt: number; seed: number; luck: number; gamesPerPair: number; matches: number; table: TableRow[];
  h2h: Record<string, Record<string, number>>; xi: Record<string, (string | null)[]>;
  strength: Record<string, { bat: number; bowl: number }>;
  topBat: { playerId: string; teamId: string; runs: number; avg: number; sr: number }[];
  topBowl: { playerId: string; teamId: string; wkts: number; econ: number }[];
  highest?: { teamId: string; runs: number; wk: number }; lowest?: { teamId: string; runs: number };
  champion: string;
}
export interface RoomState {
  code: string; name: string; auctioneer: string; createdAt: number; settings: Settings;
  teams: Team[]; players: Player[]; sales: Sale[]; current: { playerId: string; at: number } | null;
  rotation: { open: boolean; released: boolean; picks: Record<string, string[]> };
  sim: Sim | null; simSettings: { gamesPerPair: number; luck: number }; version: number;
}
export interface Who { admin: boolean; teamId: string | null }
