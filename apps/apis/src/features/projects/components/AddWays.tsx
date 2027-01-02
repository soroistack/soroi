import { OwnSite } from "~/features/own-site/components/OwnSite";
import { ConnectAgent } from "~/features/projects/components/ConnectAgent";
import { UploadFile } from "~/features/projects/components/UploadFile";

export function AddWays() {
  return (
    <div className="flex flex-col gap-12">
      <ConnectAgent />
      <UploadFile />
      <OwnSite />
    </div>
  );
}
