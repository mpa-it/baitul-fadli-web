-- =====================================================================
-- Setor donasi di luar jadwal
--  * donatur dapat menyetor lebih awal / di muka (1-12 periode berikutnya)
--    tanpa menunggu tagihan terbit;
--  * donatur dapat mencatat TANGGAL SETOR sebenarnya; saat diverifikasi,
--    transaksi memakai tanggal itu (agar masuk laporan pekan yang benar).
-- =====================================================================
alter table public.donation_periods add column if not exists paid_on date;

-- Daftar periode berikutnya yang belum ditagih (internal).
create or replace function public.offschedule_candidates(p_user uuid, p_limit int)
returns table (period_key text, due_date date)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.donor_subscriptions%rowtype;
  v_today date := public.jakarta_today();
  v_ref date;
  v_key text;
  v_due date;
  i int := 0;
  n int := 0;
begin
  select * into s from public.donor_subscriptions where user_id = p_user and status = 'active';
  if not found then
    return;
  end if;
  while n < p_limit and i < 60 loop
    v_ref := case when s.frequency = 'monthly' then (v_today + make_interval(months => i))::date else v_today + 7 * i end;
    i := i + 1;
    v_key := public.cycle_period_key(s.frequency, v_ref);
    v_due := public.cycle_due_date(s.frequency, s.day_of_week, s.day_of_month, v_ref);
    if v_due < s.started_at then
      continue;
    end if;
    if exists (select 1 from public.donation_periods p where p.subscription_id = s.id and p.period_key = v_key) then
      continue;
    end if;
    period_key := v_key;
    due_date := v_due;
    n := n + 1;
    return next;
  end loop;
end;
$$;

-- Pratinjau untuk donatur yang sedang login.
create or replace function public.get_offschedule_options(p_limit int default 12)
returns table (period_key text, due_date date, amount numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;
  return query
    select c.period_key, c.due_date, s.amount
    from public.offschedule_candidates(v_uid, least(greatest(coalesce(p_limit, 12), 1), 12)) c
    join public.donor_subscriptions s on s.user_id = v_uid
    order by c.due_date;
end;
$$;

-- Donatur menyetor di luar jadwal: membuat periode berikutnya langsung berstatus
-- "menunggu verifikasi". Tagihan otomatis nanti tidak menggandakannya.
create or replace function public.submit_offschedule_payment(
  p_periods int,
  p_account text,
  p_paid_on date default null,
  p_note text default null
)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := public.jakarta_today();
  v_paid_on date := coalesce(p_paid_on, public.jakarta_today());
  s public.donor_subscriptions%rowtype;
  v_ids uuid[];
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;
  if p_periods is null or p_periods < 1 or p_periods > 12 then
    raise exception 'INVALID_PERIODS: Pilih 1 sampai 12 periode.' using errcode = 'P0001';
  end if;
  if p_account not in ('cash', 'bsi') then
    raise exception 'INVALID_ACCOUNT: Cara pembayaran tidak dikenal.' using errcode = 'P0001';
  end if;
  if p_note is not null and char_length(p_note) > 300 then
    raise exception 'NOTE_TOO_LONG: Catatan maksimal 300 karakter.' using errcode = 'P0001';
  end if;
  if v_paid_on > v_today or v_paid_on < v_today - 31 then
    raise exception 'INVALID_DATE: Tanggal setor harus dalam 31 hari terakhir dan tidak boleh di masa depan.' using errcode = 'P0001';
  end if;
  select * into s from public.donor_subscriptions where user_id = v_uid for update;
  if not found or s.status <> 'active' then
    raise exception 'NO_SUBSCRIPTION: Aktifkan donasi rutin Anda terlebih dahulu di menu Donasi.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.donation_periods
      where user_id = v_uid and status = 'awaiting_verification' and due_date > v_today) + p_periods > 12 then
    raise exception 'TOO_MANY: Setoran di muka yang menunggu verifikasi maksimal 12 periode. Mohon tunggu hingga diverifikasi pengurus.' using errcode = 'P0001';
  end if;

  with ins as (
    insert into public.donation_periods
      (subscription_id, user_id, period_key, due_date, amount, status, donor_note,
       paid_amount, paid_account, paid_on, donor_confirmed_at)
    select s.id, v_uid, c.period_key, c.due_date, s.amount, 'awaiting_verification',
           nullif(trim(p_note), ''), s.amount, p_account, v_paid_on, now()
    from public.offschedule_candidates(v_uid, p_periods) c
    on conflict (subscription_id, period_key) do nothing
    returning id
  )
  select array_agg(id) into v_ids from ins;

  if v_ids is null then
    raise exception 'NOTHING_TO_PAY: Tidak ada periode yang bisa disetor saat ini.' using errcode = 'P0001';
  end if;

  perform public.write_audit('submit_offschedule_payment', 'donation_periods', v_ids[1]::text,
    jsonb_build_object('periods', array_length(v_ids, 1), 'account', p_account, 'paid_on', v_paid_on));
  return v_ids;
end;
$$;

-- Konfirmasi tagihan biasa: kini boleh mencatat tanggal setor.
drop function if exists public.confirm_donation_payment(uuid, text, numeric, text);
create or replace function public.confirm_donation_payment(
  p_period_id uuid,
  p_note text default null,
  p_amount numeric default null,
  p_account text default null,
  p_paid_on date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_period public.donation_periods%rowtype;
  v_amount numeric;
  v_account text := coalesce(p_account, 'bsi');
  v_today date := public.jakarta_today();
  v_paid_on date := coalesce(p_paid_on, public.jakarta_today());
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;
  select * into v_period from public.donation_periods where id = p_period_id for update;
  if not found or v_period.user_id <> v_uid then
    raise exception 'NOT_FOUND: Tagihan tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_period.status not in ('pending', 'unpaid') then
    raise exception 'INVALID_STATUS: Tagihan ini sudah dikonfirmasi atau sudah lunas.' using errcode = 'P0001';
  end if;
  if p_note is not null and char_length(p_note) > 300 then
    raise exception 'NOTE_TOO_LONG' using errcode = 'P0001';
  end if;
  v_amount := coalesce(p_amount, v_period.amount);
  if v_amount < 1000 or v_amount > 1000000000 then
    raise exception 'INVALID_AMOUNT: Nominal donasi tidak valid (minimal Rp 1.000).' using errcode = 'P0001';
  end if;
  if v_account not in ('cash', 'bsi') then
    raise exception 'INVALID_ACCOUNT: Cara pembayaran tidak dikenal.' using errcode = 'P0001';
  end if;
  if v_paid_on > v_today or v_paid_on < v_today - 31 then
    raise exception 'INVALID_DATE: Tanggal setor harus dalam 31 hari terakhir dan tidak boleh di masa depan.' using errcode = 'P0001';
  end if;

  update public.donation_periods
  set status = 'awaiting_verification',
      donor_note = nullif(trim(p_note), ''),
      paid_amount = v_amount,
      paid_account = v_account,
      paid_on = v_paid_on,
      donor_confirmed_at = now()
  where id = p_period_id;

  perform public.write_audit('confirm_payment', 'donation_periods', p_period_id::text,
    jsonb_build_object('from', v_period.status, 'to', 'awaiting_verification',
                       'billed', v_period.amount, 'paid', v_amount, 'account', v_account, 'paid_on', v_paid_on));
end;
$$;

-- Verifikasi admin: transaksi memakai tanggal setor donatur.
create or replace function public.set_period_status(
  p_period_id uuid,
  p_status public.period_status,
  p_admin_note text default null,
  p_record_income boolean default true,
  p_amount numeric default null,
  p_account text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.donation_periods%rowtype;
  v_cat uuid;
  v_freq public.donation_frequency;
  v_amount numeric;
  v_account text;
  v_diff text := '';
  v_tx_date date;
  v_early text := '';
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_admin_note is not null and char_length(p_admin_note) > 300 then
    raise exception 'NOTE_TOO_LONG' using errcode = 'P0001';
  end if;

  select * into v_period from public.donation_periods where id = p_period_id for update;
  if not found then
    raise exception 'NOT_FOUND: Tagihan tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_period.status = p_status then
    return;
  end if;

  if p_status = 'paid' then
    v_amount := coalesce(p_amount, v_period.paid_amount, v_period.amount);
    v_account := coalesce(p_account, v_period.paid_account, 'bsi');
    if v_amount < 1000 or v_amount > 1000000000 then
      raise exception 'INVALID_AMOUNT: Nominal tidak valid (minimal Rp 1.000).' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.fund_accounts where id = v_account) then
      raise exception 'INVALID_ACCOUNT: Akun sumber dana tidak dikenal.' using errcode = 'P0001';
    end if;

    update public.donation_periods
    set status = 'paid', verified_by = auth.uid(), verified_at = now(),
        paid_amount = v_amount, paid_account = v_account,
        admin_note = coalesce(nullif(trim(p_admin_note), ''), admin_note)
    where id = p_period_id;

    if p_record_income and not exists (
      select 1 from public.transactions where donation_period_id = p_period_id
    ) then
      select id into v_cat from public.categories
      where is_system and type = 'income' order by sort_order limit 1;
      if v_cat is null then
        raise exception 'SYSTEM_CATEGORY_MISSING' using errcode = 'P0001';
      end if;
      select frequency into v_freq from public.donor_subscriptions where id = v_period.subscription_id;
      -- Tanggal transaksi = tanggal setor yang dilaporkan donatur (bila wajar dan periodenya belum
      -- terkunci laporan terbit); selain itu tanggal verifikasi.
      v_tx_date := public.jakarta_today();
      if v_period.paid_on is not null and v_period.paid_on <= v_tx_date
         and not exists (select 1 from public.financial_reports r
                         where r.status = 'published' and v_period.paid_on between r.period_start and r.period_end) then
        v_tx_date := v_period.paid_on;
      end if;
      if v_period.due_date > v_tx_date then v_early := ' (dibayar di muka)'; end if;
      if v_amount > v_period.amount then v_diff := ' (lebih dari tagihan)';
      elsif v_amount < v_period.amount then v_diff := ' (kurang dari tagihan)';
      end if;
      insert into public.transactions (type, category_id, amount, transaction_date, description, donation_period_id, account_id)
      values (
        'income', v_cat, v_amount, v_tx_date,
        'Donasi donatur tetap ' || case when v_freq = 'weekly' then 'mingguan' else 'bulanan' end
          || ' periode ' || v_period.period_key || v_diff || v_early,
        p_period_id, v_account
      );
    end if;
  else
    -- membatalkan status lunas: hapus transaksi otomatis yang terkait
    delete from public.transactions where donation_period_id = p_period_id;
    update public.donation_periods
    set status = p_status, verified_by = null, verified_at = null,
        paid_amount = null, paid_account = null,
        admin_note = coalesce(nullif(trim(p_admin_note), ''), admin_note)
    where id = p_period_id;
  end if;

  perform public.write_audit('set_payment_status', 'donation_periods', p_period_id::text,
    jsonb_build_object('from', v_period.status, 'to', p_status, 'note', p_admin_note,
                       'record_income', p_record_income, 'amount', v_amount, 'account', v_account));
end;
$$;

revoke execute on function public.offschedule_candidates(uuid, int) from anon, authenticated, public;
revoke execute on function public.get_offschedule_options(int) from anon, authenticated, public;
revoke execute on function public.submit_offschedule_payment(int, text, date, text) from anon, authenticated, public;
revoke execute on function public.confirm_donation_payment(uuid, text, numeric, text, date) from anon, authenticated, public;
grant execute on function public.offschedule_candidates(uuid, int) to service_role;
grant execute on function public.get_offschedule_options(int) to authenticated, service_role;
grant execute on function public.submit_offschedule_payment(int, text, date, text) to authenticated, service_role;
grant execute on function public.confirm_donation_payment(uuid, text, numeric, text, date) to authenticated, service_role;
