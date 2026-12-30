/** A table row's line ("a | b | ") without its empty cells at the end. A loop: a pattern that looks for the end from every space takes minutes on a long run. */
export function withoutEmptyEnd(line: string): string {
  let end = line.length;
  while (end > 0 && (line[end - 1] === " " || line[end - 1] === "|")) end--;
  return line.slice(0, end);
}
