import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clusterCardsLocally, sanitizeClusters, type AutoGroupCard, type AutoGroupCluster } from "@/lib/retro/auto-group";
import { normalizePhase, type RetroPhase } from "@/lib/retro/types";
import { supabase } from "@/lib/supabase/client";

const MAX_CARDS = 150;
const MAX_CARD_LENGTH = 500;

const INSTRUCTIONS = `You group retrospective cards written by a software team.
Group cards that talk about the same underlying topic. Give each group a short title (2-5 words) in the language the cards are written in.
Group by meaning, not shared words: "standups drag on" and "too many meetings" belong together.
Only create groups of 2 or more cards. Leave a card out when it fits no group. Use each card id at most once and only ids from the input.`;

const ClustersSchema = z.object({
  groups: z.array(z.object({ title: z.string(), cardIds: z.array(z.string()) }))
});

type Provider = "openai" | "claude" | "local";

function activeProvider(): Provider {
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  return "local";
}

// Netlify cuts synchronous functions at ~10s: give up early and fall back to keywords.
const PROVIDER_TIMEOUT_MS = 9000;

// Short ids ("c1", "c2"…) are cheaper and less error-prone for a model than UUIDs.
function withShortIds(cards: AutoGroupCard[]) {
  const shortToId = new Map(cards.map((card, index) => [`c${index + 1}`, card.id]));
  const payload = JSON.stringify(cards.map((card, index) => ({ id: `c${index + 1}`, text: card.text })));
  const restore = (clusters: AutoGroupCluster[]) =>
    clusters.map((cluster) => ({
      title: cluster.title,
      cardIds: cluster.cardIds.map((shortId) => shortToId.get(shortId)).filter((id): id is string => Boolean(id))
    }));
  return { payload, restore };
}

const OPENAI_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["groups"],
  properties: {
    groups: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "cardIds"],
        properties: { title: { type: "string" }, cardIds: { type: "array", items: { type: "string" } } }
      }
    }
  }
};

async function clusterWithOpenAI(cards: AutoGroupCard[]): Promise<AutoGroupCluster[]> {
  const model = process.env.OPENAI_MODEL || "gpt-5-nano";
  const { payload, restore } = withShortIds(cards);
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    body: JSON.stringify({
      model,
      // Grouping needs no long reasoning; keeps reasoning models fast and cheap.
      ...(model.startsWith("gpt-5") ? { reasoning_effort: "minimal" } : {}),
      messages: [
        { role: "system", content: INSTRUCTIONS },
        { role: "user", content: payload }
      ],
      response_format: { type: "json_schema", json_schema: { name: "retro_groups", strict: true, schema: OPENAI_SCHEMA } }
    })
  });
  if (!response.ok) {
    throw new Error(`OpenAI request failed (${response.status}): ${(await response.text()).slice(0, 300)}`);
  }
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string | null; refusal?: string | null } }> };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI returned no grouping");
  }
  return restore(ClustersSchema.parse(JSON.parse(content)).groups);
}

async function clusterWithClaude(cards: AutoGroupCard[]): Promise<AutoGroupCluster[]> {
  const client = new Anthropic({ timeout: PROVIDER_TIMEOUT_MS, maxRetries: 0 });
  const { payload, restore } = withShortIds(cards);
  const response = await client.messages.parse({
    model: "claude-haiku-5-5",
    max_tokens: 8000,
    output_config: { effort: "low", format: zodOutputFormat(ClustersSchema) },
    system: INSTRUCTIONS,
    messages: [{ role: "user", content: payload }]
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) {
    throw new Error(`Claude returned no grouping (${response.stop_reason})`);
  }
  return restore(response.parsed_output.groups);
}

// Only the room id is accepted: cards are read from the database, and only while the room is in
// the Group phase, so the endpoint cannot be used to send arbitrary text to a paid model.
export async function POST(request: Request) {
  let roomId: string;
  try {
    roomId = z.object({ roomId: z.string().uuid() }).parse(await request.json()).roomId;
  } catch {
    return NextResponse.json({ error: "Send { roomId }." }, { status: 400 });
  }
  if (!supabase) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
  }

  const { data: room } = await supabase.from("rooms").select("current_phase").eq("id", roomId).maybeSingle();
  if (!room || normalizePhase(room.current_phase as RetroPhase) !== "group") {
    return NextResponse.json({ error: "Auto-group is only available in the Group phase." }, { status: 409 });
  }

  const { data: rows, error: cardsError } = await supabase
    .from("cards")
    .select("id, content")
    .eq("room_id", roomId)
    .is("group_id", null)
    .order("position")
    .limit(MAX_CARDS);
  if (cardsError) {
    return NextResponse.json({ error: cardsError.message }, { status: 500 });
  }
  const cards: AutoGroupCard[] = (rows ?? [])
    .filter((row) => typeof row.content === "string" && row.content.trim())
    .map((row) => ({ id: row.id as string, text: (row.content as string).slice(0, MAX_CARD_LENGTH) }));

  const provider = activeProvider();
  try {
    const clusters =
      provider === "openai" ? await clusterWithOpenAI(cards) : provider === "claude" ? await clusterWithClaude(cards) : clusterCardsLocally(cards);
    return NextResponse.json({ provider, groups: sanitizeClusters(clusters, cards) });
  } catch (caughtError) {
    console.error(`auto-group: ${provider} failed, using keyword grouping`, caughtError);
    return NextResponse.json({ provider: "local", groups: sanitizeClusters(clusterCardsLocally(cards), cards) });
  }
}
