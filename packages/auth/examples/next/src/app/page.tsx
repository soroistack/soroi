import { auth } from "@/auth";

export default async function Home() {
  const user = await auth.user();
  return (
    <main>
      <h1>@kaarel/auth + Next.js</h1>
      <p>{user ? `Signed in as ${user.email}` : "Signed out"}</p>
    </main>
  );
}
