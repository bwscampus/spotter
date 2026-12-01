"use client";

import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { GameBoard, type BoardHandle } from "@/components/board/GameBoard";
import { boardPlayersOf, boardTeams } from "@/lib/board/boardGame";
import type { TemplateId } from "@/lib/board/types";
import { gameTitle } from "@/lib/game/snapshot";
import { buildPracticeGame, type PracticeSport } from "@/lib/practice/practiceGame";
import { DEMO_BASKETBALL_STORIES, DEMO_STORIES } from "@/lib/practice/stories";

const NO_SCHEDULES = { H: [], A: [] };
const nothing = () => undefined;

/** One box open in the picture, so it shows what an open box looks like. */
const OPEN: Record<PracticeSport, string> = { football: "practice-vr22", basketball: "practice-bmv00" };

/**
 * The real board as a still picture of a template, on the made-up teams
 * (design: O-Template's preview). It can't be clicked or tabbed into: it is
 * there to be looked at. Its size comes from the box around it.
 */
export function SampleBoard({ sport, template, homeSide = "right" }: { sport: PracticeSport; template: TemplateId; homeSide?: "left" | "right" }) {
  const board = useRef<BoardHandle>(null);
  const game = useMemo(() => buildPracticeGame(sport), [sport]);
  const players = useMemo(() => boardPlayersOf(game), [game]);
  const teams = useMemo(() => boardTeams(game), [game]);

  useEffect(() => {
    board.current?.show([OPEN[sport]], new Map(), []);
  }, [sport, template]);

  return (
    // --board-target: the board's buttons are normally never under 44px tall. Nobody presses these, so they keep the picture's scale.
    <div inert aria-hidden="true" className="h-full" style={{ "--board-target": "0px" } as CSSProperties}>
      <GameBoard
        ref={board}
        players={players}
        teams={teams}
        sport={game.sport}
        template={template}
        homeSide={homeSide}
        seat="pbp"
        fs="inherit"
        stories={sport === "basketball" ? DEMO_BASKETBALL_STORIES : DEMO_STORIES}
        schedules={NO_SCHEDULES}
        title={gameTitle(game)}
        status="idle"
        listening={false}
        onListen={nothing}
        tab="board"
        onTab={nothing}
        alert={null}
        onAlertAction={nothing}
        onHideAlert={nothing}
        isFullScreen={false}
        onFullScreen={nothing}
        onPick={nothing}
        onCloseNewest={nothing}
      />
    </div>
  );
}
