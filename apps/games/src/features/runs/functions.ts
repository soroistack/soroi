import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { board } from "~/features/runs/server/service";
import { todaysTrack, tracks } from "~/features/runs/tracks";
import { auth } from "~/platform/auth";

export const getBoard = createServerFn()
  .validator(z.object({ track: z.string() }))
  .handler(async ({ data }) => {
    const track = tracks.find((t) => t.id === data.track)?.id ?? todaysTrack();
    const user = await auth.user();
    return board(track, user?.id);
  });
