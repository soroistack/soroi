// Holds an uploaded private key in memory for the one request that sends it to Hetzner.
// Orbit never stores the key, not even encrypted. The operation input holds only the random ref.
const keys = new Map<string, string>();

export function stashPrivateKey(ref: string, privateKey: string) {
  keys.set(ref, privateKey);
}

// Returns the key once and forgets it.
export function takePrivateKey(ref: string) {
  const key = keys.get(ref) ?? null;
  keys.delete(ref);
  return key;
}

export function dropPrivateKey(ref: string) {
  keys.delete(ref);
}
