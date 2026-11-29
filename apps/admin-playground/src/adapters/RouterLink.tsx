import type { AdminLinkComponentProps } from "@soroi/admin-ui";
import { Link } from "@tanstack/react-router";

// The adapter an app passes to AdminProvider, so package links use the app's router.
export function RouterLink({ href, ...props }: AdminLinkComponentProps) {
  return <Link to={href} {...props} />;
}
