import { describe, expect, it } from "vitest";

import {
  appAddressOf,
  appNetworkName,
  ensureAppNetwork,
  parseNetworkSubnets,
  parseRouteDestinations,
  removeAppNetwork,
} from "./app-network";
import { createHostTestContext } from "./host-test-context";

describe("app networks", () => {
  it("names each app's network after its slug", () => {
    expect(appNetworkName("shop")).toBe("dokkr-app-shop");
  });

  it("reads the address on the app's network, or on the shared network for an old container", () => {
    expect(
      appAddressOf({
        "dokkr-app-shop": { IPAddress: "172.20.0.2" },
      }),
    ).toBe("172.20.0.2");
    expect(appAddressOf({ dokkr: { IPAddress: "172.18.0.5" } })).toBe(
      "172.18.0.5",
    );
    // A stopped container has an empty address, and other networks never count.
    expect(appAddressOf({ "dokkr-app-shop": { IPAddress: "" } })).toBeNull();
    expect(appAddressOf({ bridge: { IPAddress: "172.17.0.2" } })).toBeNull();
    expect(appAddressOf(null)).toBeNull();
  });

  it("parses the subnets of several networks, one JSON line each", () => {
    expect(
      parseNetworkSubnets(
        '[{"Subnet":"172.17.0.0/16","Gateway":"172.17.0.1"}]\nnull\n[]\n[{"Subnet":"172.20.0.0/24"},{"Subnet":"bad"}]\n',
      ),
    ).toEqual(["172.17.0.0/16", "172.20.0.0/24"]);
  });

  it("reads host routes, with a single address as a /32", () => {
    expect(
      parseRouteDestinations(
        '[{"dst":"default","gateway":"172.31.1.1"},{"dst":"10.0.0.0/16"},{"dst":"172.31.1.1"}]',
      ),
    ).toEqual(["10.0.0.0/16", "172.31.1.1/32"]);
    expect(parseRouteDestinations('{"not":"a list"}')).toEqual([]);
  });

  it("skips subnets that overlap a host route, such as a private network", async () => {
    const host = createHostTestContext({
      respond: (call) => {
        if (call.args[0] === "network" && call.args[1] === "inspect") {
          return call.args.length === 3 ? { code: 1 } : { stdout: "null\n" };
        }
        if (call.args[0] === "network" && call.args[1] === "ls") {
          return { stdout: "aaa\n" };
        }
        if (call.command === "ip") {
          return { stdout: '[{"dst":"172.20.0.0/23"}]' };
        }
        return undefined;
      },
    });
    expect(await ensureAppNetwork(host.ctx, "shop")).toEqual({
      name: "dokkr-app-shop",
      created: true,
    });
    expect(host.lines().at(-1)).toBe(
      "docker network create --driver bridge --subnet 172.20.2.0/24 --label dokkr.app-network=shop dokkr-app-shop",
    );
  });

  it("keeps an existing network", async () => {
    const host = createHostTestContext();
    expect(await ensureAppNetwork(host.ctx, "shop")).toEqual({
      name: "dokkr-app-shop",
      created: false,
    });
    expect(host.lines()).toEqual(["docker network inspect dokkr-app-shop"]);
  });

  it("takes Postgres off the network before it removes it, and skips a missing one", async () => {
    const host = createHostTestContext();
    await removeAppNetwork(host.ctx, "shop");
    expect(host.lines()).toEqual([
      "docker network inspect dokkr-app-shop",
      "docker network disconnect --force dokkr-app-shop dokkr-postgres",
      "docker network rm dokkr-app-shop",
    ]);
    const missing = createHostTestContext({
      respond: () => ({ code: 1 }),
    });
    await removeAppNetwork(missing.ctx, "shop");
    expect(missing.lines()).toEqual(["docker network inspect dokkr-app-shop"]);
  });
});
