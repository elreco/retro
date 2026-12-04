import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

type HiddenReflectionSkeletonProps = {
  compact?: boolean;
};

/**
 * Body of a card another participant already wrote during Reflect: shown face-down
 * (static blurred lines, no shimmer) so it never reads as "still loading".
 */
export function HiddenReflectionSkeleton({ compact = false }: HiddenReflectionSkeletonProps) {
  return (
    <div className={cn("space-y-1.5", compact ? "py-0.5" : "py-1")} aria-label="Card written, hidden until the cards are revealed">
      <span className={cn("block rounded-full bg-[#ebe7f2]", compact ? "h-2 w-[88%]" : "h-2 w-[90%]")} />
      <span className={cn("block rounded-full bg-[#ebe7f2]", compact ? "h-2 w-[64%]" : "h-2 w-[70%]")} />
    </div>
  );
}

/** Footer for a face-down card: says the card exists without revealing its author. */
export function HiddenReflectionMeta({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-[#f1eef6] font-bold text-[#6d668f]",
        compact ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]"
      )}
    >
      <Lock className={compact ? "h-2.5 w-2.5" : "h-3 w-3"} aria-hidden />
      Written · revealed in Group
    </span>
  );
}

/** @deprecated Use HiddenReflectionSkeleton */
export const GhostReflection = HiddenReflectionSkeleton;

export function shouldHideReflectionContent(phase: string, authorParticipantId: string, currentParticipantId: string) {
  return phase === "reflect" && authorParticipantId !== currentParticipantId;
}
