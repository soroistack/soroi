// "This is my device" keeps the secret key in this browser, so unlock needs only the master password.
// The master password is never stored.
const keyName = (accountId: string) => `soroi-secrets:secret-key:${accountId}`;

export function storedSecretKey(accountId: string) {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(keyName(accountId));
}

export function rememberSecretKey(accountId: string, secretKeyText: string) {
  localStorage.setItem(keyName(accountId), secretKeyText);
}

export function forgetSecretKey(accountId: string) {
  localStorage.removeItem(keyName(accountId));
}
