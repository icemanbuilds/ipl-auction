import React, { createContext, useContext } from 'react';
import type { RoomState, Who } from './types';

export interface ToastMsg { id: number; title: string; description?: string; variant?: 'default' | 'success' | 'warning' | 'error' | 'info'; onUndo?: () => void }
export interface RoomApi {
  st: RoomState; who: Who; isAdmin: boolean;
  act: (type: string, data?: Record<string, unknown>) => Promise<boolean>;
  req: (o: Record<string, unknown>) => Promise<any>;
  toast: (t: Omit<ToastMsg, 'id'>) => void;
  setTab: (t: string) => void;
  setWho: (w: Who) => void;
}
export const RoomCtx = createContext<RoomApi | null>(null);
export const useR = () => { const c = useContext(RoomCtx); if (!c) throw new Error('no room'); return c; };
export const RoomProvider = ({ value, children }: { value: RoomApi; children: React.ReactNode }) => <RoomCtx.Provider value={value}>{children}</RoomCtx.Provider>;
