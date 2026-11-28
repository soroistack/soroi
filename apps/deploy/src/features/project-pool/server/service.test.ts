import type {
  getProject,
  listProjects,
} from "~/features/project-pool/server/service";
import { describe, expectTypeOf, it } from "vitest";

// Type-level guard: the token column must never be part of what the console reads.
describe("project read shapes", () => {
  it("leave out the encrypted token", () => {
    type Listed = Awaited<ReturnType<typeof listProjects>>[number];
    type Detail = NonNullable<Awaited<ReturnType<typeof getProject>>>;
    expectTypeOf<Listed>().not.toHaveProperty("encryptedToken");
    expectTypeOf<Detail>().not.toHaveProperty("encryptedToken");
  });
});
