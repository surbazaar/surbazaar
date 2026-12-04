-- Producers may enter any BPM from 0 up to 300.
alter table public.beats drop constraint if exists beats_bpm_check;
alter table public.beats add constraint beats_bpm_check check (bpm between 0 and 300);
