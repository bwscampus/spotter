"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ds/Button";
import { IconButton } from "@/components/ds/Rows";

// Mockup only (Dec 3): the team's coach and storylines, under its name. Claude
// fills them from any upload that has them; here they can be changed, added or
// removed. Up to 8 storylines, each a short headline (answer 11). Lines, not
// boxes (SPEC). Every name is made up.

const line =
  "w-full border-0 border-b border-edge bg-transparent py-2 text-body text-ink placeholder:text-slate focus:border-azure focus:shadow-[0_1px_0_0_var(--sc-azure)] focus-visible:outline-none";

const STORYLINES = ["Won 9 straight at home dating to last season", "Okafor has thrown a TD in every game", "First playoff berth since 2019"];

export function TeamInfoMock() {
  return (
    <section aria-label="Coach and storylines" className="mt-6 grid max-w-[44rem] gap-6">
      <label className="grid gap-1">
        <span className="text-slate">Coach</span>
        <input className={line} defaultValue="Renata Vasquez" />
      </label>
      <div>
        <h2 className="text-title font-light">Storylines</h2>
        <p className="mt-1 text-slate">Shown on the live board. Up to 8 short headlines. Claude also picks them up from your files.</p>
        <ul className="mt-2">
          {STORYLINES.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <input aria-label={`Storyline ${i + 1}`} className={line} defaultValue={s} />
              <IconButton icon={Trash2} label={`Remove storyline ${i + 1}`} tone="danger" />
            </li>
          ))}
        </ul>
        <Button variant="quiet" className="mt-2 gap-2 px-0">
          <Plus aria-hidden className="size-5" />
          Add a storyline
        </Button>
      </div>
    </section>
  );
}
