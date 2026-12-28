import type { Card, Overview } from "~/features/issues/use-board-data";
import type { AppRouter } from "~/platform/root-router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { lookupsOf } from "~/features/issues/use-board-data";
import {
  defaultLabels,
  defaultStates,
  labelInput,
} from "~/features/workspaces/workspaces";

// The clock of the demos. Every relative time on the page counts from here.
export const DEMO_NOW = Date.UTC(2026, 11, 18, 12);
const HOUR = 3_600_000;
export const hoursAgo = (hours: number) => new Date(DEMO_NOW - hours * HOUR);

const person = (
  id: string,
  name: string,
  color: Overview["members"][number]["color"],
): Overview["members"][number] => ({
  id,
  name,
  color,
  email: `${id}@soroi.test`,
  image: null,
  role: "member",
});

// Ids are the lower case names: "todo", "in progress", "bug".
export const demoOverview: Overview = {
  teams: [
    { id: "web", key: "WEB", name: "Website" },
    { id: "yard", key: "YARD", name: "Yard" },
  ],
  states: defaultStates.map((s) => ({ ...s, id: s.name.toLowerCase() })),
  labels: defaultLabels.map((l) => ({ ...l, id: l.name.toLowerCase() })),
  members: [
    person("mari", "Mari Tamm", "orange"),
    person("liis", "Liis Tamm", "amber"),
    person("jaan", "Jaan Tamm", "green"),
    person("rasmus", "Rasmus Kask", "sky"),
    person("you", "You", "indigo"),
  ],
};

export const demoLookup = lookupsOf(demoOverview);

let sortOrder = 0;
function card(
  identifier: string,
  title: string,
  stateId: string,
  priority: number,
  assigneeId: string | null,
  labelIds: string[],
  commentCount = 0,
): Card {
  return {
    id: identifier,
    identifier,
    title,
    stateId,
    priority,
    assigneeId,
    labelIds,
    commentCount,
    teamId: identifier.startsWith("WEB") ? "web" : "yard",
    sortOrder: (sortOrder += 1024),
    createdAt: hoursAgo(96),
    updatedAt: hoursAgo(20),
  };
}

export const sunday = card(
  "WEB-24",
  "Sunday shows as free when it is booked",
  "done",
  0,
  "liis",
  ["bug"],
);

// The cards that stand still while the new issue crosses the board.
export const heroCards = [
  card("YARD-10", "Order birch before the road freezes", "todo", 2, "jaan", []),
  card("WEB-21", "Gift card you can print", "todo", 4, null, ["feature"]),
  card(
    "YARD-7",
    "Stove door does not close",
    "in progress",
    1,
    "jaan",
    ["bug"],
    3,
  ),
  card("WEB-23", "Smaller photos in the gallery", "in progress", 2, "rasmus", [
    "improvement",
  ]),
  card(
    "WEB-20",
    "Cancel a booking by e-mail",
    "in review",
    3,
    "rasmus",
    ["feature"],
    4,
  ),
  card("YARD-9", "New ladder for the jetty", "done", 3, "jaan", []),
  card("WEB-17", "Pay by bank link", "done", 2, "rasmus", ["feature"], 2),
];

const tryCards = [
  card("YARD-11", "Chop wood for Saturday", "todo", 2, "jaan", []),
  card(
    "WEB-25",
    "Say that towels are extra",
    "todo",
    3,
    "liis",
    ["improvement"],
    1,
  ),
  card("YARD-12", "Find the lost sauna ladle", "todo", 1, null, []),
  card("YARD-8", "Spare key to the neighbour", "done", 0, "mari", []),
];

// Answers the app's own queries and changes in the browser, so the real board parts work
// here without an account. The app updates its cache first, and that cache is the only store.
export function demoBackend() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  const trpcClient = createTRPCClient<AppRouter>({
    links: [
      () =>
        ({ op }) =>
          observable((observer) => {
            observer.next({
              result: { type: "data", data: answer(op.path, op.input) },
            });
            observer.complete();
          }),
    ],
  });
  const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  const boardKey = trpc.issues.board.queryKey();
  const overviewKey = trpc.workspaces.overview.queryKey();
  queryClient.setQueryData(boardKey, tryCards);
  queryClient.setQueryData(overviewKey, demoOverview);

  function answer(path: string, input: unknown) {
    if (path === "issues.board") return queryClient.getQueryData(boardKey);
    if (path === "workspaces.overview")
      return queryClient.getQueryData(overviewKey);
    if (path === "workspaces.createLabel") {
      const label = labelInput.parse(input);
      const created = { ...label, id: label.name.toLowerCase() };
      queryClient.setQueryData(
        overviewKey,
        (old) => old && { ...old, labels: [...old.labels, created] },
      );
      return created;
    }
    return null;
  }

  return { queryClient, trpcClient };
}
