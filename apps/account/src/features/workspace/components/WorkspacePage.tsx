import { getRouteApi } from "@tanstack/react-router";
import { DeleteWorkspaceRow } from "~/features/workspace/components/DeleteWorkspaceRow";
import { LeaveWorkspaceRow } from "~/features/workspace/components/LeaveWorkspaceRow";
import { MembersRow } from "~/features/workspace/components/MembersRow";
import { MyColorRow } from "~/features/workspace/components/MyColorRow";
import { MyEmailRow } from "~/features/workspace/components/MyEmailRow";
import { MyNameRow } from "~/features/workspace/components/MyNameRow";
import { TransferOwnershipRow } from "~/features/workspace/components/TransferOwnershipRow";
import { WorkspaceNameRow } from "~/features/workspace/components/WorkspaceNameRow";
import { formatDate } from "~/ui/format-date";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

const route = getRouteApi("/_app/workspace/");

const ROLE_TEXT: Record<string, string> = {
  owner: "Owner. You can rename, transfer and delete the workspace.",
  admin: "Admin. You can rename the workspace and manage people.",
  member: "Member. You can use every app in this workspace.",
};

export function WorkspacePage() {
  const { workspace, role, meId, members, myColor, myName, myEmail } =
    route.useLoaderData();
  const me = members.find((member) => member.id === meId);
  const isOwner = role === "owner";
  return (
    <Page>
      <PageHeader
        title="Workspace"
        description={`${workspace.name} is shared by every Soroi app. The workspace switcher at the top changes it in all of them.`}
      />
      <Section title="Details">
        <WorkspaceNameRow name={workspace.name} canRename={role !== "member"} />
        <SettingRow label="Your role" value={ROLE_TEXT[role] ?? role} />
        <SettingRow label="Created" value={formatDate(workspace.createdAt)} />
      </Section>
      <Section title="People">
        <MyNameRow
          workspaceName={workspace.name}
          own={myName.own}
          account={myName.account}
        />
        <MyEmailRow
          workspaceName={workspace.name}
          picked={myEmail.picked}
          main={myEmail.main}
          extra={myEmail.extra}
        />
        {me ? (
          <MyColorRow
            workspaceName={workspace.name}
            me={me}
            picked={myColor.picked}
            shown={myColor.shown}
          />
        ) : null}
        <MembersRow members={members} />
      </Section>
      {isOwner ? (
        <Section title="Ownership">
          <TransferOwnershipRow
            candidates={members.filter((member) => member.id !== meId)}
          />
        </Section>
      ) : null}
      <Section
        title={isOwner ? "Delete workspace" : "Leave workspace"}
        tone="danger"
      >
        {isOwner ? (
          <DeleteWorkspaceRow
            name={workspace.name}
            memberCount={members.length}
          />
        ) : (
          <LeaveWorkspaceRow name={workspace.name} />
        )}
      </Section>
    </Page>
  );
}
