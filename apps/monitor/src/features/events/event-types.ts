// The event model, as stored and shown. The SDKs send the same shape (see protocol.ts).

export type EventLevel = "fatal" | "error" | "warning" | "info";

export type SourceContext = {
  pre: string[];
  line: string;
  post: string[];
};

export type StackFrame = {
  file: string;
  function: string | null;
  line: number | null;
  column: number | null;
  inApp: boolean;
  context: SourceContext | null;
};

export type ExceptionInfo = {
  type: string;
  message: string;
  // Newest call first: the frame that threw is frames[0].
  frames: StackFrame[];
};

export type RequestInfo = {
  method: string;
  url: string;
  headers?: Record<string, string>;
};

export type Breadcrumb = {
  timestamp: string;
  category: string;
  message: string;
  level?: EventLevel;
};

export type EventUser = {
  id?: string;
  email?: string;
  ipAddress?: string;
};

export type NormalizedEvent = {
  eventId: string;
  platform: string;
  sdk: string | null;
  level: EventLevel;
  timestamp: Date;
  release: string | null;
  environment: string | null;
  // Shown when there is no exception, e.g. captureMessage("Payment webhook retried").
  message: string | null;
  exception: ExceptionInfo | null;
  request: RequestInfo | null;
  user: EventUser | null;
  tags: Record<string, string>;
  breadcrumbs: Breadcrumb[];
};
