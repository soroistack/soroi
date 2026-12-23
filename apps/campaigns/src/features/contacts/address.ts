const LOCAL_PART =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const DOMAIN =
  /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

/** One e-mail address in the form Campaigns stores: lower case, domain as DNS has it. Or null. */
export function normalizeAddress(value: string) {
  const address = value.trim().toLowerCase();
  const at = address.lastIndexOf("@");
  const local = address.slice(0, at);
  const host = address.slice(at + 1);
  if (at < 1 || local.length > 64 || !LOCAL_PART.test(local)) return null;
  if (/[\s/:?#%\\]/.test(host)) return null;
  try {
    // "müük.ee" becomes its xn-- form.
    const domain = new URL(`http://${host}`).hostname;
    return DOMAIN.test(domain) ? `${local}@${domain}` : null;
  } catch {
    return null;
  }
}
