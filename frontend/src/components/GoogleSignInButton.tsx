import { useEffect, useRef } from "react";

interface GoogleCredentialResponse {
  credential: string;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
            auto_select: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme: "outline";
              size: "large";
              text: "continue_with";
              shape: "rectangular";
              width: number;
            },
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => void | Promise<void>;
}

const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";

export default function GoogleSignInButton({
  onCredential,
}: GoogleSignInButtonProps) {
  const buttonRoot = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId) return;

    let disposed = false;
    const renderGoogleButton = () => {
      const googleId = window.google?.accounts.id;
      const root = buttonRoot.current;
      if (disposed || !googleId || !root) return;

      googleId.initialize({
        client_id: clientId,
        auto_select: false,
        callback: ({ credential }) => {
          void onCredentialRef.current(credential);
        },
      });
      root.replaceChildren();
      googleId.renderButton(root, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: Math.min(400, Math.max(200, root.clientWidth)),
      });
    };

    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${GOOGLE_SCRIPT}"]`,
    );
    if (window.google) {
      renderGoogleButton();
    } else if (script) {
      script.addEventListener("load", renderGoogleButton);
    } else {
      script = document.createElement("script");
      script.src = GOOGLE_SCRIPT;
      script.async = true;
      script.defer = true;
      script.addEventListener("load", renderGoogleButton);
      document.head.appendChild(script);
    }

    return () => {
      disposed = true;
      script?.removeEventListener("load", renderGoogleButton);
    };
  }, [clientId]);

  if (!clientId) {
    return (
      <p className="muted" role="status">
        Google sign-in is unavailable until it is configured.
      </p>
    );
  }

  return <div ref={buttonRoot} className="google-signin-button" />;
}
