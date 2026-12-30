-- Estado del cobro a clientes y link público del recibo.
-- Requiere 11_clinica_operativa.sql. Ejecutar en Supabase → SQL Editor.
--
-- * estado: saldado | pendiente. Los pagos ya cargados quedan saldados.
-- * token_publico: el cliente abre /pago/[token] y ve el detalle, sin datos de contacto.
-- * Los pendientes no cuentan como ingreso ni restan del saldo del cliente.

begin;

alter table public.clinica_pagos
  add column if not exists estado text not null default 'saldado';

alter table public.clinica_pagos
  drop constraint if exists clinica_pagos_estado_check;

alter table public.clinica_pagos
  add constraint clinica_pagos_estado_check
  check (estado in ('saldado', 'pendiente'));

comment on column public.clinica_pagos.estado is
  'saldado: cobrado. pendiente: todavía no cuenta como ingreso ni baja el saldo.';

alter table public.clinica_pagos
  add column if not exists token_publico uuid;

update public.clinica_pagos
set token_publico = gen_random_uuid()
where token_publico is null;

alter table public.clinica_pagos
  alter column token_publico set default gen_random_uuid();

alter table public.clinica_pagos
  alter column token_publico set not null;

create unique index if not exists clinica_pagos_token_publico_uidx
  on public.clinica_pagos (token_publico);

comment on column public.clinica_pagos.token_publico is
  'Token del recibo público. No incluye email ni teléfono del cliente.';

-- Lectura pública del recibo: solo datos del cobro y nombres.
create or replace function public.pago_publico_clinica(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if p_token is null then
    return null;
  end if;

  select jsonb_build_object(
    'monto', p.monto,
    'concepto', p.concepto,
    'metodo', p.metodo,
    'fecha', p.fecha,
    'creado_en', p.creado_en,
    'estado', p.estado,
    'cliente_nombre', c.nombre_completo,
    'clinica_nombre', cl.nombre,
    'clinica_logo', cl.logo_url
  )
  into result
  from public.clinica_pagos p
  join public.clinicas cl on cl.id = p.clinica_id
  left join public.clinica_clientes c on c.id = p.cliente_id
  where p.token_publico = p_token;

  return result;
end;
$$;

revoke all on function public.pago_publico_clinica(uuid) from public;
grant execute on function public.pago_publico_clinica(uuid) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
