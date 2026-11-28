import * as accessTokens from "~/features/access-tokens/server/schema";
import * as ingest from "~/features/ingest/server/schema";
import * as sites from "~/features/sites/server/schema";

// Collects the feature tables. Nothing else belongs here.
export const schema = { ...accessTokens, ...sites, ...ingest };
