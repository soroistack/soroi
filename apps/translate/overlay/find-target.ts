// Soroi Translate links to a page as `<url>#copydeck-key=<key>`. The editor then finds that key's text.
const PREFIX = "#copydeck-key=";

export function readFindHash(hash: string) {
  if (!hash.startsWith(PREFIX)) return null;
  try {
    return decodeURIComponent(hash.slice(PREFIX.length)) || null;
  } catch {
    return null;
  }
}

// Kept per tab, so the search goes on while a person clicks through a flow across page loads.
function storageKey(project: string) {
  return `copydeck:find:${project}`;
}

export function readFindTarget(project: string) {
  try {
    return sessionStorage.getItem(storageKey(project));
  } catch {
    return null;
  }
}

export function writeFindTarget(project: string, key: string | null) {
  try {
    if (key) sessionStorage.setItem(storageKey(project), key);
    else sessionStorage.removeItem(storageKey(project));
  } catch {
    // Without storage the search lasts until the page reloads.
  }
}
