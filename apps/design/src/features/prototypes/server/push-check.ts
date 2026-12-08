import type { BoardPush } from "~/features/prototypes/server/service";
import { compileModule, importErrors } from "~/features/frames/server/compile";
import {
  isHtmlDocument,
  MAX_COMPONENTS,
  MAX_SCREENS,
} from "~/features/prototypes/prototypes";

function duplicates(names: string[]) {
  return [
    ...new Set(names.filter((name, index) => names.indexOf(name) !== index)),
  ];
}

// Checks a push before anything is saved: every file compiles, imports resolve, limits hold.
// The agent gets all problems at once, so it can fix them locally and push one more time.
export function pushErrors(
  push: BoardPush,
  current: { components: string[]; screens: string[] },
) {
  const errors: string[] = [];
  const componentNames = new Set(
    current.components.filter((name) => !push.removeComponents?.includes(name)),
  );
  for (const item of push.components ?? []) componentNames.add(item.name);
  const screenNames = new Set(
    current.screens.filter((name) => !push.removeScreens?.includes(name)),
  );
  for (const item of push.screens ?? []) screenNames.add(item.name);

  for (const name of duplicates(
    (push.components ?? []).map((item) => item.name),
  ))
    errors.push(`The component "${name}" is in the push twice.`);
  for (const name of duplicates((push.screens ?? []).map((item) => item.name)))
    errors.push(`The screen "${name}" is in the push twice.`);
  if (componentNames.size > MAX_COMPONENTS)
    errors.push(`A board holds at most ${MAX_COMPONENTS} components.`);
  if (screenNames.size > MAX_SCREENS)
    errors.push(
      `A board holds at most ${MAX_SCREENS} screens. Remove some with remove_screens or make a second board.`,
    );

  const files = [
    ...(push.components ?? []).map((item) => ({
      label: `Component ${item.name}`,
      code: item.code,
      html: false,
    })),
    ...(push.screens ?? []).map((item) => ({
      label: `Screen "${item.name}"`,
      code: item.code,
      html: isHtmlDocument(item.code),
    })),
  ];
  for (const file of files) {
    if (file.html) {
      errors.push(
        `${file.label}: is an HTML file. Screens are React modules (TSX) with a default export.`,
      );
      continue;
    }
    const compiled = compileModule(file.code, file.label);
    if (!compiled.ok) errors.push(compiled.error);
    else
      errors.push(
        ...importErrors(file.label, compiled.imports, componentNames),
      );
  }
  return errors;
}
