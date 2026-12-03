import type { Reaction } from "@/lib/retro/types";

export function reactionTargetsCard(reaction: Reaction, cardId: string) {
  return reaction.card_id === cardId && reaction.group_id == null;
}

export function reactionTargetsGroup(reaction: Reaction, groupId: string) {
  return reaction.group_id === groupId && reaction.card_id == null;
}
