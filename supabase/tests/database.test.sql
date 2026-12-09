-- Test keamanan (RLS/RBAC) dan logika bisnis. Jalankan: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(183);

-- ---------------------------------------------------------------------
-- Fixture: 3 user (admin, donatur A, donatur B)
-- ---------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated',
   'admin@test.local', '{"full_name":"Admin Masjid","phone":"081234567890"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated',
   'a@test.local', '{"full_name":"Donatur A","phone":"0812-3456-7891"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated',
   'b@test.local', '{"full_name":"Donatur B","phone":"invalid"}', now(), now());

update public.profiles set role = 'admin' where id = '11111111-1111-1111-1111-111111111111';

select is((select full_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'Donatur A', 'profil otomatis dibuat dari metadata');
select is((select phone from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  '081234567891', 'nomor HP dinormalisasi');
select is((select phone from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
  null, 'nomor HP tidak valid diabaikan');
select is((select email from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'a@test.local', 'email disalin ke profil');

create or replace function pg_temp.login(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;
create or replace function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;
create or replace function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Profil & role
-- ---------------------------------------------------------------------
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$ update public.profiles set role = 'admin' where id = auth.uid() $$,
  '42501', null, 'user tidak bisa menaikkan role sendiri');
select lives_ok($$ update public.profiles set full_name = 'Donatur A Baru' where id = auth.uid() $$,
  'user bisa ubah nama sendiri');
select is((select count(*)::int from public.profiles), 1, 'user hanya melihat profil sendiri');
select is((select count(*)::int from public.profiles where id = '33333333-3333-3333-3333-333333333333'), 0,
  'user tidak melihat profil orang lain');
select throws_ok($$ select public.set_user_role('22222222-2222-2222-2222-222222222222', 'admin') $$,
  '42501', null, 'user tidak bisa memanggil set_user_role');
select throws_ok($$ select public.admin_dashboard_stats() $$, '42501', null, 'user tidak bisa akses statistik admin');
select is((select count(*)::int from public.transactions), 0, 'user tidak melihat transaksi');
select is((select count(*)::int from public.audit_logs), 0, 'user tidak melihat audit log');
reset role;

-- ---------------------------------------------------------------------
-- Admin: keuangan
-- ---------------------------------------------------------------------
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.profiles), 3, 'admin melihat semua profil');
select lives_ok($$
  insert into public.transactions (type, category_id, amount, transaction_date, description)
  values ('income', (select id from public.categories where name = 'Infaq Jumat'), 500000, '2026-10-02', 'Infaq Jumat pekan 1'),
         ('expense', (select id from public.categories where name = 'Listrik & Air'), 150000, '2026-10-05', 'Bayar listrik Oktober'),
         ('income', (select id from public.categories where name = 'Kotak Amal'), 100000, '2026-09-20', 'Kotak amal September')
$$, 'admin bisa menambah transaksi');
select throws_ok($$
  insert into public.transactions (type, category_id, amount, transaction_date, description)
  values ('expense', (select id from public.categories where name = 'Infaq Jumat'), 1000, '2026-10-02', 'salah kategori')
$$, 'P0001', null, 'kategori harus sesuai jenis transaksi');
select throws_ok($$
  insert into public.transactions (type, category_id, amount, transaction_date, description)
  values ('income', (select id from public.categories where name = 'Infaq Jumat'), -5, '2026-10-02', 'negatif')
$$, '23514', null, 'nominal negatif ditolak');
select is((select (public.finance_summary('2026-10-01', '2026-10-31') ->> 'closing_balance')::numeric), 450000::numeric,
  'ringkasan: saldo akhir = saldo awal + masuk - keluar');
select is((select (public.finance_summary('2026-10-01', '2026-10-31') ->> 'opening_balance')::numeric), 100000::numeric,
  'ringkasan: saldo awal dihitung dari transaksi sebelumnya');

insert into public.financial_reports (title, period_start, period_end) values ('Laporan Oktober 2026', '2026-10-01', '2026-10-31');
insert into public.financial_reports (title, period_start, period_end) values ('Laporan Draft Nov', '2026-10-15', '2026-11-10');
select lives_ok($$ select public.publish_report((select id from public.financial_reports where title = 'Laporan Oktober 2026')) $$,
  'admin bisa mempublikasikan laporan');
select is((select total_income from public.financial_reports where title = 'Laporan Oktober 2026'), 500000::numeric,
  'snapshot pemasukan tersimpan');
select throws_ok($$ select public.publish_report((select id from public.financial_reports where title = 'Laporan Draft Nov')) $$,
  'P0001', null, 'periode tumpang tindih ditolak');
select throws_ok($$
  insert into public.transactions (type, category_id, amount, transaction_date, description)
  values ('income', (select id from public.categories where name = 'Infaq Jumat'), 1000, '2026-10-10', 'masuk periode terkunci')
$$, 'P0001', null, 'tidak bisa menambah transaksi di periode terkunci');
select throws_ok($$ update public.transactions set amount = 1 where description = 'Infaq Jumat pekan 1' $$,
  'P0001', null, 'tidak bisa mengubah transaksi di periode terkunci');
select throws_ok($$ delete from public.transactions where description = 'Bayar listrik Oktober' $$,
  'P0001', null, 'tidak bisa menghapus transaksi di periode terkunci');
select lives_ok($$ update public.financial_reports set title = 'Ubah' where title = 'Laporan Oktober 2026' $$,
  'update laporan terbit diabaikan oleh RLS');
reset role;

select is((select title from public.financial_reports where title like 'Laporan Okt%'), 'Laporan Oktober 2026',
  'judul laporan terbit tetap');

-- Publik
select pg_temp.as_anon();
select is((select count(*)::int from public.financial_reports), 1, 'publik hanya melihat laporan terbit');
select throws_ok($$ select * from public.get_public_report_transactions((select id from public.financial_reports limit 1)) $$,
  '42501', null, 'rincian transaksi tidak lagi terbuka untuk publik (laporan hanya ringkasan)');
select is((select count(*)::int from public.financial_reports where opening_balance is not null and closing_balance is not null), 1,
  'publik tetap melihat ringkasan saldo awal & akhir laporan terbit');
select throws_ok($$ select * from public.transactions $$, '42501', null, 'publik tidak bisa membaca tabel transaksi');
select throws_ok($$ select public.finance_summary('2026-01-01', '2026-12-31') $$, '42501', null,
  'publik tidak bisa memanggil RPC admin');
select throws_ok($$ select * from public.profiles $$, '42501', null, 'publik tidak bisa membaca profil');
select throws_ok($$ insert into public.events (title, event_date) values ('Hack', '2026-12-01') $$, '42501', null,
  'publik tidak bisa menambah agenda');
reset role;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.unpublish_report((select id from public.financial_reports where status = 'published'), 'x') $$,
  'P0001', null, 'pembatalan publikasi wajib alasan');
select lives_ok($$ select public.unpublish_report((select id from public.financial_reports where status = 'published'), 'Ada koreksi nominal') $$,
  'admin bisa membatalkan publikasi dengan alasan');
select ok((select count(*) from public.audit_logs where action = 'unpublish_report') = 1, 'pembatalan tercatat di audit log');
select ok((select count(*) from public.audit_logs where entity = 'transactions') >= 3, 'perubahan transaksi tercatat di audit log');
insert into public.events (title, event_date, is_published) values ('Kajian Ahad', '2026-12-06', true), ('Rapat internal', '2026-12-07', false);
reset role;

select pg_temp.as_anon();
select is((select count(*)::int from public.events where title in ('Kajian Ahad', 'Rapat internal')), 1, 'publik hanya melihat agenda terbit');
select is((select count(*)::int from public.events where title in ('Launching Aplikasi Keuangan MBF & Tausiyah', 'Kajian Spesial: Keajaiban Birrul Walidain') and is_published), 2,
  'dua acara awal 1 Desember 2026 terbit dan terlihat tanpa login');
select is((select time_text from public.events where title like 'Kajian Spesial%'), 'Ba''da Isya, 19.00 WIB - selesai', 'keterangan waktu acara tersimpan');
select is((select category from public.events where title like 'Launching Aplikasi%'), 'Launching Aplikasi', 'jenis acara tersimpan');
select is((select count(*)::int from public.events where event_date is null and is_published and title like 'Program Undian Umrah AADC%'), 1, 'poster informasi tanpa tanggal terbit dan terlihat tanpa login');
reset role;
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ insert into public.events (title, is_published) values ('Info tanpa tanggal', false) $$, 'admin bisa membuat acara tanpa tanggal');
reset role;

-- ---------------------------------------------------------------------
-- Donatur tetap
-- ---------------------------------------------------------------------
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$
  insert into public.donor_subscriptions (user_id, amount, frequency, day_of_month)
  values ('33333333-3333-3333-3333-333333333333', 50000, 'monthly', 10)
$$, '42501', null, 'tidak bisa mendaftarkan donasi atas nama orang lain');
select lives_ok($$
  insert into public.donor_subscriptions (user_id, amount, frequency, day_of_month)
  values (auth.uid(), 100000, 'monthly', 10)
$$, 'donatur bisa mendaftar donasi bulanan');
select throws_ok($$
  insert into public.donor_subscriptions (user_id, amount, frequency, day_of_week)
  values (auth.uid(), 100000, 'monthly', 3)
$$, '23514', null, 'jadwal tidak konsisten ditolak');
reset role;

-- mundurkan tanggal mulai agar periode bisa dibuat
update public.donor_subscriptions set started_at = '2026-01-01';
insert into public.donor_subscriptions (user_id, amount, frequency, day_of_week, started_at)
values ('33333333-3333-3333-3333-333333333333', 25000, 'weekly', 5, '2026-01-01');

select pg_temp.as_service();
select is(public.generate_donation_periods('2026-11-06'), 1, 'hanya donatur mingguan yang jatuh tempo (Jumat 6 Nov)');
select is(public.generate_donation_periods('2026-11-10'), 1, 'donatur bulanan jatuh tempo tanggal 10');
select is(public.generate_donation_periods('2026-11-10'), 0, 'generate ulang tidak menduplikasi tagihan');
select is((select due_date from public.donation_periods where period_key = '2026-W45'), '2026-11-06'::date,
  'jatuh tempo mingguan tepat (Jumat)');
select is(public.generate_donation_periods('2026-11-13'), 1, 'periode minggu berikutnya dibuat');
select is((select status::text from public.donation_periods where period_key = '2026-W45'), 'unpaid',
  'periode lama yang tidak dibayar menjadi Belum Dibayar');
reset role;

select pg_temp.login('33333333-3333-3333-3333-333333333333');
select throws_ok($$
  select public.confirm_donation_payment((select id from public.donation_periods
    where user_id = '22222222-2222-2222-2222-222222222222' limit 1), 'bukan punya saya')
$$, 'P0002', null, 'tidak bisa konfirmasi tagihan orang lain');
select is((select count(*)::int from public.donation_periods), 2, 'donatur hanya melihat tagihan sendiri');
reset role;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select lives_ok($$
  select public.confirm_donation_payment((select id from public.donation_periods where period_key = '2026-11'), 'Transfer BSI')
$$, 'donatur bisa konfirmasi pembayaran');
select is((select status::text from public.donation_periods where period_key = '2026-11'), 'awaiting_verification',
  'status menjadi Menunggu Verifikasi');
select throws_ok($$
  select public.set_period_status((select id from public.donation_periods where period_key = '2026-11'), 'paid')
$$, '42501', null, 'donatur tidak bisa memverifikasi sendiri');
reset role;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$
  select public.set_period_status((select id from public.donation_periods where period_key = '2026-11'), 'paid', 'Sudah masuk rekening')
$$, 'admin bisa memverifikasi pembayaran');
select is((select count(*)::int from public.transactions t join public.donation_periods p on p.id = t.donation_period_id
  where p.period_key = '2026-11'), 1, 'verifikasi otomatis membuat transaksi pemasukan');
select lives_ok($$
  select public.set_period_status((select id from public.donation_periods where period_key = '2026-11'), 'pending', 'Salah verifikasi')
$$, 'admin bisa membatalkan status lunas');
select is((select count(*)::int from public.transactions where donation_period_id is not null), 0,
  'transaksi otomatis ikut dihapus saat status dibatalkan');
select throws_ok($$ select public.set_user_role('11111111-1111-1111-1111-111111111111', 'user') $$,
  'P0001', null, 'admin terakhir tidak bisa diturunkan');
reset role;

-- ---------------------------------------------------------------------
-- Sumber dana (Kas/BSI), nominal donasi fleksibel, buku besar
-- ---------------------------------------------------------------------
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$
  select public.confirm_donation_payment((select id from public.donation_periods where period_key = '2026-11'), null, 500, 'bsi')
$$, 'P0001', null, 'nominal di bawah Rp 1.000 ditolak');
select throws_ok($$
  select public.confirm_donation_payment((select id from public.donation_periods where period_key = '2026-11'), null, 150000, 'paypal')
$$, 'P0001', null, 'cara pembayaran tidak dikenal ditolak');
select lives_ok($$
  select public.confirm_donation_payment((select id from public.donation_periods where period_key = '2026-11'), 'Lebih sedikit', 150000, 'cash')
$$, 'donatur bisa konfirmasi dengan nominal lebih dari komitmen (tunai)');
select is((select paid_amount from public.donation_periods where period_key = '2026-11'), 150000::numeric, 'nominal konfirmasi tersimpan');
select is((select paid_account from public.donation_periods where period_key = '2026-11'), 'cash', 'cara bayar tersimpan');
reset role;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.set_period_status((select id from public.donation_periods where period_key = '2026-11'), 'paid') $$,
  'admin memverifikasi tanpa mengubah nominal');
select is((select t.amount from public.transactions t join public.donation_periods p on p.id = t.donation_period_id where p.period_key = '2026-11'),
  150000::numeric, 'transaksi otomatis memakai nominal sebenarnya, bukan tagihan');
select is((select t.account_id from public.transactions t join public.donation_periods p on p.id = t.donation_period_id where p.period_key = '2026-11'),
  'cash', 'transaksi otomatis masuk akun sesuai donatur');
select ok((select t.description like '%lebih dari komitmen%' from public.transactions t join public.donation_periods p on p.id = t.donation_period_id where p.period_key = '2026-11'),
  'keterangan menandai kelebihan');
select lives_ok($$ select public.set_period_status((select id from public.donation_periods where period_key = '2026-11'), 'pending', 'koreksi') $$,
  'admin membatalkan lunas');
select is((select paid_amount from public.donation_periods where period_key = '2026-11'), null, 'nominal konfirmasi dikosongkan saat dibatalkan');
select lives_ok($$ select public.set_period_status((select id from public.donation_periods where period_key = '2026-11'), 'paid', null, true, 90000, 'bsi') $$,
  'admin bisa mengoreksi nominal & akun saat verifikasi');
select is((select t.amount::text || '|' || t.account_id from public.transactions t join public.donation_periods p on p.id = t.donation_period_id where p.period_key = '2026-11'),
  '90000.00|bsi', 'nominal & akun hasil koreksi admin dipakai');
select ok((select t.description like '%kurang dari komitmen%' from public.transactions t join public.donation_periods p on p.id = t.donation_period_id where p.period_key = '2026-11'),
  'keterangan menandai kekurangan');
select public.set_period_status((select id from public.donation_periods where period_key = '2026-11'), 'pending', 'kembalikan untuk uji berikutnya');
reset role;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select * from public.get_ledger('2026-01-01', '2026-12-31') $$, '42501', null, 'donatur tidak bisa membuka buku besar');
select throws_ok($$ select public.set_account_opening('cash', 5) $$, '42501', null, 'donatur tidak bisa mengubah saldo awal');
select is((select count(*)::int from public.fund_accounts), 0, 'donatur tidak melihat data akun sumber dana');
reset role;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.set_account_opening('cash', 1000000) $$, 'admin mengisi saldo awal kas tunai');
select is((select balance from public.get_account_balances() where id = 'cash'),
  (select 1000000 + coalesce(sum(case when type = 'income' then amount else -amount end), 0) from public.transactions where account_id = 'cash'),
  'saldo akun = saldo awal + mutasi');
select throws_ok($$ select public.set_account_opening('cash', -1000000000000) $$, 'P0001', null, 'saldo awal di luar batas wajar ditolak');
select lives_ok($$ select public.set_account_opening('cash', -250000) $$, 'saldo awal negatif (defisit) diizinkan');
select is((select opening_balance from public.fund_accounts where id = 'cash'), -250000::numeric, 'saldo awal negatif tersimpan');
select is(jsonb_array_length(public.finance_summary('2026-01-01', '2026-12-31') -> 'by_account'), 2, 'ringkasan memuat rincian 2 akun');
select throws_ok($$
  insert into public.transactions (type, category_id, amount, transaction_date, description, account_id)
  values ('income', (select id from public.categories where type = 'income' limit 1), 1000, '2027-01-05', 'akun palsu', 'paypal')
$$, '23503', null, 'akun sumber dana yang tidak dikenal ditolak');
reset role;

-- ---------------------------------------------------------------------
-- Donasi sukarela (shodaqoh / infaq / wakaf)
-- ---------------------------------------------------------------------
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select lives_ok($$
  select public.submit_voluntary_donation((select id from public.categories where name = 'Shodaqoh'), 75000, 'bsi', 'Semoga berkah')
$$, 'donatur bisa mengirim shodaqoh di luar tagihan');
select throws_ok($$
  select public.submit_voluntary_donation((select id from public.categories where name = 'Infaq Jumat'), 75000, 'bsi')
$$, 'P0001', null, 'kategori yang tidak dibuka untuk donatur ditolak');
select throws_ok($$
  select public.submit_voluntary_donation((select id from public.categories where name = 'Shodaqoh'), 500, 'bsi')
$$, 'P0001', null, 'donasi sukarela di bawah Rp 1.000 ditolak');
select is((select count(*)::int from public.voluntary_donations where status = 'awaiting_verification'), 1, 'donasi menunggu verifikasi tercatat');
select throws_ok($$ select public.set_voluntary_status((select id from public.voluntary_donations limit 1), 'verified') $$,
  '42501', null, 'donatur tidak bisa memverifikasi donasinya sendiri');
reset role;

select pg_temp.login('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.voluntary_donations), 0, 'donatur lain tidak melihat donasi orang lain');
reset role;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$
  select public.set_voluntary_status((select id from public.voluntary_donations limit 1), 'verified', 'ok', 80000, 'cash')
$$, 'admin memverifikasi donasi sukarela (dengan koreksi nominal & akun)');
select is((select t.amount::text || '|' || t.account_id from public.transactions t where t.voluntary_donation_id is not null),
  '80000.00|cash', 'transaksi pemasukan otomatis memakai nominal & akun hasil verifikasi');
select is((select t.description from public.transactions t where t.voluntary_donation_id is not null),
  'Donasi sukarela: Shodaqoh', 'keterangan transaksi tanpa nama donatur');
select lives_ok($$ select public.set_voluntary_status((select id from public.voluntary_donations limit 1), 'awaiting_verification') $$,
  'admin mengembalikan ke menunggu verifikasi');
select is((select count(*)::int from public.transactions where voluntary_donation_id is not null), 0, 'transaksi otomatis ikut dihapus');
reset role;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select lives_ok($$
  do $do$ begin
    for i in 1..4 loop
      perform public.submit_voluntary_donation((select id from public.categories where name = 'Wakaf'), 10000 + i, 'cash');
    end loop;
  end $do$
$$, 'donatur bisa mengirim hingga 5 donasi menunggu verifikasi');
select throws_ok($$
  select public.submit_voluntary_donation((select id from public.categories where name = 'Wakaf'), 20000, 'cash')
$$, 'P0001', null, 'donasi ke-6 yang menunggu verifikasi ditolak (anti-spam)');
reset role;

-- ---------------------------------------------------------------------
-- Telegram & reminder
-- ---------------------------------------------------------------------
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.create_telegram_link_token(repeat('a', 64)) $$, 'user bisa membuat token tautan');
select throws_ok($$ select * from public.telegram_link_tokens $$, '42501', null, 'token tidak bisa dibaca klien');
reset role;

select pg_temp.as_service();
select is((select count(*)::int from public.link_telegram_account(repeat('b', 64), 999, 'x')), 0, 'token salah ditolak');
select is((select full_name from public.link_telegram_account(repeat('a', 64), 12345, 'donaturA')), 'Donatur A Baru',
  'token benar menautkan akun');
select is((select count(*)::int from public.link_telegram_account(repeat('a', 64), 12345, 'donaturA')), 0,
  'token tidak bisa dipakai dua kali');
select is((select count(*)::int from public.get_reminder_candidates('2026-11-11')), 1, 'kandidat reminder ditemukan');
select isnt(public.claim_reminder((select id from public.donation_periods where period_key = '2026-11'),
  '22222222-2222-2222-2222-222222222222', 'due'), null, 'klaim reminder pertama berhasil');
select is(public.claim_reminder((select id from public.donation_periods where period_key = '2026-11'),
  '22222222-2222-2222-2222-222222222222', 'due'), null, 'klaim kedua ditolak (anti-duplikasi)');
reset role;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select chat_id from public.telegram_links $$, '42501', null, 'chat_id tidak diekspos ke klien');
select is((select telegram_username from public.telegram_links), 'donaturA', 'status tautan Telegram bisa dilihat');
reset role;

-- ---------------------------------------------------------------------
-- Autentikasi tanpa email: nomor HP & token reset
-- ---------------------------------------------------------------------
select is(public.normalize_phone('+62 812-3456-7890'), '081234567890', 'normalisasi +62');
select is(public.normalize_phone('6281234567890'), '081234567890', 'normalisasi 62');
select throws_ok($$ update public.profiles set phone = '+6281234567891' where id = '33333333-3333-3333-3333-333333333333' $$,
  '23505', null, 'nomor HP unik (format berbeda tetap terdeteksi)');
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated',
  'c@test.local', '{"full_name":"Donatur C","phone":"+62 812 3456 7891"}', now(), now());
select is((select phone from public.profiles where id = '44444444-4444-4444-4444-444444444444'), null,
  'pendaftaran dgn HP duplikat tetap membuat profil tanpa HP');

insert into public.password_reset_tokens (token_hash, user_id, channel, expires_at)
values (repeat('c', 64), '22222222-2222-2222-2222-222222222222', 'telegram', now() + interval '30 minutes'),
       (repeat('d', 64), '22222222-2222-2222-2222-222222222222', 'telegram', now() - interval '1 minute');

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select * from public.password_reset_tokens $$, '42501', null, 'token reset tidak bisa dibaca klien');
select throws_ok($$ select public.consume_password_reset_token(repeat('c', 64)) $$, '42501', null, 'klien tidak bisa memakai token langsung');
reset role;

select pg_temp.as_service();
select is(public.consume_password_reset_token(repeat('d', 64)), null, 'token kedaluwarsa ditolak');
select is(public.consume_password_reset_token(repeat('c', 64)), '22222222-2222-2222-2222-222222222222'::uuid, 'token valid dipakai');
select is(public.consume_password_reset_token(repeat('c', 64)), null, 'token reset sekali pakai');
select is((select count(*)::int from (select public.hit_rate_limit('t', 2, 60) as ok from generate_series(1, 3)) s where ok), 2,
  'rate limit membatasi percobaan');
reset role;

-- ---------------------------------------------------------------------
-- Laporan pekanan (Jumat–Kamis)
-- ---------------------------------------------------------------------
select pg_temp.as_service();
select isnt(public.create_weekly_report_draft('2026-12-04'), null, 'draf laporan pekan lalu dibuat otomatis');
select is(public.create_weekly_report_draft('2026-12-05'), null, 'draf pekanan tidak dobel (idempoten)');
select is((select period_start::text || '|' || period_end::text || '|' || title from public.financial_reports where title like 'Laporan Pekan%'),
  '2026-11-27|2026-12-03|Laporan Pekan 27 November – 3 Desember 2026', 'periode Jumat s/d Kamis & judul pekan benar');
reset role;
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.create_weekly_report_draft('2026-12-11') $$, '42501', null, 'donatur tidak bisa membuat draf laporan');
reset role;

-- ---------------------------------------------------------------------
-- Hapus akun: data pribadi hilang, pembukuan masjid tetap utuh
-- ---------------------------------------------------------------------
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select public.set_period_status((select id from public.donation_periods where period_key = '2026-W46'), 'paid', 'tes hapus akun', true);
reset role;
select pg_temp.login('33333333-3333-3333-3333-333333333333');
select public.submit_voluntary_donation((select id from public.categories where name = 'Wakaf'), 55000, 'bsi');
reset role;
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select public.set_voluntary_status((select id from public.voluntary_donations where user_id = '33333333-3333-3333-3333-333333333333'), 'verified');
insert into public.financial_reports (title, period_start, period_end)
values ('Laporan uji hapus akun', public.jakarta_today() - 1, public.jakarta_today());
select public.publish_report((select id from public.financial_reports where title = 'Laporan uji hapus akun'));
reset role;

select lives_ok($$ delete from auth.users where id = '33333333-3333-3333-3333-333333333333' $$,
  'akun donatur bisa dihapus walau donasinya ada di periode laporan terbit');
select is((select count(*)::int from public.profiles where id = '33333333-3333-3333-3333-333333333333'), 0, 'profil terhapus');
select is((select count(*)::int from public.donor_subscriptions where user_id = '33333333-3333-3333-3333-333333333333'), 0,
  'pengaturan donasi & tagihan ikut terhapus');
select is((select count(*)::int from public.transactions where description like '%2026-W46%' and donation_period_id is null), 1,
  'transaksi pemasukan masjid tetap tersimpan tanpa tautan ke donatur');
select is((select count(*)::int from public.transactions where description = 'Donasi sukarela: Wakaf' and voluntary_donation_id is null), 1,
  'transaksi donasi sukarela tetap tersimpan setelah akun dihapus');
select is((select count(*)::int from public.voluntary_donations where user_id = '33333333-3333-3333-3333-333333333333'), 0,
  'data donasi sukarela milik akun terhapus ikut hilang');
select throws_ok($$ update public.transactions set amount = 1 where description like '%2026-W46%' $$, 'P0001', null,
  'isi transaksi di periode terkunci tetap tidak bisa diubah');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.set_account_opening('bsi', 1) $$, 'P0001', null, 'saldo awal terkunci setelah ada laporan terbit');
reset role;

-- ---------------------------------------------------------------------
-- Setor donasi di luar jadwal (di muka) & tanggal setor
-- ---------------------------------------------------------------------
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.get_offschedule_options(3)), 3, 'pratinjau menampilkan 3 periode berikutnya yang belum ditagih');
select throws_ok($$ select public.submit_offschedule_payment(0, 'bsi') $$, 'P0001', null, 'jumlah periode 0 ditolak');
select throws_ok($$ select public.submit_offschedule_payment(13, 'bsi') $$, 'P0001', null, 'lebih dari 12 periode ditolak');
select throws_ok($$ select public.submit_offschedule_payment(1, 'paypal') $$, 'P0001', null, 'cara bayar tidak dikenal ditolak');
select throws_ok($$ select public.submit_offschedule_payment(1, 'bsi', public.jakarta_today() + 1) $$, 'P0001', null, 'tanggal setor di masa depan ditolak');
select throws_ok($$ select public.submit_offschedule_payment(1, 'bsi', public.jakarta_today() - 60) $$, 'P0001', null, 'tanggal setor terlalu lampau ditolak');
select is(array_length(public.submit_offschedule_payment(3, 'cash', public.jakarta_today() - 2, 'Setor ke pengurus'), 1), 3, 'donatur bisa menyetor 3 periode di muka');
select is((select count(*)::int from public.donation_periods where status = 'awaiting_verification' and paid_on = public.jakarta_today() - 2 and paid_account = 'cash'), 3,
  'periode di muka langsung menunggu verifikasi dengan tanggal setor tersimpan');
select is((select count(*)::int from public.get_offschedule_options(3) o where o.period_key in (select period_key from public.donation_periods where paid_on is not null)), 0,
  'periode yang sudah disetor tidak muncul lagi di pratinjau');
select throws_ok($$ select public.submit_offschedule_payment(10, 'bsi') $$, 'P0001', null, 'total setoran di muka menunggu verifikasi dibatasi 12 periode');
reset role;

select pg_temp.login('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.offschedule_candidates('22222222-2222-2222-2222-222222222222', 1) $$, '42501', null, 'fungsi internal tidak bisa dipanggil donatur');
reset role;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.set_period_status((select id from public.donation_periods where paid_on = public.jakarta_today() - 2 order by due_date limit 1), 'paid') $$,
  'admin memverifikasi setoran di luar jadwal');
select is((select count(*)::int from public.transactions t join public.donation_periods p on p.id = t.donation_period_id
  where p.paid_on = public.jakarta_today() - 2 and t.transaction_date = public.jakarta_today() - 2), 1,
  'transaksi memakai tanggal setor donatur');
reset role;

select pg_temp.as_service();
select is(public.generate_donation_periods(public.jakarta_today() + 40) >= 0, true, 'generate tagihan tidak menggandakan periode yang sudah disetor');
select is((select max(c)::int from (select count(*) c from public.donation_periods where user_id = '22222222-2222-2222-2222-222222222222' group by period_key) x), 1,
  'tidak ada periode ganda');
reset role;

-- ---------------------------------------------------------------------
-- Infaq lain: tanggal setor
-- ---------------------------------------------------------------------
update public.voluntary_donations set status = 'rejected' where user_id = '22222222-2222-2222-2222-222222222222' and status = 'awaiting_verification';
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.submit_voluntary_donation((select id from public.categories where name = 'Shodaqoh' and type = 'income'), 50000, 'cash', null, public.jakarta_today() + 3) $$,
  'P0001', null, 'tanggal setor infaq lain di masa depan ditolak');
select lives_ok($$ select public.submit_voluntary_donation((select id from public.categories where name = 'Shodaqoh' and type = 'income'), 75000, 'cash', 'uji tanggal', public.jakarta_today() - 3) $$,
  'infaq lain dengan tanggal setor tersimpan');
reset role;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.set_voluntary_status((select id from public.voluntary_donations where donor_note = 'uji tanggal'), 'verified') $$,
  'admin memverifikasi infaq lain bertanggal setor');
select is((select count(*)::int from public.transactions t join public.voluntary_donations v on v.id = t.voluntary_donation_id
  where v.donor_note = 'uji tanggal' and t.transaction_date = public.jakarta_today() - 3), 1,
  'transaksi infaq lain memakai tanggal setor');
reset role;
select is((select count(*)::int from public.voluntary_donations where paid_on = public.jakarta_today() - 3), 1, 'tanggal setor infaq lain tersimpan');

-- ---------------------------------------------------------------------
-- Verifikasi tidak langsung masuk saldo (dana belum masuk saldo)
-- ---------------------------------------------------------------------
select pg_temp.as_service();
insert into public.donation_periods (subscription_id, user_id, period_key, due_date, amount, status, paid_amount, paid_account, paid_on)
select s.id, s.user_id, '2030-01', public.jakarta_today() + 1200, s.amount, 'awaiting_verification', s.amount, 'bsi', public.jakarta_today() - 10
from public.donor_subscriptions s where s.user_id = '22222222-2222-2222-2222-222222222222';
insert into public.voluntary_donations (user_id, category_id, amount, account_id, status, donor_note, paid_on)
values ('22222222-2222-2222-2222-222222222222', (select id from public.categories where name = 'Shodaqoh' and type = 'income'), 60000, 'cash', 'awaiting_verification', 'uji tunda', public.jakarta_today() - 10);
reset role;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.set_period_status((select id from public.donation_periods where period_key = '2030-01'), 'paid', null, false) $$,
  'verifikasi tanpa langsung masuk saldo');
select is((select count(*)::int from public.transactions t join public.donation_periods p on p.id = t.donation_period_id where p.period_key = '2030-01'), 0,
  'verifikasi tunda: belum ada transaksi');
select is((select posted_at is null from public.donation_periods where period_key = '2030-01'), true, 'posted_at kosong sebelum dimasukkan ke saldo');
select lives_ok($$ select public.post_period_to_balance((select id from public.donation_periods where period_key = '2030-01')) $$,
  'admin memasukkan dana terverifikasi ke saldo');
select is((select count(*)::int from public.transactions t join public.donation_periods p on p.id = t.donation_period_id where p.period_key = '2030-01'), 1,
  'transaksi dibuat saat dimasukkan ke saldo');
select is((select posted_at is not null from public.donation_periods where period_key = '2030-01'), true, 'posted_at terisi setelah dimasukkan');
select lives_ok($$ select public.post_period_to_balance((select id from public.donation_periods where period_key = '2030-01')) $$, 'memasukkan ulang tidak error');
select is((select count(*)::int from public.transactions t join public.donation_periods p on p.id = t.donation_period_id where p.period_key = '2030-01'), 1,
  'memasukkan ulang tidak menggandakan transaksi');
reset role;

select pg_temp.login('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.post_period_to_balance((select id from public.donation_periods where period_key = '2030-01')) $$, '42501', null,
  'donatur tidak bisa memasukkan dana ke saldo');
reset role;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select public.set_period_status((select id from public.donation_periods where period_key = '2030-01'), 'unpaid', 'uji batal');
select is((select count(*)::int from public.transactions t join public.donation_periods p on p.id = t.donation_period_id where p.period_key = '2030-01'), 0,
  'membatalkan lunas menghapus transaksi yang sudah masuk saldo');

select lives_ok($$ select public.set_voluntary_status((select id from public.voluntary_donations where donor_note = 'uji tunda'), 'verified', null, null, null, null, false) $$,
  'verifikasi infaq lain tanpa langsung masuk saldo');
select is((select count(*)::int from public.transactions t join public.voluntary_donations v on v.id = t.voluntary_donation_id where v.donor_note = 'uji tunda'), 0,
  'infaq lain tunda: belum ada transaksi');
select lives_ok($$ select public.post_voluntary_to_balance((select id from public.voluntary_donations where donor_note = 'uji tunda')) $$,
  'admin memasukkan infaq lain terverifikasi ke saldo');
select is((select count(*)::int from public.transactions t join public.voluntary_donations v on v.id = t.voluntary_donation_id where v.donor_note = 'uji tunda'), 1,
  'transaksi infaq lain dibuat saat dimasukkan ke saldo');
reset role;

-- ---------------------------------------------------------------------
-- Catat transaksi donatur oleh admin, rincian pemasukan, pengaturan popup
-- ---------------------------------------------------------------------
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.admin_record_donor_transaction('22222222-2222-2222-2222-222222222222',
  (select id from public.categories where type = 'income' and is_active order by sort_order limit 1),
  250000, 'bsi', current_date - 10, 'uji catat', 'catatan uji', false) $$, 'admin mencatat transaksi donatur');
select is((select count(*)::int from public.voluntary_donations where sender_name = 'uji catat' and status = 'verified' and posted_at is null and recorded_by_admin), 1,
  'transaksi dicatat berstatus belum masuk saldo');
select is((select count(*)::int from public.transactions t join public.voluntary_donations v on v.id = t.voluntary_donation_id where v.sender_name = 'uji catat'), 0,
  'pencatatan tidak menambah saldo (belum ada transaksi)');
select lives_ok($$ select public.post_voluntary_to_balance((select id from public.voluntary_donations where sender_name = 'uji catat')) $$, 'masukkan ke saldo');
select is((select count(*)::int from public.transactions t join public.voluntary_donations v on v.id = t.voluntary_donation_id where v.sender_name = 'uji catat'), 1,
  'transaksi dibuat saat dimasukkan ke saldo');
select lives_ok($$ select public.post_voluntary_to_balance((select id from public.voluntary_donations where sender_name = 'uji catat')) $$, 'memasukkan ulang tidak error');
select is((select count(*)::int from public.transactions t join public.voluntary_donations v on v.id = t.voluntary_donation_id where v.sender_name = 'uji catat'), 1,
  'memasukkan ulang tidak menggandakan transaksi');
select throws_ok($$ select public.admin_record_donor_transaction('22222222-2222-2222-2222-222222222222',
  (select id from public.categories where type = 'income' and is_active limit 1), 500, 'bsi', current_date, null, null, false) $$, 'P0001', null, 'nominal terlalu kecil ditolak');
select throws_ok($$ select public.admin_record_donor_transaction('22222222-2222-2222-2222-222222222222',
  (select id from public.categories where type = 'income' and is_active limit 1), 5000, 'bsi', current_date + 3, null, null, false) $$, 'P0001', null, 'tanggal masa depan ditolak');
select throws_ok($$ select public.admin_record_donor_transaction('22222222-2222-2222-2222-222222222222',
  (select id from public.categories where type = 'expense' limit 1), 5000, 'bsi', current_date, null, null, false) $$, 'P0001', null, 'kategori pengeluaran ditolak');
select is((select coalesce(sum(total), 0) from public.get_income_breakdown(current_date - 400, current_date)),
  (select coalesce(sum(amount), 0) from public.transactions where type = 'income' and transaction_date between current_date - 400 and current_date),
  'total rincian pemasukan sama dengan total transaksi');
select ok(exists (select 1 from public.get_income_breakdown(current_date - 400, current_date) where source = 'donasi_donatur'), 'rincian memuat sumber donasi donatur');
select is((select count(distinct category_id)::int from public.get_income_breakdown(current_date - 400, current_date,
  (select id from public.categories where type = 'income' and is_active order by sort_order limit 1))), 1, 'filter kategori hanya satu kategori');
select lives_ok($$ update public.site_settings set popup_settings = '{"enabled": false, "title": "Uji"}'::jsonb where id = 1 $$, 'admin mengubah pengaturan popup');
select is((select popup_settings ->> 'title' from public.site_settings where id = 1), 'Uji', 'pengaturan popup tersimpan');
reset role;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.admin_record_donor_transaction('22222222-2222-2222-2222-222222222222',
  (select id from public.categories where type = 'income' and is_active limit 1), 5000, 'bsi', current_date, null, null, false) $$, '42501', null, 'donatur tidak bisa mencatat transaksi');
select throws_ok($$ select * from public.get_income_breakdown(current_date - 30, current_date) $$, '42501', null, 'donatur tidak bisa melihat rincian pemasukan');
update public.site_settings set popup_settings = '{"title": "Retas"}'::jsonb where id = 1;
reset role;
select is((select popup_settings ->> 'title' from public.site_settings where id = 1), 'Uji', 'donatur tidak bisa mengubah pengaturan popup');

select * from finish();
rollback;
