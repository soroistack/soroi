export function sharedLabel(people: number) {
  return people === 1 ? "Shared with 1 person" : `Shared with ${people} people`;
}
