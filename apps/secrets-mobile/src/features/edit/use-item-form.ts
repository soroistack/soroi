import type {
  FieldType,
  ItemData,
  ItemField,
  ItemKind,
} from "@soroi/secrets-crypto";
import { useState } from "react";
import { blankItem, newFieldId } from "~/features/items/item";

/** Form state for a new or changed item. Keys this app does not know stay in `original` and go back unchanged. */
export function useItemForm(original: ItemData | null) {
  const [kind, setKindState] = useState<ItemKind>(original?.kind ?? "login");
  const [name, setName] = useState(original?.name ?? "");
  const [username, setUsername] = useState(original?.username ?? "");
  const [urls, setUrls] = useState<string[]>(
    original?.urls.length ? original.urls : [""],
  );
  const [fields, setFields] = useState<ItemField[]>(
    original?.fields ?? blankItem("login").fields,
  );
  const [notes, setNotes] = useState(original?.notes ?? "");
  const [tags, setTags] = useState((original?.tags ?? []).join(", "));

  function setKind(next: ItemKind) {
    setKindState(next);
    // A new item takes the fields of its kind while nothing was typed into them yet.
    if (fields.every((field) => !field.value))
      setFields(blankItem(next).fields);
  }

  function setField(id: string, patch: Partial<ItemField>) {
    setFields((list) =>
      list.map((field) => (field.id === id ? { ...field, ...patch } : field)),
    );
  }

  function addField(type: FieldType, label: string) {
    setFields((list) => [
      ...list,
      { id: newFieldId(list, label), label, type, value: "" },
    ]);
  }

  function removeField(id: string) {
    setFields((list) => list.filter((field) => field.id !== id));
  }

  function toItem(): ItemData {
    return {
      ...original,
      kind,
      name: name.trim(),
      username: kind === "login" ? username.trim() : (original?.username ?? ""),
      urls: urls.map((url) => url.trim()).filter(Boolean),
      fields: fields.map((field) => ({
        ...field,
        label: field.label.trim() || "Field",
      })),
      notes,
      tags: tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };
  }

  return {
    kind,
    setKind,
    name,
    setName,
    username,
    setUsername,
    urls,
    setUrls,
    fields,
    setField,
    addField,
    removeField,
    notes,
    setNotes,
    tags,
    setTags,
    toItem,
  };
}
