import type { LiveTeam } from "./board";

// =============================================================================
// The … menu's Find a player: anyone on either roster by number or name, for
// when the mic isn't hearing (SPEC, Live: "saying or searching one opens"). It
// is the only way by hand to an offensive lineman, who isn't on football's board.
// =============================================================================

export type FoundPlayer = { id: string; jersey: string; name: string; team: string };

/** Letters and digits only, without accents: "O'Shea-Banks" is "oshea banks". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\p{M}'’.]/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The closest first: the number itself or a last name, then a number or any part of a name that starts with it. */
export function findPlayers(teams: readonly Pick<LiveTeam, "mascot" | "school" | "players">[], typed: string, max = 6): FoundPlayer[] {
  const query = fold(typed);
  if (!query) return [];
  const rank = ({ jersey, first, last }: LiveTeam["players"][number]) => {
    const [number, front, back] = [fold(jersey), fold(first), fold(last)];
    if (number === query) return 0;
    if (back.startsWith(query)) return 1;
    if (number.startsWith(query)) return 2;
    return ` ${front} ${back}`.includes(` ${query}`) ? 3 : null;
  };
  return teams
    .flatMap((team) =>
      team.players.flatMap((player) => {
        const at = rank(player);
        const name = [player.first, player.last].filter(Boolean).join(" ");
        return at === null ? [] : [{ at, found: { id: player.id, jersey: player.jersey, name, team: team.mascot || team.school } }];
      }),
    )
    .sort((a, b) => a.at - b.at)
    .slice(0, max)
    .map(({ found }) => found);
}
