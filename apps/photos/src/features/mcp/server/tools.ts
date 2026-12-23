import type { MediaItem } from "~/features/media/media-item";
import type { Actor } from "~/features/media/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import {
  addToAlbum,
  createAlbum,
  listAlbums,
} from "~/features/albums/server/service";
import { readPreviewForAgent } from "~/features/mcp/server/preview";
import {
  getDetail,
  search,
  timeline,
  unlabeled,
  updateInfo,
} from "~/features/media/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor extends Actor {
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
  image?: { data: string; mimeType: string };
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: z.ZodType<TInput>;
  run(ctx: ToolContext, input: TInput): Promise<ToolOutput>;
}

function tool<TInput>(definition: McpTool<TInput>): McpTool {
  return definition as McpTool;
}

const photoLink = (ctx: ToolContext, id: string) =>
  `${ctx.baseUrl}/?photo=${id}`;

function summary(ctx: ToolContext, item: MediaItem) {
  return {
    id: item.id,
    kind: item.kind,
    takenAt: item.takenAt,
    fileName: item.fileName,
    place: item.place,
    link: photoLink(ctx, item.id),
  };
}

export const tools: McpTool[] = [
  tool({
    name: "search_photos",
    title: "Search photos",
    description:
      'Find photos and videos in the person\'s library. query matches labels, descriptions, places, cameras, file names and album titles; years ("2024"), months ("july"), "videos" and "favorites" filter. Every word must match. With unlabeled: true it lists photos that have no labels and no description yet, the ones to label. Without either it lists the newest.',
    write: false,
    input: z.object({
      query: z.string().max(200).optional(),
      unlabeled: z.boolean().optional(),
      limit: z.number().int().min(1).max(100).default(30),
    }),
    async run(ctx, input) {
      const items = input.unlabeled
        ? await unlabeled(ctx.db, ctx.actor, input.limit)
        : input.query?.trim()
          ? (await search(ctx.db, ctx.actor, input.query)).slice(0, input.limit)
          : (await timeline(ctx.db, ctx.actor)).slice(0, input.limit);
      return {
        text: items.length ? `${items.length} found.` : "Nothing found.",
        data: items.map((item) => summary(ctx, item)),
      };
    },
  }),
  tool({
    name: "get_photo",
    title: "Look at a photo",
    description:
      "Returns one photo as an image (1024 px, a video's first frame) with its date, place, camera, labels, description and albums. Use it to see what is in the picture before you label it.",
    write: false,
    input: z.object({ id: z.uuid() }),
    async run(ctx, input) {
      const detail = await getDetail(ctx.db, ctx.actor, input.id);
      const image = await readPreviewForAgent(input.id);
      return {
        text: `${detail.kind === "video" ? "Video" : "Photo"} ${detail.fileName}, taken ${detail.takenAt}. ${photoLink(ctx, detail.id)}`,
        data: {
          id: detail.id,
          kind: detail.kind,
          takenAt: detail.takenAt,
          place: detail.place,
          latitude: detail.latitude,
          longitude: detail.longitude,
          camera: detail.camera,
          description: detail.description,
          labels: detail.labels,
          favorite: detail.favorite,
          albums: detail.albums.map((album) => album.title),
        },
        image: image ?? undefined,
      };
    },
  }),
  tool({
    name: "describe_photos",
    title: "Describe and label photos",
    description:
      "Saves a description, labels and a place name for up to 50 of the person's own photos. Labels are lowercase single words or short phrases for things, animals, places and events (dog, beach, birthday cake); they replace the old labels. Search finds these words. Leave out a field to keep it.",
    write: true,
    input: z.object({
      photos: z
        .array(
          z.object({
            id: z.uuid(),
            description: z.string().max(2000).optional(),
            labels: z.array(z.string().max(60)).max(40).optional(),
            place: z.string().max(200).optional(),
          }),
        )
        .min(1)
        .max(50),
    }),
    async run(ctx, input) {
      const failed: string[] = [];
      for (const photo of input.photos) {
        try {
          await updateInfo(ctx.db, ctx.actor, photo.id, photo);
        } catch {
          failed.push(photo.id);
        }
      }
      const saved = input.photos.length - failed.length;
      return {
        text: failed.length
          ? `Saved ${saved}. Not in the person's library: ${failed.join(", ")}.`
          : `Saved ${saved}.`,
        isError: saved === 0,
      };
    },
  }),
  tool({
    name: "list_albums",
    title: "List albums",
    description:
      "The person's albums and the albums other people share with them, with item counts and links.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const { own, shared } = await listAlbums(ctx.db, ctx.actor);
      const card = (album: (typeof own)[number]) => ({
        id: album.id,
        title: album.title,
        items: album.count,
        owner: album.ownerName ?? "you",
        access: album.role,
        sharedWith: album.sharedWith,
        publicLink: album.hasLink,
        link: `${ctx.baseUrl}/albums/${album.id}`,
      });
      return {
        text: `${own.length} own albums, ${shared.length} shared.`,
        data: [...own, ...shared].map(card),
      };
    },
  }),
  tool({
    name: "create_album",
    title: "Make an album",
    description:
      "Makes an album with a title and, optionally, the person's own photos in it. Find photo ids with search_photos.",
    write: true,
    input: z.object({
      title: z.string().min(1).max(120),
      photoIds: z.array(z.uuid()).max(5000).optional(),
    }),
    async run(ctx, input) {
      const { id, added } = await createAlbum(
        ctx.db,
        ctx.actor,
        input.title,
        input.photoIds,
      );
      return {
        text: `Made "${input.title}" with ${added} items. ${ctx.baseUrl}/albums/${id}`,
        data: { id },
      };
    },
  }),
  tool({
    name: "add_to_album",
    title: "Add photos to an album",
    description:
      "Adds the person's own photos to an album they own, or to a shared album that lets them add.",
    write: true,
    input: z.object({
      albumId: z.uuid(),
      photoIds: z.array(z.uuid()).min(1).max(5000),
    }),
    async run(ctx, input) {
      const added = await addToAlbum(
        ctx.db,
        ctx.actor,
        input.albumId,
        input.photoIds,
      );
      return {
        text: `Added ${added} items. ${ctx.baseUrl}/albums/${input.albumId}`,
      };
    },
  }),
];
