// Stable datasheet link: /datasheets/{slug}/{language} always serves the latest public version.
import { isLocale } from "@/app/lib/i18n";
import { latestPublicDatasheet, readDocument } from "@/app/lib/services/docs";
import { findProduct } from "@/app/lib/services/pim";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; language: string }> }) {
  const { slug, language } = await params;
  const notFound = () => new Response(null, { status: 404 });
  if (!isLocale(language) || !(await findProduct(slug))) return notFound();
  const doc = await latestPublicDatasheet(slug, language);
  const text = doc && (await readDocument(doc.id));
  if (text === undefined) return notFound();
  return new Response(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-datasheet-${language}.txt"`,
      "Cache-Control": "no-store",
    },
  });
}
