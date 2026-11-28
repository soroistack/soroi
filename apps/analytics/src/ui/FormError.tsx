export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-control border-danger/35 bg-danger/10 text-danger border px-3 py-2.5 text-sm"
    >
      {message}
    </p>
  );
}
