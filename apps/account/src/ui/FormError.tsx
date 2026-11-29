export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-danger text-sm">
      {message}
    </p>
  );
}
