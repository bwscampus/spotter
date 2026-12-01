/** Above the card for someone who came from a booth invite: signing in takes them straight back to it. */
export function BoothNote({ next }: { next: string | null }) {
  if (!next) return null;
  return (
    <p data-testid="booth-invite-note" className="m-0 border-b border-sb-ink bg-sb-highlighter px-[clamp(16px,4vw,48px)] py-3 text-center text-base font-semibold">
      Sign in or make a free account, and you&apos;ll go straight back to your booth invite.
    </p>
  );
}
