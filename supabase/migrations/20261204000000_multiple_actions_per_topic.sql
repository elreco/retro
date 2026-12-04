-- Discuss lets the team record several action items for one card or topic.
drop index if exists public.action_items_card_id_uidx;
drop index if exists public.action_items_group_id_uidx;

create index if not exists action_items_card_id_idx on public.action_items (card_id) where card_id is not null;
create index if not exists action_items_group_id_idx on public.action_items (group_id) where group_id is not null;
