import { useTranslation } from "react-i18next";
import { LANGUAGES } from "../../i18n";

// "EN | മല" switch. variant: "dark" on the green header, "light" on white/gradient backgrounds.
export default function LanguageToggle({ variant = "dark" }) {
  const { i18n, t } = useTranslation();
  const dark = variant === "dark";
  return (
    <div role="group" aria-label={t("language.label")}
      className={`flex rounded-lg p-0.5 text-xs font-medium ${dark ? "bg-green-900/40" : "bg-white/15"}`}>
      {LANGUAGES.map((l) => {
        const active = i18n.language === l.code;
        return (
          <button key={l.code} type="button" lang={l.code} aria-pressed={active} title={l.label}
            onClick={() => i18n.changeLanguage(l.code)}
            className={`px-2.5 py-1.5 rounded-md ${active ? "bg-white text-green-800 shadow-sm" : "text-white/85 hover:text-white"}`}>
            <span className="sm:hidden">{l.short}</span>
            <span className="hidden sm:inline">{l.label}</span>
          </button>
        );
      })}
    </div>
  );
}
