export function endpointKey(endpoint: { method: string; path: string }) {
  return `${endpoint.method} ${endpoint.path}`;
}

export function flowKey(flow: { id: string }) {
  return `flow:${flow.id}`;
}
