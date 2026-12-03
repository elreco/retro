export type RetroTemplate = {
  slug: string;
  name: string;
  emoji: string;
  description: string;
  columns: string[];
};

export const RETRO_TEMPLATES: RetroTemplate[] = [
  {
    slug: "start-stop-continue",
    name: "Start Stop Continue",
    emoji: "🚦",
    description: "What to start, stop, and keep doing next sprint.",
    columns: ["🚀 Start", "🛑 Stop", "🔁 Continue"]
  },
  {
    slug: "4ls",
    name: "4Ls",
    emoji: "💡",
    description: "Liked, learned, lacked, and longed for.",
    columns: ["💚 Liked", "📚 Learned", "🕳️ Lacked", "✨ Longed for"]
  },
  {
    slug: "mad-sad-glad",
    name: "Mad Sad Glad",
    emoji: "😤",
    description: "Surface emotions and morale alongside delivery topics.",
    columns: ["😡 Mad", "😢 Sad", "😄 Glad"]
  },
  {
    slug: "sailboat",
    name: "Sailboat",
    emoji: "⛵",
    description: "Forces helping or blocking the team on its way.",
    columns: ["💨 Wind", "⚓ Anchors", "🪨 Rocks", "🏝️ Island"]
  },
  {
    slug: "rose-thorn-bud",
    name: "Rose Thorn Bud",
    emoji: "🌹",
    description: "Wins, pain points, and emerging opportunities.",
    columns: ["🌹 Rose", "🌵 Thorn", "🌱 Bud"]
  },
  {
    slug: "daki",
    name: "DAKI",
    emoji: "🎯",
    description: "Drop, add, keep, improve.",
    columns: ["🗑️ Drop", "➕ Add", "👍 Keep", "🔧 Improve"]
  },
  {
    slug: "kalm",
    name: "KALM",
    emoji: "🎚️",
    description: "Keep, add, do less of, do more of.",
    columns: ["👍 Keep", "➕ Add", "🔽 Less", "🔼 More"]
  },
  {
    slug: "starfish",
    name: "Starfish",
    emoji: "⭐",
    description: "Five buckets for finer-grained change.",
    columns: ["🔁 Keep doing", "🔽 Less of", "🔼 More of", "🛑 Stop doing", "🚀 Start doing"]
  },
  {
    slug: "lean-coffee",
    name: "Lean Coffee",
    emoji: "☕",
    description: "Bring any topic, then discuss them one by one.",
    columns: ["☕ Topics"]
  },
  {
    slug: "team-health",
    name: "Team Health Check",
    emoji: "💚",
    description: "What keeps the team healthy, and what needs care.",
    columns: ["💪 Going well", "😐 So-so", "🚨 Needs attention"]
  }
];

export const DEFAULT_TEMPLATE = RETRO_TEMPLATES[0];

export function findTemplate(slug: string | null | undefined) {
  return RETRO_TEMPLATES.find((template) => template.slug === slug) ?? DEFAULT_TEMPLATE;
}

// One accent per column position so a card's type stays recognisable once it leaves its column.
const COLUMN_ACCENTS = [
  { chip: "bg-[#e7f0fb] text-[#2f5f8f] border-[#c9dcf2]", bar: "bg-[#5b8fc7]" },
  { chip: "bg-[#fbe9e7] text-[#9a3f33] border-[#f2cdc7]", bar: "bg-[#d0705f]" },
  { chip: "bg-[#e6f4ea] text-[#2f6b45] border-[#c6e3cf]", bar: "bg-[#5f9f74]" },
  { chip: "bg-[#f6efdc] text-[#80632a] border-[#ead9b0]", bar: "bg-[#c9a24f]" },
  { chip: "bg-[#efe9f8] text-[#5a4688] border-[#dccff0]", bar: "bg-[#8c72c2]" }
] as const;

export function columnAccent(sortIndex: number) {
  const size = COLUMN_ACCENTS.length;
  return COLUMN_ACCENTS[((sortIndex % size) + size) % size];
}
