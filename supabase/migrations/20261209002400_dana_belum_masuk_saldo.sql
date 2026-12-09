-- =====================================================================
-- Donasi donatur tidak langsung masuk saldo.
-- Alur baru: donatur lapor -> admin verifikasi (dana terkonfirmasi) -> admin
-- "Masukkan ke Saldo" (membuat transaksi pemasukan). Verifikasi tetap bisa
-- langsung memasukkan ke saldo bila admin mencentang opsinya.
--   posted_at null  = terverifikasi tetapi BELUM masuk saldo
-- Data lama (sudah lunas/terverifikasi) diberi posted_at agar tidak muncul
-- sebagai antrean.
-- =====================================================================
alter table public.donation_periods add column if not exists posted_at timestamptz;
alter table public.voluntary_donations add column if not exists posted_at timestamptz;

update public.donation_periods set posted_at = coalesce(verified_at, now())
  where status = 'paid' and posted_at is null;
update public.voluntary_donations set posted_at = coalesce(verified_at, now())
  where status = 'verified' and posted_at is null;

create index if not exists donation_periods_unposted_idx on public.donation_periods (verified_at)
  where status = 'paid' and posted_at is null;
create index if not exists voluntary_donations_unposted_idx on public.voluntary_donations (verified_at)
  where status = 'verified' and posted_at is null;

-- ---------------------------------------------------------------------
-- Masukkan donasi periode yang sudah terverifikasi ke saldo (buat transaksi)
-- ---------------------------------------------------------------------
create or replace function public.post_period_to_balance(p_period_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.donation_periods%rowtype;
  v_cat uuid;
  v_freq public.donation_frequency;
  v_tx_date date;
  v_diff text := '';
  v_early text := '';
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select * into v_period from public.donation_periods where id = p_period_id for update;
  if not found then
    raise exception 'NOT_FOUND: Komitmen tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_period.status <> 'paid' then
    raise exception 'NOT_VERIFIED: Hanya donasi yang sudah diverifikasi yang dapat dimasukkan ke saldo.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.transactions where donation_period_id = p_period_id) then
    update public.donation_periods set posted_at = coalesce(posted_at, now()) where id = p_period_id;
    return;
  end if;

  select id into v_cat from public.categories
  where is_system and type = 'income' order by sort_order limit 1;
  if v_cat is null then
    raise exception 'SYSTEM_CATEGORY_MISSING' using errcode = 'P0001';
  end if;
  select frequency into v_freq from public.donor_subscriptions where id = v_period.subscription_id;

  -- Tanggal transaksi = tanggal setor donatur (bila wajar dan periodenya belum terkunci laporan terbit); selain itu hari ini.
  v_tx_date := public.jakarta_today();
  if v_period.paid_on is not null and v_period.paid_on <= v_tx_date
     and not exists (select 1 from public.financial_reports r
                     where r.status = 'published' and v_period.paid_on between r.period_start and r.period_end) then
    v_tx_date := v_period.paid_on;
  end if;
  if v_period.due_date > v_tx_date then v_early := ' (dibayar di muka)'; end if;
  if v_period.paid_amount > v_period.amount then v_diff := ' (lebih dari komitmen)';
  elsif v_period.paid_amount < v_period.amount then v_diff := ' (kurang dari komitmen)';
  end if;

  insert into public.transactions (type, category_id, amount, transaction_date, description, donation_period_id, account_id)
  values (
    'income', v_cat, v_period.paid_amount, v_tx_date,
    'Donasi donatur tetap ' || case when v_freq = 'weekly' then 'mingguan' else 'bulanan' end
      || ' periode ' || v_period.period_key || v_diff || v_early,
    p_period_id, v_period.paid_account
  );
  update public.donation_periods set posted_at = now() where id = p_period_id;
  perform public.write_audit('post_to_balance', 'donation_periods', p_period_id::text,
    jsonb_build_object('amount', v_period.paid_amount, 'account', v_period.paid_account));
end;
$$;

create or replace function public.post_voluntary_to_balance(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.voluntary_donations%rowtype;
  v_cat_name text;
  v_tx_date date;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select * into v from public.voluntary_donations where id = p_id for update;
  if not found then
    raise exception 'NOT_FOUND: Donasi tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v.status <> 'verified' then
    raise exception 'NOT_VERIFIED: Hanya donasi yang sudah diverifikasi yang dapat dimasukkan ke saldo.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.transactions where voluntary_donation_id = p_id) then
    update public.voluntary_donations set posted_at = coalesce(posted_at, now()) where id = p_id;
    return;
  end if;
  select name into v_cat_name from public.categories where id = v.category_id and type = 'income';
  if v_cat_name is null then
    raise exception 'INVALID_CATEGORY: Kategori pemasukan tidak valid.' using errcode = 'P0001';
  end if;
  v_tx_date := public.jakarta_today();
  if v.paid_on is not null and v.paid_on <= v_tx_date
     and not exists (select 1 from public.financial_reports r
                     where r.status = 'published' and v.paid_on between r.period_start and r.period_end) then
    v_tx_date := v.paid_on;
  end if;
  insert into public.transactions (type, category_id, amount, transaction_date, description, account_id, voluntary_donation_id)
  values ('income', v.category_id, v.amount, v_tx_date, 'Donasi sukarela: ' || v_cat_name, v.account_id, p_id);
  update public.voluntary_donations set posted_at = now() where id = p_id;
  perform public.write_audit('post_to_balance', 'voluntary_donations', p_id::text,
    jsonb_build_object('amount', v.amount, 'account', v.account_id));
end;
$$;

-- ---------------------------------------------------------------------
-- Verifikasi periode: transaksi hanya dibuat bila p_record_income = true
-- ---------------------------------------------------------------------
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
  v_amount numeric;
  v_account text;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_admin_note is not null and char_length(p_admin_note) > 300 then
    raise exception 'NOTE_TOO_LONG' using errcode = 'P0001';
  end if;

  select * into v_period from public.donation_periods where id = p_period_id for update;
  if not found then
    raise exception 'NOT_FOUND: Komitmen tidak ditemukan.' using errcode = 'P0002';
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
        paid_amount = v_amount, paid_account = v_account, posted_at = null,
        admin_note = coalesce(nullif(trim(p_admin_note), ''), admin_note)
    where id = p_period_id;

    if p_record_income then
      perform public.post_period_to_balance(p_period_id);
    end if;
  else
    -- membatalkan status lunas: hapus transaksi otomatis yang terkait
    delete from public.transactions where donation_period_id = p_period_id;
    update public.donation_periods
    set status = p_status, verified_by = null, verified_at = null,
        paid_amount = null, paid_account = null, posted_at = null,
        admin_note = coalesce(nullif(trim(p_admin_note), ''), admin_note)
    where id = p_period_id;
  end if;

  perform public.write_audit('set_payment_status', 'donation_periods', p_period_id::text,
    jsonb_build_object('from', v_period.status, 'to', p_status, 'note', p_admin_note,
                       'record_income', p_record_income, 'amount', v_amount, 'account', v_account));
end;
$$;

-- ---------------------------------------------------------------------
-- Verifikasi infaq lain: parameter baru p_post (default true = perilaku lama)
-- ---------------------------------------------------------------------
drop function if exists public.set_voluntary_status(uuid, text, text, numeric, text, uuid);
create or replace function public.set_voluntary_status(
  p_id uuid,
  p_status text,
  p_note text default null,
  p_amount numeric default null,
  p_account text default null,
  p_category uuid default null,
  p_post boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.voluntary_donations%rowtype;
  v_amount numeric;
  v_account text;
  v_cat uuid;
  v_cat_name text;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_status not in ('awaiting_verification', 'verified', 'rejected') then
    raise exception 'INVALID_STATUS: Status tidak dikenal.' using errcode = 'P0001';
  end if;
  if p_note is not null and char_length(p_note) > 300 then
    raise exception 'NOTE_TOO_LONG: Catatan maksimal 300 karakter.' using errcode = 'P0001';
  end if;
  select * into v from public.voluntary_donations where id = p_id for update;
  if not found then
    raise exception 'NOT_FOUND: Donasi tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v.status = p_status then
    return;
  end if;

  if p_status = 'verified' then
    v_amount := coalesce(p_amount, v.amount);
    v_account := coalesce(p_account, v.account_id);
    v_cat := coalesce(p_category, v.category_id);
    if v_amount < 1000 or v_amount > 1000000000 then
      raise exception 'INVALID_AMOUNT: Nominal tidak valid (minimal Rp 1.000).' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.fund_accounts where id = v_account) then
      raise exception 'INVALID_ACCOUNT: Akun sumber dana tidak dikenal.' using errcode = 'P0001';
    end if;
    select name into v_cat_name from public.categories where id = v_cat and type = 'income';
    if v_cat_name is null then
      raise exception 'INVALID_CATEGORY: Kategori pemasukan tidak valid.' using errcode = 'P0001';
    end if;

    update public.voluntary_donations
    set status = 'verified', amount = v_amount, account_id = v_account, category_id = v_cat,
        verified_by = auth.uid(), verified_at = now(), posted_at = null,
        admin_note = coalesce(nullif(trim(p_note), ''), admin_note)
    where id = p_id;

    if p_post then
      perform public.post_voluntary_to_balance(p_id);
    end if;
  else
    delete from public.transactions where voluntary_donation_id = p_id;
    update public.voluntary_donations
    set status = p_status, verified_by = null, verified_at = null, posted_at = null,
        admin_note = coalesce(nullif(trim(p_note), ''), admin_note)
    where id = p_id;
  end if;

  perform public.write_audit('set_voluntary_status', 'voluntary_donations', p_id::text,
    jsonb_build_object('from', v.status, 'to', p_status, 'note', p_note, 'amount', v_amount, 'account', v_account, 'post', p_post));
end;
$$;

revoke execute on function public.post_period_to_balance(uuid) from anon, authenticated, public;
revoke execute on function public.post_voluntary_to_balance(uuid) from anon, authenticated, public;
revoke execute on function public.set_voluntary_status(uuid, text, text, numeric, text, uuid, boolean) from anon, authenticated, public;
grant execute on function public.post_period_to_balance(uuid) to authenticated, service_role;
grant execute on function public.post_voluntary_to_balance(uuid) to authenticated, service_role;
grant execute on function public.set_voluntary_status(uuid, text, text, numeric, text, uuid, boolean) to authenticated, service_role;
