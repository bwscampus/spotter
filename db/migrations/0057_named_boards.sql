-- Several boards of your own, each with a name (Jed, Dec 7: "the 'your board'
-- should be allowed to be named (you can upload multiple of your designs)";
-- "Everything is free at the moment").
--
-- board_templates was one row per account, keyed by its owner (0056). Each row
-- now has its own id and a name; the board saved before keeps its row as "My
-- board". A sport's opening board (users.board_layouts) names the one it
-- means: 'mine' becomes 'mine:<id>'.

alter table board_templates drop constraint board_templates_pkey;
alter table board_templates
  add column id uuid primary key default gen_random_uuid(),
  add column name text not null default 'My board' check (name = btrim(name) and char_length(name) between 1 and 60);
create index board_templates_owner_idx on board_templates (owner_id);

update users u
   set board_layouts = u.board_layouts || jsonb_build_object(t.sport, 'mine:' || t.id)
  from board_templates t
 where t.owner_id = u.id and u.board_layouts ->> t.sport = 'mine';
