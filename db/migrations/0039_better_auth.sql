-- Sign-in moves to Better Auth (Dec 1): Google, or a one-time link emailed to
-- the address. No passwords.
--
-- Better Auth reads and writes the existing users table, so every owner_id in
-- the app keeps pointing at the same account and production's accounts carry
-- over. It keeps its own sessions, linked sign-in methods, emailed-link tokens
-- and rate-limit counts in the auth_* tables below. The old sessions and
-- email_tokens tables stay, unused by the new build, so v1 can still run
-- (TECH_RULES: drop no old table until a week after launch).

-- --- users: the columns Better Auth needs ---------------------------------

-- Better Auth's own flag. Filled from email_verified_at, which v1 reads; the
-- trigger below keeps that one in step, so an account confirmed under Better
-- Auth still reads as confirmed to v1.
alter table users add column email_verified boolean not null default false;
update users set email_verified = true where email_verified_at is not null;

alter table users add column image text check (image is null or char_length(image) <= 2048);
alter table users add column updated_at timestamptz not null default now();

create function stamp_email_verified()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.email_verified and new.email_verified_at is null then
    new.email_verified_at := now();
  end if;
  return new;
end;
$$;

create trigger users_stamp_email_verified
  before insert or update on users
  for each row execute function stamp_email_verified();

-- An account made from an emailed link has neither a Google id on this row nor
-- a password: Google sign-ins now live in auth_accounts.
alter table users drop constraint users_has_sign_in;

-- Better Auth looks addresses up in lower case and writes them that way. The
-- unique lower(email) index (0016) means no two rows can collide here.
update users set email = lower(email) where email <> lower(email);

-- --- Sessions -------------------------------------------------------------
-- The token is stored as it is; the browser's cookie carries it with an HMAC
-- signature made with BETTER_AUTH_SECRET, which the database never sees, so a
-- copy of this table alone can't sign anyone in (docs/SECURITY-GAPS.md).
create table auth_sessions (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (char_length(token) between 16 and 255),
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null,
  ip_address text check (ip_address is null or char_length(ip_address) <= 64),
  user_agent text check (user_agent is null or char_length(user_agent) <= 1024),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index auth_sessions_user_id_idx on auth_sessions (user_id);
create index auth_sessions_expires_at_idx on auth_sessions (expires_at);

-- --- Sign-in methods linked to an account (Google, found by Google's sub) ---
create table auth_accounts (
  id uuid primary key default gen_random_uuid(),
  account_id text not null check (char_length(account_id) between 1 and 255),
  provider_id text not null check (char_length(provider_id) between 1 and 64),
  user_id uuid not null references users (id) on delete cascade,
  -- Google's tokens, encrypted by Better Auth before they arrive here (account.encryptOAuthTokens).
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  -- Better Auth's email-and-password method, which this app never turns on.
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, account_id)
);
create index auth_accounts_user_id_idx on auth_accounts (user_id);

-- Every account that signed in with Google before keeps signing in with it,
-- found by the same Google sub.
insert into auth_accounts (id, account_id, provider_id, user_id, created_at, updated_at)
select gen_random_uuid(), google_sub, 'google', id, created_at, now()
  from users
 where google_sub is not null;

-- --- Emailed sign-in links and Better Auth's short locks --------------------
-- identifier holds the link token's SHA-256 (magicLink storeToken: "hashed"),
-- never the token itself, so a copy of this table holds no working link.
create table auth_verifications (
  id uuid primary key default gen_random_uuid(),
  identifier text not null check (char_length(identifier) <= 512),
  value text not null check (char_length(value) <= 4096),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index auth_verifications_identifier_idx on auth_verifications (identifier);
create index auth_verifications_expires_at_idx on auth_verifications (expires_at);

-- --- Rate limits (Better Auth's database storage) --------------------------
-- key is the client's network address and the route; last_request is in ms.
create table auth_rate_limits (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (char_length(key) <= 512),
  count integer not null,
  last_request bigint not null
);
