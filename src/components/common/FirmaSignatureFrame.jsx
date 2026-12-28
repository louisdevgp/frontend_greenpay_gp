import React from "react";
import { FiCheckCircle, FiExternalLink, FiX } from "react-icons/fi";

// Classes du <Modal> pendant la signature : plein ecran sur telephone, hauteur bornee a l'ecran sur ordinateur.
// Le cadre Firma prend la place restante ; les boutons restent toujours visibles en bas.
// <Modal> enveloppe le contenu dans un <div className="h-full"> : [&>div]:* en fait aussi une colonne flex,
// sinon le cadre ne peut pas s'etirer.
export const SIGNING_MODAL_CLASS =
  "flex w-full max-w-4xl flex-col overflow-hidden border border-gray-200 shadow-xl dark:border-gray-800 " +
  "h-[100dvh] rounded-none! p-3 sm:h-[min(860px,calc(100dvh-2rem))] sm:rounded-2xl! sm:p-5 " +
  "[&>div]:flex [&>div]:min-h-0 [&>div]:flex-col";

export default function FirmaSignatureFrame({
  signingUrl,
  signatureRequestId,
  signatureUserId,
  onCancel,
  onComplete,
  onError,
  busy = false,
  title = "Signer pour continuer.",
}) {
  React.useEffect(() => {
    if (!signingUrl) return undefined;

    const handler = (event) => {
      if (event.origin !== "https://app.firma.dev") return;
      const type = event?.data?.type;
      if (!type) return;
      if (type === "signing.completed") {
        onComplete?.();
        return;
      }
      if (type === "signing.declined") {
        onError?.("Signature refusee.");
      }
      if (type === "signing.failed") {
        onError?.("Signature echouee.");
      }
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [signingUrl, onComplete, onError]);

  if (!signingUrl) return null;

  const reference = signatureRequestId || signatureUserId;

  return (
    <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300">
        <span>{title}</span>
        {reference ? (
          <span className="max-w-full truncate text-[11px] text-gray-500 dark:text-gray-400">Ref: {reference}</span>
        ) : null}
      </div>

      <div className="min-h-[240px] flex-1 overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950">
        <iframe
          title="Signature Firma"
          src={signingUrl}
          className="h-full w-full"
          allow="clipboard-read; clipboard-write"
        />
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <a
          href={signingUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs text-gray-500 underline-offset-2 hover:underline dark:text-gray-400"
        >
          <FiExternalLink />
          Signature invisible ? Ouvrir dans un onglet
        </a>

        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-800 dark:text-gray-200"
          >
            <FiX />
            Annuler
          </button>

          <button
            type="button"
            onClick={onComplete}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60 dark:bg-white dark:text-gray-900"
          >
            <FiCheckCircle />
            J'ai signé
          </button>
        </div>
      </div>
    </div>
  );
}
