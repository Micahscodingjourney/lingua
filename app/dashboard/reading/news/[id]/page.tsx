import ArticleReader from "@/components/lingua/ArticleReader";

export const metadata = { title: "Article · Lingua" };

export default async function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ArticleReader id={id} />;
}
