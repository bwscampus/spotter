-- The Post-Game Screen (Dec 5, 2026; SPEC, "Post-Game Screen"). When a game
-- ends, the laptop that called it sends its counts: how many tiles were
-- shown, and for each player how often the name was said, how often their
-- tile opened by voice and by hand, how often a hearing came close and was
-- held back, and how often a tile voice opened was closed right away. The
-- recap's "Names said most" and "Missed or unsure" are read from them.
--
-- PRIVACY. 0003 says "nothing here says who was spotted", and that was true
-- until now. Jed's answer on Dec 5: player ids with counts may be saved, and
-- nothing else. So game_recap_players holds a player's id and five whole
-- numbers: never a name, a jersey number, a transcript or a word the mic
-- heard. The names on the recap are read from the owner's own roster by id.
-- Nothing here goes to analytics or logs.
--
-- - roster_players gets unique (id, owner_id), so a recap row is pinned to a
--   player of the same owner by a composite foreign key, like every other
--   child row.
-- - called_games.recap_at: when the counts were saved; null means no recap
--   (a game ended before this, or one whose counts never arrived).
--   cards_shown (0003) holds the tiles shown, and was never written before.
-- - called_games.recap_home_players, recap_away_players: how many of each
--   team's players the recap was saved with. A team's next upload replaces
--   its players (save_roster), and their recap rows go with them (Jed, Dec 5:
--   "names drop off"); these two counts are how the page can say so.
-- - game_recap_players: one row per player per game. Deleting the game, the
--   player or the account deletes it.

alter table roster_players add constraint roster_players_id_owner_key unique (id, owner_id);

alter table called_games
  add column recap_at timestamptz,
  add column recap_home_players smallint check (recap_home_players between 0 and 600),
  add column recap_away_players smallint check (recap_away_players between 0 and 600);

create table game_recap_players (
  owner_id uuid not null references users (id) on delete cascade,
  game_id uuid not null,
  player_id uuid not null,
  -- TUNING: 9999 is far past any game; lib/recap/clean.ts holds the same line.
  said smallint not null default 0 check (said between 0 and 9999),
  opened smallint not null default 0 check (opened between 0 and 9999),
  tapped smallint not null default 0 check (tapped between 0 and 9999),
  held_back smallint not null default 0 check (held_back between 0 and 9999),
  closed_fast smallint not null default 0 check (closed_fast between 0 and 9999),
  primary key (game_id, player_id),
  -- A recap row can only join a game and a player of its own owner.
  foreign key (game_id, owner_id) references called_games (id, owner_id) on delete cascade,
  foreign key (player_id, owner_id) references roster_players (id, owner_id) on delete cascade
);

create index game_recap_players_player_idx on game_recap_players (player_id, owner_id);
create index game_recap_players_owner_idx on game_recap_players (owner_id);
