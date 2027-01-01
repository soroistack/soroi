export const authErrors = [
  "invalid_input",
  "invalid_email",
  "weak_password",
  "password_too_long",
  "invalid_credentials",
  "email_not_verified",
  "email_taken",
  "signup_closed",
  "access_denied",
  "rate_limited",
  "forbidden_origin",
  "not_signed_in",
  "reauth_required",
  "invalid_token",
  "link_expired",
  "oauth_failed",
  "oauth_denied",
  "oauth_email_unverified",
  "account_linked_elsewhere",
  "last_sign_in_method",
  "method_disabled",
  "invalid_code",
  "two_factor_not_enabled",
  "two_factor_already_enabled",
  "two_factor_required",
  "challenge_expired",
  "not_found",
  "forbidden",
  "already_member",
  "invite_email_mismatch",
  "owner_cannot_leave",
  "transfer_ownership_first",
  "email_unavailable",
  "main_email",
] as const;

export type AuthError = (typeof authErrors)[number];

export type Ok<T extends object = {}> = { ok: true } & T;
export type Fail<E extends AuthError = AuthError> = { ok: false; error: E };
export type Result<T extends object, E extends AuthError> = Ok<T> | Fail<E>;

/** Thrown by `require*` helpers and caught by the result-returning functions. */
export class AuthException extends Error {
  constructor(public readonly code: AuthError) {
    super(code);
    this.name = "AuthException";
  }
}

/** A mistake in the app's auth config. Not shown to end users. */
export class AuthConfigError extends Error {
  constructor(message: string) {
    super(`@soroi/auth: ${message}`);
    this.name = "AuthConfigError";
  }
}

export const fail = <E extends AuthError>(error: E): Fail<E> => ({ ok: false, error });

export const isAuthError = (value: unknown): value is AuthError =>
  typeof value === "string" && (authErrors as readonly string[]).includes(value);

export const messages: { en: Record<AuthError, string> } = {
  en: {
    invalid_input: "Check the form and try again.",
    invalid_email: "Enter a valid e-mail address.",
    weak_password: "The password is too short.",
    password_too_long: "The password is too long.",
    invalid_credentials: "Wrong e-mail or password.",
    email_not_verified: "Confirm your e-mail first. We sent you a new link.",
    email_taken: "An account with this e-mail already exists.",
    signup_closed: "Sign-up is closed.",
    access_denied: "This account has no access.",
    rate_limited: "Too many attempts. Try again in a few minutes.",
    forbidden_origin: "The request came from another site.",
    not_signed_in: "Sign in to continue.",
    reauth_required: "Confirm it is you: enter your password or sign in again.",
    invalid_token: "The link is not valid.",
    link_expired: "The link has expired. Ask for a new one.",
    oauth_failed: "The sign-in did not work. Try again.",
    oauth_denied: "The sign-in was cancelled.",
    oauth_email_unverified: "Your e-mail at this provider is not verified.",
    account_linked_elsewhere: "This account is already linked to another user.",
    last_sign_in_method: "Add another sign-in method first.",
    method_disabled: "This sign-in method is not enabled.",
    invalid_code: "The code is not correct.",
    two_factor_not_enabled: "Two-factor sign-in is not on.",
    two_factor_already_enabled: "Two-factor sign-in is already on.",
    two_factor_required: "Two-factor sign-in cannot be turned off here.",
    challenge_expired: "The sign-in expired. Sign in again.",
    not_found: "Not found.",
    forbidden: "You do not have permission to do this.",
    already_member: "This person is already a member.",
    invite_email_mismatch: "This invite is for another e-mail address.",
    owner_cannot_leave: "Transfer the ownership before you leave.",
    transfer_ownership_first: "Transfer or delete your workspaces first.",
    email_unavailable: "E-mail is not set up here yet, so this does not work. Ask the owner.",
    main_email: "This is your main e-mail. Make another one the main e-mail first.",
  },
};
