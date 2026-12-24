import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Locale = "en" | "fr";
const STORAGE_KEY = "ember.locale.v1";
export function resolveLocale(saved: string | null, browserLanguage: string | null | undefined): Locale {
  if (saved === "en" || saved === "fr") return saved;
  return browserLanguage?.toLowerCase().startsWith("fr") ? "fr" : "en";
}

const Context = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({ locale: "en", setLocale: () => undefined });
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");
  useEffect(() => {
    let saved: string | null = null;
    try { saved = window.localStorage.getItem(STORAGE_KEY); } catch { /* Browser storage can be disabled. */ }
    setLocaleState(resolveLocale(saved, window.navigator.language));
  }, []);
  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch { /* Keep the current session preference. */ }
  };
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  const value = useMemo(() => ({ locale, setLocale }), [locale]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useLocale() { return useContext(Context); }

