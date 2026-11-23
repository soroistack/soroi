export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-control border border-danger/35 bg-danger/10 px-3 py-2.5 text-sm text-danger">
      {message}
    </p>
  );
}
