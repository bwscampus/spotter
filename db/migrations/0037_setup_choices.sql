-- What an account chooses in setup (build phase 5, Dec 1, 2026): what to call
-- them, and which board they get by default.
--
-- display_name        "What should we call you?" The name Google gives us
--                     (users.name) is written again at every Google sign-in,
--                     so the announcer's own answer needs its own column.
-- football_template   F1, F2 or F3. Null means the sport's default (F1).
-- basketball_template B1, B2 or B3. Null means the default (B1).
-- court_home_side     Which side of the screen the home team sits on for a
--                     court sport. Right by default (Jed, Nov 30).
--
-- Ice hockey, volleyball and baseball use the number lookup board for now and
-- have nothing to choose. The board seat still comes from the kinds of
-- announcing in "About you" (lib/board/seat.ts); choosing it directly, and
-- the screen-size calibration, arrive with Settings in build phase 10.
--
-- Columns on users, so every one belongs to exactly one account and is
-- deleted with it. Nothing is dropped, and v1 never reads these.

alter table users
  add column display_name text
    constraint users_display_name_check check (display_name is null or char_length(display_name) between 1 and 60),
  add column football_template text
    constraint users_football_template_check check (football_template is null or football_template in ('F1', 'F2', 'F3')),
  add column basketball_template text
    constraint users_basketball_template_check check (basketball_template is null or basketball_template in ('B1', 'B2', 'B3')),
  add column court_home_side text not null default 'right'
    constraint users_court_home_side_check check (court_home_side in ('left', 'right'));
