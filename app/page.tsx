import { APP_NAME } from "@/lib/brand";

// The clean slate's only page. The rebuild replaces it.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-3 px-4 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">{APP_NAME}</h1>
      <p className="text-muted-foreground text-lg">Rebuild in progress.</p>
    </main>
  );
}
