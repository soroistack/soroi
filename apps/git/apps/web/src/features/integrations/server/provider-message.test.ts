import { expect, test } from "vitest";
import { providerMessage } from "~/features/integrations/server/provider-message";

test("reads GitHub's and GitLab's refusals", () => {
  expect(providerMessage({ message: "Pull Request is not mergeable" })).toBe(
    "Pull Request is not mergeable",
  );
  expect(
    providerMessage({
      message: "Unprocessable Entity",
      errors: ["Can not approve your own pull request"],
    }),
  ).toBe("Can not approve your own pull request");
  expect(
    providerMessage({
      message: "Validation Failed",
      errors: [
        {
          resource: "PullRequest",
          code: "custom",
          message: "A pull request already exists",
        },
      ],
    }),
  ).toBe("A pull request already exists");
  expect(
    providerMessage({ message: ["Another open merge request already exists"] }),
  ).toBe("Another open merge request already exists");
  expect(providerMessage({ message: { source_branch: ["is invalid"] } })).toBe(
    "source_branch is invalid",
  );
  expect(providerMessage({ error: "insufficient_scope" })).toBe(
    "insufficient_scope",
  );
  expect(providerMessage(null)).toBe("");
});
