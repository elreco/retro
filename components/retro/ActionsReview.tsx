"use client";

import { FormEvent, useMemo, useState } from "react";
import { Check, ClipboardCheck, Trash2, UserRoundX } from "lucide-react";
import { CardTypeChip } from "@/components/retro/CardTypeChip";
import { PersonAvatar } from "@/components/retro/PersonAvatar";
import type { ActionItem, CardGroup, Participant, RetroCard, RetroColumn } from "@/lib/retro/types";
import { cn } from "@/lib/utils";

type ActionsReviewProps = {
  columns: RetroColumn[];
  cards: RetroCard[];
  cardGroups: CardGroup[];
  participants: Participant[];
  actionItems: ActionItem[];
  onAddActionItem: (title: string) => Promise<void> | void;
  onUpdateActionItem: (item: ActionItem, patch: Partial<ActionItem>) => void;
  onDeleteActionItem: (item: ActionItem) => void;
};

export function ActionsReview({
  columns,
  cards,
  cardGroups,
  participants,
  actionItems,
  onAddActionItem,
  onUpdateActionItem,
  onDeleteActionItem
}: ActionsReviewProps) {
  const [draft, setDraft] = useState("");
  const orderedItems = useMemo(
    () => [...actionItems].sort((first, second) => first.created_at.localeCompare(second.created_at)),
    [actionItems]
  );
  const ownedCount = orderedItems.filter((item) => item.assignee_participant_id).length;
  const doneCount = orderedItems.filter((item) => item.status === "done").length;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.trim();
    if (!title) {
      return;
    }
    setDraft("");
    await onAddActionItem(title);
  }

  return (
    <div className="h-full overflow-y-auto px-5 pb-6 sm:px-7 lg:px-10">
      <div className="mx-auto w-full max-w-4xl">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Actions" value={orderedItems.length} />
          <Stat label="With an owner" value={`${ownedCount}/${orderedItems.length}`} tone={ownedCount < orderedItems.length ? "warn" : "ok"} />
          <Stat label="Already done" value={doneCount} />
        </div>

        <form onSubmit={submit} className="mt-5 flex gap-2">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Add a forgotten action…"
            className="min-w-0 flex-1 rounded-2xl border border-[#ded8e8] bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#8c83ad]"
          />
          <button type="submit" className="shrink-0 rounded-2xl bg-[#343052] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#2b2748]">
            Add
          </button>
        </form>

        {orderedItems.length === 0 ? (
          <div className="mt-6 grid min-h-48 place-items-center rounded-[1.75rem] border border-dashed border-[#b9d0bf] bg-white/60 p-6 text-center">
            <div>
              <ClipboardCheck className="mx-auto h-8 w-8 text-[#5f8f6b]" />
              <p className="mt-3 text-sm font-bold text-[#557b5e]">No action items were captured during Discuss.</p>
            </div>
          </div>
        ) : (
          <ol className="mt-6 space-y-3">
            {orderedItems.map((item, index) => (
              <ActionRow
                key={item.id}
                index={index}
                item={item}
                columns={columns}
                sourceCard={item.card_id ? cards.find((card) => card.id === item.card_id) : undefined}
                sourceGroup={item.group_id ? cardGroups.find((group) => group.id === item.group_id) : undefined}
                groupCards={item.group_id ? cards.filter((card) => card.group_id === item.group_id) : []}
                participants={participants}
                onUpdateActionItem={onUpdateActionItem}
                onDeleteActionItem={onDeleteActionItem}
              />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: "ok" | "warn" }) {
  return (
    <div className="rounded-[1.4rem] border border-[#ded8e8]/80 bg-white/90 px-4 py-3 shadow-[0_12px_40px_-30px_rgba(49,46,78,0.35)]">
      <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#6d668f]">{label}</p>
      <p className={cn("mt-1 text-2xl font-extrabold tabular-nums", tone === "warn" ? "text-[#b5763a]" : "text-slate-950")}>{value}</p>
    </div>
  );
}

function ActionRow({
  index,
  item,
  columns,
  sourceCard,
  sourceGroup,
  groupCards,
  participants,
  onUpdateActionItem,
  onDeleteActionItem
}: {
  index: number;
  item: ActionItem;
  columns: RetroColumn[];
  sourceCard?: RetroCard;
  sourceGroup?: CardGroup;
  groupCards: RetroCard[];
  participants: Participant[];
  onUpdateActionItem: (item: ActionItem, patch: Partial<ActionItem>) => void;
  onDeleteActionItem: (item: ActionItem) => void;
}) {
  const owner = participants.find((participant) => participant.id === item.assignee_participant_id);
  const sourceTypeIds = [...new Set((sourceGroup ? groupCards : sourceCard ? [sourceCard] : []).map((card) => card.origin_column_id ?? card.column_id))];
  const sourceTitle = sourceGroup ? sourceGroup.title : sourceCard?.content;

  return (
    <li className="rounded-[1.5rem] border border-[#ded8e8] bg-white p-4 shadow-[0_18px_40px_-34px_rgba(49,46,78,0.45)]">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => onUpdateActionItem(item, { status: item.status === "done" ? "todo" : "done" })}
          className={cn(
            "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border",
            item.status === "done" ? "border-[#5f8f6b] bg-[#5f8f6b] text-white" : "border-[#c9c2d7] text-transparent hover:text-[#c9c2d7]"
          )}
          aria-label={item.status === "done" ? "Mark as to do" : "Mark as done"}
        >
          <Check className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 text-sm font-extrabold tabular-nums text-slate-400">{index + 1}.</span>
            <input
              key={item.title}
              defaultValue={item.title}
              onBlur={(event) => {
                const title = event.target.value.trim();
                if (title && title !== item.title) {
                  onUpdateActionItem(item, { title });
                }
              }}
              className={cn(
                "min-w-0 flex-1 bg-transparent text-base font-extrabold text-slate-950 outline-none",
                item.status === "done" && "text-slate-400 line-through"
              )}
              aria-label="Action title"
            />
          </div>
          {sourceTitle ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
              {sourceTypeIds.map((typeId) => (
                <CardTypeChip key={typeId} columns={columns} columnId={typeId} />
              ))}
              <span className="line-clamp-1">From: {sourceTitle}</span>
            </div>
          ) : null}
          <textarea
            key={item.notes ?? ""}
            defaultValue={item.notes ?? ""}
            onBlur={(event) => {
              const notes = event.target.value.trim();
              if (notes !== (item.notes ?? "")) {
                onUpdateActionItem(item, { notes: notes || null });
              }
            }}
            placeholder="Details, deadline…"
            rows={1}
            className="mt-3 w-full resize-none rounded-xl border border-[#ece8f2] bg-[#faf9fc] px-3 py-2 text-xs font-semibold text-slate-600 outline-none placeholder:text-slate-300 focus:border-[#8c83ad]"
          />
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <label className="flex items-center gap-2 rounded-full border border-[#ded8e8] bg-[#f7f5fb] py-1 pl-1 pr-2">
            {owner ? (
              <PersonAvatar name={owner.name} color={owner.avatar_color} size="xs" />
            ) : (
              <UserRoundX className="h-5 w-5 rounded-full bg-[#fbeee0] p-0.5 text-[#b5763a]" />
            )}
            <select
              value={item.assignee_participant_id ?? ""}
              onChange={(event) => onUpdateActionItem(item, { assignee_participant_id: event.target.value || null })}
              className="max-w-[9rem] bg-transparent text-xs font-bold text-slate-700 outline-none"
              aria-label="Owner"
            >
              <option value="">No owner</option>
              {participants.map((participant) => (
                <option key={participant.id} value={participant.id}>
                  {participant.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => onDeleteActionItem(item)}
            className="rounded-full p-1.5 text-slate-400 hover:bg-[#f8eeee] hover:text-[#b55252]"
            aria-label="Delete action"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </li>
  );
}
