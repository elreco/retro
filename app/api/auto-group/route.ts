import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clusterCardsLocally, sanitizeClusters, type AutoGroupCard, type AutoGroupCluster } from "@/lib/retro/auto-group";

const MAX_CARDS = 150;
const MAX_CARD_LENGTH = 500;

const INSTRUCTIONS = `You group retrospective cards written by a software team.
Group cards that talk about the same underlying topic. Give each group a short title (2-5 words) in the language the cards are written in.
Only create groups of 2 or more cards. Leave a card out when it fits no group. Use each card id at most once and only ids from the input.`;

const ClustersSchema = z.object({
  groups: z.array(z.object({ title: z.string(), cardIds: z.array(z.string()) }))
});

// Claude is used only when an API key is configured; otherwise keyword clustering runs on the server.
function activeProvider() {
  return process.env.ANTHROPIC_API_KEY ? ("claude" as const) : ("local" as const);
}

async function clusterWithClaude(cards: AutoGroupCard[]): Promise<AutoGroupCluster[]> {
  const client = new Anthropic();
  const response = await client.messages.parse({
    model: "claude-haiku-5-5",
    max_tokens: 8000,
    output_config: { effort: "low", format: zodOutputFormat(ClustersSchema) },
    system: INSTRUCTIONS,
    messages: [{ role: "user", content: JSON.stringify(cards) }]
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) {
    throw new Error(`Claude returned no grouping (${response.stop_reason})`);
  }
  return response.parsed_output.groups;
}

export async function POST(request: Request) {
  let cards: AutoGroupCard[];
  try {
    const body = (await request.json()) as { cards?: unknown };
    cards = z
      .array(z.object({ id: z.string().max(64), text: z.string() }))
      .max(MAX_CARDS)
      .parse(body.cards)
      .map((card) => ({ id: card.id, text: card.text.slice(0, MAX_CARD_LENGTH) }));
  } catch {
    return NextResponse.json({ error: `Send up to ${MAX_CARDS} cards as { id, text }.` }, { status: 400 });
  }

  const provider = activeProvider();
  try {
    const clusters = provider === "claude" ? await clusterWithClaude(cards) : clusterCardsLocally(cards);
    return NextResponse.json({ provider, groups: sanitizeClusters(clusters, cards) });
  } catch (caughtError) {
    console.error("auto-group provider failed, using local clustering", caughtError);
    return NextResponse.json({ provider: "local", groups: sanitizeClusters(clusterCardsLocally(cards), cards) });
  }
}
