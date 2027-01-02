// Holds env var values in memory for the request that plans and runs app.set_env, or until a
// person approves an agent's plan.
// The operation input holds only the keys and this random ref. Values are stored only encrypted.
const stash = new Map<string, Record<string, string>>();

export function stashEnvValues(ref: string, values: Record<string, string>) {
  stash.set(ref, values);
}

// Returns the values once and forgets them.
export function takeEnvValues(ref: string) {
  const values = stash.get(ref) ?? null;
  stash.delete(ref);
  return values;
}

export function dropEnvValues(ref: string) {
  stash.delete(ref);
}

export function dropEnvValuesAfter(ref: string, ms: number) {
  setTimeout(() => stash.delete(ref), ms).unref();
}
