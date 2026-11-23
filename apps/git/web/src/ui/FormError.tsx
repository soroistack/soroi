export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return <p className="rounded-md bg-del-bg px-3 py-2 text-sm text-del">{message}</p>;
}
