import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import type { Language, SchemeRecommendation } from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import type { ActiveRoute } from './AppShell';

interface CommandPaletteProps {
  open: boolean;
  lang: Language;
  schemes: SchemeRecommendation[];
  onClose: () => void;
  onSelectRoute: (route: ActiveRoute) => void;
  onSelectScheme: (schemeId: string) => void;
}

export function CommandPalette({
  open,
  lang,
  schemes,
  onClose,
  onSelectRoute,
  onSelectScheme,
}: CommandPaletteProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setQuery('');
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const routes: Array<{ id: ActiveRoute; label: string }> = [
    { id: 'matches', label: t(lang, 'navMatches') },
    { id: 'documents', label: t(lang, 'navDocuments') },
    { id: 'lookup', label: t(lang, 'navLookup') },
    { id: 'scam-detector', label: t(lang, 'archStepProfile') },
    { id: 'portfolio', label: 'Benefit portfolio & conflicts' },
    { id: 'family', label: 'Household & family' },
    { id: 'pricing', label: 'FairShare Plus & pricing' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'profile', label: t(lang, 'navProfile') },
    { id: 'settings', label: t(lang, 'navSettings') },
    { id: 'design-lab', label: t(lang, 'navDesignLab') },
    { id: 'review', label: t(lang, 'navReview') },
  ];

  const q = query.trim().toLowerCase();
  const filteredRoutes = q
    ? routes.filter((r) => r.label.toLowerCase().includes(q))
    : routes;
  const filteredSchemes = q
    ? schemes.filter(
        (s) =>
          s.title.en.toLowerCase().includes(q) ||
          s.title.hi.toLowerCase().includes(q) ||
          (s.title.pa?.toLowerCase().includes(q) ?? false)
      )
    : schemes;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cmd-palette-title"
      style={{ padding: '1.25rem', width: 'min(92vw, 540px)' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <h1 id="cmd-palette-title" style={{ fontSize: '1.08rem', marginBottom: 0 }}>
          {t(lang, 'quickJumpLabel')}
        </h1>
        <button
          type="button"
          className="btn btn-ghost"
          style={{ minHeight: '34px', padding: '0.2rem 0.6rem' }}
          onClick={() => dialogRef.current?.close()}
        >
          Esc
        </button>
      </div>

      <div style={{ position: 'relative', marginBottom: '0.9rem' }}>
        <input
          type="search"
          autoFocus
          className="field-input"
          style={{ width: '100%', paddingLeft: '2.35rem' }}
          placeholder={
            lang === 'hi'
              ? 'योजना या स्क्रीन खोजें…'
              : lang === 'pa'
                ? 'ਯੋਜਨਾ ਜਾਂ ਸਕ੍ਰੀਨ ਖੋਜੋ…'
                : 'Jump to scheme or screen…'
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Search
          size={17}
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '0.75rem',
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--ink-muted)',
          }}
        />
      </div>

      {open && (
        <div style={{ maxHeight: '320px', overflowY: 'auto', display: 'grid', gap: '0.35rem' }}>
          {filteredRoutes.map((r) => (
            <button
              key={r.id}
              type="button"
              className="btn btn-ghost"
              style={{ justifyContent: 'flex-start', width: '100%' }}
              onClick={() => {
                dialogRef.current?.close();
                onSelectRoute(r.id);
              }}
            >
              {r.label}
            </button>
          ))}

          {filteredSchemes.map((s) => (
            <button
              key={s.schemeId}
              type="button"
              className="btn btn-secondary"
              style={{ justifyContent: 'flex-start', width: '100%', textAlign: 'left' }}
              onClick={() => {
                dialogRef.current?.close();
                onSelectScheme(s.schemeId);
              }}
            >
              {getText(s.title, lang)}
            </button>
          ))}
        </div>
      )}
    </dialog>
  );
}
