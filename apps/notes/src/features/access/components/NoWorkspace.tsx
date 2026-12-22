import { buttonVariants, PageHeader } from "@soroi/ui";
import { accountUrl } from "~/platform/account-links";

// A person who only has pages shared with them. Own pages need a workspace from Soroi Account.
export function NoWorkspace() {
  return (
    <PageHeader
      title="Pages"
      description="You see the pages people shared with you. Make a workspace to write your own pages."
      actions={
        <a href={accountUrl("/welcome")} className={buttonVariants()}>
          Make a workspace
        </a>
      }
    />
  );
}
