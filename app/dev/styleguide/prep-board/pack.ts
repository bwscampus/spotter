import type { Info, Player, Section } from "./teams";

// Where every box goes in the Boxes view. A section starts on its own row,
// unless all of it fits in the space the last one left (a quarterback beside
// the running backs), so no room is lost. What's still empty at the end of a
// row takes a team info tile.

export type Cell = { player: Player; section: Section; order: number } | { info: Info; span: number };
export type Band = { section: Section; from: number; span: number };
export type Row = { bands: Band[]; cells: Cell[] };

const used = (row: Row) => row.cells.reduce((n, c) => n + ("info" in c ? c.span : 1), 0);

export function pack(sections: Section[], cols: number, info: Info[]): Row[] {
  const rows: Row[] = [];
  for (const section of sections) {
    const { players } = section;
    if (!players.length) continue;
    const cells = players.map((player, i) => ({ player, section, order: i + 1 }));
    const last = rows.at(-1);
    if (last && players.length <= cols - used(last)) {
      const before = last.cells.at(-1);
      if (!last.bands.length && before && "section" in before) last.bands.push({ section: before.section, from: 0, span: used(last) });
      last.bands.push({ section, from: used(last), span: players.length });
      last.cells.push(...cells);
      continue;
    }
    for (let i = 0; i < cells.length; i += cols) rows.push({ bands: i ? [] : [{ section, from: 0, span: cols }], cells: cells.slice(i, i + cols) });
  }
  // One tile per gap first; the widest gaps split while there are tiles left.
  const gaps = rows.flatMap((row) => (used(row) < cols ? [{ row, parts: [cols - used(row)] }] : []));
  let spare = info.length - gaps.length;
  while (spare > 0) {
    const widest = gaps.filter((g) => g.parts[0] > 1).sort((a, b) => b.parts[0] - a.parts[0])[0];
    if (!widest) break;
    widest.parts = [widest.parts[0] - 1, ...widest.parts.slice(1), 1];
    spare--;
  }
  let next = 0;
  for (const { row, parts } of gaps) {
    const band = row.bands.at(-1);
    if (band) band.span = cols - band.from;
    for (const span of parts) if (info[next]) row.cells.push({ info: info[next++], span });
  }
  return rows;
}

/** Three or four across: whichever lets the type be bigger on a 1440x900 screen. */
export function columnsFor(sections: Section[]): 3 | 4 {
  const size = (cols: number) => {
    const rows = pack(sections, cols, []);
    const bands = rows.filter((r) => r.bands.length).length;
    return Math.min(550 / cols / 145, (735 - bands * 22) / rows.length / 128);
  };
  return size(3) >= size(4) ? 3 : 4;
}
