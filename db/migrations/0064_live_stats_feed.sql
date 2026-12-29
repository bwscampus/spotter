-- Live stats from SIDEARM (Jed, Dec 29). The feed a game's live numbers come
-- from, as the school's name at SIDEARM and the sport ("harborstate/mbball"):
-- never a whole address, so nothing but SIDEARM can ever be asked. Null: no live
-- stats. The numbers are never stored. Only accounts in LIVE_STATS_ACCOUNTS can set it.
alter table called_games
  add column live_stats_feed text
  check (live_stats_feed is null or live_stats_feed ~ '^[A-Za-z0-9_-]{1,40}/(mbball|wbball)$');
