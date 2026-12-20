-- An event announced before its date is fixed (Kernel Panic! 2027: "September
-- 2027, date to be confirmed") is listed on a provisional day and marked as such,
-- instead of being left out until the organizer confirms it. Admins set it by hand;
-- ingestion never touches it.
alter table public.events add column date_provisional boolean not null default false;

grant insert (date_provisional), update (date_provisional) on public.events to authenticated;

-- The event created on 2026-12-20 with 10 September 2027 as a stand-in date.
update public.events set date_provisional = true where id = 'kernel-panic-2027';
