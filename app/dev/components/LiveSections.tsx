"use client";

import { useState } from "react";
import { Button } from "@/components/ds/Button";
import { Delayed } from "@/components/ds/Delayed";
import { ConfirmModal } from "@/components/ds/Modal";
import { Segmented } from "@/components/ds/Segmented";
import { TableSkeleton } from "@/components/ds/Skeleton";
import { Box } from "@/components/ds/Surface";
import { TabLinks, TabPanel, Tabs } from "@/components/ds/Tabs";
import { ToastProvider, useToast } from "@/components/ds/Toast";
import { Caption, Section } from "./Section";

// The parts of the components page you have to click to see: the segmented
// control, tabs, the confirm modal, toasts and the delayed skeleton.

type Sport = "football" | "basketball" | "ice_hockey";
type TeamTab = "roster" | "stats" | "schedule" | "games";

const SPORTS = [
  { value: "football", label: "Football" },
  { value: "basketball", label: "Basketball" },
  { value: "ice_hockey", label: "Ice hockey" },
] as const;

const TEAM_TABS = [
  { id: "roster", label: "ROSTER" },
  { id: "stats", label: "STATS" },
  { id: "schedule", label: "SCHEDULE" },
  { id: "games", label: "GAMES" },
] as const;

export function LiveSections() {
  return (
    <ToastProvider>
      <ChoiceSection />
      <ModalSection />
      <ToastSection />
      <DelayedSection />
    </ToastProvider>
  );
}

function ChoiceSection() {
  const [sport, setSport] = useState<Sport>("football");
  const [tab, setTab] = useState<TeamTab>("roster");

  return (
    <Section id="choices" title="SEGMENTED CONTROL AND TABS">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div>
          <Caption>SEGMENTED CONTROL · REAL RADIO BUTTONS · ARROW KEYS MOVE THE CHOICE</Caption>
          <Segmented label="Sport" name="dev-sport" options={SPORTS} value={sport} onChange={setSport} />
          <p className="mt-3 mb-0 text-sm text-sb-ink-3" data-testid="sport-picked">
            Picked: {SPORTS.find((option) => option.value === sport)?.label}
          </p>
        </div>
        <div>
          <Caption>TABS THAT SWAP A PANEL · LEFT AND RIGHT MOVE BETWEEN THEM</Caption>
          <Box>
            <div className="border-b-2 border-sb-ink px-2">
              <Tabs label="Team" idBase="dev-team" tabs={TEAM_TABS} value={tab} onChange={setTab} />
            </div>
            {TEAM_TABS.map((item) => (
              <TabPanel key={item.id} idBase="dev-team" id={item.id} current={item.id === tab}>
                <p className="m-0 p-4">The {item.label.toLowerCase()} panel for Harbor Prep.</p>
              </TabPanel>
            ))}
          </Box>
          <div className="mt-6">
            <Caption>TABS THAT ARE LINKS · EACH HAS ITS OWN ADDRESS</Caption>
            <TabLinks
              label="Games"
              tabs={[
                { href: "?games=upcoming#choices", label: "UPCOMING 2", current: true },
                { href: "?games=drafts#choices", label: "DRAFTS 2", current: false },
                { href: "?games=past#choices", label: "PAST 3", current: false },
              ]}
            />
          </div>
        </div>
      </div>
    </Section>
  );
}

function ModalSection() {
  const [open, setOpen] = useState<"none" | "danger" | "neutral">("none");
  const [last, setLast] = useState("Nothing yet.");
  const close = () => setOpen("none");

  return (
    <Section id="modal" title="CONFIRM MODAL">
      <Caption>FOCUS STARTS ON CANCEL · ESC CLOSES · FOCUS RETURNS TO THE BUTTON THAT OPENED IT · THE BACKDROP DOES NOTHING</Caption>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="danger" onClick={() => setOpen("danger")}>
          Delete team
        </Button>
        <Button variant="outline" onClick={() => setOpen("neutral")}>
          Leave this page
        </Button>
        <span className="text-sm text-sb-ink-3" data-testid="modal-result">
          Last answer: {last}
        </span>
      </div>

      <ConfirmModal
        open={open === "danger"}
        tone="danger"
        band="DELETE TEAM"
        title="Delete Harbor Prep football?"
        confirmLabel="Delete team"
        onConfirm={() => setLast("Deleted (not really: this is a demo).")}
        onClose={close}
      >
        This removes 48 players, their pronunciations, stats and schedule. You can&apos;t undo it.
      </ConfirmModal>

      <ConfirmModal
        open={open === "neutral"}
        band="UNSAVED CHANGES"
        title="Leave without saving?"
        cancelLabel="Stay"
        confirmLabel="Leave"
        onConfirm={() => setLast("Left.")}
        onClose={close}
      >
        Your storyline edits haven&apos;t been saved.
      </ConfirmModal>
    </Section>
  );
}

function ToastSection() {
  const toast = useToast();

  return (
    <Section id="toasts" title="TOASTS">
      <Caption>BOTTOM RIGHT · ONE AT A TIME · SUCCESS AND INFO 4 S, UNDO 6 S, ERRORS STAY</Caption>
      <div className="flex flex-wrap gap-3">
        <Button
          onClick={() => toast.show({ kind: "success", message: "Harbor Prep football saved.", action: { label: "View team", onAction: () => {} } })}
        >
          Success
        </Button>
        <Button
          onClick={() =>
            toast.show({
              kind: "error",
              message: "Couldn't save your changes. Check your connection, then try again.",
              action: { label: "Retry", onAction: () => {} },
            })
          }
        >
          Error
        </Button>
        <Button onClick={() => toast.show({ kind: "info", message: "Draft saved. Find it under Games, Drafts." })}>Info</Button>
        <Button onClick={() => toast.show({ kind: "undo", message: "Storyline hidden.", action: { label: "Undo", onAction: () => {} } })}>Undo</Button>
      </div>
    </Section>
  );
}

function DelayedSection() {
  // Changing the key starts the 300 ms wait again.
  const [run, setRun] = useState(0);

  return (
    <Section id="delayed" title="SKELETON AFTER 300 MS">
      <Caption>PRESS THE BUTTON: THE BOX IS EMPTY FOR 300 MS, THEN THE SKELETON APPEARS. A FAST LOAD NEVER FLASHES ONE.</Caption>
      <Button onClick={() => setRun(run + 1)}>Load again</Button>
      <Box className="mt-3 min-h-[136px]" data-testid="delayed-box">
        <Delayed key={run}>
          <TableSkeleton columns={["TEAM", "SPORT", "PLAYERS"]} rows={2} />
        </Delayed>
      </Box>
    </Section>
  );
}
