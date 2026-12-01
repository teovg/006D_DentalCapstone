-- Cleanup migration (2026-11-24):
-- Retira 3 tablas creadas en la migracion inicial que no utiliza la aplicacion vigente:
-- 1. ingestion_proposal_items / ingestion_proposals: toda propuesta OCR permanece en memoria
--    hasta confirmacion humana explicita (sin persistir borradores sin aprobar en BD).
-- 2. care_timers: los avisos, temporizadores y horarios de cuidados se sincronizan de forma
--    atomica en account_workspaces (con control de revision) y sus recibos nativos viven
--    en SQLite local del dispositivo.
-- Las 17 tablas activas, funciones RPC atomicas y politicas RLS de aislamiento (incluyendo
-- storage.objects como defensa en profundidad bajo ADR-001 local-only) permanecen intactas.

drop table if exists public.ingestion_proposal_items;
drop table if exists public.ingestion_proposals;
drop table if exists public.care_timers;
