import { useEffect, useRef, useState } from "react";
import { User } from "lucide-react";
import { tauriApi } from "../services/tauri";

interface SkinAvatarProps {
  skinKey: string | null;
  fallbackLabel: string;
  size?: number;
  unauthenticated?: boolean;
  className?: string;
}

export function SkinAvatar({
  skinKey,
  fallbackLabel,
  size = 64,
  unauthenticated = false,
  className = "h-full w-full",
}: SkinAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [customDataUrl, setCustomDataUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isCustom = Boolean(skinKey && skinKey.startsWith("custom"));

  useEffect(() => {
    setImgFailed(false);
  }, [skinKey]);

  useEffect(() => {
    if (!isCustom || unauthenticated) {
      setCustomDataUrl(null);
      return;
    }
    let cancelled = false;
    tauriApi
      .getCustomSkinBase64()
      .then((b64) => {
        if (!cancelled) {
          setCustomDataUrl(b64 ? `data:image/png;base64,${b64}` : null);
        }
      })
      .catch(() => {
        if (!cancelled) setCustomDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isCustom, skinKey, unauthenticated]);

  useEffect(() => {
    if (!customDataUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      const unit = Math.floor(img.width / 8);
      if (unit < 1) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, unit, unit, unit, unit, 0, 0, canvas.width, canvas.height);
      if (img.width >= unit * 6 && img.height >= unit * 2) {
        ctx.drawImage(
          img,
          unit * 5,
          unit,
          unit,
          unit,
          0,
          0,
          canvas.width,
          canvas.height
        );
      }
    };
    img.src = customDataUrl;
  }, [customDataUrl]);

  if (unauthenticated) {
    return <User className="h-5 w-5 text-emerald-300" />;
  }

  if (isCustom && customDataUrl) {
    return (
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        className={`${className} object-cover [image-rendering:pixelated]`}
      />
    );
  }

  const effectiveKey = skinKey && !isCustom ? skinKey : fallbackLabel;
  if (!imgFailed && effectiveKey) {
    const url = `https://mc-heads.net/avatar/${encodeURIComponent(effectiveKey)}/${size}`;
    return (
      <img
        src={url}
        alt={fallbackLabel}
        onError={() => setImgFailed(true)}
        className={`${className} object-cover [image-rendering:pixelated]`}
      />
    );
  }

  return <span>{(fallbackLabel.trim()[0] || "P").toUpperCase()}</span>;
}
