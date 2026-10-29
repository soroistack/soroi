// Turns a better-auth client error into a short sentence for the form.
export function authErrorMessage(error: {
  status: number;
  code?: string | undefined;
  message?: string | undefined;
}) {
  if (error.status === 429)
    return "Too many attempts. Wait a minute and try again.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "The email or password is wrong.";
    case "EMAIL_NOT_VERIFIED":
      return "Confirm your email first. We sent you a new link.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Sign in instead.";
    case "INVALID_PASSWORD":
      return "The current password is wrong.";
    case "INVALID_TOKEN":
      return "This link is invalid or has expired. Ask for a new one.";
    case "CREDENTIAL_ACCOUNT_NOT_FOUND":
      return "Your account has no password. You signed up with GitHub or Google.";
    default:
      return error.message ?? "Something went wrong. Try again.";
  }
}
