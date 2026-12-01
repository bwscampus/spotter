"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useUploadTerms } from "@/components/auth/UploadTerms";
import { Button } from "@/components/ds/Button";
import { PageToolbar } from "@/components/ds/Toolbar";
import { setupHref, stepHref, type SetupReturn } from "@/lib/game/setupReturn";
import {
  applySport,
  editField,
  mergeTeam,
  savedRow,
  setPronunciations,
  type EditorRow,
  type PlayerField,
  type SavedSeason,
  type TeamDraft,
} from "@/lib/rosters/editor";
import { hasHeldFiles, takeHeldFiles } from "@/lib/rosters/heldFiles";
import { sportLabel, type RosterPlayer, type Sport } from "@/lib/rosters/types";
import type { ScheduleDraft } from "@/lib/schedule/normalize";
import { todayIso } from "@/lib/stats/review";
import { answer, checksFor, rowsToLook, saveLabel, wrongTeams } from "@/lib/upload/checks";
import { addFiles, nameOf, readingOrder, tooBig, unsupported, type FileKind, type FileProblem, type QueuedFile } from "@/lib/upload/files";
import { readOne, type ReadResult } from "@/lib/upload/readFile";
import { buildTable, carryEdits, combineRosters, foundText, savedCounts, scheduleParts, type StatsRead, type UploadInputs } from "@/lib/upload/review";
import { saveUpload } from "@/lib/upload/save";
import type { SentTeam } from "@/lib/upload/sentTeam";
import { MAX_FILES } from "@/lib/upload/limits";
import { ChecksPanel } from "./ChecksPanel";
import { DropAside, DropStep } from "./DropStep";
import { ReadingStep, type ReadingPhase } from "./ReadingStep";
import { ReviewTable } from "./ReviewTable";
import { SavedStep } from "./SavedStep";
import { StepIndicator, type UploadStep } from "./StepIndicator";
import { UploadConsentBox } from "./UploadConsentBox";

// =============================================================================
// Add or update a team (design: T-Upload; build phase 7b): drop files, read
// them one after another, review the table with its checks, save. Every file
// is read in this tab's memory and sent once; nothing is saved until Save
// team, and then only the table.
// =============================================================================

type Ok = Extract<ReadResult, { ok: true }>;
type Filter = "all" | "look" | "pron";

let nextId = 0;
const makeId = () => `f${(nextId += 1)}`;
const PASTE_ID = "paste";

export interface UploadFlowProps {
  /** The team being updated, or null for a new one. */
  rosterId: string | null;
  team: TeamDraft;
  /** A saved team's players, made into table rows here so their keys are this tab's. */
  players: ReadonlyArray<{ player: RosterPlayer; season: SavedSeason | null }>;
  /** The saved team's games on its schedule, for the Saved counts when no schedule is uploaded. */
  savedGames: number | null;
  /** Game setup, when the upload was opened from it. */
  back: SetupReturn | null;
}

/**
 * The upload, started over by "Add the other team": a new key gives the steps
 * fresh state, so nothing from the team just saved carries into the next.
 */
export function UploadFlow(props: UploadFlowProps) {
  const [round, setRound] = useState(0);
  return <UploadSteps key={round} {...props} onAgain={() => setRound((current) => current + 1)} />;
}

function UploadSteps(props: UploadFlowProps & { onAgain: () => void }) {
  const terms = useUploadTerms();
  const [step, setStep] = useState<UploadStep>("drop");
  const [team, setTeam] = useState<TeamDraft>(props.team);
  const [baseRows] = useState<EditorRow[]>(() => props.players.map(({ player, season }) => savedRow(player, season)));

  // Step 1
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [paste, setPaste] = useState("");
  const [pasteKind, setPasteKind] = useState<FileKind>("roster");
  const [problems, setProblems] = useState<FileProblem[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  // Step 2
  const [phases, setPhases] = useState<ReadingPhase[]>([]);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const reading = useRef<AbortController | null>(null);
  /** What each file gave, by file and kind, so reading again only reads what changed. */
  const results = useRef(new Map<string, Ok>());
  const firstReadAt = useRef(0);
  /** The roster files the table was last built from, so reading again keeps the edits when they haven't changed. */
  const lastRosters = useRef("");

  // Step 3
  const [rows, setRows] = useState<EditorRow[]>(baseRows);
  const [stats, setStats] = useState<StatsRead[]>([]);
  const [schedule, setSchedule] = useState<ScheduleDraft[] | null>(null);
  const [decided, setDecided] = useState<Pick<UploadInputs, "answers" | "choices" | "dropped" | "confirmed">>({
    answers: {},
    choices: {},
    dropped: [],
    confirmed: [],
  });
  const [filter, setFilter] = useState<Filter>("all");
  const [frozen, setFrozen] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Step 4
  const [saved, setSaved] = useState<{
    id: string;
    scheduleSaved: boolean;
  } | null>(null);

  // A file dropped on game setup's "Add a team" (Nov 3) waits in memory for this page.
  useEffect(() => {
    if (!hasHeldFiles("roster")) return;
    const files = takeHeldFiles("roster") ?? [];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQueue((current) => addFiles(current, files, makeId).queue);
  }, []);

  // Leaving with files read but not saved asks first.
  useEffect(() => {
    if (step !== "reading" && step !== "review") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [step]);

  const inputs: UploadInputs = { team, rows, stats, schedule, ...decided };
  const table = buildTable(inputs);
  const checks = checksFor(inputs, table);
  const look = rowsToLook(checks);
  const blocked = wrongTeams(inputs);

  const items = (): QueuedFile[] => [
    ...queue,
    ...(paste.trim()
      ? [
          {
            id: PASTE_ID,
            kind: pasteKind,
            source: { type: "paste" as const, text: paste },
          },
        ]
      : []),
  ];
  const sport = (team.sport || null) as Sport | null;

  async function read() {
    setNote(null);
    if (firstReadAt.current === 0) firstReadAt.current = Date.now();
    if (!team.school.trim() || !team.sport) {
      setTried(true);
      return;
    }
    const all = items();
    if (all.length === 0) {
      setNote("Add a file or paste a table first.");
      return;
    }
    const early = all.map((item) => tooBig(item) ?? unsupported(item)).filter((problem): problem is FileProblem => problem !== null);
    setProblems(early);
    if (early.length > 0) return;

    const order = readingOrder(all);
    const controller = new AbortController();
    reading.current = controller;
    setTotal(order.length);
    setDone(0);
    setStep("reading");
    const failed: FileProblem[] = [];
    const today = todayIso();
    // A paste is keyed by its words, so an edited paste is read again.
    const cacheKey = (item: QueuedFile) => `${item.id}:${item.kind}:${item.source.type === "paste" ? item.source.text : ""}`;
    const rosterFiles = order.filter((item) => item.kind === "roster");
    const show = (now: number, detail: [string, string, string]) =>
      setPhases(
        ["Reading file", "Finding players", "Matching stats"].map((name, index) => ({
          name,
          detail: detail[index],
          state: index < now ? "done" : index === now ? "now" : "next",
        })),
      );

    let teamNow = team;
    // Read again with the same roster files: the table as edited stays. With other ones it is rebuilt, keeping what was typed.
    const rosterSig = rosterFiles.map(cacheKey).join("|");
    const sameRosters = rosterSig === lastRosters.current;
    let rowsNow = sameRosters ? rows : baseRows;
    let found = 0;
    let count = 0;
    for (const item of order) {
      if (controller.signal.aborted) break;
      const phase = item.kind === "roster" ? 1 : item.kind === "stats" ? 2 : 0;
      show(phase, [
        `${count + 1} of ${order.length} files opened`,
        found > 0 ? `${found} players found` : "Looking for players",
        "Lining up stat rows with roster names",
      ]);
      const sent: SentTeam = {
        school: teamNow.school.trim(),
        mascot: teamNow.mascot.trim() || null,
        sport: teamNow.sport as Sport,
        season: teamNow.season.trim() || null,
        players: rowsNow.map((row) => ({
          key: row.key,
          jersey: row.player.jersey,
          first_name: row.player.first_name,
          last_name: row.player.last_name,
        })),
      };
      const key = cacheKey(item);
      const result = results.current.get(key) ?? (await readOne(item, sent, today, controller.signal));
      count += 1;
      setDone(count);
      if (!result.ok) {
        if (!controller.signal.aborted) failed.push(result.problem);
        continue;
      }
      results.current.set(key, result);
      if (result.kind === "roster") {
        found += result.response.players.length;
        teamNow = mergeTeam(teamNow, result.response.team);
        // Rows are rebuilt once every roster file is in, so the order of the files doesn't matter.
        if (item === rosterFiles[rosterFiles.length - 1]) {
          const reads = rosterFiles
            .map((each) => results.current.get(cacheKey(each)))
            .filter((each): each is Extract<Ok, { kind: "roster" }> => each?.kind === "roster");
          if (!sameRosters) {
            rowsNow = carryEdits(
              combineRosters(
                baseRows,
                reads.map((each) => each.response),
                teamNow.sport || null,
              ),
              rows,
            );
          }
        }
      }
    }
    reading.current = null;
    if (controller.signal.aborted) {
      setStep("drop");
      return;
    }

    // Everything that read, as the review's inputs.
    const statsReads: StatsRead[] = [];
    let games: ScheduleDraft[] | null = null;
    for (const item of order) {
      const result = results.current.get(cacheKey(item));
      if (result?.kind === "stats")
        statsReads.push({
          fileId: item.id,
          fileName: nameOf(item),
          response: result.response,
          asOf: today,
        });
      if (result?.kind === "schedule") games = [...(games ?? []), ...result.response.games];
    }
    lastRosters.current = rosterSig;
    setTeam(teamNow);
    setRows(applySport(rowsNow, teamNow.sport || null));
    setStats(statsReads);
    setSchedule(games);
    setFilter("all");
    setFrozen(null);
    if (failed.length > 0) {
      setProblems(failed);
      setStep("drop");
      return;
    }
    if (rowsNow.length === 0) {
      setNote("No players yet. Add the team's roster: stats and a schedule are matched to it.");
      setStep("drop");
      return;
    }
    setProblems([]);
    setStep("review");
  }

  /** A change to one row. A player added from the stats becomes a real row the first time it's edited. */
  const edit = (key: string, change: (row: EditorRow) => EditorRow) =>
    setRows((current) => {
      if (current.some((row) => row.key === key)) return current.map((row) => (row.key === key ? change(row) : row));
      const added = table.rows.find((row) => row.key === key);
      return added ? [...current, change(added)] : current;
    });

  const shownRows = (() => {
    if (filter === "all" || !frozen) return table.rows;
    return frozen.map((key) => table.rows.find((row) => row.key === key)).filter((row): row is EditorRow => Boolean(row));
  })();
  const pickFilter = (next: Filter) => {
    setFilter(next);
    // Who is shown is settled when the filter is picked, so a row doesn't vanish while it's typed in.
    setFrozen(
      next === "all" ? null : table.rows.filter((row) => (next === "look" ? look.has(row.key) : row.player.pronunciations.length === 0)).map((row) => row.key),
    );
  };

  async function save() {
    setSaving(true);
    setSaveError(null);
    const outcome = await saveUpload({
      team,
      rows: table.rows,
      rosterId: props.rosterId,
      schedule: schedule ? scheduleKeep() : null,
      startedAt: firstReadAt.current,
    });
    setSaving(false);
    if (!outcome.ok) {
      setSaveError(outcome.message);
      return;
    }
    setSaved({ id: outcome.id, scheduleSaved: outcome.scheduleSaved });
    setStep("saved");
  }
  const scheduleKeep = () => scheduleParts(schedule).keep;

  const sportName = sportLabel(team.sport) ?? "";
  const filesRead = items().length;
  const updating = props.rosterId !== null;
  const title = step === "saved" ? `${team.school} ${sportName.toLowerCase()} is ready` : updating ? `Update ${props.team.school}` : "Add a team";
  const crumb = (
    <>
      <Link href="/teams" className="text-current underline">
        Teams
      </Link>{" "}
      /{" "}
      {updating ? (
        <Link href={`/teams/${props.rosterId}`} className="text-current underline">
          {props.team.school}
        </Link>
      ) : (
        "Add a team"
      )}
    </>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageToolbar title={title} crumb={crumb}>
        <StepIndicator step={step} />
      </PageToolbar>

      {step === "drop" && (
        <div className="flex flex-wrap content-start gap-x-8 gap-y-6 px-[clamp(16px,2.4vw,32px)] pt-5 pb-6">
          <DropStep
            school={team.school}
            sport={team.sport}
            onSchool={(school) => setTeam((current) => ({ ...current, school }))}
            onSport={(next) => setTeam((current) => ({ ...current, sport: next }))}
            schoolError={tried && !team.school.trim()}
            sportError={tried && !team.sport}
            queue={queue}
            onAdd={(files, replacing) => {
              if (replacing) setProblems((current) => current.filter((problem) => problem.fileId !== replacing));
              setQueue((current) => {
                // A replaced file goes in the same change, so the new one can't be added beside it.
                const added = addFiles(
                  current.filter((item) => item.id !== replacing),
                  files,
                  makeId,
                );
                setNote(added.leftOut > 0 ? `Only ${MAX_FILES} files at a time. ${added.leftOut} ${added.leftOut === 1 ? "was" : "were"} left out.` : null);
                return added.queue;
              });
            }}
            onRemove={(id) => {
              if (id === PASTE_ID) setPaste("");
              setQueue((current) => current.filter((item) => item.id !== id));
              setProblems((current) => current.filter((problem) => problem.fileId !== id));
            }}
            onKind={(id, kind) => setQueue((current) => current.map((item) => (item.id === id ? { ...item, kind } : item)))}
            paste={paste}
            onPaste={setPaste}
            pasteKind={pasteKind}
            onPasteKind={setPasteKind}
            problems={problems}
            note={note}
            onRead={() => void read()}
            cancelHref={props.back ? setupHref(props.back) : updating ? `/teams/${props.rosterId}` : "/teams"}
            consent={terms.accepted ? null : <UploadConsentBox />}
            canRead={terms.accepted}
          />
          <DropAside />
        </div>
      )}

      {step === "reading" && <ReadingStep total={total} done={done} phases={phases} onCancel={() => reading.current?.abort()} />}

      {step === "review" && (
        <>
          <div className="flex min-h-0 flex-1 flex-wrap gap-5 px-[clamp(16px,2.4vw,32px)] pt-4">
            <div className="flex min-h-[420px] min-w-0 flex-[1_1_600px] flex-col gap-3">
              {blocked.map((wrong) => (
                <div key={wrong.fileId} role="alert" className="flex flex-wrap items-center gap-4 border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3">
                  <div className="flex-[1_1_400px]">
                    <div className="text-[17px] font-bold">{wrong.head}</div>
                    <div className="mt-0.5 text-[15px] leading-[1.45]">{wrong.body}</div>
                  </div>
                  <Button
                    onClick={() =>
                      setDecided((current) => ({
                        ...current,
                        dropped: [...current.dropped, wrong.fileId],
                      }))
                    }
                  >
                    Remove that file
                  </Button>
                  <Button
                    variant="text"
                    onClick={() =>
                      setDecided((current) => ({
                        ...current,
                        confirmed: [...current.confirmed, wrong.fileId],
                      }))
                    }
                  >
                    {wrong.useLabel}
                  </Button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-3.5">
                <span className="font-sb-cond text-xl font-bold">{foundText(team.school, sportName, shownRows.length, table.rows.length)}</span>
                <span className="text-sm text-sb-ink-3">Click any cell to edit.</span>
                <span className="flex-1" />
                <fieldset className="m-0 border-0 p-0">
                  <legend className="sr-only">Show</legend>
                  <div className="inline-flex border-[1.5px] border-sb-ink">
                    {(
                      [
                        ["all", `All ${table.rows.length}`],
                        ["look", `Needs a look ${table.rows.filter((row) => look.has(row.key)).length}`],
                        ["pron", `No pronunciation ${table.rows.filter((row) => row.player.pronunciations.length === 0).length}`],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={filter === value}
                        onClick={() => pickFilter(value)}
                        className={`min-h-11 cursor-pointer border-0 border-r border-sb-ink px-3.5 text-sm font-semibold last:border-r-0 ${filter === value ? "bg-sb-ink text-white" : "bg-white text-sb-ink"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>
              <ReviewTable
                rows={shownRows}
                look={look}
                onField={(key, field: PlayerField, value) => edit(key, (row) => editField(row, field, value, sport))}
                onPronunciations={(key, said) => edit(key, (row) => setPronunciations(row, said))}
                onStarter={(key, starter) =>
                  edit(key, (row) => ({
                    ...row,
                    player: { ...row.player, starter },
                    edited: true,
                  }))
                }
              />
              <p className="m-0 text-sm text-sb-ink-3">
                Pronunciation: write it how it sounds, stressed syllable in caps, like kass-teh-YAH-no. Two ways? Put a comma between them.
              </p>
            </div>
            <ChecksPanel
              checks={checks}
              onAnswer={(check, option) =>
                setDecided((current) => {
                  // Only the decisions are kept here: the table itself stays in `rows`, or a later edit would be hidden.
                  const { answers, choices, dropped, confirmed } = answer({ ...inputs, ...current }, check, option);
                  return { answers, choices, dropped, confirmed };
                })
              }
            />
          </div>
          <div className="sticky bottom-0 z-10 mt-3 flex flex-wrap items-center gap-4 border-t-2 border-sb-ink bg-sb-paper-2 px-[clamp(16px,2.4vw,32px)] py-3">
            <Button variant="primary" className="min-h-12 text-base" onClick={() => void save()} disabled={saving}>
              {saving ? "Saving…" : saveLabel(checks)}
            </Button>
            <Button variant="text" onClick={() => setStep("drop")}>
              Back to files
            </Button>
            {saveError && (
              <p role="alert" className="m-0 font-semibold text-sb-stamp">
                {saveError}
              </p>
            )}
            <span className="flex-1" />
            <span className="text-sm text-sb-ink-3">The original files are already deleted. Only this table is saved.</span>
          </div>
        </>
      )}

      {step === "saved" && saved && (
        <SavedStep
          school={team.school}
          sport={sportName}
          color={team.color || null}
          counts={savedCounts(table, schedule ? scheduleKeep() : null, props.savedGames)}
          files={filesRead}
          scheduleSaved={saved.scheduleSaved}
          teamHref={`/teams/${saved.id}`}
          // From game setup, the other team goes on the other side, with this one already picked (a new
          // address, so the page starts over); from an update, a new team; otherwise the steps start over here.
          again={
            props.back
              ? { href: stepHref("/teams/new", { ...props.back, [props.back.side]: saved.id, side: props.back.side === "away" ? "home" : "away" }) }
              : updating
                ? { href: "/teams/new" }
                : { onClick: props.onAgain }
          }
          gameHref={props.back ? setupHref(props.back, saved.id) : null}
        />
      )}
    </div>
  );
}
