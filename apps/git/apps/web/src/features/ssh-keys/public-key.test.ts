import { describe, expect, test } from "vitest";
import { parsePublicKey } from "~/features/ssh-keys/public-key";

// Made with `ssh-keygen -t ed25519 -C laptop`. `ssh-keygen -l` prints the fingerprint below.
const ed25519 =
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILcS4yiiqQxtt6GY4HHMI9xuyjCTtS9GU+s265Y4D2/j laptop";

describe("parsePublicKey", () => {
  test("reads the type, comment and SHA256 fingerprint", () => {
    const key = parsePublicKey(ed25519);
    expect(key?.type).toBe("ssh-ed25519");
    expect(key?.comment).toBe("laptop");
    expect(key?.fingerprint).toBe(
      "SHA256:+G6pCmz8VuWKrbRK0US4A1+8f48YMpN5oU+i7t92dyY",
    );
    expect(key?.authorized).toBe(ed25519.replace(" laptop", ""));
  });

  test("refuses text that is not a key", () => {
    expect(parsePublicKey("not a key")).toBeNull();
    expect(parsePublicKey("ssh-ed25519 AAAA")).toBeNull();
    // The type inside the blob must match the type in front.
    expect(
      parsePublicKey(ed25519.replace("ssh-ed25519", "ssh-rsa")),
    ).toBeNull();
  });
});
