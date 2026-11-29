import type { AdminLinkComponentProps } from "./admin-context";
import { useAdmin } from "./admin-context";

export function AdminLink(props: AdminLinkComponentProps) {
  const { linkComponent: LinkComponent } = useAdmin();
  if (LinkComponent) return <LinkComponent {...props} />;
  const { href, children, ...rest } = props;
  return (
    <a href={href} {...rest}>
      {children}
    </a>
  );
}
