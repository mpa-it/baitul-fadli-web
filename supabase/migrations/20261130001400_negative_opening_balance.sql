-- Saldo awal akun boleh NEGATIF (mis. kas operasional yang ditalangi pengurus
-- sehingga saldonya defisit saat pencatatan dimulai). Batas wajar ±100 miliar.
alter table public.fund_accounts drop constraint if exists fund_accounts_opening_balance_check;
alter table public.fund_accounts
  add constraint fund_accounts_opening_balance_range
  check (opening_balance between -100000000000 and 100000000000);

create or replace function public.set_account_opening(p_account text, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old numeric;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < -100000000000 or p_amount > 100000000000 then
    raise exception 'INVALID_AMOUNT: Saldo awal tidak valid.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.financial_reports where status = 'published') then
    raise exception 'OPENING_LOCKED: Saldo awal tidak dapat diubah karena sudah ada laporan yang dipublikasikan.' using errcode = 'P0001';
  end if;
  select opening_balance into v_old from public.fund_accounts where id = p_account for update;
  if not found then
    raise exception 'NOT_FOUND: Akun tidak ditemukan.' using errcode = 'P0002';
  end if;
  update public.fund_accounts set opening_balance = p_amount where id = p_account;
  perform public.write_audit('set_opening_balance', 'fund_accounts', p_account,
    jsonb_build_object('from', v_old, 'to', p_amount));
end;
$$;
revoke execute on function public.set_account_opening(text, numeric) from anon, authenticated, public;
grant execute on function public.set_account_opening(text, numeric) to authenticated, service_role;
