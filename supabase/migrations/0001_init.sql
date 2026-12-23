-- Week planner schema. Run once in the Supabase SQL editor (or with `supabase db push`).
-- Everything the app stores is a versioned record; only the two listed members can touch it.

create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create function public.limit_members() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.members) >= 2 then raise exception 'This planner is for two people'; end if;
  return new;
end $$;
create trigger members_limit before insert on public.members for each row execute function public.limit_members();

-- security definer: lets policies consult members without exposing the table
create function public.is_member() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = (select auth.uid()))
$$;

create sequence public.records_seq;

create table public.records (
  id         text primary key check (char_length(id) between 1 and 300),
  type       text not null check (type in ('person','settings','recipe','meal','activity','task','placement','block','tick','extra')),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 100000),
  version    integer not null default 1,
  deleted    boolean not null default false,
  seq        bigint not null default 0,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create index records_seq_idx on public.records (seq);

create function public.stamp_record() returns trigger language plpgsql as $$
begin
  new.seq := nextval('public.records_seq');
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger records_stamp before insert or update on public.records for each row execute function public.stamp_record();

alter table public.members enable row level security;  -- no policies: managed by the project owner only
alter table public.records enable row level security;
create policy records_read   on public.records for select to authenticated using (public.is_member());
create policy records_insert on public.records for insert to authenticated with check (public.is_member());
create policy records_update on public.records for update to authenticated using (public.is_member()) with check (public.is_member());
-- no delete policy: removal is a flag, so both phones learn about it

revoke all on public.members, public.records from anon, authenticated;
grant select, insert, update on public.records to authenticated;
grant usage on sequence public.records_seq to authenticated;
grant select on public.records to service_role; -- for the scheduled backup

-- Writes succeed only when based on the current version; otherwise the current record comes back.
create function public.save_record(p_id text, p_type text, p_data jsonb, p_base integer, p_deleted boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r public.records;
begin
  if not public.is_member() then raise exception 'not a member' using errcode = '42501'; end if;
  if p_base = 0 then
    insert into public.records (id, type, data, deleted) values (p_id, p_type, p_data, p_deleted)
      on conflict (id) do nothing returning * into r;
  else
    update public.records set data = p_data, deleted = p_deleted, version = version + 1
      where id = p_id and type = p_type and version = p_base returning * into r;
  end if;
  if r.id is not null then return jsonb_build_object('ok', true, 'record', to_jsonb(r)); end if;
  select * into r from public.records where id = p_id;
  return jsonb_build_object('ok', false, 'record', to_jsonb(r));
end $$;
revoke execute on function public.save_record(text, text, jsonb, integer, boolean) from public, anon;
grant execute on function public.save_record(text, text, jsonb, integer, boolean) to authenticated;
