import * as documents from "~/features/documents/server/schema";
import * as files from "~/features/files/server/schema";

export * from "~/features/documents/server/schema";
export * from "~/features/files/server/schema";

export const schema = { ...files, ...documents };
