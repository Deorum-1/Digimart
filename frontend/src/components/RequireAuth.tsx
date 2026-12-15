import { useEffect } from "react";
import { useRouter } from "next/router";
import { useAuth } from "../lib/auth";
import { Spinner } from "./ui";

export default function RequireAuth({ children, admin = false }: any) {
  const { user, ready } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace({ pathname: "/login", query: { from: router.pathname } });
    } else if (admin && user.role !== "ADMIN") {
      router.replace("/");
    }
  }, [ready, user, admin, router]);

  if (!ready) return <Spinner label="Checking your session..." />;
  if (!user) return null;
  if (admin && user.role !== "ADMIN") return null;
  return children;
}
