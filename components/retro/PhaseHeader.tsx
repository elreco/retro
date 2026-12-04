"use client";

import type { MeetingPhase, Participant, PresenceParticipant } from "@/lib/retro/types";
import { phaseLabel } from "@/lib/retro/types";
import { ParticipantAvatars } from "@/components/retro/ParticipantAvatars";
import { SplitText } from "@/components/retro/SplitText";
import { useTherapyDiscussMode } from "@/components/retro/useTherapyDiscussMode";

type PhaseHeaderProps = {
  phase: MeetingPhase;
  roomCreatedAt: string;
  participants: Participant[];
  onlineParticipants: PresenceParticipant[];
};

const SUBTITLES: Record<MeetingPhase, string> = {
  reflect: "Write thoughts independently before grouping common themes.",
  group: "Drag cards to group by common topics.",
  discuss: "Go through each topic together and capture action items.",
  actions: "Review what the team committed to, with owners."
};

export function PhaseHeader({
  phase,
  roomCreatedAt,
  participants,
  onlineParticipants
}: PhaseHeaderProps) {
  const therapyDiscuss = useTherapyDiscussMode(phase, roomCreatedAt);
  const phaseTitle = therapyDiscuss ? "Therapy session" : phaseLabel(phase);

  return (
    <header className="flex items-center justify-between gap-4 pb-4">
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-1 pr-2">
        <div className="block">
          <SplitText
            key={`phase-title-${phase}-${therapyDiscuss ? "therapy" : "normal"}`}
            tag="h2"
            text={phaseTitle}
            className="text-2xl font-bold tracking-[-0.04em] text-slate-950 sm:text-[1.75rem] sm:leading-tight"
            delay={95}
            duration={1.35}
            splitType="chars"
            from={{ opacity: 0, y: 22, filter: "blur(6px)" }}
            to={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            textAlign="left"
            overflow="visible"
            rootMargin="0px"
          />
        </div>
        <div className="block min-w-0">
          <SplitText
            key={`phase-subtitle-${phase}`}
            text={SUBTITLES[phase]}
            className="text-sm font-medium leading-snug text-slate-500"
            delay={140}
            duration={1}
            splitType="words"
            from={{ opacity: 0, y: 14 }}
            to={{ opacity: 1, y: 0 }}
            textAlign="left"
            overflow="visible"
            rootMargin="0px"
          />
        </div>
      </div>
      <div className="flex shrink-0 items-center">
        <ParticipantAvatars participants={participants} onlineParticipants={onlineParticipants} />
      </div>
    </header>
  );
}
