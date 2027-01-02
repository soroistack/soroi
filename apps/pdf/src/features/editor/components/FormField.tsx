import type { FieldValue } from "~/features/editing/edit-plan";
import type { Annotation, Box } from "~/features/editor/form-annotations";
import { useState } from "react";
import { useEditor } from "~/features/editor/editor-context";
import { initialValue } from "~/features/editor/form-annotations";

// One form field of the PDF as an input. Its value goes into the plan and is written on save.
export function FormField({
  annotation,
  box,
}: {
  annotation: Annotation;
  box: Box;
}) {
  const { plan, change, tool } = useEditor();
  const name = annotation.fieldName!;
  const value =
    name in plan.fields ? plan.fields[name]! : initialValue(annotation);
  const [draft, setDraft] = useState<string | null>(null);
  const set = (next: FieldValue) =>
    change((current) => ({
      ...current,
      fields: { ...current.fields, [name]: next },
    }));
  const fontSize = Math.max(8, Math.min(box.height * 0.62, 18));
  const style = { ...box, fontSize };
  const className =
    "absolute z-10 bg-sky-100/60 text-black scheme-light outline-none focus:bg-sky-100/90 disabled:bg-transparent";
  const disabled =
    annotation.readOnly || (tool !== "select" && tool !== "highlight");

  if (annotation.fieldType === "Btn" && annotation.checkBox)
    return (
      <input
        data-overlay
        type="checkbox"
        aria-label={name}
        checked={value === true}
        disabled={disabled}
        onChange={(event) => set(event.target.checked)}
        className={`${className} accent-black`}
        style={style}
      />
    );
  if (annotation.fieldType === "Btn" && annotation.radioButton)
    return (
      <input
        data-overlay
        type="radio"
        name={name}
        aria-label={`${name}: ${annotation.buttonValue}`}
        checked={value === annotation.buttonValue}
        disabled={disabled}
        onChange={() => set(annotation.buttonValue ?? "")}
        className={`${className} accent-black`}
        style={style}
      />
    );
  if (annotation.fieldType === "Ch")
    return (
      <select
        data-overlay
        aria-label={name}
        multiple={annotation.multiSelect}
        value={value as string | string[]}
        disabled={disabled}
        onChange={(event) =>
          set(
            annotation.multiSelect
              ? [...event.target.selectedOptions].map((option) => option.value)
              : event.target.value,
          )
        }
        className={`${className} appearance-auto`}
        style={style}
      >
        {(annotation.options ?? []).map((option) => (
          <option
            key={option.exportValue}
            value={option.exportValue}
            className="bg-white text-black"
          >
            {option.displayValue}
          </option>
        ))}
      </select>
    );
  if (annotation.fieldType !== "Tx") return null;
  const text = draft ?? String(value);
  const commit = () => {
    if (draft !== null && draft !== String(value)) set(draft);
    setDraft(null);
  };
  const props = {
    "data-overlay": true,
    "aria-label": name,
    value: text,
    disabled,
    maxLength: annotation.maxLen || undefined,
    onBlur: commit,
    className: `${className} px-0.5`,
    style,
  };
  return annotation.multiLine ? (
    <textarea
      {...props}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => event.stopPropagation()}
      className={`${props.className} resize-none leading-tight`}
    />
  ) : (
    <input
      {...props}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}
