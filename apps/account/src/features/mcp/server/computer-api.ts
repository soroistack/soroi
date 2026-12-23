import { z } from "zod/v4";
import {
  answerRequest,
  dropComputer,
  nextRequests,
} from "~/features/mcp/server/computer-hub";
import {
  computerFromRequest,
  disconnectComputer,
  saveTools,
} from "~/features/mcp/server/computers";

// The API that `soroi-mcp remote` on a person's computer calls with its own key. The computer only
// calls out: it holds "next" open and sends each result to "answer". An unknown key gets a 404,
// which the computer reads as "not confirmed yet" or "the person ended it".

const MAX_ANSWER_BYTES = 20_000_000;

const nextInput = z.object({
  tools: z
    .array(
      z.object({
        name: z.string().regex(/^[a-z0-9_]{1,50}$/),
        title: z.string().max(100),
        description: z.string().max(2000),
        inputSchema: z.looseObject({ type: z.literal("object") }),
        annotations: z.looseObject({ readOnlyHint: z.boolean() }),
      }),
    )
    .max(200),
});

const answerInput = z.object({
  id: z.uuid(),
  result: z.object({
    content: z.array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("text"), text: z.string() }),
        z.object({
          type: z.literal("image"),
          data: z.string(),
          mimeType: z.string(),
        }),
      ]),
    ),
    isError: z.boolean(),
  }),
});

function refused(status: number, error: string) {
  return Response.json({ error }, { status });
}

export async function handleNext(request: Request) {
  const computer = await computerFromRequest(request);
  if (!computer) return refused(404, "unknown_computer");
  const input = nextInput.safeParse(await request.json());
  if (!input.success) return refused(400, "bad_request");
  await saveTools(computer, input.data.tools);
  const requests = await nextRequests(computer.keyHash, request.signal);
  // The person can cut the access while the call waits.
  if (!(await computerFromRequest(request))) {
    return refused(404, "unknown_computer");
  }
  return Response.json({ requests });
}

export async function handleAnswer(request: Request) {
  const computer = await computerFromRequest(request);
  if (!computer) return refused(404, "unknown_computer");
  if (Number(request.headers.get("content-length")) > MAX_ANSWER_BYTES) {
    return refused(413, "too_large");
  }
  const input = answerInput.safeParse(await request.json());
  if (!input.success) return refused(400, "bad_request");
  const { id, result } = input.data;
  const taken = answerRequest(computer.keyHash, id, result);
  return taken ? Response.json({ ok: true }) : refused(410, "too_late");
}

export async function handleEnd(request: Request) {
  const computer = await computerFromRequest(request);
  if (!computer) return refused(404, "unknown_computer");
  await disconnectComputer(computer.userId);
  dropComputer(computer.keyHash);
  return Response.json({ ok: true });
}
