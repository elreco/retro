"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, ChevronLeft, ChevronRight, ClipboardCheck, LayoutGrid, Radio, Trash2 } from "lucide-react";
import { CardTypeChip } from "@/components/retro/CardTypeChip";
import { CardInteractionBar, GroupInteractionBar } from "@/components/retro/GroupInteractionBar";
import { PersonAvatar } from "@/components/retro/PersonAvatar";
import type { ActionItem, CardGroup, Participant, PresenceParticipant, Reaction, RetroCard, RetroColumn } from "@/lib/retro/types";
import { columnAccent } from "@/lib/retro/templates";
import { cn } from "@/lib/utils";

type DiscussTopic = {
  id: string;
  title: string;
  cards: RetroCard[];
  group: CardGroup | null;
};

type DiscussStageProps = {
  columns: RetroColumn[];
  groups: CardGroup[];
  cards: RetroCard[];
  participants: Participant[];
  onlineParticipants: PresenceParticipant[];
  actionItems: ActionItem[];
  reactions: Reaction[];
  isFacilitator: boolean;
  focusId: string | null;
  currentParticipantId: string;
  onFocus: (topicId: string) => void;
  onAddActionItem: (title: string, source: { cardId?: string; groupId?: string }) => Promise<void> | void;
  onUpdateActionItem: (item: ActionItem, patch: Partial<ActionItem>) => void;
  onDeleteActionItem: (item: ActionItem) => void;
  onReactCard: (card: RetroCard, emoji: string) => void;
  onReactGroup: (group: CardGroup, emoji: string) => void;
  onAdvancePhase: () => void;
  onClose: () => void;
};

function cardTypeId(card: RetroCard) {
  return card.origin_column_id ?? card.column_id;
}

// Topics follow the board: column by column, then each column's own order.
function buildTopics(columns: RetroColumn[], groups: CardGroup[], cards: RetroCard[]): DiscussTopic[] {
  const columnOrder = new Map(columns.map((column) => [column.id, column.sort_order]));
  const entries = [
    ...groups
      .map((group) => ({ group, groupCards: cards.filter((card) => card.group_id === group.id) }))
      .filter(({ groupCards }) => groupCards.length > 0)
      .map(({ group, groupCards }) => ({
        topic: {
          id: `group:${group.id}`,
          title: group.title,
          cards: [...groupCards].sort((first, second) => first.position - second.position),
          group
        },
        column: group.column_id,
        position: group.position
      })),
    ...cards
      .filter((card) => !card.group_id)
      .map((card) => ({
        topic: { id: `card:${card.id}`, title: card.content, cards: [card], group: null },
        column: card.column_id,
        position: card.position
      }))
  ];

  return entries
    .sort(
      (first, second) =>
        (columnOrder.get(first.column) ?? 0) - (columnOrder.get(second.column) ?? 0) || first.position - second.position
    )
    .map((entry) => entry.topic);
}

function topicActions(topic: DiscussTopic, actionItems: ActionItem[]) {
  const cardIds = new Set(topic.cards.map((card) => card.id));
  return actionItems
    .filter((item) => (topic.group && item.group_id === topic.group.id) || (item.card_id && cardIds.has(item.card_id)))
    .sort((first, second) => first.created_at.localeCompare(second.created_at));
}

export function DiscussStage({
  columns,
  groups,
  cards,
  participants,
  onlineParticipants,
  actionItems,
  reactions,
  isFacilitator,
  focusId,
  currentParticipantId,
  onFocus,
  onAddActionItem,
  onUpdateActionItem,
  onDeleteActionItem,
  onReactCard,
  onReactGroup,
  onAdvancePhase,
  onClose
}: DiscussStageProps) {
  const topics = useMemo(() => buildTopics(columns, groups, cards), [cards, columns, groups]);
  const [peekId, setPeekId] = useState<string | null>(null);

  const liveIndex = Math.max(
    0,
    topics.findIndex((topic) => topic.id === focusId)
  );
  const peekIndex = peekId ? topics.findIndex((topic) => topic.id === peekId) : -1;
  const shownIndex = !isFacilitator && peekIndex >= 0 ? peekIndex : liveIndex;
  const current = topics[shownIndex] ?? null;
  const isPeeking = !isFacilitator && peekIndex >= 0 && peekIndex !== liveIndex;

  // The facilitator owns the shared focus; make sure it always points at an existing topic.
  useEffect(() => {
    if (isFacilitator && topics.length > 0 && !topics.some((topic) => topic.id === focusId)) {
      onFocus(topics[0].id);
    }
  }, [focusId, isFacilitator, onFocus, topics]);

  const goTo = useCallback(
    (index: number) => {
      const topic = topics[Math.min(Math.max(index, 0), topics.length - 1)];
      if (!topic) {
        return;
      }
      if (isFacilitator) {
        onFocus(topic.id);
      } else {
        setPeekId(topic.id);
      }
    },
    [isFacilitator, onFocus, topics]
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }
      if (event.key === "ArrowRight") goTo(shownIndex + 1);
      if (event.key === "ArrowLeft") goTo(shownIndex - 1);
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, onClose, shownIndex]);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[#f6f3ed] text-slate-950">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#ded8e8]/80 bg-white/80 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="text-xl font-extrabold tracking-[-0.03em] sm:text-2xl">Discuss</h1>
          {topics.length > 0 ? (
            <span className="rounded-full bg-[#f1eef6] px-3 py-1 text-xs font-extrabold tabular-nums text-[#4f4974]">
              Topic {shownIndex + 1} / {topics.length}
            </span>
          ) : null}
          <LiveBadge
            isFacilitator={isFacilitator}
            isPeeking={isPeeking}
            hasLiveTopic={topics.some((topic) => topic.id === focusId)}
            onBackToLive={() => setPeekId(null)}
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden items-center -space-x-1.5 sm:flex" aria-label={`${onlineParticipants.length} online`}>
            {onlineParticipants.slice(0, 8).map((presence) => (
              <PersonAvatar
                key={presence.participant_id}
                name={presence.name}
                color={presence.avatar_color}
                size="sm"
                className="ring-2 ring-white"
              />
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 rounded-full border border-[#ded8e8] bg-white px-4 py-2 text-sm font-bold text-[#4f4974] transition hover:bg-[#f7f5fb]"
          >
            <LayoutGrid className="h-4 w-4" />
            <span className="hidden sm:inline">View board</span>
          </button>
        </div>
      </header>

      {current === null ? (
        <div className="grid flex-1 place-items-center p-6 text-center">
          <div>
            <p className="text-lg font-bold text-slate-600">Nothing to discuss yet.</p>
            <button type="button" onClick={onClose} className="mt-5 rounded-full bg-[#343052] px-6 py-2.5 text-sm font-bold text-white">
              Back to board
            </button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <TopicAgenda
            topics={topics}
            columns={columns}
            actionItems={actionItems}
            liveIndex={liveIndex}
            shownIndex={shownIndex}
            isFacilitator={isFacilitator}
            onSelect={goTo}
          />

          <main className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 lg:px-12">
              <TopicFocus
                key={current.id}
                topic={current}
                columns={columns}
                participants={participants}
                reactions={reactions}
                currentParticipantId={currentParticipantId}
                onReactCard={onReactCard}
                onReactGroup={onReactGroup}
              />
              <TopicActions
                topic={current}
                actions={topicActions(current, actionItems)}
                participants={participants}
                onAddActionItem={onAddActionItem}
                onUpdateActionItem={onUpdateActionItem}
                onDeleteActionItem={onDeleteActionItem}
              />
            </div>

            <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[#ded8e8]/80 bg-white/80 px-4 py-3 backdrop-blur-xl sm:px-8">
              <button
                type="button"
                onClick={() => goTo(shownIndex - 1)}
                disabled={shownIndex === 0}
                className="flex items-center gap-1.5 rounded-full border border-[#ded8e8] bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-[#f7f5fb] disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <p className="hidden text-xs font-semibold text-slate-400 md:block">
                {isFacilitator ? "Everyone follows the topic you show · ← → to navigate" : "The facilitator leads · ← → to look around"}
              </p>
              {shownIndex === topics.length - 1 && isFacilitator ? (
                <button
                  type="button"
                  onClick={onAdvancePhase}
                  className="flex items-center gap-2 rounded-full bg-[#343052] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_14px_30px_-22px_rgba(52,48,82,0.58)] transition hover:bg-[#2b2748]"
                >
                  Review actions
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => goTo(shownIndex + 1)}
                  disabled={shownIndex === topics.length - 1}
                  className="flex items-center gap-1.5 rounded-full bg-[#343052] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_14px_30px_-22px_rgba(52,48,82,0.58)] transition hover:bg-[#2b2748] disabled:opacity-30"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </footer>
          </main>
        </div>
      )}
    </div>
  );
}

function LiveBadge({
  isFacilitator,
  isPeeking,
  hasLiveTopic,
  onBackToLive
}: {
  isFacilitator: boolean;
  isPeeking: boolean;
  hasLiveTopic: boolean;
  onBackToLive: () => void;
}) {
  if (isFacilitator) {
    return (
      <span className="flex items-center gap-1.5 rounded-full bg-[#e6f4ea] px-3 py-1 text-xs font-extrabold text-[#2f6b45]">
        <Radio className="h-3.5 w-3.5" />
        You lead · everyone sees this
      </span>
    );
  }

  if (!hasLiveTopic) {
    return (
      <span className="flex items-center gap-1.5 rounded-full bg-[#f6efdc] px-3 py-1 text-xs font-extrabold text-[#80632a]">
        <Radio className="h-3.5 w-3.5" />
        Waiting for the facilitator
      </span>
    );
  }

  if (isPeeking) {
    return (
      <button
        type="button"
        onClick={onBackToLive}
        className="flex items-center gap-1.5 rounded-full bg-[#fbe9e7] px-3 py-1 text-xs font-extrabold text-[#9a3f33] transition hover:bg-[#f6d9d4]"
      >
        <Radio className="h-3.5 w-3.5" />
        Browsing · back to live topic
      </button>
    );
  }

  return (
    <span className="flex items-center gap-1.5 rounded-full bg-[#e6f4ea] px-3 py-1 text-xs font-extrabold text-[#2f6b45]">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#5f9f74] opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[#5f9f74]" />
      </span>
      Live · following the facilitator
    </span>
  );
}

function TopicAgenda({
  topics,
  columns,
  actionItems,
  liveIndex,
  shownIndex,
  isFacilitator,
  onSelect
}: {
  topics: DiscussTopic[];
  columns: RetroColumn[];
  actionItems: ActionItem[];
  liveIndex: number;
  shownIndex: number;
  isFacilitator: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <nav
      aria-label="Topics"
      className="hidden w-80 shrink-0 flex-col border-r border-[#ded8e8]/80 bg-white/60 lg:flex xl:w-96"
    >
      <p className="px-5 pb-2 pt-5 text-xs font-extrabold uppercase tracking-[0.16em] text-[#6d668f]">Agenda</p>
      <ol className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-5">
        {topics.map((topic, index) => {
          const typeIds = [...new Set(topic.cards.map(cardTypeId))];
          const actionCount = topicActions(topic, actionItems).length;
          const isShown = index === shownIndex;
          const isLive = index === liveIndex;
          return (
            <li key={topic.id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                aria-current={isShown ? "true" : undefined}
                className={cn(
                  "w-full rounded-2xl border px-3 py-2.5 text-left transition",
                  isShown ? "border-[#343052] bg-white shadow-[0_12px_30px_-22px_rgba(49,46,78,0.5)]" : "border-transparent hover:bg-white/80",
                  index < liveIndex && !isShown && "opacity-60"
                )}
              >
                <div className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-extrabold tabular-nums",
                      isLive ? "bg-[#343052] text-white" : "bg-[#f1eef6] text-[#4f4974]"
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="line-clamp-2 min-w-0 flex-1 text-sm font-bold leading-5 text-slate-900">{topic.title}</span>
                  {actionCount > 0 ? (
                    <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#e6f4ea] px-1.5 py-0.5 text-[10px] font-extrabold text-[#2f6b45]">
                      <Check className="h-3 w-3" />
                      {actionCount}
                    </span>
                  ) : null}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1 pl-7">
                  {typeIds.map((typeId) => (
                    <CardTypeChip key={typeId} columns={columns} columnId={typeId} />
                  ))}
                  {topic.group ? (
                    <span className="text-[10px] font-bold text-slate-400">
                      {topic.cards.length} cards
                    </span>
                  ) : null}
                  {isLive && !isFacilitator && !isShown ? (
                    <span className="text-[10px] font-extrabold text-[#2f6b45]">● live</span>
                  ) : null}
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function TopicFocus({
  topic,
  columns,
  participants,
  reactions,
  currentParticipantId,
  onReactCard,
  onReactGroup
}: {
  topic: DiscussTopic;
  columns: RetroColumn[];
  participants: Participant[];
  reactions: Reaction[];
  currentParticipantId: string;
  onReactCard: (card: RetroCard, emoji: string) => void;
  onReactGroup: (group: CardGroup, emoji: string) => void;
}) {
  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const card of topic.cards) {
      counts.set(cardTypeId(card), (counts.get(cardTypeId(card)) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [topic.cards]);
  const singleCard = topic.group ? null : topic.cards[0];

  return (
    <section className="content-fade-in mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-center gap-2">
        {typeCounts.map(([typeId, count]) => (
          <span key={typeId} className="flex items-center gap-1">
            <CardTypeChip columns={columns} columnId={typeId} size="md" />
            {topic.group ? <span className="text-xs font-bold text-slate-400">×{count}</span> : null}
          </span>
        ))}
      </div>

      {topic.group ? (
        <>
          <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-slate-950 sm:text-4xl">{topic.group.title}</h2>
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            {topic.cards.map((card) => (
              <DiscussCard key={card.id} card={card} columns={columns} participants={participants} />
            ))}
          </div>
          <div className="mt-2 max-w-md">
            <GroupInteractionBar
              group={topic.group}
              reactions={reactions}
              currentParticipantId={currentParticipantId}
              onReactGroup={onReactGroup}
            />
          </div>
        </>
      ) : singleCard ? (
        <div className="mt-4">
          <DiscussCard card={singleCard} columns={columns} participants={participants} large />
          <div className="mt-2 max-w-md">
            <CardInteractionBar card={singleCard} reactions={reactions} currentParticipantId={currentParticipantId} onReact={onReactCard} />
          </div>
        </div>
      ) : null}
    </section>
  );
}

function DiscussCard({
  card,
  columns,
  participants,
  large = false
}: {
  card: RetroCard;
  columns: RetroColumn[];
  participants: Participant[];
  large?: boolean;
}) {
  const author = participants.find((participant) => participant.id === card.author_participant_id);
  const column = columns.find((candidate) => candidate.id === cardTypeId(card));

  return (
    <article className="relative overflow-hidden rounded-[1.5rem] border border-[#ded8e8] bg-white p-5 pl-6 shadow-[0_18px_40px_-32px_rgba(49,46,78,0.45)]">
      <span className={cn("absolute inset-y-0 left-0 w-1.5", column ? columnAccent(column.sort_order).bar : "bg-slate-200")} aria-hidden />
      <p className={cn("whitespace-pre-wrap font-semibold text-slate-900", large ? "text-2xl leading-9 sm:text-3xl sm:leading-10" : "text-lg leading-7")}>
        {card.content}
      </p>
      <div className="mt-4 flex items-center gap-2">
        <PersonAvatar name={author?.name ?? "?"} color={author?.avatar_color ?? "#94a3b8"} size="xs" />
        <span className="text-sm font-semibold text-slate-500">{author?.name ?? "Unknown"}</span>
        <CardTypeChip columns={columns} columnId={cardTypeId(card)} className="ml-auto" />
      </div>
    </article>
  );
}

function TopicActions({
  topic,
  actions,
  participants,
  onAddActionItem,
  onUpdateActionItem,
  onDeleteActionItem
}: {
  topic: DiscussTopic;
  actions: ActionItem[];
  participants: Participant[];
  onAddActionItem: (title: string, source: { cardId?: string; groupId?: string }) => Promise<void> | void;
  onUpdateActionItem: (item: ActionItem, patch: Partial<ActionItem>) => void;
  onDeleteActionItem: (item: ActionItem) => void;
}) {
  const [draft, setDraft] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.trim();
    if (!title) {
      return;
    }
    setDraft("");
    await onAddActionItem(title, topic.group ? { groupId: topic.group.id } : { cardId: topic.cards[0]?.id });
  }

  return (
    <section className="mx-auto mt-8 w-full max-w-5xl rounded-[1.75rem] border border-[#cddfd2]/90 bg-[#eef5ef]/90 p-5">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-[#5f8f6b] text-white">
          <ClipboardCheck className="h-4 w-4" />
        </span>
        <h3 className="text-lg font-extrabold tracking-[-0.03em]">Actions for this topic</h3>
        <span className="rounded-full border border-[#cddfd2] bg-white/70 px-2.5 py-0.5 text-xs font-extrabold text-[#557b5e]">{actions.length}</span>
      </div>

      {actions.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {actions.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#cddfd2] bg-white px-3 py-2">
              <button
                type="button"
                onClick={() => onUpdateActionItem(item, { status: item.status === "done" ? "todo" : "done" })}
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full border",
                  item.status === "done" ? "border-[#5f8f6b] bg-[#5f8f6b] text-white" : "border-[#b9d0bf] text-transparent hover:text-[#b9d0bf]"
                )}
                aria-label={item.status === "done" ? "Mark as to do" : "Mark as done"}
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <input
                key={item.title}
                defaultValue={item.title}
                onBlur={(event) => {
                  const title = event.target.value.trim();
                  if (title && title !== item.title) {
                    onUpdateActionItem(item, { title });
                  }
                }}
                className="min-w-[12rem] flex-1 bg-transparent text-sm font-bold text-slate-900 outline-none"
                aria-label="Action title"
              />
              <select
                value={item.assignee_participant_id ?? ""}
                onChange={(event) => onUpdateActionItem(item, { assignee_participant_id: event.target.value || null })}
                className="rounded-xl border border-[#cddfd2] bg-[#eef5ef] px-2 py-1.5 text-xs font-bold text-slate-700 outline-none"
                aria-label="Owner"
              >
                <option value="">No owner</option>
                {participants.map((participant) => (
                  <option key={participant.id} value={participant.id}>
                    {participant.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onDeleteActionItem(item)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-[#f8eeee] hover:text-[#b55252]"
                aria-label="Delete action"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <form onSubmit={submit} className="mt-4 flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="What will we do about it? Press Enter to add."
          className="min-w-0 flex-1 rounded-2xl border border-[#cddfd2] bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#7fa189]"
        />
        <button type="submit" className="shrink-0 rounded-2xl bg-[#5f8f6b] px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#557f60]">
          Add
        </button>
      </form>
    </section>
  );
}
