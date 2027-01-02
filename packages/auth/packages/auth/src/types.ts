import type { Db } from "./db.js";

export type User = {
  id: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  image: string | null;
  hasPassword: boolean;
  createdAt: Date;
};

export type SignInMethod = "password" | "google" | "github" | "email_link" | "dev" | "token";

export type Session = {
  id: string;
  userId: string;
  method: SignInMethod;
  workspaceId: string | null;
  ip: string | null;
  userAgent: string | null;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  /** The verified e-mail that Google or GitHub gave at this sign-in. Null for other methods. */
  providerEmail: string | null;
};

export type CookieOptions = {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax" | "strict";
  path: string;
  maxAge: number;
  domain?: string;
};

/** Connects the package to a framework, so calls do not need the request passed in. */
export interface FrameworkAdapter {
  /** The current request. May be async (Next.js builds it from `headers()`). Return the same object within one request. */
  getRequest(): Request | Promise<Request>;
  /** Return `false` when cookies cannot be set in this context (a Next.js server component). */
  setCookie(name: string, value: string, options: CookieOptions): void | boolean | Promise<void | boolean>;
  /** Throws the framework's redirect. */
  redirect(to: string): never;
  /** The socket address, used when no proxy header gives the client IP. */
  getIP?(): string | null;
}

export type OAuthProviderId = "google" | "github";

export type OAuthMethod = {
  kind: "oauth";
  id: OAuthProviderId;
  clientId: string;
  clientSecret: string;
  scopes?: string[];
  /** Google only. Default "select_account". */
  prompt?: string;
};

export type PasswordMethod = {
  kind: "password";
  /** Users must open the link in a verification e-mail before they can sign in. Default true. */
  verifyEmail: boolean;
  minLength: number;
  /** Verifies hashes from another system (bcrypt, scrypt). Matching passwords are rehashed with argon2id. */
  legacyVerify?: (hash: string, password: string) => boolean | Promise<boolean>;
};

export type Method = OAuthMethod | PasswordMethod;

/** Who may sign up and sign in. A function gets a lower-case e-mail. */
export type Access = "open" | "closed" | ((email: string) => boolean | Promise<boolean>);

export type EmailMessage = { from: string; to: string; subject: string; html: string; text: string };

export type EmailContent = { subject: string; html: string; text: string };

export type TemplateData = {
  appName: string;
  url: string;
  email: string;
  name: string | null;
};

export type InviteTemplateData = TemplateData & { workspace: string; invitedBy: string | null; role: string };

export type SecurityEvent =
  | "new_sign_in"
  | "wrong_codes"
  | "two_factor_on"
  | "two_factor_moved"
  | "two_factor_off"
  | "recovery_code_used"
  | "recovery_codes_changed"
  | "account_unlinked"
  | "account_deleted";

export type SecurityAlertData = Omit<TemplateData, "url"> & {
  event: SecurityEvent;
  ip: string | null;
  userAgent: string | null;
  at: Date;
};

export type Templates = {
  verifyEmail(data: TemplateData): EmailContent;
  resetPassword(data: TemplateData): EmailContent;
  changeEmail(data: TemplateData): EmailContent;
  emailChanged(data: TemplateData & { newEmail: string }): EmailContent;
  emailAdded(data: Omit<TemplateData, "url"> & { newEmail: string }): EmailContent;
  emailRemoved(data: Omit<TemplateData, "url">): EmailContent;
  passwordChanged(data: Omit<TemplateData, "url">): EmailContent;
  accountExists(data: TemplateData): EmailContent;
  accountLinked(data: Omit<TemplateData, "url"> & { provider: string }): EmailContent;
  tokenCreated(data: Omit<TemplateData, "url"> & { tokenName: string }): EmailContent;
  invite(data: InviteTemplateData): EmailContent;
  securityAlert(data: SecurityAlertData): EmailContent;
};

export type EmailConfig = {
  from: string;
  send(message: EmailMessage): Promise<void>;
  templates?: Partial<Templates>;
};

/** App pages. The package never renders a page; it links and redirects to these. */
export type Pages = {
  signIn: string;
  afterSignIn: string;
  afterSignOut: string;
  /** Errors from redirect flows arrive here as `?error=<code>`. Default: `signIn`. */
  error: string;
  /** Where the verify link lands after it signs the user in. Default: `afterSignIn`. */
  verified: string;
  /** The app's "new password" form. The reset e-mail links here with `?token=`. */
  resetPassword: string;
  /** The app's code form for two-factor sign-in. */
  twoFactor: string;
  twoFactorSetup: string;
  /** The app's invite page. The invite e-mail links here with `?token=`. */
  acceptInvite: string;
};

export type WorkspacesConfig<R extends readonly [string, ...string[]]> = {
  /** Highest first. The first role is the owner. */
  roles: R;
  /** Lowest role that may invite, rename and manage members. Default: the second role when there are 3 or more. */
  manage?: R[number];
};

export type AuthConfig = {
  /** The app's public URL, e.g. `https://leads.kaarel.dev`. */
  url: string;
  /** At least 32 characters. Generate one with `openssl rand -base64 32`. */
  secret: string;
  /** A database URL (Bun only) or an adapter: `pg(pool)`, `postgresJs(sql)`, `bunSql(sql)`. */
  db: Db | string;
  methods: Method[];
  appName?: string;
  framework?: FrameworkAdapter;
  access?: Access;
  /**
   * How auth e-mails go out. `false` turns every e-mail flow off: sign-up with verification, password reset,
   * e-mail change and invites answer `email_unavailable`, and notices are not sent.
   * Without it, e-mails print to the console outside production, and the flows are off in production.
   */
  email?: EmailConfig | false;
  pages?: Partial<Pages>;
  /** Postgres schema for the auth tables. Default "auth". */
  schema?: string;
  /** Mount path of `auth.routes`. Default "/auth". */
  basePath?: string;
  /** Default 365 days, at most 400. A session used on a new day gets a full new period. */
  session?: { days?: number };
  /**
   * `domain` shares the session with subdomains, e.g. "soroi.dev" for every app on *.soroi.dev.
   * Apps that share it must also share `db`, `schema` and `cookie.name`.
   */
  cookie?: { name?: string; domain?: string };
  /** Extra origins allowed to call sign-in and other changes (besides `url`). `?next=` may also point to them. */
  trustedOrigins?: string[];
  /** The client IP for rate limits. Default: the last `x-forwarded-for` entry, then `x-real-ip`. */
  ip?: (request: Request) => string | null;
  rateLimit?: boolean;
  /** "auto" applies migrations on first use. Default "auto". */
  migrate?: "auto" | "manual";
  /** Dev only: `/auth/dev` signs in as this e-mail. Ignored in production and on public hosts. */
  devLogin?: string;
  twoFactor?: boolean | { issuer?: string; required?: boolean };
  workspaces?: WorkspacesConfig<readonly [string, ...string[]]>;
  tokens?: boolean | { prefix?: string };
  /** Runs in the same transaction as the user insert. Throw to cancel the sign-up. */
  onUserCreated?: (user: User, tx: Db) => Promise<void>;
};
