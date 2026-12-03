"use client";

import { useMemo, useState } from "react";
import { Check, Copy, FileText } from "lucide-react";
import { CardTypeChip } from "@/components/retro/CardTypeChip";
import type { ActionItem, CardGroup, Participant, Reaction, RetroCard, RetroColumn, Room } from "@/lib/retro/types";
import { columnAccent } from "@/lib/retro/templates";
import { isTrollGroup } from "@/lib/retro/troll";
import { cn } from "@/lib/utils";

type RetroReportProps = {
  room: Room;
  columns: RetroColumn[];
  cards: RetroCard[];
  cardGroups: CardGroup[];
  participants: Participant[];
  reactions: Reaction[];
  actionItems: ActionItem[];
};

type ReportTopic = { title: string; cardCount: number; typeIds: string[]; reactionCount: number; hasAction: boolean };

function cardTypeId(card: RetroCard) {
  return card.origin_column_id ?? card.column_id;
}

export function RetroReport({ room, columns, cards, cardGroups, participants, reactions, actionItems }: RetroReportProps) {
  const [copied, setCopied] = useState(false);

  const report = useMemo(() => {
    const trollIds = new Set(cardGroups.filter(isTrollGroup).map((group) => group.id));
    const keptCards = cards.filter((card) => !card.group_id || !trollIds.has(card.group_id));
    const orderedColumns = [...columns].sort((first, second) => first.sort_order - second.sort_order);
    const byType = orderedColumns.map((column) => ({
      column,
      count: keptCards.filter((card) => cardTypeId(card) === column.id).length
    }));
    const authors = new Set(keptCards.map((card) => card.author_participant_id));

    const groupTopics: ReportTopic[] = cardGroups
      .filter((group) => !trollIds.has(group.id))
      .map((group) => {
        const groupCards = keptCards.filter((card) => card.group_id === group.id);
        const cardIds = new Set(groupCards.map((card) => card.id));
        return {
          title: group.title,
          cardCount: groupCards.length,
          typeIds: [...new Set(groupCards.map(cardTypeId))],
          reactionCount: reactions.filter((reaction) => reaction.group_id === group.id || (reaction.card_id && cardIds.has(reaction.card_id))).length,
          hasAction: actionItems.some((item) => item.group_id === group.id || (item.card_id && cardIds.has(item.card_id)))
        };
      })
      .filter((topic) => topic.cardCount > 0);
    const looseCards = keptCards.filter((card) => !card.group_id);
    const topTopics = [...groupTopics].sort((first, second) => second.cardCount - first.cardCount || second.reactionCount - first.reactionCount).slice(0, 5);

    return {
      byType,
      maxTypeCount: Math.max(1, ...byType.map((entry) => entry.count)),
      cardCount: keptCards.length,
      authorCount: authors.size,
      topicCount: groupTopics.length + looseCards.length,
      topTopics,
      ownedActions: actionItems.filter((item) => item.assignee_participant_id).length
    };
  }, [actionItems, cardGroups, cards, columns, reactions]);

  const date = new Date(room.created_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

  function buildMarkdown() {
    const ownerName = (item: ActionItem) => participants.find((participant) => participant.id === item.assignee_participant_id)?.name ?? "No owner";
    const lines = [
      `# Retro report — ${room.name}`,
      "",
      `${date} · ${report.authorCount} contributors · ${report.cardCount} cards · ${report.topicCount} topics · ${actionItems.length} actions`,
      "",
      "## Cards by type",
      ...report.byType.map((entry) => `- ${entry.column.title}: ${entry.count}`),
      "",
      "## Main topics",
      ...(report.topTopics.length > 0
        ? report.topTopics.map((topic) => `- ${topic.title} (${topic.cardCount} cards${topic.hasAction ? ", action taken" : ""})`)
        : ["- No grouped topics"]),
      "",
      "## Actions",
      ...(actionItems.length > 0
        ? actionItems.map((item) => `- [${item.status === "done" ? "x" : " "}] ${item.title} — ${ownerName(item)}${item.notes ? ` (${item.notes.replace(/\n/g, " ")})` : ""}`)
        : ["- No action items"])
    ];
    return lines.join("\n");
  }

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="rounded-[1.75rem] border border-[#ded8e8]/80 bg-white/92 p-5 shadow-[0_22px_58px_-40px_rgba(49,46,78,0.35)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#343052] text-white">
            <FileText className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold tracking-[-0.03em] text-slate-950">Retro report</h2>
            <p className="text-sm font-semibold text-slate-500">
              {room.name} · {date}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void copyReport()}
          className="flex items-center gap-2 rounded-full border border-[#ded8e8] bg-white px-4 py-2 text-sm font-bold text-[#4f4974] transition hover:bg-[#f7f5fb]"
        >
          {copied ? <Check className="h-4 w-4 text-[#2f6b45]" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy report"}
        </button>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Figure label="Contributors" value={report.authorCount} />
        <Figure label="Cards" value={report.cardCount} />
        <Figure label="Topics" value={report.topicCount} />
        <Figure
          label="Actions with owner"
          value={`${report.ownedActions}/${actionItems.length}`}
          warn={report.ownedActions < actionItems.length}
        />
      </dl>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#6d668f]">Cards by type</h3>
          <ul className="mt-3 space-y-2">
            {report.byType.map(({ column, count }) => (
              <li key={column.id} className="flex items-center gap-3">
                <span className="w-32 shrink-0 truncate text-sm font-bold text-slate-700">{column.title}</span>
                <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#f1eef6]">
                  <span
                    className={cn("block h-full rounded-full", columnAccent(column.sort_order).bar)}
                    style={{ width: `${(count / report.maxTypeCount) * 100}%` }}
                  />
                </span>
                <span className="w-6 shrink-0 text-right text-sm font-extrabold tabular-nums text-slate-900">{count}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#6d668f]">Main topics</h3>
          {report.topTopics.length === 0 ? (
            <p className="mt-3 text-sm font-semibold text-slate-400">No grouped topics this time.</p>
          ) : (
            <ol className="mt-3 space-y-2">
              {report.topTopics.map((topic, index) => (
                <li key={`${topic.title}-${index}`} className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-extrabold tabular-nums text-slate-400">{index + 1}.</span>
                  <span className="text-sm font-bold text-slate-900">{topic.title}</span>
                  <span className="text-xs font-semibold text-slate-400">{topic.cardCount} cards</span>
                  {topic.typeIds.map((typeId) => (
                    <CardTypeChip key={typeId} columns={columns} columnId={typeId} />
                  ))}
                  {topic.hasAction ? (
                    <span className="rounded-full bg-[#e6f4ea] px-2 py-0.5 text-[10px] font-extrabold text-[#2f6b45]">action</span>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}

function Figure({ label, value, warn = false }: { label: string; value: number | string; warn?: boolean }) {
  return (
    <div className="rounded-2xl bg-[#f7f5fb] px-4 py-3">
      <dt className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#6d668f]">{label}</dt>
      <dd className={cn("mt-1 text-2xl font-extrabold tabular-nums", warn ? "text-[#b5763a]" : "text-slate-950")}>{value}</dd>
    </div>
  );
}
