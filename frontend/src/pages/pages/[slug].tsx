import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { api } from "@/lib/api";
import { Spinner, ErrorNote } from "@/components/ui";

export default function StaticPage() {
  const router = useRouter();
  const slug = typeof router.query.slug === "string" ? router.query.slug : "";
  const [page, setPage] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!router.isReady) return;
    setPage(null);
    api(`/api/storefront/pages/${slug}`)
      .then((body: any) => setPage(body?.data ?? null))
      .catch((err: any) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, router.isReady]);

  if (!router.isReady) return <main className="container section narrow"><Spinner /></main>;

  return (
    <main className="container section narrow">
      {error && <ErrorNote error={error} />}
      {!page && !error && <Spinner />}
      {page && (
        <article>
          <h1>{page.title}</h1>
          <div className="static-body">
            {(page.content ?? "").split(/\n{2,}/).map((block: string, index: number) => <p key={index}>{block}</p>)}
          </div>
        </article>
      )}
    </main>
  );
}
