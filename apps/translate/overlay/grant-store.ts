export interface StoredGrant {
  token: string;
  expiresAt: string;
  userName: string;
}

// Kept in the app origin's localStorage, one entry per Soroi Translate and project.
function storageKey(base: string, project: string) {
  return `copydeck:${base}:${project}`;
}

export function readGrant(base: string, project: string): StoredGrant | null {
  try {
    const raw = localStorage.getItem(storageKey(base, project));
    if (!raw) return null;
    const grant = JSON.parse(raw) as StoredGrant;
    if (new Date(grant.expiresAt).getTime() < Date.now()) return null;
    return grant;
  } catch {
    return null;
  }
}

export function writeGrant(
  base: string,
  project: string,
  grant: StoredGrant | null,
) {
  try {
    if (grant)
      localStorage.setItem(storageKey(base, project), JSON.stringify(grant));
    else localStorage.removeItem(storageKey(base, project));
  } catch {
    // Private windows can refuse storage. The grant then lasts until the page reloads.
  }
}
