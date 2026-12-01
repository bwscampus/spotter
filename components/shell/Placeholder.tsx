/** An empty page that holds a link's place until its screen is built: the title and "Coming soon." */
export function Placeholder({ title }: { title: string }) {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-section pb-section">
      <h1 className="text-hero font-light">{title}</h1>
      <p className="mt-4 text-lead text-slate">Coming soon.</p>
    </main>
  );
}
