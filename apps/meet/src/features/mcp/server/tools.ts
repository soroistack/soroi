import type { MeetingSummary } from "~/features/meetings/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { codeFromInput } from "~/features/meetings/code";
import { meetingTitle } from "~/features/meetings/meeting-input";
import {
  createMeeting,
  listMeetings,
} from "~/features/meetings/server/service";
import {
  BOARD_DESCRIPTION,
  boardInput,
  drawBoard,
  READ_DESCRIPTION,
  readCall,
  readInput,
} from "~/features/notes/server/call-tools";
import { callForMember } from "~/features/notes/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor {
  userId: string;
  workspaceId: string;
  canWrite: boolean;
}

export interface ToolContext {
  db: DbOrTx;
  actor: McpActor;
  baseUrl: string;
}

export interface ToolOutput {
  text: string;
  data?: unknown;
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown, TContext = ToolContext> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: z.ZodType<TInput>;
  run(ctx: TContext, input: TInput): Promise<ToolOutput>;
}

export function defineTool<TInput, TContext = ToolContext>(
  tool: McpTool<TInput, TContext>,
) {
  return tool as McpTool<unknown, TContext>;
}

const fail = (text: string): ToolOutput => ({ isError: true, text });

const linkOf = (ctx: ToolContext, code: string) => `${ctx.baseUrl}/${code}`;

function meetingView(ctx: ToolContext, item: MeetingSummary) {
  return {
    title: meetingTitle(item),
    link: linkOf(ctx, item.code),
    startsAt: item.startsAt?.toISOString() ?? null,
    endsAt: item.endsAt?.toISOString() ?? null,
    peopleInCallNow: item.inCall,
    lastJoinedAt: item.lastJoinedAt?.toISOString() ?? null,
    hasNotes: item.hasNotes,
    createdBy: item.createdByName,
  };
}

const listMeetingsTool = defineTool({
  name: "list_meetings",
  title: "List meetings",
  description:
    "Lists the workspace's meetings: planned ones that have not ended (soonest first) and the others (last used first), with their link, how many people are in the call now and whether it has a transcript or a whiteboard (hasNotes: read_transcript).",
  write: false,
  input: z.object({}),
  async run(ctx) {
    const { upcoming, recent } = await listMeetings(ctx.db, ctx.actor);
    return {
      text: `${upcoming.length} planned, ${recent.length} other meeting${recent.length === 1 ? "" : "s"}.`,
      data: {
        planned: upcoming.map((item) => meetingView(ctx, item)),
        other: recent.map((item) => meetingView(ctx, item)),
      },
    };
  },
});

const createMeetingTool = defineTool({
  name: "create_meeting",
  title: "Make a meeting link",
  description:
    "Makes a new meeting and returns its link. Anyone with the link can join: people in the workspace with their account, others as guests with a name. For a planned meeting give starts_at and ends_at (ISO 8601 with a zone, like 2026-12-10T14:00:00+02:00), then put the link in the Soroi Calendar event as its place (calendar_create_event, location), so the event has a Join link.",
  write: true,
  input: z.object({
    title: z.string().max(120).default(""),
    starts_at: z.iso.datetime({ offset: true }).optional(),
    ends_at: z.iso.datetime({ offset: true }).optional(),
  }),
  async run(ctx, input) {
    if (Boolean(input.starts_at) !== Boolean(input.ends_at))
      return fail("Give both starts_at and ends_at, or neither.");
    const row = await createMeeting(ctx.db, ctx.actor, {
      title: input.title,
      startsAt: input.starts_at ? new Date(input.starts_at) : null,
      endsAt: input.ends_at ? new Date(input.ends_at) : null,
    });
    const link = linkOf(ctx, row.code);
    return {
      text: `Made "${meetingTitle(row)}": ${link}`,
      data: {
        link,
        code: row.code,
        startsAt: row.startsAt?.toISOString() ?? null,
        endsAt: row.endsAt?.toISOString() ?? null,
      },
    };
  },
});

const meetingField = z
  .string()
  .max(300)
  .describe("The meeting's link or code, e.g. from list_meetings.");

async function findCall(ctx: ToolContext, meeting: string, callId?: string) {
  return callForMember(ctx.db, ctx.actor, codeFromInput(meeting) ?? "", callId);
}

const readTranscriptTool = defineTool({
  name: "read_transcript",
  title: "Read or follow a call",
  description: `${READ_DESCRIPTION} Without call_id it reads the newest call of the meeting; earlierCalls has the ids of the ones before.`,
  write: false,
  input: readInput.extend({
    meeting: meetingField,
    call_id: z.uuid().optional(),
  }),
  async run(ctx, input) {
    const { meeting, row, others } = await findCall(
      ctx,
      input.meeting,
      input.call_id,
    );
    const { text, data } = await readCall(ctx.db, row.id, input);
    return {
      text,
      data: {
        meeting: meeting.title,
        ...data,
        ...(input.after === 0
          ? {
              earlierCalls: others.map((other) => ({
                callId: other.id,
                startedAt: other.startedAt.toISOString(),
              })),
            }
          : {}),
      },
    };
  },
});

const updateWhiteboardTool = defineTool({
  name: "update_whiteboard",
  title: "Draw the whiteboard of a call",
  description: BOARD_DESCRIPTION,
  write: true,
  input: boardInput.extend({ meeting: meetingField }),
  async run(ctx, input) {
    const { row } = await findCall(ctx, input.meeting);
    return drawBoard(ctx.db, row.id, input);
  },
});

export const tools: McpTool[] = [
  listMeetingsTool,
  createMeetingTool,
  readTranscriptTool,
  updateWhiteboardTool,
];
