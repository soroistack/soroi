import { decimalHours, formatHours } from "~/features/clock/duration";
import { ProjectDot } from "~/features/projects/components/ProjectDot";
import { useProjects } from "~/features/projects/components/use-projects";

export function HoursTable({
  heading,
  rows,
  totalMs,
}: {
  heading: string;
  rows: { key: string; name: string; projectId?: string | null; ms: number }[];
  totalMs: number;
}) {
  const { projectOf } = useProjects();
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-line text-fg-subtle text-caption border-b text-left">
          <th className="px-4 py-2.5 font-medium">{heading}</th>
          <th className="px-4 py-2.5 text-right font-medium">h:mm</th>
          <th className="px-4 py-2.5 text-right font-medium">Hours</th>
        </tr>
      </thead>
      <tbody className="divide-line divide-y">
        {rows.map((row) => (
          <tr key={row.key}>
            <td className="px-4 py-2.5">
              <span className="flex items-center gap-2">
                {row.projectId !== undefined ? (
                  <ProjectDot color={projectOf(row.projectId)?.color} />
                ) : null}
                {row.name}
              </span>
            </td>
            <td className="text-fg-muted px-4 py-2.5 text-right font-mono tabular-nums">
              {formatHours(row.ms)}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
              {decimalHours(row.ms)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-line-strong border-t font-medium">
          <td className="px-4 py-2.5">Total</td>
          <td className="text-fg-muted px-4 py-2.5 text-right font-mono tabular-nums">
            {formatHours(totalMs)}
          </td>
          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
            {decimalHours(totalMs)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
