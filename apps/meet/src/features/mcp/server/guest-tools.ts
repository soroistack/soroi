import type { DbOrTx } from "~/platform/db";
import { defineTool } from "~/features/mcp/server/tools";
import {
  BOARD_DESCRIPTION,
  boardInput,
  drawBoard,
  READ_DESCRIPTION,
  readCall,
  readInput,
} from "~/features/notes/server/call-tools";

interface GuestContext {
  db: DbOrTx;
  callId: string;
  // The person this AI takes notes for.
  identity: string;
}

export const guestTools = [
  defineTool({
    name: "read_transcript",
    title: "Read or follow the call",
    description: READ_DESCRIPTION,
    write: false,
    input: readInput,
    run: (ctx: GuestContext, input) =>
      readCall(ctx.db, ctx.callId, input, ctx.identity),
  }),
  defineTool({
    name: "update_whiteboard",
    title: "Draw the whiteboard",
    description: BOARD_DESCRIPTION,
    write: true,
    input: boardInput,
    run: (ctx: GuestContext, input) =>
      drawBoard(ctx.db, ctx.callId, input, ctx.identity),
  }),
];
