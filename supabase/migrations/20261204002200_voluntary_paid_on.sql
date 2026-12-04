-- =====================================================================
-- Konfirmasi transfer: infaq lain / shodaqoh juga mencatat TANGGAL SETOR.
-- Saat diverifikasi, transaksi memakai tanggal setor (bila periodenya belum terkunci).
-- =====================================================================
alter table public.voluntary_donations add column if not exists paid_on date;

drop function if exists public.submit_voluntary_donation(uuid, numeric, text, text);
create or replace function public.submit_voluntary_donation(
  p_category_id uuid,
  p_amount numeric,
  p_account text,
  p_note text default null,
  p_paid_on date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_today date := public.jakarta_today();
  v_paid_on date := coalesce(p_paid_on, public.jakarta_today());
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 1000 or p_amount > 1000000000 then
    raise exception 'INVALID_AMOUNT: Nominal tidak valid (minimal Rp 1.000).' using errcode = 'P0001';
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
  if not exists (
    select 1 from public.categories
    where id = p_category_id and type = 'income' and is_active and donor_selectable
  ) then
    raise exception 'INVALID_CATEGORY: Pilih jenis donasi yang tersedia.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.voluntary_donations
      where user_id = v_uid and status = 'awaiting_verification') >= 5 then
    raise exception 'TOO_MANY: Masih ada 5 donasi yang menunggu verifikasi pengurus. Mohon tunggu hingga diverifikasi.' using errcode = 'P0001';
  end if;

  insert into public.voluntary_donations (user_id, category_id, amount, account_id, donor_note, paid_on)
  values (v_uid, p_category_id, p_amount, p_account, nullif(trim(p_note), ''), v_paid_on)
  returning id into v_id;

  perform public.write_audit('voluntary_submitted', 'voluntary_donations', v_id::text,
    jsonb_build_object('amount', p_amount, 'account', p_account, 'category_id', p_category_id));
  return v_id;
end;
$$;


create or replace function public.set_voluntary_status(
  p_id uuid,
  p_status text,
  p_note text default null,
  p_amount numeric default null,
  p_account text default null,
  p_category uuid default null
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
  v_tx_date date;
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
        verified_by = auth.uid(), verified_at = now(),
        admin_note = coalesce(nullif(trim(p_note), ''), admin_note)
    where id = p_id;

    if not exists (select 1 from public.transactions where voluntary_donation_id = p_id) then
      -- tanggal transaksi = tanggal setor yang dilaporkan penyumbang (bila wajar & periodenya belum terkunci)
      v_tx_date := public.jakarta_today();
      if v.paid_on is not null and v.paid_on <= v_tx_date
         and not exists (select 1 from public.financial_reports r
                         where r.status = 'published' and v.paid_on between r.period_start and r.period_end) then
        v_tx_date := v.paid_on;
      end if;
      insert into public.transactions (type, category_id, amount, transaction_date, description, account_id, voluntary_donation_id)
      values ('income', v_cat, v_amount, v_tx_date, 'Donasi sukarela: ' || v_cat_name, v_account, p_id);
    end if;
  else
    delete from public.transactions where voluntary_donation_id = p_id;
    update public.voluntary_donations
    set status = p_status, verified_by = null, verified_at = null,
        admin_note = coalesce(nullif(trim(p_note), ''), admin_note)
    where id = p_id;
  end if;

  perform public.write_audit('set_voluntary_status', 'voluntary_donations', p_id::text,
    jsonb_build_object('from', v.status, 'to', p_status, 'note', p_note, 'amount', v_amount, 'account', v_account));
end;
$$;

revoke execute on function public.submit_voluntary_donation(uuid, numeric, text, text, date) from anon, authenticated, public;
grant execute on function public.submit_voluntary_donation(uuid, numeric, text, text, date) to authenticated, service_role;
