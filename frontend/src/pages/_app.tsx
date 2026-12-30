import type { AppProps } from "next/app";
import { useEffect } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { Inter } from "next/font/google";
import "../styles.css";
import { AuthProvider } from "../lib/auth";
import Layout from "../components/Layout";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();

  useEffect(() => {
    const scrollPositions = new Map<string, { x: number; y: number }>();
    let restoringHistory = false;

    const savePosition = () => {
      scrollPositions.set(router.asPath, {
        x: window.scrollX,
        y: window.scrollY,
      });
    };
    const handleRouteStart = () => {
      if (!restoringHistory) savePosition();
    };
    const handleRouteComplete = (url: string) => {
      if (restoringHistory) {
        const position = scrollPositions.get(url);
        restoringHistory = false;
        window.scrollTo({
          left: position?.x ?? 0,
          top: position?.y ?? 0,
          behavior: "instant",
        });
        return;
      }
      window.scrollTo({ left: 0, top: 0, behavior: "instant" });
    };
    const handleRouteError = () => {
      restoringHistory = false;
    };

    router.beforePopState(() => {
      restoringHistory = true;
      return true;
    });
    router.events.on("routeChangeStart", handleRouteStart);
    router.events.on("routeChangeComplete", handleRouteComplete);
    router.events.on("routeChangeError", handleRouteError);
    return () => {
      router.beforePopState(() => true);
      router.events.off("routeChangeStart", handleRouteStart);
      router.events.off("routeChangeComplete", handleRouteComplete);
      router.events.off("routeChangeError", handleRouteError);
    };
  }, [router]);

  return (
    <AuthProvider>
      <Head>
        <title>DigiMart | Enterprise IT Hardware</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="theme-color" content="#071a33" />
        <link rel="icon" type="image/png" href="/digimart-mark.png" />
      </Head>
      <div className={inter.variable}>
        <Layout>
          <Component {...pageProps} />
        </Layout>
      </div>
    </AuthProvider>
  );
}
