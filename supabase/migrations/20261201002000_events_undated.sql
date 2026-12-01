-- =====================================================================
-- Poster/informasi tanpa tanggal: event_date boleh kosong. Acara tanpa tanggal
-- tampil di bagian "Informasi & Program". Seed: Program Undian Umrah AADC Part 2.
-- =====================================================================
alter table public.events alter column event_date drop not null;

insert into public.events (title, description, event_date, location, image_path, is_published, category, time_text)
select 'Program Undian Umrah AADC Part 2: Dari Baitul Fadli, Menuju Baitullah',
$d$Bismillahirrahmanirrahim.

PROGRAM UNDIAN UMRAH MASJID BAITUL FADLI

Assalamu'alaikum warahmatullahi wabarakatuh.

Ada kesempatan istimewa untuk meraih impian menuju Baitullah!

Masjid Baitul Fadli mempersembahkan AADC PART 2 (Dari Baitul Fadli, Menuju Baitullah) melalui program Undian Umrah.

Caranya mudah:
1. Shalat berjamaah di Masjid Baitul Fadli.
2. Dapatkan kupon undian.
3. Ikuti undian umrah!

Setiap langkah menuju masjid, semoga menjadi jalan menuju Baitullah. Mari niatkan ibadah karena Allah SWT.

Semoga Allah mudahkan langkah kita untuk menjadi tamu-Nya di Tanah Suci.

Yuk, ajak keluarga, saudara, dan sahabat untuk ikut meramaikan program ini!

Dari Baitul Fadli, Menuju Baitullah.

Wassalamu'alaikum warahmatullahi wabarakatuh.
Takmir Masjid Baitul Fadli

Didukung oleh: PC Muhammadiyah Gunung Anyar, PT Multi Power Abadi, ABCS Corp, dan Abdullah Wasi'an Foundation.$d$,
 null, 'Masjid Baitul Fadli', '/acara/aadc-part-2-undian-umrah.jpg', true, 'Program Undian Umrah',
 'Setiap shalat berjamaah'
where not exists (select 1 from public.events where title like 'Program Undian Umrah AADC Part 2%');
