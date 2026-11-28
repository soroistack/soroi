import { describe, expect, it } from "vitest";
import { containerSsh } from "~/features/apps/container-shell";
import { sshLogin } from "~/features/servers/ssh-login";

describe("sshLogin", () => {
  it("logs in as root on the server's address", () => {
    expect(sshLogin("157.180.94.129")).toBe("ssh root@157.180.94.129");
  });

  it("shows a placeholder when the server has no public IP", () => {
    expect(sshLogin(null)).toBe("ssh root@<server-ip>");
  });
});

describe("containerSsh", () => {
  it("opens a shell in the container the agent starts for the deployment", () => {
    expect(
      containerSsh({
        serverIp: "157.180.94.129",
        slug: "plaingit",
        deploymentId: "e06550b2-e903-41ab-926b-686cb5b53e0d",
      }),
    ).toBe("ssh -t root@157.180.94.129 docker exec -it plaingit-e06550b2 sh");
  });
});
