// Per app origin, in its localStorage. Private windows can refuse storage, so both fall back to defaults.
function read(name: string) {
  try {
    return localStorage.getItem(`copydeck:${name}`);
  } catch {
    return null;
  }
}

function write(name: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(`copydeck:${name}`);
    else localStorage.setItem(`copydeck:${name}`, value);
  } catch {
    // The choice then lasts until the page reloads.
  }
}

export function readShowAll() {
  return read("highlight") === "all";
}

export function writeShowAll(on: boolean) {
  write("highlight", on ? "all" : null);
}

export function readHidden(project: string) {
  return read(`hidden:${project}`) === "1";
}

export function writeHidden(project: string, hidden: boolean) {
  write(`hidden:${project}`, hidden ? "1" : null);
}
