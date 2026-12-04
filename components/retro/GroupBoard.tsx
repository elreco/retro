import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  type CollisionDetection
} from "@dnd-kit/core";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { ActionItem, CardGroup, MeetingPhase, Participant, Reaction, RetroCard, RetroColumn } from "@/lib/retro/types";
import { ActionsColumn } from "@/components/retro/ActionsColumn";
import { HiddenReflectionMeta, HiddenReflectionSkeleton, shouldHideReflectionContent } from "@/components/retro/GhostReflection";
import { GroupColumn } from "@/components/retro/GroupColumn";
import { PersonAvatar } from "@/components/retro/PersonAvatar";
import { useSidebarUi } from "@/components/retro/SidebarUiContext";
import { useBoardSlider } from "@/components/retro/useBoardSlider";
import { columnAccent } from "@/lib/retro/templates";
import { TROLL_DROP_ID, TROLL_PORTAL_ID, isTrollGroup } from "@/lib/retro/troll";
import { cn } from "@/lib/utils";

type GroupBoardProps = {
  phase: MeetingPhase;
  columns: RetroColumn[];
  groups: CardGroup[];
  cards: RetroCard[];
  participants: Participant[];
  reactions: Reaction[];
  actionItems: ActionItem[];
  canAddCards: boolean;
  currentParticipantId: string;
  onAddCard: (columnId: string, content: string) => Promise<boolean>;
  onEditCard: (card: RetroCard) => void;
  onDeleteCard: (card: RetroCard) => void;
  onRenameGroup: (group: CardGroup) => void;
  onDeleteGroup: (group: CardGroup) => void;
  onMoveCardToGroup: (card: RetroCard, group: CardGroup) => void;
  onMoveCardToColumn: (card: RetroCard, columnId: string) => void;
  onGroupCards: (card: RetroCard, targetCard: RetroCard) => void;
  onUngroupCard: (card: RetroCard) => void;
  onReact: (card: RetroCard, emoji: string) => void;
  onReactGroup: (group: CardGroup, emoji: string) => void;
  onCreateActionItemFromCard: (card: RetroCard) => void;
  onCreateActionItemFromGroup: (group: CardGroup) => void;
  onUpdateActionItem: (item: ActionItem, patch: Partial<ActionItem>) => void;
  onMoveActionItemToColumn: (item: ActionItem, columnId: string) => void;
  onMoveActionItemToTroll: (item: ActionItem) => void;
  onMoveCardToTroll: (card: RetroCard) => void;
  onMoveGroupToTroll: (group: CardGroup) => void;
  onMoveGroupToColumn: (group: CardGroup, columnId: string) => void;
};

const collisionDetection: CollisionDetection = (args) => {
  const activeIdStr = String(args.active.id);
  if (activeIdStr.startsWith("group-drag:") || activeIdStr.startsWith("action-drag:")) {
    const collisions = rectIntersection(args);
    if (activeIdStr.startsWith("group-drag:")) {
      const actionsHit = collisions.find((collision) => String(collision.id) === "actions-column");
      if (actionsHit) {
        return [actionsHit];
      }
    }
    const trollHit = collisions.find((collision) => String(collision.id) === TROLL_DROP_ID);
    if (trollHit) {
      return [trollHit];
    }
    const columnHit = collisions.find((collision) => String(collision.id).startsWith("column:"));
    if (columnHit) {
      return [columnHit];
    }
    return collisions;
  }

  const collisions = pointerWithin(args);
  const candidates = collisions.length > 0 ? collisions : rectIntersection(args);
  const cardCollision = candidates.find((collision) => String(collision.id).startsWith("card-drop:"));

  if (cardCollision) {
    return [cardCollision];
  }

  const groupCollision = candidates.find((collision) => String(collision.id).startsWith("group:"));
  if (groupCollision) {
    return [groupCollision];
  }

  const trollCollision = candidates.find((collision) => String(collision.id) === TROLL_DROP_ID);
  if (trollCollision) {
    return [trollCollision];
  }

  return candidates;
};

export function GroupBoard({
  phase,
  columns,
  groups,
  cards,
  participants,
  reactions,
  actionItems,
  canAddCards,
  currentParticipantId,
  onAddCard,
  onEditCard,
  onDeleteCard,
  onRenameGroup,
  onDeleteGroup,
  onMoveCardToGroup,
  onMoveCardToColumn,
  onGroupCards,
  onUngroupCard,
  onReact,
  onReactGroup,
  onCreateActionItemFromCard,
  onCreateActionItemFromGroup,
  onUpdateActionItem,
  onMoveActionItemToColumn,
  onMoveActionItemToTroll,
  onMoveCardToTroll,
  onMoveGroupToTroll,
  onMoveGroupToColumn
}: GroupBoardProps) {
  const { collapsed: sidebarCollapsed } = useSidebarUi();
  const [activeDrag, setActiveDrag] = useState<
    { kind: "card"; id: string } | { kind: "group"; id: string } | { kind: "action"; id: string } | null
  >(null);
  const [trollPortal, setTrollPortal] = useState<HTMLElement | null>(null);
  const orderedColumns = [...columns].sort((first, second) => first.sort_order - second.sort_order);
  const slides = [
    ...orderedColumns.map((column) => ({ id: column.id, label: column.title, bar: columnAccent(column.sort_order).bar })),
    ...(phase === "discuss" ? [{ id: "actions", label: "Actions", bar: "bg-[#5f8f6b]" }] : [])
  ];
  const slider = useBoardSlider(slides.length);
  // In Discuss, cards turned into actions move to the Actions column. In earlier phases (e.g. after
  // the facilitator goes back to Group) they stay on the board.
  const actionItemsOnBoard = phase === "discuss" ? actionItems : [];
  const actionCardIds = useMemo(
    () => new Set(actionItemsOnBoard.map((item) => item.card_id).filter((cardId): cardId is string => Boolean(cardId))),
    [actionItemsOnBoard]
  );
  const actionGroupIds = useMemo(
    () => new Set(actionItemsOnBoard.map((item) => item.group_id).filter((groupId): groupId is string => Boolean(groupId))),
    [actionItemsOnBoard]
  );
  const trollGroup = groups.find(isTrollGroup);
  const trollCards = trollGroup ? cards.filter((card) => card.group_id === trollGroup.id) : [];
  const boardCards = (trollGroup ? cards.filter((card) => card.group_id !== trollGroup.id) : cards).filter(
    (card) => !actionCardIds.has(card.id) && !(card.group_id && actionGroupIds.has(card.group_id))
  );
  // Never render an empty group on the board. Empty groups can exist transiently in local
  // state (realtime INSERT arriving before its companion card UPDATEs, optimistic mutations,
  // or pending cleanup) and showing them produces ghost groups that flicker in and out.
  const boardGroups = groups
    .filter((group) => !isTrollGroup(group))
    .filter((group) => !actionGroupIds.has(group.id))
    .filter((group) => boardCards.some((card) => card.group_id === group.id));
  const activeCard = activeDrag?.kind === "card" ? cards.find((card) => card.id === activeDrag.id) : null;
  const activeGroup = activeDrag?.kind === "group" ? boardGroups.find((group) => group.id === activeDrag.id) : null;
  const activeActionItem = activeDrag?.kind === "action" ? actionItems.find((item) => item.id === activeDrag.id) : null;
  const activeParticipant = activeCard ? participants.find((participant) => participant.id === activeCard.author_participant_id) : undefined;

  useEffect(() => {
    setTrollPortal(document.getElementById(TROLL_PORTAL_ID));
  }, [phase, sidebarCollapsed]);

  function handleDragStart(event: DragStartEvent) {
    const activeId = String(event.active.id);
    if (activeId.startsWith("group-drag:")) {
      setActiveDrag({ kind: "group", id: activeId.replace("group-drag:", "") });
      return;
    }
    if (activeId.startsWith("action-drag:")) {
      setActiveDrag({ kind: "action", id: activeId.replace("action-drag:", "") });
      return;
    }
    if (activeId.startsWith("card:")) {
      setActiveDrag({ kind: "card", id: activeId.replace("card:", "") });
      return;
    }
    setActiveDrag(null);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveDrag(null);
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : "";

    if (activeId.startsWith("group-drag:")) {
      if (!overId) {
        return;
      }
      const group = boardGroups.find((candidate) => candidate.id === activeId.replace("group-drag:", ""));
      if (!group) {
        return;
      }

      if (overId === TROLL_DROP_ID) {
        if (phase === "discuss") {
          onMoveGroupToTroll(group);
        }
        return;
      }

      if (overId === "actions-column") {
        if (phase === "discuss") {
          onCreateActionItemFromGroup(group);
        }
        return;
      }

      if (overId.startsWith("column:")) {
        const columnId = overId.replace("column:", "");
        onMoveGroupToColumn(group, columnId);
      }
      return;
    }

    if (activeId.startsWith("action-drag:")) {
      if (!overId || phase !== "discuss") {
        return;
      }
      const actionItem = actionItems.find((candidate) => candidate.id === activeId.replace("action-drag:", ""));
      if (!actionItem) {
        return;
      }

      if (overId === TROLL_DROP_ID) {
        onMoveActionItemToTroll(actionItem);
        return;
      }

      if (overId.startsWith("column:")) {
        onMoveActionItemToColumn(actionItem, overId.replace("column:", ""));
      }
      return;
    }

    if (!activeId.startsWith("card:") || !overId) {
      return;
    }

    const card = cards.find((candidate) => candidate.id === activeId.replace("card:", ""));
    if (!card) {
      return;
    }

    if (overId === TROLL_DROP_ID) {
      if (phase === "discuss") {
        onMoveCardToTroll(card);
      }
      return;
    }

    if (overId === "actions-column") {
      if (phase === "discuss") {
        onCreateActionItemFromCard(card);
      }
      return;
    }

    if (overId.startsWith("card-drop:")) {
      const targetCard = cards.find((candidate) => candidate.id === overId.replace("card-drop:", ""));
      if (!targetCard || targetCard.id === card.id) {
        return;
      }

      if (targetCard.group_id) {
        const targetGroup = boardGroups.find((group) => group.id === targetCard.group_id);
        if (targetGroup && card.group_id !== targetGroup.id) {
          onMoveCardToGroup(card, targetGroup);
        }
        return;
      }

      onGroupCards(card, targetCard);
      return;
    }

    if (overId.startsWith("group:")) {
      const group = boardGroups.find((candidate) => candidate.id === overId.replace("group:", ""));
      if (group && (card.group_id !== group.id || card.column_id !== group.column_id)) {
        onMoveCardToGroup(card, group);
      }
      return;
    }

    if (overId.startsWith("column:")) {
      const columnId = overId.replace("column:", "");
      if (card.column_id !== columnId || card.group_id) {
        onMoveCardToColumn(card, columnId);
      }
    }
  }

  function handleDragCancel() {
    setActiveDrag(null);
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <DndContext collisionDetection={collisionDetection} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={handleDragCancel}>
        <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={slider.ref}
          className="scrollbar-hide relative flex h-full min-h-0 min-w-0 snap-x snap-proximity gap-4 overflow-x-auto overflow-y-hidden scroll-smooth scroll-px-5 px-5 pb-2 sm:scroll-px-7 sm:px-7 lg:scroll-px-10 lg:px-10"
        >
        {orderedColumns.map((column) => (
          <GroupColumn
            key={column.id}
            column={column}
            columns={columns}
            phase={phase}
            groups={boardGroups
              .filter((group) => group.column_id === column.id)
              .sort((first, second) => first.position - second.position)}
            cards={boardCards.filter((card) => card.column_id === column.id)}
            participants={participants}
            reactions={reactions}
            canAddCards={canAddCards}
            currentParticipantId={currentParticipantId}
            onAddCard={onAddCard}
            onEditCard={onEditCard}
            onDeleteCard={onDeleteCard}
            onRenameGroup={onRenameGroup}
            onDeleteGroup={onDeleteGroup}
            onUngroupCard={onUngroupCard}
            onReact={onReact}
            onReactGroup={onReactGroup}
          />
        ))}
        {phase === "discuss" ? (
          <ActionsColumn
            actionItems={actionItems}
            cards={cards}
            cardGroups={groups.filter((group) => !isTrollGroup(group))}
            participants={participants}
            onUpdateActionItem={onUpdateActionItem}
          />
        ) : null}
      </div>
        <SliderEdge side="left" visible={slider.canPrev} onClick={() => slider.page(-1)} />
        <SliderEdge side="right" visible={slider.canNext} onClick={() => slider.page(1)} />
        </div>
        {slider.canPrev || slider.canNext ? (
          <SliderPager slides={slides} visible={slider.visible} onSelect={slider.scrollToIndex} />
        ) : null}
      {phase === "discuss" && trollPortal
        ? createPortal(
            <TrollDropZone cards={trollCards} participants={participants} />,
            trollPortal
          )
        : null}
      <DragOverlay zIndex={9999} dropAnimation={null}>
        {activeCard ? (
          <CardDragOverlay card={activeCard} participant={activeParticipant} phase={phase} currentParticipantId={currentParticipantId} />
        ) : null}
        {activeGroup ? <GroupDragOverlay group={activeGroup} cardCount={boardCards.filter((card) => card.group_id === activeGroup.id).length} /> : null}
        {activeActionItem ? <ActionItemDragOverlay item={activeActionItem} /> : null}
      </DragOverlay>
    </DndContext>
    </div>
  );
}

function TrollDropZone({ cards, participants }: { cards: RetroCard[]; participants: Participant[] }) {
  const [expanded, setExpanded] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const [overlayLayout, setOverlayLayout] = useState<{ left: number; width: number; bottom: number; maxHeight: number } | null>(null);
  const { setNodeRef, isOver } = useDroppable({ id: TROLL_DROP_ID });
  const orderedCards = useMemo(() => [...cards].sort((first, second) => first.position - second.position || first.created_at.localeCompare(second.created_at)), [cards]);
  const topCard = orderedCards[0];
  const layerCount = Math.min(Math.max(orderedCards.length - 1, 0), 3);

  const setDropAndAnchorRef = (node: HTMLDivElement | null) => {
    setNodeRef(node);
    anchorRef.current = node;
  };

  useLayoutEffect(() => {
    if (!expanded) {
      setOverlayLayout(null);
      return;
    }

    function measure() {
      const el = anchorRef.current;
      if (!el) {
        return;
      }
      const rect = el.getBoundingClientRect();
      const gap = 10;
      const spaceAbove = rect.top - gap;
      setOverlayLayout({
        left: rect.left,
        width: rect.width,
        bottom: window.innerHeight - rect.top + gap,
        maxHeight: Math.max(140, Math.min(window.innerHeight * 0.72, spaceAbove))
      });
    }

    measure();
    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [expanded]);

  useEffect(() => {
    if (!expanded) {
      return;
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExpanded(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const overlay =
    expanded && overlayLayout && typeof document !== "undefined"
      ? createPortal(
          <>
            <button
              type="button"
              aria-label="Close troll pile"
              className="fixed inset-0 z-[120] cursor-default bg-slate-950/15 backdrop-blur-[0.5px]"
              onClick={() => setExpanded(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="troll-pile-title"
              className="scroll-stable fixed z-[121] flex flex-col overflow-hidden rounded-xl border border-[#ded8e8]/90 bg-white/97 shadow-[0_24px_70px_-28px_rgba(49,46,78,0.45)] backdrop-blur-xl"
              style={{
                left: overlayLayout.left,
                width: overlayLayout.width,
                bottom: overlayLayout.bottom,
                maxHeight: overlayLayout.maxHeight
              }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#e8def0]/80 px-2.5 py-2">
                <p id="troll-pile-title" className="min-w-0 truncate text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#9b6f96]">
                  Troll pile ({orderedCards.length})
                </p>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-[#f1eef6] hover:text-slate-800"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {orderedCards.length === 0 ? (
                  <p className="py-6 text-center text-[11px] font-semibold text-[#8b6689]">Drop joke cards here.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {orderedCards.map((card) => {
                      const participant = participants.find((candidate) => candidate.id === card.author_participant_id);
                      return <TrollCard key={card.id} card={card} participant={participant} />;
                    })}
                  </div>
                )}
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <>
      {overlay}
      <div
        ref={setDropAndAnchorRef}
        className={cn(
          "relative z-10 flex w-full min-w-0 flex-col gap-2 rounded-xl border border-[#ded8e8]/75 bg-white/58 p-2 text-slate-950 shadow-sm transition-colors",
          isOver && "border-[#c4b0d4] bg-[#faf7fb]"
        )}
      >
        <button type="button" onClick={() => setExpanded((value) => !value)} className="flex w-full items-center justify-between gap-2 rounded-lg px-0.5 py-0.5 text-left">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#9b6f96]">Troll</p>
            <p className="truncate text-xs font-bold leading-tight text-[#3f3348]">😈 Joke pile ({orderedCards.length})</p>
          </div>
          <span className="shrink-0 rounded-md bg-[#f3edf5] px-2 py-0.5 text-[10px] font-bold text-[#7b597a]">{expanded ? "Close" : "Open"}</span>
        </button>

        {orderedCards.length === 0 ? (
          <div className="grid min-h-[2.75rem] place-items-center rounded-lg border border-dashed border-[#d8c7dc]/90 bg-white/50 px-2 py-2 text-center text-[11px] font-semibold leading-snug text-[#8b6689]">
            Drop joke cards here.
          </div>
        ) : expanded ? null : (
          <button type="button" onClick={() => setExpanded(true)} className="block w-full text-left">
            <div className="relative h-[3.5rem]">
              {Array.from({ length: layerCount }).map((_, index) => (
                <div
                  key={`troll-layer-${index}`}
                  className="retro-stack-layer pointer-events-none absolute inset-x-1.5 h-11 rounded-lg"
                  style={{ top: (index + 1) * 4, zIndex: layerCount - index, opacity: 0.52 - index * 0.1 }}
                />
              ))}
              <div className="retro-card-surface absolute inset-x-0 top-0 z-10 min-h-[2.75rem] rounded-lg px-2.5 py-2">
                <p className="line-clamp-2 text-[11px] font-semibold leading-snug text-slate-800">{topCard?.content}</p>
                <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wide text-[#9b6f96]/90">Open pile</p>
              </div>
            </div>
          </button>
        )}
      </div>
    </>
  );
}

function TrollCard({ card, participant }: { card: RetroCard; participant?: Participant }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `card:${card.id}` });

  return (
    <article
      ref={setNodeRef}
      className={cn(
        "retro-card-surface rounded-md p-1.5",
        "cursor-grab active:cursor-grabbing",
        isDragging && "opacity-35"
      )}
      {...attributes}
      {...listeners}
    >
      <p className="whitespace-pre-wrap text-[11px] font-semibold leading-snug text-slate-800">{card.content}</p>
      <div className="mt-1 flex items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1 text-[9px] font-bold text-slate-400">
          <PersonAvatar name={participant?.name ?? "?"} color={participant?.avatar_color ?? "#94a3b8"} size="2xs" />
          <span className="truncate">{participant?.name ?? "Unknown"}</span>
        </div>
        <span className="shrink-0 rounded bg-[#f4eef6]/90 px-1 py-px text-[8px] font-bold uppercase tracking-wide text-[#8b6689]">
          Out
        </span>
      </div>
    </article>
  );
}

function CardDragOverlay({
  card,
  participant,
  phase,
  currentParticipantId
}: {
  card: RetroCard;
  participant?: Participant;
  phase: MeetingPhase;
  currentParticipantId: string;
}) {
  const hiddenReflection = shouldHideReflectionContent(phase, card.author_participant_id, currentParticipantId);

  return (
    <article
      className={cn(
        "retro-card-surface w-[300px] rotate-1 rounded-2xl p-3 opacity-95",
        "shadow-[0_28px_80px_-38px_rgba(49,46,78,0.42)] ring-1 ring-[#ded8e8]/80"
      )}
    >
      {hiddenReflection ? <HiddenReflectionSkeleton /> : <p className="line-clamp-4 whitespace-pre-wrap text-sm font-semibold leading-5 text-slate-800">{card.content}</p>}
      <div className="mt-3 flex items-center justify-between gap-2">
        {hiddenReflection ? (
          <HiddenReflectionMeta />
        ) : (
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
            <PersonAvatar name={participant?.name ?? "?"} color={participant?.avatar_color ?? "#94a3b8"} size="xs" />
            Floating
          </div>
        )}
        <span className="rounded-full bg-[#ebe8f4] px-2 py-1 text-xs font-extrabold text-[#4f4974]">Drop to group</span>
      </div>
    </article>
  );
}

function ActionItemDragOverlay({ item }: { item: ActionItem }) {
  return (
    <article
      className={cn(
        "retro-card-surface w-[min(340px,92vw)] rotate-[-0.5deg] rounded-[1.4rem] border-[#cddfd2]/90 bg-[#eef5ef]/95 p-4 opacity-95",
        "shadow-[0_28px_80px_-38px_rgba(63,104,75,0.35)] ring-1 ring-[#cddfd2]/80"
      )}
    >
      <p className="line-clamp-4 text-sm font-extrabold leading-5 text-slate-900">{item.title}</p>
      <p className="mt-3 text-xs font-bold text-[#557b5e]">Action item — drop on a column or Troll</p>
    </article>
  );
}

function GroupDragOverlay({ group, cardCount }: { group: CardGroup; cardCount: number }) {
  return (
    <div
      className={cn(
        "retro-group-surface w-[min(340px,92vw)] rotate-[-0.5deg] rounded-[1.55rem] p-4 opacity-95",
        "shadow-[0_28px_80px_-38px_rgba(49,46,78,0.42)] ring-1 ring-[#ded8e8]/80"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-base font-bold text-slate-950">{group.title}</h3>
        <span className="shrink-0 rounded-full border border-[#ded8e8] bg-white/64 px-2.5 py-1 text-xs font-extrabold text-[#4f4974]">
          {cardCount} {cardCount === 1 ? "Card" : "Cards"}
        </span>
      </div>
      <p className="mt-3 text-xs font-bold text-[#625b84]">Topic group — drop on Actions, Troll, or a column</p>
    </div>
  );
}

function SliderEdge({ side, visible, onClick }: { side: "left" | "right"; visible: boolean; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-y-0 z-20 flex w-20 items-center transition-opacity duration-200",
        side === "left" ? "left-0 justify-start bg-gradient-to-r pl-2 sm:pl-3" : "right-0 justify-end bg-gradient-to-l pr-2 sm:pr-3",
        "from-[#f6f3ed] via-[#f6f3ed]/70 to-transparent",
        visible ? "opacity-100" : "opacity-0"
      )}
      aria-hidden={!visible}
    >
      <button
        type="button"
        onClick={onClick}
        tabIndex={visible ? 0 : -1}
        className={cn(
          "grid h-10 w-10 place-items-center rounded-full border border-[#ded8e8] bg-white text-[#4f4974] shadow-[0_6px_18px_-8px_rgba(49,46,78,0.35)] transition hover:scale-105 hover:bg-[#343052] hover:text-white",
          visible ? "pointer-events-auto" : "pointer-events-none"
        )}
        aria-label={side === "left" ? "Previous columns" : "Next columns"}
      >
        <Icon className="h-5 w-5" />
      </button>
    </div>
  );
}

function SliderPager({
  slides,
  visible,
  onSelect
}: {
  slides: { id: string; label: string; bar: string }[];
  visible: number[];
  onSelect: (index: number) => void;
}) {
  return (
    <nav aria-label="Columns" className="flex shrink-0 items-center justify-center gap-1.5 pb-1 pt-1">
      {slides.map((slide, index) => {
        const inView = visible.includes(index);
        return (
          <button
            key={slide.id}
            type="button"
            onClick={() => onSelect(index)}
            title={slide.label}
            aria-label={`Go to ${slide.label}`}
            aria-current={inView ? "true" : undefined}
            className={cn("h-1.5 rounded-full transition-all duration-200", slide.bar, inView ? "w-7 opacity-100" : "w-3 opacity-30 hover:opacity-60")}
          />
        );
      })}
    </nav>
  );
}
