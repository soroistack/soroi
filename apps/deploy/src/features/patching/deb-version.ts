// Debian package version order (dpkg --compare-versions), e.g. 3.0.13-0ubuntu3.4 < 3.0.13-0ubuntu3.10.
// The agent imports this file, so it must stay free of server-only imports.

function split(version: string) {
  const trimmed = version.trim();
  const colon = trimmed.indexOf(":");
  const epoch = colon > 0 ? Number(trimmed.slice(0, colon)) || 0 : 0;
  const rest = colon > 0 ? trimmed.slice(colon + 1) : trimmed;
  const dash = rest.lastIndexOf("-");
  return {
    epoch,
    upstream: dash >= 0 ? rest.slice(0, dash) : rest,
    revision: dash >= 0 ? rest.slice(dash + 1) : "",
  };
}

// "~" sorts before everything, even the end of the string. Letters sort before other characters.
function order(char: string | undefined) {
  if (char === undefined) return 0;
  if (char === "~") return -1;
  if (/[A-Za-z]/.test(char)) return char.charCodeAt(0);
  return char.charCodeAt(0) + 256;
}

function comparePart(a: string, b: string) {
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    while (
      (i < a.length && !/\d/.test(a.charAt(i))) ||
      (j < b.length && !/\d/.test(b.charAt(j)))
    ) {
      const left =
        i < a.length && !/\d/.test(a.charAt(i)) ? a.charAt(i) : undefined;
      const right =
        j < b.length && !/\d/.test(b.charAt(j)) ? b.charAt(j) : undefined;
      const diff = order(left) - order(right);
      if (diff !== 0) return Math.sign(diff);
      if (left !== undefined) i++;
      if (right !== undefined) j++;
    }
    let left = "";
    let right = "";
    while (i < a.length && /\d/.test(a.charAt(i))) left += a.charAt(i++);
    while (j < b.length && /\d/.test(b.charAt(j))) right += b.charAt(j++);
    const diff = Number(left || "0") - Number(right || "0");
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

export function compareDebVersions(a: string, b: string) {
  const left = split(a);
  const right = split(b);
  if (left.epoch !== right.epoch) return Math.sign(left.epoch - right.epoch);
  return (
    comparePart(left.upstream, right.upstream) ||
    comparePart(left.revision, right.revision)
  );
}

// The upstream release in a package version: "5:29.1.2-1~ubuntu.24.04~noble" → "29.1.2".
export function upstreamOf(version: string) {
  return split(version).upstream;
}
