import "server-only";
export function slugifyKbTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const STOPWORDS_ES = new Set([
  "el", "la", "los", "las", "un", "una", "de", "del", "en", "con", "por",
  "para", "que", "no", "se", "al", "mi", "su", "es", "son", "como", "cuando",
]);

export function tokenizeQuery(q: string): string[] {
  return q
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOPWORDS_ES.has(w));
}

export function rankKbArticles<
  T extends {
    title: string;
    problem: string;
    solution: string;
    tags: string[];
    pinned?: boolean;
    helpfulCount?: number;
  },
>(articles: T[], query: string): T[] {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return [];

  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  const scored = articles
    .map((a) => {
      const nTitle = norm(a.title);
      const nTags = norm((a.tags || []).join(" "));
      const nProb = norm(a.problem);
      const nSol = norm(a.solution);
      let score = 0;
      for (const tok of tokens) {
        if (nTitle.includes(tok)) score += 6;
        if (nTags.includes(tok)) score += 5;
        if (nProb.includes(tok)) score += 3;
        if (nSol.includes(tok)) score += 1;
      }
      if (score > 0 && a.pinned) score += 1;
      return { article: a, score };
    })
    .filter((x) => x.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.article.helpfulCount || 0) - (a.article.helpfulCount || 0)
    );

  return scored.map((s) => s.article);
}
