import { useEffect, useRef } from 'react';
import type { Language, SchemeRecommendation } from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import { EligibilityStamp } from './FairShareMotifs';

interface NewlyEligibleDialogProps {
  open: boolean;
  lang: Language;
  scheme: SchemeRecommendation | null;
  onSeeHowToApply: (schemeId: string) => void;
  onRemindLater: () => void;
}

export function NewlyEligibleDialog({
  open,
  lang,
  scheme,
  onSeeHowToApply,
  onRemindLater,
}: NewlyEligibleDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const handledActionRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && scheme) {
      handledActionRef.current = false;
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      handledActionRef.current = true;
      dialog.close();
    }
  }, [open, scheme]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      dialog.returnValue = '';
      if (handledActionRef.current) {
        handledActionRef.current = false;
        return;
      }
      onRemindLater();
    };
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, [onRemindLater]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="newly-eligible-heading"
      style={{ padding: '1.5rem' }}
    >
      {scheme && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
            <span className="eyebrow">{t(lang, 'newlyEligibleTitle')}</span>
            <EligibilityStamp lang={lang} verdict="eligible" animateKey={scheme.schemeId} />
          </div>

          <h1
            id="newly-eligible-heading"
            className="editorial-heading"
            style={{ fontSize: '1.4rem', marginBottom: '0.45rem' }}
          >
            {getText(scheme.title, lang)}
          </h1>

          {scheme.matchEvent && (
            <p style={{ color: 'var(--ink-secondary)', marginBottom: '1.15rem' }}>
              {getText(scheme.matchEvent.changedCondition, lang)}
            </p>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => dialogRef.current?.close()}
            >
              {t(lang, 'newlyEligibleRemindLater')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              autoFocus
              onClick={() => {
                handledActionRef.current = true;
                dialogRef.current?.close();
                onSeeHowToApply(scheme.schemeId);
              }}
            >
              {t(lang, 'newlyEligibleSeeHow')}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
