-- Totals only: no user IDs, names or emails leave this function
create or replace function public.family_favorites()
returns table (movie jsonb, fans bigint)
language sql stable security definer set search_path = ''
as $$
  select (array_agg(f.movie))[1], count(distinct f.user_id)
  from public.favorites f
  group by f.movie_key
  order by count(distinct f.user_id) desc, f.movie_key
$$;
revoke execute on function public.family_favorites() from public, anon;
grant execute on function public.family_favorites() to authenticated;
