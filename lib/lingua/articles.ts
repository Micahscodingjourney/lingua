/** Shapes returned by GET /api/articles and GET /api/articles/:id (client side). */
export type ArticleTier = "beginner" | "intermediate" | "advanced";

export interface ReaderToken {
  text: string;
  furigana?: string;
  reading?: string;
  meaning?: string;
  known: boolean;
}

export interface ArticleSource {
  outlet: string;
  title: string;
  url: string;
}

export interface FeedArticle {
  article_id: string;
  slug: string;
  topic: string;
  published_on: string;
  tier: ArticleTier;
  title: string;
  coverage: number;
  assisted: boolean;
}

export interface ReaderArticle {
  id: string;
  slug: string;
  topic: string;
  publishedOn: string;
  sources: ArticleSource[];
  correction: string | null;
  tier: ArticleTier;
  tiers: { tier: ArticleTier; coverage: number }[];
  coverage: number;
  assisted: boolean;
  title: ReaderToken;
  tokens: ReaderToken[];
}

export const TIER_LABELS: Record<ArticleTier, string> = {
  beginner: "Easy",
  intermediate: "Medium",
  advanced: "Full",
};

export const percent = (x: number) => `${Math.round(x * 100)}%`;
