-- =====================================================================
-- 1) Admin mencatat transaksi donatur dari Status Donatur (belum masuk saldo)
-- 2) Rincian sumber pemasukan (filter tanggal & kategori)
-- 3) Pengaturan konten popup info masjid
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Catatan transaksi donatur oleh admin: memakai tabel voluntary_donations
--    (status 'verified', posted_at null = BELUM masuk saldo). Tombol
--    "Masukkan ke Saldo" memakai post_voluntary_to_balance (idempoten).
-- ---------------------------------------------------------------------
alter table public.voluntary_donations
  add column if not exists sender_name text check (sender_name is null or char_length(sender_name) <= 120),
  add column if not exists recorded_by_admin boolean not null default false;

create or replace function public.admin_record_donor_transaction(
  p_user uuid,
  p_category uuid,
  p_amount numeric,
  p_account text,
  p_paid_on date,
  p_sender text default null,
  p_note text default null,
  p_post boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_today date := public.jakarta_today();
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 1000 or p_amount > 1000000000 then
    raise exception 'INVALID_AMOUNT: Nominal tidak valid (minimal Rp 1.000).' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.fund_accounts where id = p_account) then
    raise exception 'INVALID_ACCOUNT: Akun sumber dana tidak dikenal.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > v_today or p_paid_on < v_today - 366 then
    raise exception 'INVALID_DATE: Tanggal masuk tidak boleh di masa depan atau lebih dari 1 tahun lalu.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'NOT_FOUND: Donatur tidak ditemukan.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.categories where id = p_category and type = 'income' and is_active) then
    raise exception 'INVALID_CATEGORY: Pilih kategori pemasukan yang aktif.' using errcode = 'P0001';
  end if;
  if p_note is not null and char_length(p_note) > 300 then
    raise exception 'NOTE_TOO_LONG: Catatan maksimal 300 karakter.' using errcode = 'P0001';
  end if;
  if p_sender is not null and char_length(p_sender) > 120 then
    raise exception 'SENDER_TOO_LONG: Nama pengirim maksimal 120 karakter.' using errcode = 'P0001';
  end if;

  insert into public.voluntary_donations
    (user_id, category_id, amount, account_id, paid_on, status, verified_by, verified_at,
     admin_note, sender_name, recorded_by_admin, posted_at)
  values
    (p_user, p_category, p_amount, p_account, p_paid_on, 'verified', auth.uid(), now(),
     nullif(trim(p_note), ''), nullif(trim(p_sender), ''), true, null)
  returning id into v_id;

  perform public.write_audit('admin_record_donor_transaction', 'voluntary_donations', v_id::text,
    jsonb_build_object('user_id', p_user, 'amount', p_amount, 'account', p_account, 'category_id', p_category, 'post', p_post));

  if p_post then
    perform public.post_voluntary_to_balance(v_id);
  end if;
  return v_id;
end;
$$;

revoke all on function public.admin_record_donor_transaction(uuid, uuid, numeric, text, date, text, text, boolean) from public, anon;
grant execute on function public.admin_record_donor_transaction(uuid, uuid, numeric, text, date, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 2) Rincian pemasukan per kategori / sumber / akun (hanya transaksi tercatat)
-- ---------------------------------------------------------------------
create or replace function public.get_income_breakdown(
  p_start date,
  p_end date,
  p_category uuid default null
)
returns table (category_id uuid, category_name text, source text, account_id text, total numeric, cnt bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select c.id, c.name,
           case when t.donation_period_id is not null then 'donatur_tetap'
                when t.voluntary_donation_id is not null then 'donasi_donatur'
                else 'manual' end,
           t.account_id,
           sum(t.amount)::numeric,
           count(*)
    from public.transactions t
    join public.categories c on c.id = t.category_id
    where t.type = 'income'
      and t.transaction_date between p_start and p_end
      and (p_category is null or t.category_id = p_category)
    group by c.id, c.name, 3, t.account_id
    order by c.name;
end;
$$;

revoke all on function public.get_income_breakdown(date, date, uuid) from public, anon;
grant execute on function public.get_income_breakdown(date, date, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3) Pengaturan popup info masjid (JSON; kosong = bawaan lama)
-- ---------------------------------------------------------------------
alter table public.site_settings
  add column if not exists popup_settings jsonb not null default '{}'::jsonb
  check (jsonb_typeof(popup_settings) = 'object');
grant update (popup_settings) on public.site_settings to authenticated;
