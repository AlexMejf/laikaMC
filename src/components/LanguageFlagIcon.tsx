import type { LauncherLanguage } from "../types/launcher";

interface LanguageFlagIconProps {
  language: LauncherLanguage;
  className?: string;
}

export function LanguageFlagIcon({
  language,
  className = "h-5 w-7",
}: LanguageFlagIconProps) {
  if (language === "es") {
    return (
      <svg
        viewBox="0 0 28 20"
        className={`${className} shrink-0 overflow-hidden rounded-[4px] shadow-sm ring-1 ring-white/15`}
        aria-hidden="true"
      >
        <rect width="28" height="20" fill="#AA151B" />
        <rect y="5" width="28" height="10" fill="#F1BF00" />
        <rect x="6" y="7.5" width="3.2" height="5" rx="0.8" fill="#AA151B" />
      </svg>
    );
  }

  if (language === "zh") {
    return (
      <svg
        viewBox="0 0 28 20"
        className={`${className} shrink-0 overflow-hidden rounded-[4px] shadow-sm ring-1 ring-white/15`}
        aria-hidden="true"
      >
        <rect width="28" height="20" fill="#DE2910" />
        <polygon
          points="6,3.2 6.8,5.6 9.3,5.6 7.3,7.1 8,9.5 6,8 4,9.5 4.7,7.1 2.7,5.6 5.2,5.6"
          fill="#FFDE00"
        />
        <circle cx="11.2" cy="3.6" r="0.85" fill="#FFDE00" />
        <circle cx="12.6" cy="5.6" r="0.85" fill="#FFDE00" />
        <circle cx="12.6" cy="8.1" r="0.85" fill="#FFDE00" />
        <circle cx="11.2" cy="10.1" r="0.85" fill="#FFDE00" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 28 20"
      className={`${className} shrink-0 overflow-hidden rounded-[4px] shadow-sm ring-1 ring-white/15`}
      aria-hidden="true"
    >
      <rect width="28" height="20" fill="#B22234" />
      <rect y="2.8" width="28" height="2.4" fill="#FFFFFF" />
      <rect y="7.6" width="28" height="2.4" fill="#FFFFFF" />
      <rect y="12.4" width="28" height="2.4" fill="#FFFFFF" />
      <rect y="17.2" width="28" height="2.4" fill="#FFFFFF" />
      <rect width="12.5" height="10.5" fill="#3C3B6E" />
      <circle cx="3" cy="2.6" r="0.7" fill="#FFFFFF" />
      <circle cx="6.2" cy="2.6" r="0.7" fill="#FFFFFF" />
      <circle cx="9.4" cy="2.6" r="0.7" fill="#FFFFFF" />
      <circle cx="4.6" cy="5.2" r="0.7" fill="#FFFFFF" />
      <circle cx="7.8" cy="5.2" r="0.7" fill="#FFFFFF" />
      <circle cx="3" cy="7.8" r="0.7" fill="#FFFFFF" />
      <circle cx="6.2" cy="7.8" r="0.7" fill="#FFFFFF" />
      <circle cx="9.4" cy="7.8" r="0.7" fill="#FFFFFF" />
    </svg>
  );
}
