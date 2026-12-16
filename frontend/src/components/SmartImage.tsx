import { useEffect, useState } from "react";

export const IMAGE_PLACEHOLDER = "/placeholder.svg";

type SmartImageProps = {
  src?: string | null;
  fallbackSrc?: string | null;
  alt?: string;
  [key: string]: any;
};

// Renders an image that degrades gracefully: primary src, then fallbackSrc,
// then a neutral placeholder, so a blocked or missing remote image never
// shows a broken-image icon.
export default function SmartImage({ src, fallbackSrc, alt = "", ...rest }: SmartImageProps) {
  const chain = [...new Set([src, fallbackSrc, IMAGE_PLACEHOLDER].filter(Boolean))] as string[];
  const [stage, setStage] = useState(0);

  useEffect(() => {
    setStage(0);
  }, [src, fallbackSrc]);

  const current = chain[Math.min(stage, chain.length - 1)];

  return (
    <img
      src={current}
      alt={alt}
      onError={() => setStage((stage) => Math.min(stage + 1, chain.length - 1))}
      {...rest}
    />
  );
}
