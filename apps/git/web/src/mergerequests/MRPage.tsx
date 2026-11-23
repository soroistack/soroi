import type { PageOf } from "../app/types";
import { MRChanges } from "./MRChanges";
import { MRCommits } from "./MRCommits";
import { MRConversation } from "./MRConversation";
import { MRHeader } from "./MRHeader";
import { MRTabs } from "./MRTabs";

export function MRPage({ page }: { page: PageOf<"mergeRequest"> }) {
  const { tab } = page.data;
  return (
    <div>
      <MRHeader repo={page.repo} mr={page.data.mergeRequest} />
      <MRTabs page={page} />
      <div className="mt-5">
        {tab === "conversation" && <MRConversation page={page} />}
        {tab === "commits" && <MRCommits page={page} />}
        {tab === "changes" && <MRChanges page={page} />}
      </div>
    </div>
  );
}
