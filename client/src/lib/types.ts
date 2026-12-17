export type Role = 'BAT' | 'BOWL' | 'AR' | 'WK';
export interface Player {
  id: string; name: string; role: Role; overseas: boolean; wk?: boolean; bat?: number; bowl?: number; bt?: 'pace' | 'spin' | null;
  lastTeam?: string; custom?: boolean; stats2026?: { runs?: number; wkts?: number };
}
export interface Lineup { xi: string[]; captain: string | null; locked: boolean; updatedAt?: number }
export interface Team { id: string; name: string; owner?: string; color: string; purseAdjust?: number; joinedAt?: number; lineup?: Lineup | null }
export interface Sale { id: string; playerId: string; teamId: string | null; price: number; round: 'main' | 'rotation'; at: number; editedAt?: number }
export interface Settings {
  purse: number; maxSquad: number; minSquad: number; maxOverseas: number; picksPerTeam: number;
  format?: 'five' | 'eleven'; minBid?: number; bidStep?: number; hideRatings?: boolean;
}
export interface TableRow { teamId: string; played: number; won: number; lost: number; points: number; winPct: number; nrr: number; avgScore: number; forfeit?: boolean }
export interface SimPlayer { playerId: string; teamId: string; matches: number; runsPm: number; wktsPm: number; sr: number; avg: number; econ: number; impact: number }
export interface Revealed { playerId: string; teamId: string; price: number; bat: number; bowl: number; played: boolean; runsPm: number; wktsPm: number; impact: number; perCr: number }
export interface FinalGame { winner: string; superOver: boolean; first: { teamId: string; runs: number; wk: number }; second: { teamId: string; runs: number; wk: number } }
export interface Sim {
  ranAt: number; seed: number; luck: number; format?: 'five' | 'eleven'; gamesPerPair: number; matches: number; table: TableRow[];
  h2h: Record<string, Record<string, number>>; xi: Record<string, (string | null)[]>;
  balance?: Record<string, { bat: number; bowl: number; wk: boolean; mix: string }>;
  players?: SimPlayer[];
  topBat: SimPlayer[]; topBowl: SimPlayer[];
  final?: { a: string; b: string; winsA: number; winsB: number; winner: string; games: FinalGame[] } | null;
  forfeited?: string[];
  highest?: { teamId: string; vs?: string; runs: number; wk: number }; lowest?: { teamId: string; vs?: string; runs: number; wk: number };
  superOvers?: number; lastBall?: number; oneRun?: number;
  awards?: { revealed: Revealed[]; mvp: Revealed | null; bestValue: Revealed | null; flop: Revealed | null; bestUnsold: { playerId: string; bat: number; bowl: number } | null; bench: Record<string, string[]> };
  champion: string;
}
export interface RoomState {
  code: string; name: string; auctioneer: string; createdAt: number; settings: Settings;
  teams: Team[]; players: Player[]; sales: Sale[];
  current: { playerId: string; at?: number; since?: number; bid?: { teamId: string | null; price: number } | null } | null;
  rotation: { open: boolean; released: boolean; picks: Record<string, string[]> };
  round2?: boolean; selection?: { open: boolean }; suggested?: Record<string, string[]>;
  sim: Sim | null; simSettings: { gamesPerPair: number; luck: number }; version: number;
}
export interface Who { admin: boolean; teamId: string | null }
