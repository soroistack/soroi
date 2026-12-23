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
    case "access.grant":
      return `gave ${subject} access to ${project}`;
    case "access.change":
      return `changed the access of ${subject} to ${project}`;
    case "access.revoke":
      return `ended the access of ${subject} to ${project}`;
    case "person.revoke":
      return `revoked all access of ${subject}`;
    case "share.create":
      return `made a share link for an item in ${project}`;
    case "share.open":
      return `opened a share link for an item in ${project}`;
    case "share.delete":
      return `ended a share link for an item in ${project}`;
    case "vault.create":
      return `created the vault ${project}`;
    case "vault.rotate":
      return `made a new key for ${project}`;
    case "vault.key_grant":
      return `gave ${subject} the key of ${project}`;
    case "item.create":
      return `added an item to ${project}`;
    case "item.update":
      return `changed an item in ${project}`;
    case "item.delete":
      return `moved an item in ${project} to the trash`;
    case "item.restore":
      return `restored an item in ${project}`;
    case "item.reveal":
      return `revealed an item in ${project}`;
    case "item.copy":
      return `copied an item in ${project}`;
    case "item.keep":
      return `kept an item in ${project} after ${subject} lost access`;
  }
}
