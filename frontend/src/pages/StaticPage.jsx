import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { Spinner, ErrorNote } from "../components/ui.jsx";

export default function StaticPage() {
  const { slug } = useParams();
  const [page, setPage] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setPage(null);
    api(`/api/storefront/pages/${slug}`)
      .then((body) => setPage(body?.data ?? null))
      .catch((err) => setError(err.message));
  }, [slug]);

  return (
    <main className="container section narrow">
      {error && <ErrorNote error={error} />}
      {!page && !error && <Spinner />}
      {page && (
        <article>
          <h1>{page.title}</h1>
          <div className="static-body">
            {(page.content ?? "").split(/\n{2,}/).map((block, index) => <p key={index}>{block}</p>)}
          </div>
        </article>
      )}
    </main>
  );
}
