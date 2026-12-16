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
    const handleComplete = () => window.scrollTo(0, 0);
    router.events.on("routeChangeComplete", handleComplete);
    return () => router.events.off("routeChangeComplete", handleComplete);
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
