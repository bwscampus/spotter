/** Where Start game goes until the live board is built (Jed, Dec 2): the matchup and "Coming soon." */
export function StartPlaceholder({ home, away, neutral }: { home: string; away: string; neutral: boolean }) {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-section pb-section">
      <h1 className="text-hero font-light text-balance">
        {home} vs. {away}
      </h1>
      {neutral ? <p className="mt-2 text-slate">Neutral site</p> : null}
      <p className="mt-4 text-lead text-slate">The live board is coming soon.</p>
    </main>
  );
}
