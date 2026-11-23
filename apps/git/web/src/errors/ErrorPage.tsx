import { Link } from "../ui/Link";

export function ErrorPage({ status, message }: { status: number; message: string }) {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <p className="font-mono text-sm text-faint">{status}</p>
      <h1 className="mt-2 text-xl font-semibold">{message}</h1>
      <p className="mt-6">
        <Link href="/" className="text-sm text-accent hover:underline">
          Go home
        </Link>
      </p>
    </div>
  );
}
