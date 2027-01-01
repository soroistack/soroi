export function homeChannel<T extends { isDefault: boolean }>(channels: T[]) {
  return channels.find((item) => item.isDefault) ?? channels[0];
}
