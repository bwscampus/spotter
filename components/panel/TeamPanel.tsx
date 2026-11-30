"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { sideLooks } from "@/lib/game/colors";
import type { KeyedPlayer } from "@/lib/cards/playerKey";
import type { PanelMeasure } from "@/lib/panel/fit";
import { panelFits } from "@/lib/panel/fits";
import { PANEL_COLORS, rowsThatFit } from "@/lib/panel/layout";
import { hasLeaders, seasonLeaders } from "@/lib/panel/leaders";
import type { PanelTeam } from "@/lib/panel/types";
import { scheduleView } from "@/lib/panel/view";
import { useToday } from "@/lib/ui/useToday";
import { loadPanelMeasure } from "./measurePanel";
import { panelFont } from "./panelFont";
import { TeamHalf } from "./TeamHalf";

// =============================================================================
// The live screen's team panel (docs/PANEL_SPEC.md): a fixed column left of
// the stage with each team's schedule and season leaders, away on top and
// home below, the sides the cards use.
//
// Not on the card path: the live screen never imports this file. It is built
// in components/game/LiveNamesGame.tsx and handed in, and the live screen
// only decides whether it shows. It is handed the snapshot's teams and stats
// roster, which Start and Refresh rosters write. Nothing here touches a card.
// =============================================================================

const NO_ROSTER: readonly KeyedPlayer[] = [];

export interface TeamPanelProps {
  /** Each side's name, colour and schedule: the game snapshot's own team objects. */
  home: PanelTeam;
  away: PanelTeam;
  sport: string | null;
  /** Both full rosters with their keys and season numbers (the snapshot's statsRoster). */
  roster: readonly KeyedPlayer[] | undefined;
}

export const TeamPanel = memo(function TeamPanel({ home: homeTeam, away: awayTeam, sport, roster = NO_ROSTER }: TeamPanelProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const today = useToday();

  // Each half's height, from the panel's own box: the row count is worked out
  // from it once, and again only if the window itself changes size.
  const [halfPx, setHalfPx] = useState(0);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.contentRect;
      if (box) setHalfPx(Math.floor(box.height / 2));
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // The panel's font, measured once it has loaded.
  const [measure, setMeasure] = useState<PanelMeasure | null>(null);
  useEffect(() => {
    let live = true;
    void loadPanelMeasure().then((loaded) => {
      if (live && loaded) setMeasure(() => loaded);
    });
    return () => {
      live = false;
    };
  }, []);

  const away = useMemo(() => scheduleView(awayTeam.schedule, today), [awayTeam.schedule, today]);
  const home = useMemo(() => scheduleView(homeTeam.schedule, today), [homeTeam.schedule, today]);

  // Every surname, school, opponent and streak line, fitted once per game (and
  // again after Refresh rosters), never while a card goes up.
  const fits = useMemo(
    () =>
      measure
        ? panelFits({ roster, away: { school: awayTeam.name, view: away }, home: { school: homeTeam.name, view: home } }, measure)
        : null,
    [measure, roster, awayTeam.name, homeTeam.name, away, home],
  );

  const looks = useMemo(
    () => sideLooks({ color: homeTeam.color ?? null, school: homeTeam.name }, { color: awayTeam.color ?? null, school: awayTeam.name }),
    [homeTeam.color, homeTeam.name, awayTeam.color, awayTeam.name],
  );

  const leaders = hasLeaders(sport);
  const rows = rowsThatFit(halfPx, { leaders });
  const leadersOf = (side: "home" | "away") => (!leaders ? null : seasonLeaders(roster, side, sport));
  const leadersLabel = "SEASON LEADERS";

  return (
    <div
      ref={rootRef}
      data-testid="team-panel"
      className={panelFont.className}
      style={{
        height: "100%",
        display: "grid",
        gridTemplateRows: "minmax(0, 1fr) minmax(0, 1fr)",
        background: PANEL_COLORS.background,
        color: PANEL_COLORS.ink,
        fontVariantNumeric: "tabular-nums lining-nums",
        lineHeight: 1.2,
        overflow: "hidden",
      }}
    >
      <TeamHalf
        side="away"
        school={awayTeam.name}
        look={looks.A}
        view={away}
        rows={rows}
        leaders={leadersOf("away")}
        leadersLabel={leadersLabel}
        fits={fits?.away ?? null}
        names={fits?.names ?? null}
        opponents={fits?.opponents ?? null}
        advances={fits?.advances ?? null}
        measure={measure}
      />
      <TeamHalf
        side="home"
        school={homeTeam.name}
        look={looks.H}
        view={home}
        rows={rows}
        leaders={leadersOf("home")}
        leadersLabel={leadersLabel}
        fits={fits?.home ?? null}
        names={fits?.names ?? null}
        opponents={fits?.opponents ?? null}
        advances={fits?.advances ?? null}
        measure={measure}
      />
    </div>
  );
});
