import Image from "next/image";
import Link from "next/link";
import { BoardCanvas } from "@/components/landing/BoardCanvas";
import type { LiveTeam } from "@/lib/live/board";
import { mineFor, type LayoutKey, type LayoutOption } from "@/lib/live/layouts";
import type { SavedBoard } from "@/lib/live/template";
import { TemplateBoard } from "./layouts/TemplateBoard";

// The one-time picker (Jed, Dec 3; mockup: app/dev/styleguide/live-board/
// board/LayoutPicker.tsx): the first time someone starts a game of a sport,
// they choose how its board looks. After that every game of that sport opens
// with the board they used last, and the "…" menu can switch it. No default
// is picked for them ("C should not be a default"). The last tile uploads
// your own old board (Jed, Dec 6): `myBoard` is
// where. Your own boards show by name, drawn with this game's teams (Jed, Dec 7).

export function LayoutPicker({
  sportLabel,
  layouts,
  game,
  onPick,
  myBoard,
}: {
  sportLabel: string;
  layouts: LayoutOption[];
  game: { boards: SavedBoard[]; away: LiveTeam; home: LiveTeam };
  onPick: (key: LayoutKey) => void;
  /** The upload page for your own board. */
  myBoard: string;
}) {
  const sport = sportLabel.toLowerCase();
  return (
    <div data-live-board className="min-h-dvh bg-page px-gutter py-block text-ink">
      <div className="mx-auto max-w-[78rem]">
        <h1 className="text-display font-light">Pick your {sport} board</h1>
        <p className="mt-2 text-lead text-slate">You choose once for {sport}. Any game can switch it from the … menu.</p>
        <ul className="mt-block grid grid-cols-4 gap-4">
          {layouts.map((l) => {
            const mine = mineFor(l.key, game.boards);
            return (
              <li key={l.key} className="group relative flex flex-col border border-rule bg-surface hover:border-azure">
                {/* The button covers the whole option: a drawn board has buttons of its own, which can't sit inside one. */}
                <button
                  type="button"
                  onClick={() => onPick(l.key)}
                  className="order-last flex flex-1 flex-col gap-1 p-4 text-left after:absolute after:inset-0"
                >
                  <span className="text-title font-medium group-hover:text-azure">{l.name}</span>
                  <span className="text-body text-slate">{l.from}</span>
                </button>
                {l.preview ? (
                  <Image
                    src={`/board-previews/${l.preview}.png`}
                    alt={`A picture of the ${l.name.toLowerCase()} layout`}
                    width={640}
                    height={400}
                    className="block h-auto w-full border-b border-rule"
                  />
                ) : mine ? (
                  <BoardCanvas label={`A picture of ${l.name}`} className="aspect-[640/400] w-full border-b border-rule">
                    <div inert className="h-[800px] w-[1280px] bg-page p-2 text-left text-ink">
                      <TemplateBoard away={game.away} home={game.home} template={mine.template} />
                    </div>
                  </BoardCanvas>
                ) : null}
              </li>
            );
          })}
          <li>
            <Link
              href={myBoard}
              className="group flex h-full flex-col justify-center border border-dashed border-edge p-6 hover:border-azure hover:no-underline"
            >
              <span className="text-title font-medium text-ink group-hover:text-azure">Upload your own board</span>
              <span className="mt-1 text-body text-slate">
                A photo or PDF of a board you used before. StatCast copies its layout, in your teams&apos; colors.
              </span>
            </Link>
          </li>
        </ul>
      </div>
    </div>
  );
}
