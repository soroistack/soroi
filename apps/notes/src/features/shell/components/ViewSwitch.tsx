import { Link } from "@tanstack/react-router";

const tab =
  "rounded-control text-fg-muted data-[status=active]:bg-raised data-[status=active]:text-fg flex-1 px-3 py-1.5 text-center text-sm font-medium";

// Phones have no sidebar, so this switches between tasks and pages there.
export function ViewSwitch() {
  return (
    <nav className="bg-surface rounded-control flex gap-1 p-1 md:hidden">
      <Link to="/tasks" className={tab}>
        Tasks
      </Link>
      <Link to="/" activeOptions={{ exact: true }} className={tab}>
        Pages
      </Link>
    </nav>
  );
}
