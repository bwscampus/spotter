import Image from "next/image";
import type { SportMock } from "./sports";

// The one-time picker (Jed, Dec 3): the first time a user starts a game of a
// sport, they choose how its board looks. After that every game of that sport
// opens with the board they used last, and the "..." menu can switch it. No
// default is picked for them. Uploading your own board comes later.

export function LayoutPicker({ sportKey, sport }: { sportKey: string; sport: SportMock }) {
  return (
    <div data-live-board className="min-h-dvh bg-page px-gutter py-block text-ink">
      <div className="mx-auto max-w-[78rem]">
        <h1 className="text-display font-light">Pick your {sport.label.toLowerCase()} board</h1>
        <p className="mt-2 text-lead text-slate">You choose once for {sport.label.toLowerCase()}. Any game can switch it from the … menu.</p>
        <ul className="mt-block grid grid-cols-4 gap-4">
          {sport.layouts.map((l) => (
            <li key={l.key}>
              <button type="button" className="group flex h-full w-full flex-col border border-rule bg-surface text-left hover:border-azure">
                <Image
                  src={`/board-previews/${sportKey}-${l.key}.png`}
                  alt={`The ${l.name.toLowerCase()} board`}
                  width={640}
                  height={400}
                  className="block h-auto w-full border-b border-rule"
                />
                <span className="flex flex-1 flex-col gap-1 p-4">
                  <span className="text-title font-medium group-hover:text-azure">{l.name}</span>
                  <span className="text-body text-slate">{l.from}</span>
                </span>
              </button>
            </li>
          ))}
          <li>
            <div className="flex h-full flex-col justify-center border border-dashed border-edge p-6">
              <span className="text-title font-medium">Upload your own board</span>
              <span className="mt-1 text-body text-slate">Coming soon.</span>
            </div>
          </li>
        </ul>
      </div>
    </div>
  );
}
