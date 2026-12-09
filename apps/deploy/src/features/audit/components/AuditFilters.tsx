import type { AuditFilter } from "~/features/audit/components/audit-display";
import { X } from "lucide-react";
import { AUDIT_EVENT_TYPES, AUDIT_SUBJECT_TYPES } from "~/features/audit/audit";
import {
  eventLabel,
  subjectLabel,
} from "~/features/audit/components/audit-display";
import { useT } from "~/features/i18n/use-t";
import { Badge } from "~/ui/Badge";
import { Field } from "~/ui/Field";
import { Select } from "~/ui/Select";

const ALL = "all";

interface AuditFiltersProps {
  filter: AuditFilter;
  onFilterChange: (filter: AuditFilter) => void;
}

export function AuditFilters({ filter, onFilterChange }: AuditFiltersProps) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <Field label={t("audit.auditFilters.event")} className="sm:w-56">
        <Select
          items={[
            { value: ALL, label: t("audit.auditFilters.allEvents") },
            ...AUDIT_EVENT_TYPES.map((type) => ({
              value: type,
              label: eventLabel(type),
            })),
          ]}
          value={filter.type ?? ALL}
          onValueChange={(value) =>
            onFilterChange({
              ...filter,
              type: value === ALL ? undefined : value,
            })
          }
        />
      </Field>
      <Field label={t("audit.auditFilters.subject")} className="sm:w-48">
        <Select
          items={[
            { value: ALL, label: t("audit.auditFilters.allSubjects") },
            ...AUDIT_SUBJECT_TYPES.map((type) => ({
              value: type,
              label: subjectLabel(type),
            })),
          ]}
          value={filter.subjectType ?? ALL}
          onValueChange={(value) =>
            onFilterChange({
              ...filter,
              subjectType: value === ALL ? undefined : value,
              subjectId: undefined,
            })
          }
        />
      </Field>
      {filter.subjectId ? (
        <Badge mono className="h-10 self-start sm:self-end">
          {filter.subjectId}
          <button
            type="button"
            aria-label={t("audit.auditFilters.clearSubjectFilter")}
            onClick={() => onFilterChange({ ...filter, subjectId: undefined })}
            className="text-fg-subtle hover:text-fg cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </Badge>
      ) : null}
    </div>
  );
}
