// Dashboard users (all with the same access). Two sources, both optional:
//   DASH_USERS = JSON object {"user-or-email": "password", ...}  (several users)
//   DASH_USER / DASH_PASS                                        (one user, original setup)
// User names are case-insensitive (so e-mail addresses work as typed).
// Works in the proxy and in Node route handlers (no Node-only APIs).

export interface UsersConfig {
  users: Map<string, string>; // normalised user name -> password
  error: string | null;
}

export const normaliseUser = (u: string) => u.trim().toLowerCase();

export function loadUsers(): UsersConfig {
  const users = new Map<string, string>();
  let error: string | null = null;

  const raw = process.env.DASH_USERS?.trim();
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      for (const [u, p] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof p !== "string" || !p || !u.trim()) throw new Error(`invalid entry for "${u}"`);
        users.set(normaliseUser(u), p);
      }
    } catch (e) {
      error = `DASH_USERS is not valid JSON like {"user@example.com":"password"} (${(e as Error).message}).`;
    }
  }

  const single = process.env.DASH_USER;
  const singlePass = process.env.DASH_PASS;
  if (single?.trim() && singlePass) users.set(normaliseUser(single), singlePass);

  return { users, error };
}

/** True if the user name is still configured (used to end sessions of removed users). */
export function isKnownUser(username: string): boolean {
  return loadUsers().users.has(normaliseUser(username));
}
