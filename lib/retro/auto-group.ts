export type AutoGroupCard = { id: string; text: string };
export type AutoGroupCluster = { title: string; cardIds: string[] };

const STOPWORDS = new Set(
  (
    "les des une un le la de du et en au aux a à ce ces cet cette pour par sur dans avec sans pas plus moins " +
    "que qui quoi dont est sont etre être ont avoir fait faire trop tres très bien mal on nous vous ils elles " +
    "il elle je tu me te se ne ni ou où mais donc car si leur leurs notre nos votre vos son sa ses mon ma mes " +
    "the and for with without not more less that this these those are was were have has had to of in on at by " +
    "is be it its our your their from too very can could should would will just also " +
    "temps tout toute tous toutes fois souvent encore toujours jamais beaucoup peu vraiment chose choses time always never really"
  ).split(" ")
);

function stem(word: string) {
  return word.replace(/(ements|ement|ations|ation|ments|ment|ing|ies|es|s|x|e)$/, "").slice(0, 7);
}

// Retro vocabulary that means the same thing; each set becomes one shared token named after its label.
const CONCEPTS: Record<string, string[]> = {
  Meetings: ["daily", "dailies", "standup", "stand", "meeting", "meetings", "reunion", "reunions", "ceremonie", "ceremonies", "sync", "call", "calls", "rituel", "rituels"],
  "CI & tests": ["ci", "cd", "pipeline", "pipelines", "build", "builds", "jenkins", "flaky", "e2e", "test", "tests", "testing", "instable", "instables"],
  "Code review": ["review", "reviews", "revue", "revues", "relecture", "relectures", "pr", "prs", "mr", "mrs", "merge"],
  Deployments: ["deploiement", "deploiements", "deploy", "deployer", "deployment", "release", "releases", "mep", "prod", "production", "livraison", "livraisons"],
  "Team spirit": ["equipe", "team", "ambiance", "entraide", "entraider", "collegues", "cohesion", "bienveillance"],
  Documentation: ["documentation", "doc", "docs", "wiki", "confluence"],
  "Scope & priorities": ["scope", "perimetre", "priorite", "priorites", "priorisation", "backlog", "ticket", "tickets", "jira", "sprint"],
  Bugs: ["bug", "bugs", "incident", "incidents", "regression", "regressions", "hotfix", "anomalie", "anomalies"],
  Performance: ["lenteur", "lenteurs", "performance", "performances", "perf", "latence"]
};

const CONCEPT_BY_WORD = new Map(
  Object.entries(CONCEPTS).flatMap(([label, words]) => words.map((word) => [word, label] as const))
);

function tokenize(text: string) {
  const normalized = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return normalized
    .split(/[^a-z0-9]+/)
    .filter((word) => !STOPWORDS.has(word) && (word.length >= 3 || CONCEPT_BY_WORD.has(word)))
    .map((word) => {
      const concept = CONCEPT_BY_WORD.get(word);
      return concept ? { word: concept, stem: `concept:${concept}` } : { word, stem: stem(word) };
    })
    .filter((token) => token.stem.length >= 3);
}
// Keyword clustering used when no LLM provider is configured: cards sharing rare stems end up together.
export function clusterCardsLocally(cards: AutoGroupCard[]): AutoGroupCluster[] {
  const tokenized = cards.map((card) => tokenize(card.text));
  const stemSets = tokenized.map((tokens) => new Set(tokens.map((token) => token.stem)));
  const documentFrequency = new Map<string, number>();
  for (const stems of stemSets) {
    for (const value of stems) {
      documentFrequency.set(value, (documentFrequency.get(value) ?? 0) + 1);
    }
  }
  const weight = (value: string) => Math.log(1 + cards.length / (documentFrequency.get(value) ?? 1));
  const totalWeight = stemSets.map((stems) => [...stems].reduce((sum, value) => sum + weight(value), 0));

  const parent = cards.map((_, index) => index);
  const find = (index: number): number => (parent[index] === index ? index : (parent[index] = find(parent[index])));

  for (let first = 0; first < cards.length; first += 1) {
    for (let second = first + 1; second < cards.length; second += 1) {
      let shared = 0;
      for (const value of stemSets[first]) {
        if (stemSets[second].has(value)) {
          shared += weight(value);
        }
      }
      const smaller = Math.min(totalWeight[first], totalWeight[second]);
      if (smaller > 0 && shared / smaller >= 0.25) {
        parent[find(first)] = find(second);
      }
    }
  }

  const members = new Map<number, number[]>();
  cards.forEach((_, index) => {
    const root = find(index);
    members.set(root, [...(members.get(root) ?? []), index]);
  });

  return [...members.values()]
    .filter((indexes) => indexes.length >= 2)
    .map((indexes) => ({
      title: titleForCards(indexes.map((index) => cards[index].text)),
      cardIds: indexes.map((index) => cards[index].id)
    }));
}

// Names a cluster after the words its cards share most.
export function titleForCards(texts: string[]) {
  const counts = new Map<string, { count: number; word: string }>();
  for (const text of texts) {
    for (const token of new Map(tokenize(text).map((entry) => [entry.stem, entry])).values()) {
      const entry = counts.get(token.stem);
      counts.set(token.stem, { count: (entry?.count ?? 0) + 1, word: entry?.word ?? token.word });
    }
  }
  const ranked = [...counts.values()].sort((a, b) => b.count - a.count);
  const shared = ranked.filter((entry) => entry.count >= 2);
  const title = (shared.length > 0 ? shared : ranked)
    .slice(0, 2)
    .map((entry) => entry.word)
    .join(" / ") || "Theme";
  return title.charAt(0).toUpperCase() + title.slice(1);
}

// Keeps only clusters of 2+ known, not-yet-used card ids, whatever the provider returned.
export function sanitizeClusters(clusters: AutoGroupCluster[], cards: AutoGroupCard[]): AutoGroupCluster[] {
  const known = new Set(cards.map((card) => card.id));
  const used = new Set<string>();
  const result: AutoGroupCluster[] = [];
  for (const cluster of clusters) {
    const ids = cluster.cardIds.filter((id) => known.has(id) && !used.has(id));
    if (ids.length < 2) {
      continue;
    }
    ids.forEach((id) => used.add(id));
    result.push({ title: cluster.title.trim().slice(0, 60) || "Theme", cardIds: ids });
  }
  return result;
}
