import { expect, it } from "vitest";
import { handleFrameRequest } from "~/features/frames/server/frame-response";
import { tools } from "~/features/mcp/server/tools";
import { option } from "~/features/prototypes/server/schema";
import { setShare } from "~/features/prototypes/server/service";
import { db } from "~/platform/db";
import { resetDatabase, seedPerson } from "~/platform/test-database";

it("shows a shared screen in a frame, never as a page of its own", async () => {
  await resetDatabase();
  const person = await seedPerson("mari");
  const push = tools.find((tool) => tool.name === "push_board")!;
  const made = await push.run(
    {
      db,
      actor: {
        ...person,
        userName: "Mari",
        clientName: "Claude Code",
        canWrite: true,
      },
      baseUrl: "http://design.test",
    },
    push.input.parse({
      title: "Bakery",
      screens: [{ name: "Home", code: "export default () => <p>Order</p>;" }],
    }),
  );
  const { id } = made.data as { id: string };
  const { view } = await setShare(db, id, "view", true, person.userId);
  const [screen] = await db.select({ id: option.id }).from(option);
  const open = (dest: string) =>
    handleFrameRequest(
      new Request(`http://design.test/frame/${screen!.id}?share=${view}`, {
        headers: { "sec-fetch-dest": dest },
      }),
      screen!.id,
    );

  expect((await open("iframe")).status).toBe(200);
  expect((await open("document")).status).toBe(404);
});
