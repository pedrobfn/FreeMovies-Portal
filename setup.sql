create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,20}$')
);
create unique index on public.profiles (lower(username));
alter table public.profiles enable row level security;

create table public.favorites (
  user_id uuid not null references auth.users on delete cascade,
  movie_key text not null,
  movie jsonb not null,
  primary key (user_id, movie_key)
);
alter table public.favorites enable row level security;
create policy "own favorites" on public.favorites for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, delete on public.favorites to authenticated;

create function public.add_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (new.id, new.raw_user_meta_data->>'username');
  return new;
end $$;
create trigger add_profile after insert on auth.users for each row execute function public.add_profile();

create function public.username_taken(name text) returns boolean language sql security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where lower(username) = lower(name)) $$;

create function public.delete_me() returns void language sql security definer set search_path = '' as
$$ delete from auth.users where id = auth.uid() $$;
revoke execute on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
