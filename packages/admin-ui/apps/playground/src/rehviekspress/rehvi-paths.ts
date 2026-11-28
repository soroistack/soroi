// All Rehviekspress demo pages live under one prefix in the playground.
export function rehvi(path = "") {
  return path ? `/rehviekspress/${path}` : "/rehviekspress";
}
