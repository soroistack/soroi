/** "1 endpoint", "12 endpoints" */
export function countLabel(count: number, one: string, other = `${one}s`) {
  return `${count} ${count === 1 ? one : other}`;
}
