/** AI crawlers get the same public allows and private disallows as the default group. */
export const AI_CRAWLER_AGENTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
] as const;

const RULES = [
  "Allow: /",
  "Allow: /looks/",
  "Allow: /houses/",
  "Disallow: /admin",
  "Disallow: /create",
  "Disallow: /login",
  "Disallow: /api",
];

export function robotsTxt(origin: string): string {
  const groups = ["*", ...AI_CRAWLER_AGENTS].map((agent) =>
    [`User-agent: ${agent}`, ...RULES].join("\n"),
  );
  const sitemap = origin ? `Sitemap: ${origin}/sitemap.xml\n` : "";
  return `${groups.join("\n\n")}\n${sitemap}`;
}
