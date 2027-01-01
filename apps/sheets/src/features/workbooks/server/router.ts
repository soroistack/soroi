import { z } from "zod/v4";
import { MAX_COLS, MAX_ROWS } from "~/features/formulas/address";
import { ALIGNS, FILLS, NUMBER_FORMATS } from "~/features/workbooks/format";
import {
  addTab,
  createWorkbook,
  deleteTab,
  deleteWorkbook,
  editLines,
  getSharedWorkbook,
  getWorkbook,
  listWorkbooks,
  moveTab,
  putWorkbook,
  renameTab,
  renameWorkbook,
  setCells,
  setColWidth,
  setShared,
} from "~/features/workbooks/server/service";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
} from "~/platform/trpc";

export const cellInputSchema = z.object({
  row: z
    .number()
    .int()
    .min(0)
    .max(MAX_ROWS - 1),
  col: z
    .number()
    .int()
    .min(0)
    .max(MAX_COLS - 1),
  input: z.string().max(50_000),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  align: z.enum(ALIGNS).nullable().optional(),
  numberFormat: z.enum(NUMBER_FORMATS).nullable().optional(),
  fill: z.enum(FILLS).nullable().optional(),
});
const cellsSchema = z.array(cellInputSchema).max(100_000);
const titleSchema = z.string().trim().max(200);
const tabNameSchema = z.string().trim().min(1, "Give the tab a name.").max(80);
const workbookInput = z.object({ workbookId: z.uuid() });
const tabInput = z.object({ tabId: z.uuid() });

export const workbooksRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listWorkbooks(ctx.db, ctx.actor)),

  get: memberProcedure
    .input(workbookInput)
    .query(({ ctx, input }) =>
      getWorkbook(ctx.db, ctx.actor, input.workbookId),
    ),

  create: memberProcedure
    .input(
      z.object({
        id: z.uuid().optional(),
        title: titleSchema.optional(),
        tabs: z
          .array(z.object({ name: z.string().max(80), cells: cellsSchema }))
          .max(50)
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) => createWorkbook(ctx.db, ctx.actor, input)),

  // The desktop app saves whole sheets. See putWorkbook.
  put: memberProcedure
    .input(
      z.object({
        id: z.uuid(),
        title: titleSchema,
        base: z.iso.datetime({ offset: true }).nullable(),
        tabs: z
          .array(
            z.object({
              id: z.uuid(),
              name: z.string().max(80),
              colWidths: z.record(
                z.string().regex(/^\d{1,3}$/),
                z.number().min(24).max(1200),
              ),
              cells: cellsSchema,
            }),
          )
          .min(1)
          .max(50),
      }),
    )
    .mutation(({ ctx, input }) => putWorkbook(ctx.db, ctx.actor, input)),

  rename: memberProcedure
    .input(workbookInput.extend({ title: titleSchema }))
    .mutation(({ ctx, input }) =>
      renameWorkbook(ctx.db, ctx.actor, input.workbookId, input.title),
    ),

  setShared: memberProcedure
    .input(workbookInput.extend({ shared: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setShared(ctx.db, ctx.actor, input.workbookId, input.shared),
    ),

  // The public read-only view of a shared sheet.
  shared: publicProcedure
    .input(z.object({ shareId: z.string().min(10).max(64) }))
    .query(({ ctx, input }) => getSharedWorkbook(ctx.db, input.shareId)),

  delete: memberProcedure
    .input(workbookInput)
    .mutation(({ ctx, input }) =>
      deleteWorkbook(ctx.db, ctx.actor, input.workbookId),
    ),

  setCells: memberProcedure
    .input(tabInput.extend({ cells: cellsSchema }))
    .mutation(({ ctx, input }) =>
      setCells(ctx.db, ctx.actor, input.tabId, input.cells),
    ),

  addTab: memberProcedure
    .input(
      workbookInput.extend({
        name: z.string().max(80).optional(),
        cells: cellsSchema.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      addTab(ctx.db, ctx.actor, input.workbookId, input),
    ),

  renameTab: memberProcedure
    .input(tabInput.extend({ name: tabNameSchema }))
    .mutation(({ ctx, input }) =>
      renameTab(ctx.db, ctx.actor, input.tabId, input.name),
    ),

  deleteTab: memberProcedure
    .input(tabInput)
    .mutation(({ ctx, input }) => deleteTab(ctx.db, ctx.actor, input.tabId)),

  moveTab: memberProcedure
    .input(tabInput.extend({ position: z.number().int().min(0).max(100) }))
    .mutation(({ ctx, input }) =>
      moveTab(ctx.db, ctx.actor, input.tabId, input.position),
    ),

  setColWidth: memberProcedure
    .input(
      tabInput.extend({
        col: z
          .number()
          .int()
          .min(0)
          .max(MAX_COLS - 1),
        width: z.number().min(24).max(1200),
      }),
    )
    .mutation(({ ctx, input }) =>
      setColWidth(ctx.db, ctx.actor, input.tabId, input.col, input.width),
    ),

  editLines: memberProcedure
    .input(
      tabInput.extend({
        axis: z.enum(["row", "col"]),
        at: z
          .number()
          .int()
          .min(0)
          .max(MAX_ROWS - 1),
        count: z
          .number()
          .int()
          .min(-1000)
          .max(1000)
          .refine((n) => n !== 0),
      }),
    )
    .mutation(({ ctx, input }) =>
      editLines(ctx.db, ctx.actor, input.tabId, {
        axis: input.axis,
        at: input.at,
        count: input.count,
      }),
    ),
});
