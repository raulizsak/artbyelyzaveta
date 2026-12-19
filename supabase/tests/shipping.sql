create extension if not exists pgtap with schema extensions;
begin;
select plan(9);
set local role service_role;
insert into public.paintings (slug,title,price_cents,width_cm,height_cm,shipping_cents,status,published_at)
values ('mixed-small','First',10000,40,30,0,'available',now()), ('mixed-medium','Second',20000,40.01,60,1,'available',now()),('mixed-large','Third',30000,30,60.01,2,'available',now());
select is((select shipping_cents from public.paintings where slug='mixed-small'),1500,'40 cm boundary');
select is((select shipping_cents from public.paintings where slug='mixed-medium'),2000,'60 cm boundary');
select is((select shipping_cents from public.paintings where slug='mixed-large'),3000,'Over 60 cm');
update public.paintings set shipping_override=true,shipping_cents=1000,width_cm=65 where slug='mixed-small';
select is((select shipping_cents from public.paintings where slug='mixed-small'),1000,'Explicit admin override');
update public.paintings set shipping_override=false,width_cm=30 where slug='mixed-small';
insert into public.discounts(code,discount_type,percent_off,starts_at) values ('MIXED10','percentage',10,now()-interval '1 minute');
create temporary table cart as select * from public.create_commerce_checkout(
array(select id from public.paintings where slug in ('mixed-small','mixed-medium','mixed-large')),null,'mix@example.test','QA','Buyer','0400000000','{"line1":"1 Test St"}','shipping',null,array['MIXED10'],30);
select is((select shipping_cents from cart),6500,'Three independent shipping charges');
select is((select discount_cents from cart),6000,'Discount does not reduce shipping');
select is((select total_cents from cart),60500,'Mixed order total');
select public.process_commerce_stripe_event('evt_mix_expired','checkout.session.expired','test',jsonb_build_object('order_id',(select order_id from cart)));
create temporary table pickup as select * from public.create_commerce_checkout(
array(select id from public.paintings where slug in ('mixed-small','mixed-medium','mixed-large')),null,'pickup@example.test','QA','Buyer',null,'{}','collection',null,array['MIXED10'],30);
select is((select shipping_cents from pickup),0,'Mixed collection is free');
select is((select total_cents from pickup),54000,'Mixed collection includes artwork discount');
select * from finish();
rollback;
