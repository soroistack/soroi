export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-control bg-danger/12 text-danger px-3 py-2.5 text-sm"
    >
      {message}
    </p>
  );
}
