import { Button, ButtonLink, type ButtonVariant } from "@/components/ds/Button";
import { EmptyState } from "@/components/ds/EmptyState";
import { ErrorSummary } from "@/components/ds/ErrorSummary";
import { SelectField, TextAreaField, TextField } from "@/components/ds/Field";
import { OfflineNotice } from "@/components/ds/OfflineBanner";
import { TableSkeleton } from "@/components/ds/Skeleton";
import { Band, Box } from "@/components/ds/Surface";
import { Table, TableScroll, Td, Th } from "@/components/ds/Table";
import { Tag, type TagTone } from "@/components/ds/Tag";
import { PageToolbar } from "@/components/ds/Toolbar";
import { AppHeader } from "@/components/layout/AppHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Caption, Section } from "./Section";

// The parts of the components page that need no clicking to show their states.

const BUTTONS: ReadonlyArray<{ variant: ButtonVariant; label: string }> = [
  { variant: "primary", label: "Save team" },
  { variant: "ink", label: "Leave" },
  { variant: "outline", label: "Save as draft" },
  { variant: "danger", label: "Delete team" },
  { variant: "text", label: "Cancel" },
];

// Team colours are data that comes with each team. These three are the designs' sample teams.
const TEAMS = [
  { school: "Valley Ridge", sport: "Football", players: 48, updated: "Nov 29", used: "2 games", color: "#1B2A4A", tag: "OK", tone: "ok" },
  { school: "Harbor Prep", sport: "Football", players: 51, updated: "Nov 29", used: "2 games", color: "#6E1A2B", tag: "2 pronunciations", tone: "warn" },
  { school: "Mesa Verde", sport: "Basketball", players: 15, updated: "Nov 24", used: "Not used yet", color: "#1F5B3A", tag: "No stats yet", tone: "warn" },
  { school: "Valley Ridge", sport: "Basketball", players: 15, updated: "Nov 22", used: "1 game", color: "#1B2A4A", tag: "OK", tone: "ok" },
  { school: "Harbor Prep", sport: "Ice hockey", players: 15, updated: "Nov 20", used: "Not used yet", color: "#6E1A2B", tag: "1 unmatched name", tone: "warn" },
  { school: "Mesa Verde", sport: "Football", players: 44, updated: "Nov 18", used: "1 game", color: "#1F5B3A", tag: "OK", tone: "ok" },
] as const;

const TAGS: ReadonlyArray<{ tone: TagTone; label: string }> = [
  { tone: "ink", label: "DEFAULT" },
  { tone: "ok", label: "OK" },
  { tone: "warn", label: "2 PRONUNCIATIONS" },
  { tone: "stamp", label: "NEEDS HOME TEAM" },
  { tone: "muted", label: "NOT RATED" },
];

export function StaticSections() {
  return (
    <>
      <Section id="buttons" title="BUTTONS">
        <div className="flex flex-wrap gap-x-10 gap-y-6">
          {BUTTONS.map(({ variant, label }) => (
            <div key={variant}>
              <Caption>{variant.toUpperCase()}</Caption>
              <div className="flex items-center gap-3">
                <Button variant={variant}>{label}</Button>
                <Button variant={variant} disabled>
                  {label}
                </Button>
              </div>
            </div>
          ))}
          <div>
            <Caption>A LINK THAT LOOKS LIKE A BUTTON</Caption>
            <ButtonLink variant="primary" href="#buttons">
              Add team
            </ButtonLink>
          </div>
        </div>
      </Section>

      <Section id="surfaces" title="BAND AND BOX">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <Caption>BANDS: INK, STAMP (DESTRUCTIVE CONFIRMS ONLY), AND A TEAM&apos;S OWN COLOUR</Caption>
            <Band>
              <span>STORYLINES</span>
              <span>8</span>
            </Band>
            <Band tone="stamp">
              <span>DELETE TEAM</span>
            </Band>
            {TEAMS.slice(0, 3).map((team) => (
              <Band key={team.school} teamColor={team.color}>
                <span>{team.school.toUpperCase()}</span>
              </Band>
            ))}
          </div>
          <div className="flex flex-col gap-6">
            <div>
              <Caption>BOX</Caption>
              <Box className="p-4">A white box with a 2px ink border and square corners.</Box>
            </div>
            <div className="pr-2 pb-2">
              <Caption>BOX WITH THE HARD SHADOW</Caption>
              <Box shadow className="p-4">
                The same box, standing off the page.
              </Box>
            </div>
          </div>
        </div>
      </Section>

      <Section id="toolbar" title="TOOLBAR">
        <Caption>UNDER THE HEADER ON EVERY SIGNED-IN PAGE</Caption>
        <div className="border-2 border-sb-ink">
          <PageToolbar title="Harbor Prep" crumb="Teams / Football">
            <Button variant="danger">Delete team</Button>
            <Button variant="primary">Upload new files</Button>
          </PageToolbar>
        </div>
      </Section>

      <Section id="table" title="TABLE">
        <Caption>THE HEADER STAYS PUT WHILE THE ROWS SCROLL · 44PX ROWS · NUMBERS IN MONO, RIGHT ALIGNED</Caption>
        <TableScroll className="max-h-[236px]" label="Teams">
          <Table caption="Teams">
            <thead>
              <tr>
                <Th>TEAM</Th>
                <Th>SPORT</Th>
                <Th numeric>PLAYERS</Th>
                <Th>LAST UPDATED</Th>
                <Th>USED IN</Th>
                <Th>NEEDS A LOOK</Th>
              </tr>
            </thead>
            <tbody>
              {TEAMS.map((team) => (
                <tr key={`${team.school}-${team.sport}`}>
                  <Td>
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <span aria-hidden="true" className="h-3.5 w-3.5 flex-none" style={{ backgroundColor: team.color }} />
                      {team.school}
                    </span>
                  </Td>
                  <Td>{team.sport}</Td>
                  <Td numeric>{team.players}</Td>
                  <Td>{team.updated}</Td>
                  <Td>{team.used}</Td>
                  <Td>
                    <Tag tone={team.tone}>{team.tag.toUpperCase()}</Tag>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableScroll>
      </Section>

      <Section id="tags" title="TAGS">
        <div className="flex flex-wrap gap-3">
          {TAGS.map((tag) => (
            <Tag key={tag.tone} tone={tag.tone}>
              {tag.label}
            </Tag>
          ))}
        </div>
      </Section>

      <Section id="fields" title="FIELDS">
        <div className="grid grid-cols-1 gap-x-9 gap-y-7 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <Caption>DEFAULT</Caption>
            <TextField id="f-default" label="School" placeholder="e.g. Harbor Prep" />
          </div>
          <div>
            <Caption>FILLED</Caption>
            <TextField id="f-filled" label="School" defaultValue="Harbor Prep" />
          </div>
          <div>
            <Caption>WITH HINT</Caption>
            <TextField id="f-hint" label="Pronunciation" defaultValue="kass-teh-YAH-no" hint="Stressed syllable in caps." className="font-semibold text-sb-stamp" />
          </div>
          <div>
            <Caption>ERROR · REQUIRED</Caption>
            <SelectField id="f-home" label="Home team" error="Pick a home team." defaultValue="">
              <option value="">Pick a team</option>
              <option>Valley Ridge</option>
              <option>Harbor Prep</option>
            </SelectField>
          </div>
          <div>
            <Caption>ERROR · FORMAT</Caption>
            <TextField
              id="f-email"
              label="Email"
              type="email"
              defaultValue="coach.jed@example"
              error="That email is missing something. Check the part after the @."
            />
          </div>
          <div>
            <Caption>ERROR · LIMIT</Caption>
            <TextField
              id="f-headline"
              label="Headline"
              defaultValue="Castellano needs just 57 more rushing yards for 1,000"
              error="10 of 8 words. Shorten it so it fits on the board."
            />
          </div>
          <div>
            <Caption>DISABLED</Caption>
            <TextField id="f-disabled" label="Email" defaultValue="coach.jed@example.com" disabled hint="Managed by your Google account." />
          </div>
          <div>
            <Caption>LONG TEXT</Caption>
            <TextAreaField id="f-notes" label="Anything else? (optional)" rows={3} />
          </div>
          <div>
            <Caption>ERROR SUMMARY · TOP OF THE FORM · EACH LINE JUMPS TO ITS FIELD</Caption>
            <ErrorSummary
              errors={[
                { fieldId: "f-home", message: "Pick a home team." },
                { fieldId: "f-headline", message: "Shorten the headline to 8 words." },
              ]}
            />
          </div>
        </div>
      </Section>

      <Section id="empty" title="EMPTY STATES">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <EmptyState
            glyph="+"
            title="No teams yet"
            action={
              <ButtonLink variant="primary" href="#empty">
                Add team
              </ButtonLink>
            }
          >
            Upload a roster to add your first team. A PDF, a phone photo, a spreadsheet or pasted text all work.
          </EmptyState>
          <EmptyState
            glyph="▦"
            title="No games coming up"
            action={
              <ButtonLink variant="primary" href="#empty">
                New game
              </ButtonLink>
            }
          >
            Set up your next game: pick two teams, review storylines, and your board is ready.
          </EmptyState>
          <EmptyState glyph="…" title="No drafts">
            Games you save before finishing setup show up here, with what&apos;s still missing.
          </EmptyState>
          <EmptyState glyph="✓" title="No past games yet">
            After you call a game, its recap lands here: who you named most, which storylines you used, and your rating.
          </EmptyState>
        </div>
      </Section>

      <Section id="skeleton" title="LOADING SKELETON">
        <Caption>SAME COLUMNS AS THE REAL TABLE · NO SHIMMER · ON A REAL PAGE IT WAITS 300 MS BEFORE SHOWING</Caption>
        <TableScroll>
          <TableSkeleton columns={["TEAM", "SPORT", "PLAYERS", "UPDATED"]} rows={4} />
        </TableScroll>
      </Section>

      <Section id="offline" title="OFFLINE BANNER">
        <Caption>UNDER THE HEADER ON PAGES · STAYS UNTIL THE CONNECTION IS BACK</Caption>
        <OfflineNotice />
      </Section>

      <Section id="headers" title="HEADERS AND FOOTER">
        <div className="flex flex-col gap-6">
          <div>
            <Caption>APP HEADER · ON TEAMS (A LAPTOP HEADER: IT SCROLLS SIDEWAYS HERE ON A PHONE)</Caption>
            <div className="overflow-x-auto border-2 border-sb-ink">
              <div className="min-w-[760px]">
                <AppHeader active="teams" userName="Jed Sandler" />
              </div>
            </div>
          </div>
          <div>
            <Caption>APP HEADER · ON THE NEW GAME PAGE (NO &quot;NEW GAME&quot; BUTTON, NO NAME YET)</Caption>
            <div className="overflow-x-auto border-2 border-sb-ink">
              <div className="min-w-[760px]">
                <AppHeader active="games" showNew={false} />
              </div>
            </div>
          </div>
          <div>
            <Caption>SITE HEADER · ON &quot;HOW IT WORKS&quot;</Caption>
            <div className="border-2 border-sb-ink">
              <SiteHeader active="how" />
            </div>
          </div>
          <div>
            <Caption>SITE FOOTER</Caption>
            <div className="border-2 border-sb-ink">
              <SiteFooter />
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
