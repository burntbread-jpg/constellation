-- Preserve old API delivery counts separately from visible cards.
alter table public.recommendation_metrics_daily
  add column if not exists traffic text not null default 'legacy' check (traffic in ('legacy','live','check')),
  drop constraint if exists recommendation_metrics_daily_pkey,
  drop constraint if exists recommendation_metrics_mode_check,
  drop constraint if exists recommendation_metrics_event_check,
  drop constraint if exists recommendation_metrics_source_media_check,
  drop constraint if exists recommendation_metrics_target_media_check,
  drop constraint if exists recommendation_metrics_daily_connection_mode_check,
  drop constraint if exists recommendation_metrics_daily_event_type_check,
  drop constraint if exists recommendation_metrics_daily_source_media_type_check,
  drop constraint if exists recommendation_metrics_daily_target_media_type_check;
alter table public.recommendation_metrics_daily
  add primary key (metric_date,traffic,connection_mode,source_media_type,target_media_type,event_type),
  add constraint recommendation_metrics_mode_check check (connection_mode in ('story','mood','idea','visual','deep','discovery')),
  add constraint recommendation_metrics_event_check check (event_type in ('impression','click','open','like','hide','save')),
  add constraint recommendation_metrics_source_media_check check (source_media_type in ('ANIME','FILM','TV','BOOK','MANGA','GAME','OTHER')),
  add constraint recommendation_metrics_target_media_check check (target_media_type in ('ANIME','FILM','TV','BOOK','MANGA','GAME','OTHER'));

create or replace function public.record_recommendation_metrics(p_events jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare v_count integer := 0;
begin
  if jsonb_typeof(coalesce(p_events, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_events, '[]'::jsonb)) > 100 then
    raise exception 'invalid recommendation metric batch';
  end if;

  with normalized as (
    select
      current_date as metric_date,
      case when item->>'traffic' in ('live','check') then item->>'traffic' else 'legacy' end as traffic,
      case when item->>'mode' in ('story','mood','idea','visual','deep','discovery') then item->>'mode' else 'deep' end as connection_mode,
      case when upper(coalesce(item->>'source_media_type','')) in ('ANIME','FILM','TV','BOOK','MANGA','GAME','OTHER') then upper(item->>'source_media_type') else 'OTHER' end as source_media_type,
      case when upper(coalesce(item->>'target_media_type','')) in ('ANIME','FILM','TV','BOOK','MANGA','GAME','OTHER') then upper(item->>'target_media_type') else 'OTHER' end as target_media_type,
      item->>'event_type' as event_type,
      greatest(1, least(100, coalesce(nullif(item->>'count','')::integer, 1)))::bigint as event_count
    from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) item
    where item->>'event_type' in ('impression','like','hide','save','click','open')
  ), grouped as (
    select metric_date, traffic, connection_mode, source_media_type, target_media_type, event_type, sum(event_count)::bigint as event_count
    from normalized
    group by metric_date, traffic, connection_mode, source_media_type, target_media_type, event_type
  )
  insert into public.recommendation_metrics_daily as metric (
    metric_date, traffic, connection_mode, source_media_type, target_media_type, event_type, event_count, updated_at
  )
  select metric_date, traffic, connection_mode, source_media_type, target_media_type, event_type, event_count, now()
  from grouped
  on conflict (metric_date, traffic, connection_mode, source_media_type, target_media_type, event_type)
  do update set event_count = metric.event_count + excluded.event_count, updated_at = excluded.updated_at;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.record_recommendation_metrics(jsonb) from public,anon,authenticated;
grant execute on function public.record_recommendation_metrics(jsonb) to service_role;
