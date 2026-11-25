import { expect, test } from "vitest";
import { bearerToken } from "~/features/access-tokens/access-tokens";

test("bearerToken reads the Authorization header", () => {
  expect(bearerToken(new Headers({ authorization: "Bearer glc_abc" }))).toBe(
    "glc_abc",
  );
  expect(bearerToken(new Headers({ authorization: "bearer glc_abc " }))).toBe(
    "glc_abc",
  );
  expect(bearerToken(new Headers({ authorization: "Basic xyz" }))).toBeNull();
  expect(bearerToken(new Headers())).toBeNull();
});
