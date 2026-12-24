import type { Templates } from "@soroi/auth";
import type { EmailBlock } from "@soroi/suite/email";
import { renderEmail } from "@soroi/suite/email";

const email = (subject: string, mark: string, body: EmailBlock[]) =>
  renderEmail({ app: "Soroi", subject, mark, body });

// Names of people and workspaces stay out of the subject: anyone can send an invite.
export const emailTemplates: Templates = {
  verifyEmail: ({ appName, url }) =>
    email(`Confirm your e-mail for ${appName}`, "e-mail", [
      "Open the link to confirm your e-mail and sign in. The link works for 24 hours.",
      { button: "Confirm e-mail", url },
    ]),
  resetPassword: ({ appName, url }) =>
    email(`Reset your ${appName} password`, "password", [
      "Open the link to choose a new password. The link works for 1 hour.",
      { button: "Choose a new password", url },
      "If you did not ask for this, ignore this e-mail.",
    ]),
  changeEmail: ({ appName, url }) =>
    email(`Confirm your new e-mail for ${appName}`, "new e-mail", [
      "Open the link to use this address for your account. The link works for 24 hours.",
      { button: "Confirm new e-mail", url },
      "If you did not ask for this, ignore this e-mail.",
    ]),
  emailChanged: ({ appName, newEmail }) =>
    email(`Your ${appName} e-mail changed`, "e-mail", [
      `Your account now uses ${newEmail}.`,
      "If you did not do this, contact support at once.",
    ]),
  emailAdded: ({ appName, newEmail }) =>
    email(`An e-mail was added to your ${appName} account`, "added", [
      `${newEmail} now belongs to your account and can sign in with your password.`,
      "If you did not do this, change your password and remove it in your settings at once.",
    ]),
  emailRemoved: ({ appName, email: removed }) =>
    email(`An e-mail was removed from a ${appName} account`, "removed", [
      `${removed} no longer belongs to the account and cannot sign in to it.`,
      "If you did not do this, contact support at once.",
    ]),
  passwordChanged: ({ appName }) =>
    email(`Your ${appName} password changed`, "password", [
      "If you did not do this, reset your password at once.",
    ]),
  accountExists: ({ appName, url }) =>
    email(`You already have a ${appName} account`, "account", [
      "Someone tried to sign up with this e-mail. You can sign in instead.",
      { button: "Sign in", url },
    ]),
  accountLinked: ({ appName, provider }) =>
    email(
      `A ${provider} account was connected to ${appName}`,
      `${provider} account`,
      [
        `You can now sign in to ${appName} with this ${provider} account.`,
        "If you did not do this, reset your password and remove it in your settings at once.",
      ],
    ),
  tokenCreated: ({ appName, tokenName }) =>
    email(`A new ${appName} API token was created`, "API token", [
      `An API token named "${tokenName}" can now act as your account.`,
      "If you did not do this, revoke it in your settings at once.",
    ]),
  invite: ({ appName, url, workspace, invitedBy }) =>
    email(`You are invited to a workspace on ${appName}`, "workspace", [
      `${invitedBy ?? "Someone"} invited you to the workspace ${workspace}. The invite works for 7 days.`,
      { button: "Accept invite", url },
    ]),
};
