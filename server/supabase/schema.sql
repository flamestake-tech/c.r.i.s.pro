-- C.R.I.S. PRO — banco próprio no Supabase (PostgreSQL + Auth Google + Storage + Realtime)
-- Um único banco. As permissões são verificadas AQUI (Row Level Security), não só na interface.
-- Execute no SQL Editor do projeto Supabase (uma vez). Pode ser reexecutado: usa "if not exists"/"or replace".
--
-- Modelo: a aplicação guarda documentos JSON por caminho (o mesmo formato usado no runtime original):
--   pcs/{uid}/sheets/{ficha}      fichas do jogador                 lê: o dono e quem divide campanha com ele · escreve: o dono
--   pcs/{uid}/joins/{campanha}    campanhas em que entrou           idem
--   pcs/{uid}/ev/{id}             rolagens/chat publicados          idem
--   pcs/{uid}/hb/{id}             conteúdo próprio (homebrew)       idem
--   gm/{uid}/camps/{campanha}     campanha (dados públicos + projeção do combate ativo)   lê: mestre e membros · escreve: o mestre
--   gm/{uid}/camps/{c}/docs/{id}  documentos de missão COMPARTILHADOS                     lê: mestre e membros · escreve: o mestre
--   codes/{codigo}, idx/{campanha} índice de convites               lê: qualquer usuário logado · escreve: o mestre dono
--   rost/{campanha}/m/{uid}       participação                      lê: mestre e membros · escreve: o próprio jogador (e o mestre remove)
--   req/{campanha}/r/{id}         pedidos do mestre (dano etc.)     lê: mestre e membros · cria: o mestre · apaga: mestre ou jogador-alvo
--   data/users/{uid}/...          ÁREA PRIVADA: notas, missões, NPCs, criaturas, combates, documentos privados, rolagens ocultas
--                                 lê e escreve: SOMENTE o dono
--   content/{id}                  conteúdo global                   lê: logados · escreve: administradores

create extension if not exists pgcrypto;

create table if not exists public.docs (
  path       text primary key,
  parent     text not null,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists docs_parent_idx on public.docs (parent);
create index if not exists docs_parent_scamp_idx on public.docs (parent, (data->>'scamp'));
create index if not exists docs_parent_campid_idx on public.docs (parent, (data->>'campId'));

create table if not exists public.admins (uid uuid primary key references auth.users(id) on delete cascade);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text, avatar text, updated_at timestamptz default now()
);

-- arquivo privado liberado para os participantes de uma campanha (ex.: documento de missão compartilhado)
create table if not exists public.file_acl (
  file text not null,   -- nome do objeto no bucket: {uid}/x/{id}
  camp text not null,   -- id da campanha
  primary key (file, camp)
);

-- ---------- funções auxiliares (security definer: leem a tabela sem cair na própria RLS) ----------
create or replace function public.seg(p text, i int) returns text language sql immutable as $$ select split_part(p, '/', i) $$;

create or replace function public.camp_gm(camp text) returns text language sql stable security definer set search_path = public as $$
  select data->>'gm' from docs where path = 'idx/' || camp
$$;
create or replace function public.is_member(camp text, u text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from docs where path = 'rost/' || camp || '/m/' || u)
$$;
create or replace function public.in_camp(camp text, u text) returns boolean language sql stable security definer set search_path = public as $$
  select camp_gm(camp) = u or is_member(camp, u)
$$;
-- a e b participam de alguma campanha em comum (como mestre ou jogador)
create or replace function public.shares_camp(a text, b text) returns boolean language sql stable security definer set search_path = public as $$
  select a = b
    or exists (select 1 from docs r where r.parent like 'rost/%/m' and seg(r.path, 4) = b and in_camp(seg(r.path, 2), a))
    or exists (select 1 from docs i where i.parent = 'idx' and i.data->>'gm' = b and is_member(seg(i.path, 2), a))
$$;
create or replace function public.is_admin(u text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where uid::text = u)
$$;

create or replace function public.can_read(p text, u text) returns boolean language sql stable security definer set search_path = public as $$
  select case seg(p, 1)
    when 'data'    then seg(p, 2) = 'users' and seg(p, 3) = u
    when 'pcs'     then shares_camp(u, seg(p, 2))
    when 'gm'      then seg(p, 2) = u or (seg(p, 3) = 'camps' and seg(p, 4) <> '' and is_member(seg(p, 4), u) and not coalesce((select (d.data->'banned') ? u from docs d where d.path = 'gm/' || seg(p, 2) || '/camps/' || seg(p, 4)), false))
    when 'codes'   then u is not null
    when 'idx'     then u is not null
    when 'content' then u is not null
    when 'rost'    then in_camp(seg(p, 2), u)
    when 'req'     then in_camp(seg(p, 2), u)
    else false end
$$;
create or replace function public.can_write(p text, u text, nd jsonb) returns boolean language sql stable security definer set search_path = public as $$
  select case seg(p, 1)
    when 'data'    then seg(p, 2) = 'users' and seg(p, 3) = u
    when 'pcs'     then seg(p, 2) = u
    when 'gm'      then seg(p, 2) = u and (nd is null or nd->>'gm' is null or nd->>'gm' = u)
    when 'codes'   then nd->>'gm' = u and coalesce((select data->>'gm' from docs where path = p), u) = u
    when 'idx'     then nd->>'gm' = u and coalesce((select data->>'gm' from docs where path = p), u) = u
    when 'content' then is_admin(u)
    when 'rost'    then seg(p, 4) = u and seg(p, 3) = 'm' and camp_gm(seg(p, 2)) is not null and (nd->>'uid') = u
    when 'req'     then camp_gm(seg(p, 2)) = u
    else false end
$$;
create or replace function public.can_delete(p text, u text, od jsonb) returns boolean language sql stable security definer set search_path = public as $$
  select case seg(p, 1)
    when 'data'    then seg(p, 2) = 'users' and seg(p, 3) = u
    when 'pcs'     then seg(p, 2) = u
    when 'gm'      then seg(p, 2) = u
    when 'codes'   then od->>'gm' = u
    when 'idx'     then od->>'gm' = u
    when 'content' then is_admin(u)
    when 'rost'    then seg(p, 4) = u or camp_gm(seg(p, 2)) = u
    when 'req'     then camp_gm(seg(p, 2)) = u or od->>'target' = u
    else false end
$$;

-- o "parent" é sempre derivado do caminho (não confia no cliente)
create or replace function public.docs_before() returns trigger language plpgsql as $$
begin
  new.parent := regexp_replace(new.path, '/[^/]+$', '');
  new.updated_at := now();
  if length(new.data::text) > 262144 then raise exception 'documento acima de 256 KiB'; end if;
  return new;
end $$;
drop trigger if exists docs_before on public.docs;
create trigger docs_before before insert or update on public.docs for each row execute function public.docs_before();

alter table public.docs enable row level security;
drop policy if exists docs_sel on public.docs; drop policy if exists docs_ins on public.docs; drop policy if exists docs_upd on public.docs; drop policy if exists docs_del on public.docs;
create policy docs_sel on public.docs for select to authenticated using (can_read(path, auth.uid()::text));
create policy docs_ins on public.docs for insert to authenticated with check (can_write(path, auth.uid()::text, data));
create policy docs_upd on public.docs for update to authenticated using (can_write(path, auth.uid()::text, data)) with check (can_write(path, auth.uid()::text, data));
create policy docs_del on public.docs for delete to authenticated using (can_delete(path, auth.uid()::text, data));

alter table public.profiles enable row level security;
drop policy if exists prof_sel on public.profiles; drop policy if exists prof_upd on public.profiles;
create policy prof_sel on public.profiles for select to authenticated using (true);
create policy prof_upd on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

alter table public.admins enable row level security;
drop policy if exists adm_sel on public.admins;
create policy adm_sel on public.admins for select to authenticated using (uid = auth.uid());

alter table public.file_acl enable row level security;
drop policy if exists acl_sel on public.file_acl; drop policy if exists acl_ins on public.file_acl; drop policy if exists acl_del on public.file_acl;
create policy acl_sel on public.file_acl for select to authenticated using (split_part(file, '/', 1) = auth.uid()::text or in_camp(camp, auth.uid()::text));
create policy acl_ins on public.file_acl for insert to authenticated with check (split_part(file, '/', 1) = auth.uid()::text and in_camp(camp, auth.uid()::text));
create policy acl_del on public.file_acl for delete to authenticated using (split_part(file, '/', 1) = auth.uid()::text);

-- perfil criado no primeiro login (nome vindo da conta Google)
create or replace function public.on_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name, avatar) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.on_new_user();

-- ---------- tempo real ----------
-- inserções/alterações chegam só a quem pode LER a linha (RLS). Exclusões enviam apenas a chave (o caminho).
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'docs') then
    alter publication supabase_realtime add table public.docs;
  end if;
end $$;

-- ---------- arquivos (Storage) ----------
-- Bucket PRIVADO "files". Nomes: {uid}/p/{id}  → imagens e documentos que acompanham fichas (lê: quem divide campanha com o dono)
--                                {uid}/x/{id}  → arquivos estritos (documentos de missão, documentos privados): lê só o dono,
--                                                 ou participantes de uma campanha listada em file_acl (quando o mestre compartilha).
-- Não há URL pública: o app baixa com o token do usuário (service worker sw.js).
insert into storage.buckets (id, name, public, file_size_limit) values ('files', 'files', false, 52428800)
  on conflict (id) do update set public = false;

drop policy if exists files_ins on storage.objects; drop policy if exists files_sel on storage.objects; drop policy if exists files_del on storage.objects; drop policy if exists files_upd on storage.objects;
create policy files_ins on storage.objects for insert to authenticated with check (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text and (storage.foldername(name))[2] in ('p', 'x'));
create policy files_upd on storage.objects for update to authenticated using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy files_del on storage.objects for delete to authenticated using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy files_sel on storage.objects for select to authenticated using (
  bucket_id = 'files' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or ((storage.foldername(name))[2] = 'p' and public.shares_camp(auth.uid()::text, (storage.foldername(name))[1]))
    or ((storage.foldername(name))[2] = 'x' and exists (select 1 from public.file_acl a where a.file = name and public.in_camp(a.camp, auth.uid()::text)))
  ));

-- Para tornar alguém administrador (pode editar o conteúdo global):
--   insert into public.admins (uid) select id from auth.users where email = 'seu-email@gmail.com';
