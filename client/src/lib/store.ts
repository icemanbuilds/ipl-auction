export interface Keys { adminToken?: string; teamToken?: string }
export const keys = {
  get(code: string): Keys { try { return JSON.parse(localStorage.getItem('ipl:' + code) || '{}'); } catch { return {}; } },
  set(code: string, v: Keys) { localStorage.setItem('ipl:' + code, JSON.stringify({ ...keys.get(code), ...v })); },
};
