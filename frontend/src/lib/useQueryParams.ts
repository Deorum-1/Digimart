import { useCallback, useMemo } from "react";
import { useRouter } from "next/router";

// Replaces react-router-dom's useSearchParams for the Pages Router.
// `params` is a URLSearchParams view of the current query string;
// `setParams` pushes a new query string while keeping dynamic route
// params (slug, id) intact.
export function useQueryParams() {
  const router = useRouter();

  const params = useMemo(() => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(router.query)) {
      if (typeof value === "string") search.set(key, value);
      else if (Array.isArray(value) && typeof value[0] === "string") search.set(key, value[0]);
    }
    return search;
  }, [router.query]);

  const setParams = useCallback(
    (next: URLSearchParams) => {
      const query: Record<string, string | string[]> = {};
      for (const [key, value] of Object.entries(router.query)) {
        if (key === "slug" || key === "id") query[key] = value as string | string[];
      }
      next.forEach((value, key) => {
        query[key] = value;
      });
      router.push({ pathname: router.pathname, query });
    },
    [router],
  );

  return { params, setParams };
}
