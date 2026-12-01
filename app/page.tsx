import { APP_NAME } from "@/lib/brand";

// The clean slate's only page. The rebuild replaces it.
export default function Home() {
  return (
    <main className="bg-booth mx-auto flex w-full flex-1 flex-col justify-center gap-3 px-gutter py-section">
      <div className="mx-auto w-full max-w-[720px]">
        <h1 className="text-hero font-light">{APP_NAME}</h1>
        <p className="mt-3 text-lead text-slate">Rebuild in progress.</p>
      </div>
    </main>
  );
}
