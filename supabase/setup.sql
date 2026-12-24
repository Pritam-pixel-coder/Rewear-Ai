begin;
create table public.wardrobes (
 owner uuid primary key references auth.users on delete cascade default auth.uid(),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<1000000),
 revision integer not null default 1
);
alter table public.wardrobes enable row level security;
create policy own_library on public.wardrobes for all to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
revoke all on public.wardrobes from anon,authenticated;
grant select,insert,update,delete on public.wardrobes to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('garments','garments',false,4000000,array['image/jpeg','image/webp','image/png']);
create policy read_garment on storage.objects for select to authenticated using(bucket_id='garments' and (storage.foldername(name))[1]=auth.uid()::text);
create policy add_garment on storage.objects for insert to authenticated with check(bucket_id='garments' and (storage.foldername(name))[1]=auth.uid()::text);
create policy delete_garment on storage.objects for delete to authenticated using(bucket_id='garments' and (storage.foldername(name))[1]=auth.uid()::text);
create table public.ai_usage(owner uuid primary key references auth.users on delete cascade, minute timestamptz, calls integer);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon,authenticated;
create function public.reserve_ai() returns boolean language sql security definer set search_path='' as $$
insert into public.ai_usage as u values(auth.uid(),date_trunc('minute',now()),1)
on conflict(owner) do update set minute=excluded.minute,calls=case when u.minute=excluded.minute then u.calls+1 else 1 end returning calls<=8
$$;
revoke execute on function public.reserve_ai() from public,anon;
grant execute on function public.reserve_ai() to authenticated;
commit;
