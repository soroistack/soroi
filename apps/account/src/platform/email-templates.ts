import type { Templates } from "@soroi/auth";
import type { EmailBlock } from "@soroi/suite/email";
import { renderEmail } from "@soroi/suite/email";

const email = (app: string, subject: string, body: EmailBlock[]) =>
  renderEmail({ app, subject, body });

// Names of people and workspaces stay out of the subject: anyone can send an invite.
export const emailTemplates: Templates = {
  verifyEmail: ({ appName, url }) =>
    email(appName, `Confirm your e-mail for ${appName}`, [
      "Open the link to confirm your e-mail and sign in. The link works for 24 hours.",
      { button: "Confirm e-mail", url },
    ]),
  resetPassword: ({ appName, url }) =>
    email(appName, `Reset your ${appName} password`, [
      "Open the link to choose a new password. The link works for 1 hour.",
      { button: "Choose a new password", url },
      "If you did not ask for this, ignore this e-mail.",
    ]),
  changeEmail: ({ appName, url }) =>
    email(appName, `Confirm your new e-mail for ${appName}`, [
      "Open the link to use this address for your account. The link works for 24 hours.",
      { button: "Confirm new e-mail", url },
    ]),
  emailChanged: ({ appName, newEmail }) =>
    email(appName, `Your ${appName} e-mail changed`, [
      `Your account now uses ${newEmail}.`,
      "If you did not do this, contact support at once.",
    ]),
  passwordChanged: ({ appName }) =>
    email(appName, `Your ${appName} password changed`, [
      "If you did not do this, reset your password at once.",
    ]),
  accountExists: ({ appName, url }) =>
    email(appName, `You already have a ${appName} account`, [
      "Someone tried to sign up with this e-mail. You can sign in instead.",
      { button: "Sign in", url },
    ]),
  accountLinked: ({ appName, provider }) =>
    email(appName, `A ${provider} account was connected to ${appName}`, [
      `You can now sign in to ${appName} with this ${provider} account.`,
      "If you did not do this, reset your password and remove it in your settings at once.",
    ]),
  tokenCreated: ({ appName, tokenName }) =>
    email(appName, `A new ${appName} API token was created`, [
      `An API token named "${tokenName}" can now act as your account.`,
      "If you did not do this, revoke it in your settings at once.",
    ]),
  invite: ({ appName, url, workspace, invitedBy }) =>
    email(appName, `You are invited to a workspace on ${appName}`, [
      `${invitedBy ?? "Someone"} invited you to the workspace ${workspace}. The invite works for 7 days.`,
      { button: "Accept invite", url },
    ]),
};
