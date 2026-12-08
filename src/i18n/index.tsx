import { createContext, useContext, type ReactNode } from "react";
import type { LauncherLanguage } from "../types/launcher";
import { EN_MESSAGES } from "./en";
import { ES_MESSAGES } from "./es";
import { ZH_MESSAGES } from "./zh";

export const LANGUAGE_META: Array<{
  code: LauncherLanguage;
  label: string;
  nativeName: string;
  region: string;
}> = [
  { code: "en", label: "English", nativeName: "English", region: "EN" },
  { code: "es", label: "Spanish", nativeName: "Español", region: "ES" },
  { code: "zh", label: "Chinese", nativeName: "简体中文", region: "中文" },
];

const MESSAGES: Record<LauncherLanguage, Record<string, string>> = {
  en: EN_MESSAGES,
  es: ES_MESSAGES,
  zh: ZH_MESSAGES,
};

export function normalizeLanguage(lang?: string | null): LauncherLanguage {
  if (lang === "es" || lang === "zh" || lang === "en") return lang;
  return "en";
}

export function t(lang: LauncherLanguage, key: string): string {
  return MESSAGES[lang]?.[key] ?? MESSAGES.en[key] ?? key;
}

const LanguageContext = createContext<LauncherLanguage>("en");

export function LanguageProvider({
  language,
  children,
}: {
  language: LauncherLanguage;
  children: ReactNode;
}) {
  return (
    <LanguageContext.Provider value={language}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const language = useContext(LanguageContext);
  return {
    language,
    tr: (key: string) => t(language, key),
  };
}
