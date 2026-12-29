-- A saved board can be edited (Jed, Dec 29, 2026: "Allow for custom boards to
-- be edited even after the initial save").
--
-- board_templates.facts: what the reader said the board looks like
-- (lib/yourBoard/compose.ts, BoardFacts), which `spec` was built from. A redo
-- starts from it. Like `spec`, it's layout only: never a name, a number, a
-- color or the file (TECH_RULES 3). Null on boards saved before this.

alter table board_templates
  add column facts jsonb check (jsonb_typeof(facts) = 'object' and octet_length(facts::text) <= 32000);
