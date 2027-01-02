// What happened after adding someone by e-mail.
export function inviteMessage(invite: "sent" | "email_off", email: string) {
  if (invite === "sent") return `Invite sent to ${email}.`;
  return `Added ${email}. E-mail is not set up yet, so no invite went out. Send it again later.`;
}
