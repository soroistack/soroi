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

// Highlight is on until the person turns it off.
export function readShowAll() {
  return read("highlight") !== "off";
}

export function writeShowAll(on: boolean) {
  write("highlight", on ? null : "off");
}

// The bar starts as a small dot until the person opens it.
export function readHidden(project: string) {
  return read(`hidden:${project}`) !== "0";
}

export function writeHidden(project: string, hidden: boolean) {
  write(`hidden:${project}`, hidden ? null : "0");
}
