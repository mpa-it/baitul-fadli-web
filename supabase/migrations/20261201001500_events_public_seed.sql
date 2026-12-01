-- =====================================================================
-- Acara & kegiatan masjid: kolom tambahan (kategori, keterangan waktu) dan
-- dua acara awal (1 Desember 2026). Tabel events sudah dapat dibaca publik
-- (tanpa login) untuk acara berstatus terbit.
-- =====================================================================
alter table public.events
  add column if not exists category text not null default '' check (char_length(category) <= 60),
  add column if not exists time_text text not null default '' check (char_length(time_text) <= 120);

grant insert (category, time_text) on public.events to authenticated;
grant update (category, time_text) on public.events to authenticated;

-- Dua acara awal (poster disimpan di folder statis aplikasi: /acara/...)
insert into public.events (title, description, event_date, start_time, end_time, location, image_path, is_published, category, time_text)
select 'Launching Aplikasi Keuangan MBF & Tausiyah',
$d$Assalamu'alaikum warahmatullahi wabarakatuh.

Yth. para Penyumbang Tetap (dan Jama'ah) Masjid Baitul Fadli, mohon berkenan hadir, insyaAllah pada:

Hari: Selasa
Tanggal: 01 Desember 2026
Jam: ba'da Maghrib (diharapkan sholat berjamaah)

Acara:
1. Maghrib - Isya': Launching Aplikasi Keuangan MBF
2. Isya' - selesai: Tausiyah oleh M. Cholidi Asadil Alam (pemeran utama film Ketika Cinta Bertasbih)

Demikian dan terima kasih.$d$,
 date '2026-12-01', null, null,
 'Masjid Baitul Fadli, Jl. Gunung Anyar Tambak IV, Gang Pisang, Surabaya',
 '/acara/launching-aplikasi-mbf.jpg', true, 'Launching Aplikasi',
 'Ba''da Maghrib (diharapkan sholat berjamaah)'
where not exists (select 1 from public.events where title = 'Launching Aplikasi Keuangan MBF & Tausiyah' and event_date = date '2026-12-01');

insert into public.events (title, description, event_date, start_time, end_time, location, image_path, is_published, category, time_text)
select 'Kajian Spesial: Keajaiban Birrul Walidain',
$d$UNDANGAN KAJIAN SPESIAL
KEAJAIBAN BIRRUL WALIDAIN
Berbakti kepada kedua orang tua

Assalamu'alaikum warahmatullahi wabarakatuh.

Bapak/Ibu jamaah yang dirahmati Allah, insyaAllah akan hadir bersama kita:

Pembicara: M. Cholidi Asadil Alam, S.IKom., M.I.Kom., M.E.
Pemeran utama film Ketika Cinta Bertasbih

Hari/Tanggal: Selasa, 1 Desember 2026
Waktu: Ba'da Isya, pukul 19.00 WIB - selesai
Tempat: Masjid Baitul Fadli
Alamat: Jl. Gunung Anyar Tambak IV, Gang Pisang, Surabaya

Mari ajak keluarga, sahabat, dan tetangga untuk bersama menuntut ilmu. Semoga menjadi jalan bagi kita untuk semakin berbakti kepada kedua orang tua.

Dipersilakan membagikan undangan ini.

Wassalamu'alaikum warahmatullahi wabarakatuh.$d$,
 date '2026-12-01', time '19:00', null,
 'Masjid Baitul Fadli, Jl. Gunung Anyar Tambak IV, Gang Pisang, Surabaya',
 '/acara/kajian-birrul-walidain.jpg', true, 'Kajian Spesial',
 'Ba''da Isya, 19.00 WIB - selesai'
where not exists (select 1 from public.events where title = 'Kajian Spesial: Keajaiban Birrul Walidain' and event_date = date '2026-12-01');
