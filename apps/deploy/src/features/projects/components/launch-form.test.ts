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
});
