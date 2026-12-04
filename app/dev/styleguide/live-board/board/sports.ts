import type { ComponentType } from "react";
import { BoxBoard } from "./BoxBoard";
import { CardGrid } from "./CardGrid";
import { FootballFormation } from "./FootballFormation";
import { FootballRows } from "./FootballRows";
import { FootballUnits } from "./FootballUnits";
import { AWAY, HOME, OPEN_TILES, type BoardTeam, type OpenTile } from "./mockBoard";
import { BaseballLineup } from "./BaseballLineup";
import { HockeyLines } from "./HockeyLines";
import { BASEBALL, FOOTBALL, HOCKEY, VOLLEYBALL } from "./mockSports";
import { VolleyballCourt } from "./VolleyballCourt";
import { NumberRows } from "./NumberRows";

// Every sport's board layouts for the mockups, with its made-up game.

export type BoardProps = { teams: BoardTeam[]; open: OpenTile[] };
export type LayoutEntry = { key: string; name: string; from: string; Board: ComponentType<BoardProps> };
export type SportMock = { label: string; away: BoardTeam; home: BoardTeam; today: string; open: OpenTile[]; layouts: LayoutEntry[] };

export const SPORTS = {
  basketball: {
    label: "Basketball",
    away: AWAY,
    home: HOME,
    today: "12/11",
    open: OPEN_TILES,
    layouts: [
      { key: "a", name: "Box board", from: "After your college and pro boards", Board: BoxBoard },
      { key: "b", name: "Card grid", from: "After your football board photo", Board: CardGrid },
      { key: "c", name: "Number rows", from: "After your basketball prep board", Board: NumberRows },
    ],
  },
  football: {
    label: "Football",
    away: FOOTBALL.away,
    home: FOOTBALL.home,
    today: FOOTBALL.today,
    open: FOOTBALL.open,
    layouts: [
      {
        key: "a",
        name: "Unit boxes",
        from: "After your spotting board: position groups, two-deep",
        Board: (p: BoardProps) => FootballUnits({ ...p, ball: FOOTBALL.ball }),
      },
      {
        key: "b",
        name: "Formation",
        from: "After broadcasters' formation charts: offense facing defense",
        Board: (p: BoardProps) => FootballFormation({ ...p, ball: FOOTBALL.ball }),
      },
      { key: "c", name: "Number rows", from: "After the number-order roster on two-deep boards", Board: FootballRows },
    ],
  },
  volleyball: {
    label: "Volleyball",
    ...VOLLEYBALL,
    layouts: [{ key: "a", name: "Rotation", from: "After the starting lineup: serving order, libero apart", Board: VolleyballCourt }],
  },
  baseball: {
    label: "Baseball",
    ...BASEBALL,
    layouts: [{ key: "a", name: "Lineup card", from: "After the PA scorecard: batting order, pitchers, bench", Board: BaseballLineup }],
  },
  hockey: {
    label: "Ice hockey",
    ...HOCKEY,
    layouts: [{ key: "a", name: "Line chart", from: "After the rink-side line chart: lines, pairs, goalies", Board: HockeyLines }],
  },
} satisfies Record<string, SportMock>;

export type SportKey = keyof typeof SPORTS;
