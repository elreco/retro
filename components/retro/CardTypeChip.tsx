import type { RetroColumn } from "@/lib/retro/types";
import { columnAccent } from "@/lib/retro/templates";
import { cn } from "@/lib/utils";

type CardTypeChipProps = {
  columns: RetroColumn[];
  columnId: string | null | undefined;
  size?: "sm" | "md";
  className?: string;
};

// Shows which column (Start, Mad, Liked…) a card was written in, with that column's accent colour.
export function CardTypeChip({ columns, columnId, size = "sm", className }: CardTypeChipProps) {
  const column = columns.find((candidate) => candidate.id === columnId);
  if (!column) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border font-bold",
        size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-xs",
        columnAccent(column.sort_order).chip,
        className
      )}
    >
      {column.title}
    </span>
  );
}
