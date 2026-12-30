/** Under a Copy link the browser refused: the address itself, one press to select all of it. */
export function CopyByHand({ url }: { url: string }) {
  return (
    <>
      This browser won&rsquo;t copy it. Here&rsquo;s the link: <span className="font-medium [overflow-wrap:anywhere] text-ink select-all">{url}</span>
    </>
  );
}
