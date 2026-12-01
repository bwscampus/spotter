"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button, buttonClass } from "@/components/ds/Button";
import { Band } from "@/components/ds/Surface";
import { AppPage } from "@/components/layout/Page";
import { useMicrophone } from "@/lib/audio/useMicrophone";
import { splitRespelling } from "@/lib/cards/cardFace";
import { useDeepgramStream } from "@/lib/deepgram/useDeepgramStream";
import { decideHeard, pickSoundCheck, type SoundCheckName } from "@/lib/game/soundCheck";
import { gameTitle, getGameSnapshot, getServerGameSnapshot, readGameSnapshot, subscribeGameSnapshot } from "@/lib/game/snapshot";
import { liveHref } from "./LiveNamesGame";
import { useLiveGate } from "./useLiveGate";

// =============================================================================
// The mic check before a game (design: BS-MicCheck): say three names from
// tonight's rosters and see that each one is heard, through the same mic,
// Deepgram stream and name boost the live board uses.
//
// It never moves on by itself: each name waits for Next or Retry (Jed, Nov
// 30). And it is optional: "Go full screen and start" and "Start in this
// window" are always there.
// =============================================================================

/** How many names the check asks for. */
const NAMES = 3;
/** Bars in the level meter, and how often a new one is drawn. */
const BARS = 32;
const BAR_EVERY_MS = 120;

type Step = "waiting" | "heard" | "missed";

/** Three names to say: the most-named players, away and home alternating. */
function pickNames(entries: Parameters<typeof pickSoundCheck>[0]): SoundCheckName[] {
  const all = pickSoundCheck(entries, NAMES);
  const away = all.filter((name) => name.side === "A");
  const home = all.filter((name) => name.side === "H");
  const picked: SoundCheckName[] = [];
  for (let i = 0; i < NAMES && picked.length < NAMES; i++) {
    if (away[i]) picked.push(away[i]);
    if (home[i] && picked.length < NAMES) picked.push(home[i]);
  }
  return picked;
}

/** The input level as a row of bars. Drawn straight onto the page from the mic, with no React render. */
function LevelBars({ analyser }: { analyser: AnalyserNode | null }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!analyser || !row.current) return;
    const bars = [...row.current.children] as HTMLElement[];
    const samples = new Uint8Array(analyser.fftSize);
    const levels = new Array<number>(BARS).fill(0);
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      let peak = 0;
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample - 128) / 128);
      levels.shift();
      levels.push(peak);
      bars.forEach((bar, index) => {
        bar.style.height = `${Math.max(4, Math.round(Math.min(1, levels[index] * 2.5) * 100))}%`;
      });
    }, BAR_EVERY_MS);
    return () => clearInterval(timer);
  }, [analyser]);
  return (
    <div ref={row} aria-hidden="true" className="flex h-[120px] items-end gap-[5px] p-3.5">
      {Array.from({ length: BARS }, (_, index) => (
        <span key={index} className="flex-1 bg-sb-ink" style={{ height: "4%" }} />
      ))}
    </div>
  );
}

export function MicCheck({ hasApiKey, gameId }: { hasApiKey: boolean; gameId: string }) {
  const router = useRouter();
  const allowed = useLiveGate();
  const game = useSyncExternalStore(subscribeGameSnapshot, getGameSnapshot, getServerGameSnapshot);
  const mic = useMicrophone();
  const names = useMemo(() => (game ? pickNames(game.watchlist) : []), [game]);
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>("waiting");
  const [heardWord, setHeardWord] = useState("");
  const name = names[index];
  const nameRef = useRef(name);
  const stepRef = useRef(step);
  useEffect(() => {
    nameRef.current = name;
    stepRef.current = step;
  });

  // The check belongs to the game open in this browser. With none, or another one, there is nothing to check.
  useEffect(() => {
    const open = readGameSnapshot();
    if (!open) router.replace("/games");
    else if (open.gameId !== gameId) router.replace(`/games/${encodeURIComponent(open.gameId)}/mic-check`);
  }, [gameId, router]);

  useDeepgramStream({
    graph: mic.graph,
    enabled: hasApiKey,
    keyterms: game?.keyterms ?? [],
    boost: mic.source === "room",
    onLevel: () => {},
    onResults: (results) => {
      // Only a finished phrase counts, and only while this name is still waiting.
      const current = nameRef.current;
      if (!results.is_final || !current || stepRef.current !== "waiting") return;
      const heard = decideHeard(results.channel.alternatives[0]?.transcript ?? "", current);
      if (heard.kind === "nothing") return;
      setHeardWord(heard.kind === "right" ? heard.word : heard.form);
      setStep(heard.kind === "right" ? "heard" : "missed");
    },
  });

  if (!allowed || !game) return null;

  const micOn = mic.status === "on";
  const last = index >= names.length - 1;
  const respelling = name ? splitRespelling(game.watchlist.flatMap((entry) => entry.players ?? []).find((player) => player.last_name === name.last_name && player.side === name.side)?.pronunciation ?? "") : null;
  const retry = () => {
    setStep("waiting");
    setHeardWord("");
  };
  const next = () => {
    setIndex(index + 1);
    retry();
  };
  const goFullScreen = () => {
    // Full screen has to be asked for from the click itself. The board works the same if the browser says no.
    void document.documentElement.requestFullscreen?.().catch(() => {});
    router.push(liveHref(gameId));
  };

  return (
    <AppPage
      active="games"
      showNew={false}
      toolbar={
        <div className="flex h-[52px] flex-none items-center gap-4 border-b border-sb-ink bg-white px-7 text-[15px]">
          <Link href="/games" className="text-sb-ink underline">
            Games
          </Link>
          <span aria-hidden="true">/</span>
          <span>{gameTitle(game)}</span>
          <span aria-hidden="true">/</span>
          <b>Mic check</b>
          <span className="flex-1" />
          <span className="font-sb-mono text-[13px] font-medium text-sb-ink-3">OPTIONAL · THEN THE LIVE BOARD</span>
        </div>
      }
    >
      <div className="flex min-h-0 flex-wrap gap-14 bg-sb-paper-2 px-[72px] py-12">
        <section className="flex min-w-0 flex-[1_1_640px] flex-col">
          <h1 className="m-0 font-sb-cond text-[44px] leading-[1.02] font-bold">Mic check</h1>
          <p className="mt-2.5 mb-0 text-[19px] text-sb-ink-2">Talk at your normal on-air volume. We&apos;ll only move on when you press Next.</p>

          <div className="mt-7 flex flex-wrap items-center gap-3.5">
            <label htmlFor="mc-device" className="font-sb-mono text-[13px] font-semibold">
              MICROPHONE
            </label>
            <select
              id="mc-device"
              value={mic.deviceId}
              onChange={(event) => mic.selectDevice(event.target.value)}
              className="h-11 min-w-[340px] border border-sb-ink bg-white px-2.5 text-base text-sb-ink"
            >
              <option value="">The computer&apos;s default microphone</option>
              {mic.devices.map((device) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label || "Microphone"}
                </option>
              ))}
            </select>
            {!micOn && (
              <Button variant="ink" disabled={!hasApiKey || mic.status === "starting"} onClick={() => (mic.status === "error" ? mic.restart() : mic.toggle())}>
                Turn the mic on
              </Button>
            )}
          </div>
          {!hasApiKey && <p className="mt-3 mb-0 font-semibold text-sb-warn">Speech recognition is not available right now. You can still start the game and tap names.</p>}
          {mic.error && <p className="mt-3 mb-0 font-semibold text-sb-stamp">{mic.error}</p>}

          <div className="mt-6 border-2 border-sb-ink bg-white">
            <Band>
              <span>INPUT LEVEL</span>
              <span>{micOn ? "MIC ON" : "MIC OFF"}</span>
            </Band>
            <LevelBars analyser={mic.graph?.analyser ?? null} />
            <div className="flex justify-between px-3.5 pb-2.5 font-sb-mono text-xs font-medium text-sb-ink-3">
              <span>TOO QUIET</span>
              <span>GOOD</span>
              <span>TOO LOUD</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button variant="outline" onClick={retry}>
              Retry
            </Button>
            {!last && (
              <Button variant="ink" onClick={next}>
                Next name
              </Button>
            )}
            <Button variant="primary" onClick={goFullScreen}>
              Go full screen and start
            </Button>
            <Link href={liveHref(gameId)} className={buttonClass("text")}>
              Start in this window
            </Link>
          </div>
          <p className="mt-2.5 mb-0 font-sb-mono text-sm font-medium text-sb-ink-2">Full screen hides your tabs and address bar. Press Esc to leave it.</p>
        </section>

        <aside className="flex-[0_0_440px] self-start border-2 border-sb-ink bg-white shadow-sb-modal">
          <Band tone="stamp">
            <span>SAY THIS NAME</span>
            <span>
              {Math.min(index + 1, Math.max(names.length, 1))} OF {Math.max(names.length, 1)}
            </span>
          </Band>
          <div className="px-[22px] pt-[22px] pb-6 font-sb-board">
            {name ? (
              <>
                <div className="font-sb-cond text-[56px] leading-none font-bold">{name.last_name}</div>
                {respelling && (
                  <div className="mt-2.5 text-[30px] text-sb-stamp">
                    {respelling.before}
                    <b className="font-extrabold">{respelling.stressed}</b>
                    {respelling.after}
                  </div>
                )}
                <div role="status" className="mt-[22px] border-t border-sb-ink pt-4">
                  {step === "waiting" && (
                    <>
                      <div className="text-xl font-bold">{micOn ? "Listening…" : "The mic is off"}</div>
                      <div className="mt-1.5 text-lg text-sb-board-2">{micOn ? `Say "${name.last_name}" now.` : "Turn the mic on, then say the name."}</div>
                    </>
                  )}
                  {step === "heard" && (
                    <>
                      <div className="text-xl font-bold">Heard it</div>
                      <div className="mt-2 text-lg leading-[1.45] text-sb-ink-2">
                        We heard &quot;{heardWord}&quot; and matched{" "}
                        <b>
                          {name.jersey ? `#${name.jersey} ` : ""}
                          {name.first_name} {name.last_name}
                        </b>
                        . {last ? "You're ready to start." : "Press Next when you're ready."}
                      </div>
                    </>
                  )}
                  {step === "missed" && (
                    <>
                      <div className="text-xl font-bold text-sb-stamp">Didn&apos;t catch that</div>
                      <div className="mt-2 text-lg leading-[1.45] text-sb-ink-2">
                        We heard &quot;{heardWord}&quot;. Try a little closer to the mic, then press Retry. Nothing moves on until you start.
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <p className="m-0 text-lg">This game has no names to listen for. You can still start it and tap names.</p>
            )}
          </div>
        </aside>
      </div>
    </AppPage>
  );
}
