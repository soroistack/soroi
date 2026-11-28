import { describe, expect, it, vi } from "vitest";
import { withHashedOAuthTokens } from "~/features/accounts/server/hashed-oauth-tokens";
import { hashToken } from "~/platform/encryption";

type AdapterFactory = Parameters<typeof withHashedOAuthTokens>[0];

function fakeFactory() {
  const adapter = {
    create: vi.fn((args: { data: unknown }) => Promise.resolve(args.data)),
    findOne: vi.fn(() => Promise.resolve(null)),
    findMany: vi.fn(() => Promise.resolve([])),
    count: vi.fn(() => Promise.resolve(0)),
    update: vi.fn(() => Promise.resolve(null)),
    updateMany: vi.fn(() => Promise.resolve(0)),
    delete: vi.fn(() => Promise.resolve()),
    deleteMany: vi.fn(() => Promise.resolve(0)),
    transaction: vi.fn((callback: (trx: unknown) => unknown) =>
      Promise.resolve(callback(adapter)),
    ),
  };
  // A partial fake: the wrapper only calls the methods above.
  const factory = (() => adapter) as unknown as AdapterFactory;
  return { adapter, factory };
}

describe("withHashedOAuthTokens", () => {
  it("stores OAuth tokens as hashes and looks them up by hash", async () => {
    const { adapter, factory } = fakeFactory();
    const wrapped = withHashedOAuthTokens(factory)({});

    await wrapped.create({
      model: "oauthAccessToken",
      data: { accessToken: "plain-a", refreshToken: "plain-r", userId: "u1" },
    });
    expect(adapter.create).toHaveBeenCalledWith({
      model: "oauthAccessToken",
      data: {
        accessToken: hashToken("plain-a"),
        refreshToken: hashToken("plain-r"),
        userId: "u1",
      },
    });

    await wrapped.findOne({
      model: "oauthAccessToken",
      where: [{ field: "refreshToken", value: "plain-r" }],
    });
    expect(adapter.findOne).toHaveBeenCalledWith({
      model: "oauthAccessToken",
      where: [{ field: "refreshToken", value: hashToken("plain-r") }],
    });
  });

  it("leaves other models and fields alone", async () => {
    const { adapter, factory } = fakeFactory();
    const wrapped = withHashedOAuthTokens(factory)({});

    await wrapped.findOne({
      model: "session",
      where: [{ field: "token", value: "session-token" }],
    });
    await wrapped.findOne({
      model: "oauthAccessToken",
      where: [{ field: "clientId", value: "client-1" }],
    });
    expect(adapter.findOne).toHaveBeenNthCalledWith(1, {
      model: "session",
      where: [{ field: "token", value: "session-token" }],
    });
    expect(adapter.findOne).toHaveBeenNthCalledWith(2, {
      model: "oauthAccessToken",
      where: [{ field: "clientId", value: "client-1" }],
    });
  });

  it("hashes inside transactions too", async () => {
    const { adapter, factory } = fakeFactory();
    const wrapped = withHashedOAuthTokens(factory)({});

    await wrapped.transaction(async (trx) =>
      trx.create({ model: "oauthAccessToken", data: { accessToken: "t" } }),
    );
    expect(adapter.create).toHaveBeenCalledWith({
      model: "oauthAccessToken",
      data: { accessToken: hashToken("t") },
    });
  });
});
