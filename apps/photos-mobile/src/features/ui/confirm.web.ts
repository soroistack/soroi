// React Native's Alert does nothing in the browser test build.

export async function confirm(title: string, message: string, _action: string) {
  return window.confirm(`${title}\n\n${message}`);
}

export function tell(title: string, message: string) {
  window.alert(`${title}\n\n${message}`);
}
