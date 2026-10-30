import { describe, expect, it } from "vitest";
import {
  INITIAL_LAUNCH_FORM,
  prefilledLaunchForm,
} from "~/features/projects/components/launch-form";

describe("prefilledLaunchForm", () => {
  it("keeps the defaults without start values", () => {
    expect(prefilledLaunchForm({})).toEqual(INITIAL_LAUNCH_FORM);
  });

  it("turns the domain on when one is given", () => {
    expect(
      prefilledLaunchForm({
        name: "combobulator",
        database: false,
        domain: "combobulator.app",
      }),
    ).toEqual({
      ...INITIAL_LAUNCH_FORM,
      name: "combobulator",
      database: false,
      domainOn: true,
      domain: "combobulator.app",
    });
  });

  it("sends a shared database only with an app, and keeps true and false working", async () => {
    const { toSetupInput } =
      await import("~/features/projects/components/launch-form");
    const base = { ...INITIAL_LAUNCH_FORM, name: "shop" };
    expect(toSetupInput(base, "fsn1").database).toBe("dedicated");
    expect(
      toSetupInput(
        {
          ...base,
          appOn: true,
          app: { connectionId: "c", repo: "acme/shop", branch: "main" },
        },
        "fsn1",
      ).database,
    ).toBe("shared");
    expect(toSetupInput({ ...base, database: false }, "fsn1").database).toBe(
      "none",
    );
  });
});
