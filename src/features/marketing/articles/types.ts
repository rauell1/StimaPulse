export interface Article {
  /** URL slug under /articles. Lowercase letters, digits and hyphens. */
  slug: string;
  title: string;
  /** One or two sentences for search results and link previews. */
  description: string;
  /** ISO dates (YYYY-MM-DD). `updated` is set only when the article is revised. */
  published: string;
  updated?: string;
  /** Short topic tags shown on the article and used as keywords. */
  tags: readonly string[];
  /** Body in the article Markdown subset (see markdown.tsx). */
  body: string;
}
