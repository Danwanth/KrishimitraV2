import { useTranslation } from "react-i18next";

// The three standard states. Every page uses these instead of inventing its own.
export function LoadingState({ label }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3" role="status" aria-label={label || t("common.loading")}>
      {[1, 2, 3].map((i) => (
        <div key={i} className="bg-white border border-gray-200 rounded-xl p-5 animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/3 mb-3" />
          <div className="h-3 bg-gray-200 rounded w-full mb-2" />
          <div className="h-3 bg-gray-200 rounded w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="km-rise bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm flex items-center justify-between gap-3">
      <span>{message || t("common.somethingWrong")}</span>
      {onRetry && (
        <button onClick={onRetry} className="shrink-0 bg-white border border-red-300 rounded-lg px-3 py-1.5 font-medium hover:bg-red-100">
          {t("common.tryAgain")}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, hint, action }) {
  return (
    <div className="km-rise bg-white border border-gray-200 rounded-xl p-10 text-center">
      <h3 className="font-semibold text-gray-700 mb-1">{title}</h3>
      {hint && <p className="text-sm text-gray-500">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
