import { createServerFn } from "@tanstack/react-start";
import { cloneUrls } from "~/features/repos/server/clone-urls";
import { env } from "~/platform/env";
import { platformName } from "~/platform/platform-name";

// The landing page's facts about this instance: where to download it and how to push to it.
export const getLanding = createServerFn({ method: "GET" }).handler(() => {
  const example = cloneUrls("you", "project");
  return {
    baseUrl: env.PLAINGIT_URL,
    sourceUrl: env.PLAINGIT_SOURCE_URL,
    sshExample: example.ssh || example.http,
    // gitd serves its own binary here.
    binary: {
      url: "/download/plaingit",
      platform: platformName(),
      size: env.PLAINGIT_BINARY_SIZE,
    },
  };
});
