import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import { getVolume, listVolumes } from "~/features/volumes/server/service";

export const listVolumesTool = defineMcpTool({
  name: "list_volumes",
  title: "List volumes",
  description:
    "Lists the workspace's block storage volumes: size, location, status, the server each is attached to, and the monthly price in euro cents without VAT.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const volumes = await listVolumes(db, workspace.id);
    return {
      text: `${volumes.length} ${volumes.length === 1 ? "volume" : "volumes"}.`,
      data: volumes.map((volume) => ({
        id: volume.id,
        name: volume.name,
        sizeGb: volume.sizeGb,
        location: volume.location,
        status: volume.status,
        format: volume.format,
        server: volume.server,
        monthlyCents: volume.monthlyCents,
      })),
    };
  },
});

export const getVolumeTool = defineMcpTool({
  name: "get_volume",
  title: "Get volume",
  description:
    "Shows one volume by its Soroi Deploy ID: size, location, attached server, Linux device path and the shell commands that mount it.",
  access: "read",
  input: z.object({
    id: z.uuid().describe("The volume ID from list_volumes."),
  }),
  run: async ({ db, workspace }, input) => {
    const volume = await getVolume(db, workspace.id, input.id);
    if (!volume) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Volume not found." });
    }
    return {
      text: `Volume "${volume.name}" has ${volume.sizeGb} GB in ${volume.location}.`,
      data: {
        id: volume.id,
        name: volume.name,
        sizeGb: volume.sizeGb,
        location: volume.location,
        status: volume.status,
        format: volume.format,
        linuxDevice: volume.linuxDevice,
        server: volume.server,
        monthlyCents: volume.monthlyCents,
        mountPoint: volume.mount.mountPoint,
        mountCommands: volume.mount.commands,
      },
    };
  },
});

export const volumeTools = [listVolumesTool, getVolumeTool];
