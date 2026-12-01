"use client";

import type { Ref } from "react";
import { GameBoard, type BoardHandle } from "@/components/board/GameBoard";
import { useFullScreen } from "@/components/board/BoardTopBar";
import { gameTitle } from "@/lib/game/snapshot";
import { DEMO_STORIES } from "@/lib/practice/stories";
import type { useDemoBoard } from "./useDemoBoard";

const NO_SCHEDULES = { H: [], A: [] };
const nothing = () => undefined;

/**
 * The demo's board itself: the real GameBoard, at whatever size the box
 * around it sets. It has no Game menu and no End game, because there is no
 * game: just two made-up teams to try names on.
 */
export function DemoBoard({ boardRef, demo }: { boardRef: Ref<BoardHandle>; demo: Omit<ReturnType<typeof useDemoBoard>, "boardRef"> }) {
  const fullScreen = useFullScreen();
  return (
    <GameBoard
      ref={boardRef}
      players={demo.players}
      teams={demo.teams}
      sport={demo.game.sport}
      template="F1"
      seat="color"
      fs="inherit"
      stories={DEMO_STORIES}
      schedules={NO_SCHEDULES}
      title={gameTitle(demo.game)}
      status={demo.listening ? "listening" : "idle"}
      listening={demo.listening}
      onListen={demo.toggleListening}
      tab={demo.tab}
      onTab={demo.setTab}
      alert={null}
      onAlertAction={nothing}
      onHideAlert={nothing}
      isFullScreen={fullScreen.isFull}
      onFullScreen={fullScreen.toggle}
      onPick={demo.open}
      onCloseNewest={demo.closeNewest}
    />
  );
}
