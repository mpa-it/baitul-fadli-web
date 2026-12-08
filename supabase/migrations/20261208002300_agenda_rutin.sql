-- =====================================================================
-- Agenda kegiatan rutin: memakai tabel events yang sudah ada (tanpa tabel baru).
-- Satu baris = satu jadwal berulang; tanggal pelaksanaan dihitung otomatis oleh
-- aplikasi, jadi tidak perlu membuat data duplikat tiap pekan/bulan.
--   recurrence     : none (sekali) | daily | weekly | monthly
--   event_date     : untuk agenda rutin = tanggal mulai
--   recur_day      : weekly -> hari ISO 1=Senin..7=Ahad; monthly -> tanggal 1..31
--   recurrence_end : tanggal berakhir (opsional)
-- Aktif/nonaktif memakai kolom is_published yang sudah ada.
-- =====================================================================
alter table public.events
  add column if not exists recurrence text not null default 'none',
  add column if not exists recur_day smallint,
  add column if not exists recurrence_end date;

alter table public.events drop constraint if exists events_recurrence_check;
alter table public.events add constraint events_recurrence_check check (
  (recurrence = 'none' and recur_day is null and recurrence_end is null)
  or (recurrence = 'daily' and recur_day is null and event_date is not null
      and (recurrence_end is null or recurrence_end >= event_date))
  or (recurrence = 'weekly' and recur_day between 1 and 7 and event_date is not null
      and (recurrence_end is null or recurrence_end >= event_date))
  or (recurrence = 'monthly' and recur_day between 1 and 31 and event_date is not null
      and (recurrence_end is null or recurrence_end >= event_date))
);

create index if not exists events_recurrence_idx on public.events (is_published, recurrence)
  where recurrence <> 'none';

grant insert (recurrence, recur_day, recurrence_end) on public.events to authenticated;
grant update (recurrence, recur_day, recurrence_end) on public.events to authenticated;
