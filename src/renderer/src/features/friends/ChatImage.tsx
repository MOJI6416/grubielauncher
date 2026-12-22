import { memo, useState } from "react";
import { cn } from "@/lib/utils";
import {
  CHAT_IMAGE_FALLBACK,
  fitChatImage,
  knownImageSize,
  rememberImageSize,
} from "./chatImageSize";

export const ChatImage = memo(function ChatImage({
  src,
  alt,
  onError,
}: {
  src: string;
  alt: string;
  onError: () => void;
}) {
  const [size, setSize] = useState(() => knownImageSize(src));
  const [isLoaded, setLoaded] = useState(false);
  const box = size ? fitChatImage(size) : CHAT_IMAGE_FALLBACK;

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={cn(
        "h-auto max-w-full rounded-md object-contain",
        !isLoaded && "bg-muted/40",
      )}
      style={{ width: box.width, aspectRatio: `${box.width} / ${box.height}` }}
      onError={onError}
      onLoad={(event) => {
        const { naturalWidth: width, naturalHeight: height } =
          event.currentTarget;
        setLoaded(true);
        if (!width || !height) return;
        rememberImageSize(src, { width, height });
        setSize({ width, height });
      }}
    />
  );
});
