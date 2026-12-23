-- The prep board's player order (Jed, Dec 22: "One saved order per game and team, shared by both views").
-- The announcer drags players between and within a team's sections; the drop is saved here, off the voice
-- path, and read back on reload and by the printouts.
--
-- One row per game and team. sections is { "start": ["start:bell|3", ...], "bench": [...] }: each entry is
-- the section the player started in and public.roster_player_identity, because roster_players ids are
-- renewed on every roster save. A booth partner's own drags are never saved (they have no row to write).
create table board_orders (
  game_id uuid not null,
  roster_id uuid not null,
  owner_id uuid not null references users (id) on delete cascade,
  sections jsonb not null check (jsonb_typeof(sections) = 'object' and char_length(sections::text) <= 40000),
  updated_at timestamptz not null default now(),
  primary key (game_id, roster_id),
  foreign key (game_id, owner_id) references called_games (id, owner_id) on delete cascade,
  foreign key (roster_id, owner_id) references rosters (id, owner_id) on delete cascade
);
create index board_orders_owner_idx on board_orders (owner_id);
create index board_orders_roster_idx on board_orders (roster_id);
