-- Additive. Existing shipping and all order snapshots stay untouched.
alter table public.paintings
 add column if not exists shipping_override boolean not null default false,
 add column if not exists marketplace_hold boolean not null default false;

create or replace function private.painting_shipping_terms() returns trigger
language plpgsql set search_path='' as $$
begin
 if not new.shipping_override then
  new.shipping_cents := case
   when new.width_cm is null or new.height_cm is null then 0
   when greatest(new.width_cm,new.height_cm)<=40 then 1500
   when greatest(new.width_cm,new.height_cm)<=60 then 2000
   else 3000 end;
 end if;
 return new;
end;
$$;
revoke all on function private.painting_shipping_terms() from public,anon,authenticated,service_role;
create or replace trigger painting_shipping_terms before insert or update of
 width_cm,height_cm,shipping_cents,shipping_override on public.paintings
for each row execute function private.painting_shipping_terms();

alter policy paintings_anon_catalog on public.paintings using (
 published_at is not null and status in ('available','reserved','sold')
 and not marketplace_hold and slug not like 'private-review-%'
 and category is distinct from 'Pre-launch verification'
);
alter policy paintings_authenticated_catalog_or_admin on public.paintings using (
 (published_at is not null and status in ('available','reserved','sold')
 and not marketplace_hold and slug not like 'private-review-%'
 and category is distinct from 'Pre-launch verification')
 or (select private.is_admin_aal2())
);

-- The administrator and payment workers retain historical records.
create index if not exists email_delivery_attempts_outbox_id_idx on public.email_delivery_attempts(outbox_id);
create index if not exists order_discounts_discount_id_idx on public.order_discounts(discount_id);
notify pgrst, 'reload schema';
