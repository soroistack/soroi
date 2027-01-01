import type { EmailConfig, EmailContent, EmailMessage, SecurityEvent, TemplateData, Templates } from "./types.js";

/** Sends through Resend's HTTP API. */
export function resend(apiKey: string | undefined): EmailConfig["send"] {
  return async (message: EmailMessage) => {
    if (!apiKey) throw new Error("@soroi/auth: RESEND_API_KEY is not set");
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(message),
    });
    if (!response.ok) throw new Error(`@soroi/auth: Resend answered ${response.status}: ${await response.text()}`);
  };
}

const CONSOLE = Symbol("consoleEmail");

/** Prints e-mails, links included, to the console. The default outside production. `createAuth` refuses it in production. */
export function consoleEmail(): EmailConfig["send"] {
  const send: EmailConfig["send"] = async (message) => {
    console.info(`\n[@soroi/auth] e-mail to ${message.to}: ${message.subject}\n${message.text}\n`);
  };
  return Object.assign(send, { [CONSOLE]: true });
}

export const isConsoleEmail = (send: EmailConfig["send"]) => CONSOLE in send;

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

function layout(title: string, lines: string[], button?: { label: string; url: string }): EmailContent {
  const html = [
    `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111">`,
    `<h1 style="font-size:20px;margin:0 0 16px">${escape(title)}</h1>`,
    ...lines.map((line) => `<p style="line-height:1.5;margin:0 0 12px">${escape(line)}</p>`),
    button
      ? `<p style="margin:24px 0"><a href="${escape(button.url)}" style="background:#111;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escape(button.label)}</a></p><p style="font-size:12px;color:#666;word-break:break-all">${escape(button.url)}</p>`
      : "",
    `</div>`,
  ].join("");
  const text = [title, "", ...lines, ...(button ? ["", `${button.label}: ${button.url}`] : [])].join("\n");
  return { subject: title, html, text };
}

export const securityTexts: Record<SecurityEvent, { subject: (appName: string) => string; line: string }> = {
  new_sign_in: {
    subject: (appName) => `New sign-in to ${appName}`,
    line: "Your account was opened in a browser it has not been used in before.",
  },
  wrong_codes: {
    subject: (appName) => `Someone tried to sign in to ${appName}`,
    line: "Someone passed the first step of your sign-in, but entered wrong two-factor codes. They did not get in. They may know your password.",
  },
  two_factor_on: {
    subject: (appName) => `Two-factor sign-in is on for ${appName}`,
    line: "An authenticator app was added to your account. Every sign-in now asks for its code.",
  },
  two_factor_moved: {
    subject: (appName) => `Your ${appName} authenticator app changed`,
    line: "Your account now takes codes from a new authenticator app. The old app and the old recovery codes stopped working.",
  },
  two_factor_off: {
    subject: (appName) => `Two-factor sign-in is off for ${appName}`,
    line: "Your account no longer asks for a code at sign-in.",
  },
  recovery_code_used: {
    subject: (appName) => `A ${appName} recovery code was used`,
    line: "One of your recovery codes was used in place of a code from your authenticator app.",
  },
  recovery_codes_changed: {
    subject: (appName) => `New ${appName} recovery codes`,
    line: "New recovery codes were made for your account. The old ones stopped working.",
  },
  account_unlinked: {
    subject: (appName) => `A sign-in method was removed from ${appName}`,
    line: "A Google or GitHub account can no longer sign in to your account.",
  },
  account_deleted: {
    subject: (appName) => `Your ${appName} account was deleted`,
    line: "Your account and the workspaces you owned alone were deleted.",
  },
};

export const defaultTemplates: Templates = {
  verifyEmail: ({ appName, url }) =>
    layout(`Confirm your e-mail for ${appName}`, ["Open the link to confirm your e-mail and sign in.", "The link works for 24 hours."], {
      label: "Confirm e-mail",
      url,
    }),
  resetPassword: ({ appName, url }) =>
    layout(`Reset your ${appName} password`, ["Open the link to choose a new password. The link works for 1 hour.", "If you did not ask for this, ignore this e-mail."], {
      label: "Choose a new password",
      url,
    }),
  changeEmail: ({ appName, url }) =>
    layout(`Confirm your new e-mail for ${appName}`, ["Open the link to use this address for your account. The link works for 24 hours.", "If you did not ask for this, ignore this e-mail."], {
      label: "Confirm new e-mail",
      url,
    }),
  emailChanged: ({ appName, newEmail }) =>
    layout(`Your ${appName} e-mail changed`, [`Your account now uses ${newEmail}.`, "If you did not do this, contact support at once."]),
  emailAdded: ({ appName, newEmail }) =>
    layout(`An e-mail was added to your ${appName} account`, [`${newEmail} now belongs to your account and can sign in with your password.`, "If you did not do this, change your password and remove it in your settings at once."]),
  emailRemoved: ({ appName, email }) =>
    layout(`An e-mail was removed from a ${appName} account`, [`${email} no longer belongs to the account and cannot sign in to it.`, "If you did not do this, contact support at once."]),
  passwordChanged: ({ appName }) =>
    layout(`Your ${appName} password changed`, ["If you did not do this, reset your password at once."]),
  accountExists: ({ appName, url }) =>
    layout(`You already have a ${appName} account`, ["Someone tried to sign up with this e-mail. You can sign in instead."], {
      label: "Sign in",
      url,
    }),
  accountLinked: ({ appName, provider }) =>
    layout(`A ${provider} account was connected to ${appName}`, [`You can now sign in to ${appName} with this ${provider} account.`, "If you did not do this, reset your password and remove it in your settings at once."]),
  tokenCreated: ({ appName, tokenName }) =>
    layout(`A new ${appName} API token was created`, [`An API token named "${tokenName}" can now act as your account.`, "If you did not do this, revoke it in your settings at once."]),
  securityAlert: ({ appName, event, ip, userAgent, at }) =>
    layout(securityTexts[event].subject(appName), [
      securityTexts[event].line,
      [at.toUTCString(), ip ? `IP ${ip}` : "", userAgent ?? ""].filter(Boolean).join(", "),
      "If this was not you, reset your password at once.",
    ]),
  // User-written text (workspace and inviter names) stays out of the subject line.
  invite: ({ appName, url, workspace, invitedBy }) =>
    layout(`You are invited to a workspace on ${appName}`, [`${invitedBy ?? "Someone"} invited you to the workspace ${workspace}. The invite works for 7 days.`], {
      label: "Accept invite",
      url,
    }),
};

export type { TemplateData };
