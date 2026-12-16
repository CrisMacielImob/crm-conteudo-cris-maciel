-- Central de Conteudo 2027: gravacoes, planejamento, estrategias, orcamento e
-- CAP trimestral. Rode inteiro no SQL Editor, depois do schema.sql. So
-- acrescenta: nao apaga nem altera card, ideia ou decisao que ja existe.
--
-- Diferente das tabelas do schema.sql, estas exigem login. O repositorio e a
-- chave do site sao publicos, e aqui moram vendas dos corretores e dinheiro.
-- Ter conta no Supabase nao basta: so entra quem esta na tabela `equipe`.
--
-- Depois de rodar:
--   1. Authentication > Sign In / Providers: desligue "Allow new users to sign up".
--   2. Authentication > Users > Add user: crie cada pessoa, com senha.
--   3. Table Editor > equipe: uma linha por pessoa, com o MESMO e-mail, em
--      minusculas. Nao escreva e-mails neste arquivo, o repositorio e publico.

-- ---------- QUEM ENTRA ----------
create table if not exists public.equipe (
  email text primary key check (email = lower(email)),
  nome text not null,
  papel text not null check (papel in ('direcao','filmmaker','corretor','maquina')),
  corretor text,                          -- o @ do Instagram, como em cap.js
  decide boolean not null default false,  -- so o Breno: aprova ideia, plano e gravacao
  check (papel <> 'corretor' or corretor is not null),
  check (not decide or papel = 'direcao')
);

create or replace function public.meu_email() returns text
language sql stable set search_path = '' as $$ select lower(auth.jwt() ->> 'email') $$;

create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = '' as
$$ select papel from public.equipe where email = public.meu_email() $$;

create or replace function public.meu_corretor() returns text
language sql stable security definer set search_path = '' as
$$ select corretor from public.equipe where email = public.meu_email() $$;

create or replace function public.eu_decido() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce((select decide from public.equipe where email = public.meu_email()), false) $$;

-- ---------- PEDIDOS DE GRAVACAO ----------
-- etapa: 1 Pedido, 2 Agendado, 3 Gravado, 4 Em edicao, 5 Revisao do Breno,
--        6 Material pronto, 7 Postado
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  corretor text not null,
  endereco text not null,
  codigo text not null,
  tipo_imovel text not null,
  valor numeric not null,
  data date not null,
  hora time not null,
  materiais text[] not null check (cardinality(materiais) > 0),   -- fotos | tour | imovel
  obs text not null default '',
  etapa integer not null default 1 check (etapa between 1 and 7),
  cancelado boolean not null default false,
  ajuste text not null default '',
  link_material text not null default '',
  link_post text not null default '',
  card_id uuid references public.cards(id) on delete set null,
  historico jsonb not null default '[]',   -- [{ etapa, at, por }], escrito pelo banco
  criado_por text not null default '',
  criado_em timestamptz not null default now()
);

create or replace function public.pedido_regras() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := coalesce(public.meu_email(), '');
    new.historico := '[]';
    if public.meu_papel() = 'corretor' then
      new.etapa := 1; new.cancelado := false; new.card_id := null;
      new.ajuste := ''; new.link_material := ''; new.link_post := '';
    end if;
  else
    new.historico := old.historico; new.criado_por := old.criado_por; new.criado_em := old.criado_em;
  end if;
  if new.etapa >= 6 and (tg_op = 'INSERT' or old.etapa < 6) and not public.eu_decido() then
    raise exception 'So o Breno aprova o material.';
  end if;
  if tg_op = 'INSERT' or new.etapa <> old.etapa or new.cancelado <> old.cancelado then
    new.historico := new.historico || jsonb_build_array(jsonb_build_object(
      'etapa', new.etapa, 'cancelado', new.cancelado, 'at', now(), 'por', public.meu_email()));
  end if;
  return new;
end $$;
drop trigger if exists pedido_regras on public.pedidos;
create trigger pedido_regras before insert or update on public.pedidos
  for each row execute function public.pedido_regras();

-- O corretor ve a semana do filmmaker, mas so o horario, sem endereco de colega.
create or replace function public.agenda_ocupada(de date, ate date)
returns table (data date, hora time) language sql stable security definer set search_path = '' as $$
  select p.data, p.hora from public.pedidos p
  where public.meu_papel() is not null and not p.cancelado and p.etapa >= 2 and p.data between de and ate
$$;

-- ---------- ESTRATEGIAS ----------
create table if not exists public.estrategias (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descricao text not null default '',
  status text not null default 'ideia' check (status in ('ideia','aprovada','nao_aprovada','execucao','feita')),
  custo_estimado numeric,
  custo_real numeric,
  responsavel text not null default '',
  prazo date,
  motivo text not null default '',
  resultado text not null default '',
  feita_em date,
  criado_por text not null default '',
  criado_em timestamptz not null default now()
);

-- ---------- PLANO DO MES ----------
create table if not exists public.planos (
  mes text primary key check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  secoes jsonb not null default '{}',     -- as chaves estao em PLANO_SECOES, em plano.js
  link text not null default '',
  status text not null default 'rascunho' check (status in ('rascunho','pronto','aprovado')),
  ajuste text not null default '',
  aprovado_em timestamptz,
  criado_por text not null default '',
  atualizado_em timestamptz not null default now()
);

-- Ideia e plano so saem do lugar com o Breno. O Mac Mini propoe, nao aprova.
create or replace function public.so_breno_aprova() returns trigger
language plpgsql security definer set search_path = '' as $$
declare antes text := case when tg_op = 'UPDATE' then old.status end;
begin
  if tg_table_name = 'estrategias' then
    if not public.eu_decido() and (
         (new.status <> 'ideia' and antes is null) or
         (antes = 'ideia' and new.status <> 'ideia') or
         (antes = 'nao_aprovada' and new.status <> antes) or
         (antes in ('aprovada','execucao','feita') and new.status = 'nao_aprovada')) then
      raise exception 'So o Breno aprova ou reprova ideia.';
    end if;
  else
    if not public.eu_decido() and (new.status = 'aprovado' or antes = 'aprovado') then
      raise exception 'So o Breno aprova o plano, e plano aprovado so muda com ele.';
    end if;
    new.atualizado_em := now();
  end if;
  return new;
end $$;
drop trigger if exists so_breno_aprova on public.estrategias;
create trigger so_breno_aprova before insert or update on public.estrategias
  for each row execute function public.so_breno_aprova();
drop trigger if exists so_breno_aprova on public.planos;
create trigger so_breno_aprova before insert or update on public.planos
  for each row execute function public.so_breno_aprova();

-- ---------- ORCAMENTO ----------
-- Custo de ideia aprovada nao entra aqui: a tela soma direto de `estrategias`.
create table if not exists public.orcamento (
  id uuid primary key default gen_random_uuid(),
  mes text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  categoria text not null,
  descricao text not null,
  tipo text not null default 'variavel' check (tipo in ('fixo','variavel','acao','unica')),
  previsto numeric,      -- vazio quer dizer "falta levantar", nao zero
  realizado numeric,
  criado_em timestamptz not null default now()
);

-- ---------- CAP TRIMESTRAL ----------
-- Parte da Sandra. periodo: '2027-01' para os numeros do mes, '2027-T1' para o
-- sim ou nao do trimestre.
create table if not exists public.cap_fichas (
  corretor text not null,
  periodo text not null check (periodo ~ '^\d{4}-(0[1-9]|1[0-2]|T[1-4])$'),
  vendas integer, locacoes integer,
  captacoes_venda integer, captacoes_locacao integer,
  crm_ok boolean, atualizacao_ok boolean,
  primary key (corretor, periodo)
);

-- Video do corretor conta como post e tambem cumpre a meta de 1 video no mes.
alter table public.cap_itens add column if not exists video boolean not null default false;
alter table public.cap_itens add column if not exists reivindicacoes jsonb not null default '[]';  -- [{ corretor, at }]

-- Quantas das 4 metas da Sandra cada um bateu. O ranking e de todos; o numero
-- de vendas de um colega, nao.
create or replace function public.cap_parcial(tri text)
returns table (corretor text, batidas integer)
language sql stable security definer set search_path = '' as $$
  with meses as (
    select left(tri, 4) || '-' || lpad((((right(tri, 1)::int - 1) * 3) + n)::text, 2, '0') as m
    from generate_series(1, 3) n
  ), porcorretor as (
    select f.corretor,
      count(*) filter (where f.periodo in (select m from meses) and (f.vendas >= 1 or f.locacoes >= 2)) as mv,
      count(*) filter (where f.periodo in (select m from meses)
        and coalesce(f.captacoes_venda, 0) + coalesce(f.captacoes_locacao, 0) >= 20) as mc,
      bool_or(f.periodo = tri and coalesce(f.crm_ok, false)) as crm,
      bool_or(f.periodo = tri and coalesce(f.atualizacao_ok, false)) as atu
    from public.cap_fichas f group by f.corretor
  )
  select p.corretor, (mv = 3)::int + (mc = 3)::int + crm::int + atu::int from porcorretor p
  where public.meu_papel() is not null and tri ~ '^\d{4}-T[1-4]$'
$$;

-- O corretor puxa para ele uma avaliacao sem nome. O primeiro leva e ja conta;
-- se um segundo pedir a mesma, sai da conta e a Sandra decide.
create or replace function public.cap_reivindicar(item uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare eu text := public.meu_corretor(); x public.cap_itens;
begin
  if public.meu_papel() is distinct from 'corretor' then raise exception 'So corretor reivindica.'; end if;
  select * into x from public.cap_itens where id = item for update;
  if not found or x.tipo <> 'avaliacao' then raise exception 'Avaliacao nao encontrada.'; end if;
  if x.reivindicacoes @> jsonb_build_array(jsonb_build_object('corretor', eu)) then return; end if;
  if x.status = 'nao_conta' or (cardinality(x.corretores) > 0 and x.reivindicacoes = '[]') then
    raise exception 'Esta avaliacao ja tem dono.';
  end if;
  update public.cap_itens set
    reivindicacoes = x.reivindicacoes || jsonb_build_array(jsonb_build_object('corretor', eu, 'at', now())),
    corretores = array_append(x.corretores, eu),
    status = case when x.reivindicacoes = '[]' then 'conta' else 'pendente' end,
    motivo = case when x.reivindicacoes = '[]' then '' else 'Mais de um corretor disse que é dele. A Sandra decide.' end
  where id = item;
end $$;

-- ---------- QUEM VE E QUEM MEXE ----------
do $$
declare t text;
begin
  foreach t in array array['equipe','pedidos','estrategias','planos','orcamento','cap_fichas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

drop policy if exists "equipe: le a propria" on public.equipe;
create policy "equipe: le a propria" on public.equipe for select to authenticated
  using (email = public.meu_email() or public.meu_papel() = 'direcao');

drop policy if exists "pedidos: le" on public.pedidos;
create policy "pedidos: le" on public.pedidos for select to authenticated
  using (public.meu_papel() in ('direcao','filmmaker','maquina') or corretor = public.meu_corretor());
drop policy if exists "pedidos: cria" on public.pedidos;
create policy "pedidos: cria" on public.pedidos for insert to authenticated
  with check (public.meu_papel() in ('direcao','filmmaker') or corretor = public.meu_corretor());
drop policy if exists "pedidos: muda" on public.pedidos;
create policy "pedidos: muda" on public.pedidos for update to authenticated
  using (public.meu_papel() in ('direcao','filmmaker')) with check (public.meu_papel() in ('direcao','filmmaker'));

drop policy if exists "estrategias: le" on public.estrategias;
create policy "estrategias: le" on public.estrategias for select to authenticated
  using (public.meu_papel() in ('direcao','filmmaker','maquina'));
drop policy if exists "estrategias: cria" on public.estrategias;
create policy "estrategias: cria" on public.estrategias for insert to authenticated
  with check (public.meu_papel() in ('direcao','filmmaker','maquina'));
drop policy if exists "estrategias: muda" on public.estrategias;
create policy "estrategias: muda" on public.estrategias for update to authenticated
  using (public.meu_papel() = 'direcao') with check (public.meu_papel() = 'direcao');

drop policy if exists "planos: le" on public.planos;
create policy "planos: le" on public.planos for select to authenticated
  using (public.meu_papel() in ('direcao','filmmaker','maquina'));
drop policy if exists "planos: cria" on public.planos;
create policy "planos: cria" on public.planos for insert to authenticated
  with check (public.meu_papel() in ('direcao','maquina'));
drop policy if exists "planos: muda" on public.planos;
create policy "planos: muda" on public.planos for update to authenticated
  using (public.meu_papel() in ('direcao','maquina')) with check (public.meu_papel() in ('direcao','maquina'));

-- Filmmaker de fora de proposito. O Mac Mini le para montar o plano com custo.
drop policy if exists "orcamento: le" on public.orcamento;
create policy "orcamento: le" on public.orcamento for select to authenticated
  using (public.meu_papel() in ('direcao','maquina'));
drop policy if exists "orcamento: mexe" on public.orcamento;
create policy "orcamento: mexe" on public.orcamento for all to authenticated
  using (public.meu_papel() = 'direcao') with check (public.meu_papel() = 'direcao');

drop policy if exists "cap_fichas: le" on public.cap_fichas;
create policy "cap_fichas: le" on public.cap_fichas for select to authenticated
  using (public.meu_papel() in ('direcao','filmmaker') or corretor = public.meu_corretor());
drop policy if exists "cap_fichas: mexe" on public.cap_fichas;
create policy "cap_fichas: mexe" on public.cap_fichas for all to authenticated
  using (public.meu_papel() = 'direcao') with check (public.meu_papel() = 'direcao');

revoke execute on function public.cap_reivindicar(uuid), public.cap_parcial(text), public.agenda_ocupada(date, date) from public, anon;
grant execute on function public.cap_reivindicar(uuid), public.cap_parcial(text), public.agenda_ocupada(date, date) to authenticated;
