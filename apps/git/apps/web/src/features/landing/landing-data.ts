import { createServerFn } from "@tanstack/react-start";
import { cloneUrls } from "~/features/repos/server/clone-urls";

// The landing page's facts about this instance: how to push to it.
export const getLanding = createServerFn({ method: "GET" }).handler(() => {
  const example = cloneUrls("you", "project");
  return { sshExample: example.ssh || example.http };
});
