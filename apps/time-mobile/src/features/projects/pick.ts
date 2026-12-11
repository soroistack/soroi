import { router } from "expo-router";

// The project sheet is its own route. The screen that opens it waits for the answer here.
let waiting: ((projectId: string | null) => void) | null = null;
let picked: string | null = null;

export function pickProject(
  current: string | null,
  onPick: (projectId: string | null) => void,
) {
  waiting = onPick;
  picked = current;
  router.push("/project");
}

export function pickedProject() {
  return picked;
}

export function answerPick(projectId: string | null) {
  waiting?.(projectId);
  waiting = null;
  router.back();
}
