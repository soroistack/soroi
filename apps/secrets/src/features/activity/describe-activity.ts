import type { ActivityEntry } from "~/features/activity/activity-types";
import { personName } from "~/ui/person-name";

type Entry = Pick<
  ActivityEntry,
  "action" | "label" | "projectName" | "subjectName" | "subjectEmail"
>;

// One sentence per event, after the actor's name.
export function describeActivity(entry: Entry) {
  const label = entry.label ?? "a deleted item";
  const project = entry.projectName ?? entry.label ?? "a deleted project";
  const subject = personName({
    name: entry.subjectName,
    email: entry.subjectEmail,
  });
  switch (entry.action) {
    case "project.create":
      return `created the project ${label}`;
    case "project.rename":
      return `renamed the project to ${label}`;
    case "project.delete":
      return `deleted the project ${label}`;
    case "secret.create":
      return `added ${label}`;
    case "secret.update":
      return `changed ${label}`;
    case "secret.delete":
      return `deleted ${label}`;
    case "secret.reveal":
      return `revealed ${label}`;
    case "secret.copy":
      return `copied ${label}`;
    case "secret.agent_reveal":
      return `revealed ${label} to an AI agent`;
    case "secret.export":
      return `exported ${label} to a CSV file`;
    case "access.grant":
      return `gave ${subject} access to ${project}`;
    case "access.change":
      return `changed the access of ${subject} to ${project}`;
    case "access.revoke":
      return `ended the access of ${subject} to ${project}`;
    case "person.revoke":
      return `revoked all access of ${subject}`;
    case "rotation.dismiss":
      return `kept ${label} after ${subject} lost access`;
    case "share.create":
      return `made a share link for ${label}`;
    case "share.open":
      return `opened the share link for ${label}`;
    case "share.delete":
      return `ended the share link for ${label}`;
  }
}
