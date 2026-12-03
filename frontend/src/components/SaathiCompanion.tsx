import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MessageCircle, X } from 'lucide-react';
import type { Language } from '../types/yojana';
import type { ActiveRoute } from './AppShell';

const TIPS_DISABLED_KEY = 'fairshare_tips_disabled';
const GREETING_SEEN_KEY = 'fairshare_saathi_greeted';

interface SaathiCompanionProps {
  lang: Language;
  activeRoute: ActiveRoute;
  hasActiveScheme: boolean;
  selectedState?: string;
  hasUnconfirmedCondition?: boolean;
  onOpenSaathi: () => void;
}

type TipId = 'greeting' | 'location' | 'one_more' | 'official_source';

function readTipsDisabled(): boolean {
  try {
    return window.localStorage.getItem(TIPS_DISABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function readGreetingSeen(): boolean {
  try {
    return window.sessionStorage.getItem(GREETING_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function SaathiCompanion({
  lang,
  activeRoute,
  hasActiveScheme,
  selectedState = '',
  hasUnconfirmedCondition = false,
  onOpenSaathi,
}: SaathiCompanionProps) {
  const reduceMotion = useReducedMotion();
  const [tipsDisabled, setTipsDisabled] = useState<boolean>(readTipsDisabled);
  const [dismissedTips, setDismissedTips] = useState<Set<TipId>>(() => new Set());
  const [greetingPending, setGreetingPending] = useState<boolean>(() => !readGreetingSeen());

  useEffect(() => {
    if (!greetingPending) return;
    try {
      window.sessionStorage.setItem(GREETING_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, [greetingPending]);

  // Never distract during document review or internal rule review
  if (tipsDisabled || activeRoute === 'documents' || activeRoute === 'review') {
    return null;
  }

  const pick = (en: string, hi: string, pa: string) => (lang === 'hi' ? hi : lang === 'pa' ? pa : en);

  let activeTip: { id: TipId; text: string } | null = null;
  if (greetingPending && !dismissedTips.has('greeting')) {
    activeTip = {
      id: 'greeting',
      text: pick(
        'Hi, I am Saathi. What help are you looking for?',
        'नमस्ते, मैं साथी हूँ। आपको किस मदद की तलाश है?',
        'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ ਸਾਥੀ ਹਾਂ। ਤੁਹਾਨੂੰ ਕਿਸ ਮਦਦ ਦੀ ਲੋੜ ਹੈ?'
      ),
    };
  } else if (activeRoute === 'matches' && !selectedState && !dismissedTips.has('location')) {
    activeTip = {
      id: 'location',
      text: pick(
        'Choose your location to see relevant support',
        'उपयुक्त सहायता देखने के लिए अपना राज्य चुनें',
        'ਢੁਕਵੀਂ ਸਹਾਇਤਾ ਦੇਖਣ ਲਈ ਆਪਣਾ ਰਾਜ ਚੁਣੋ'
      ),
    };
  } else if (hasUnconfirmedCondition && !dismissedTips.has('one_more')) {
    activeTip = {
      id: 'one_more',
      text: pick(
        'One more answer can help us check this scheme',
        'एक और जवाब इस योजना की जाँच में मदद कर सकता है',
        'ਇੱਕ ਹੋਰ ਜਵਾਬ ਇਸ ਸਕੀਮ ਦੀ ਜਾਂਚ ਵਿੱਚ ਮਦਦ ਕਰ ਸਕਦਾ ਹੈ'
      ),
    };
  } else if ((hasActiveScheme || activeRoute === 'lookup') && !dismissedTips.has('official_source')) {
    activeTip = {
      id: 'official_source',
      text: pick(
        'Review the official source here',
        'यहाँ आधिकारिक स्रोत की जाँच करें',
        'ਇੱਥੇ ਅਧਿਕਾਰਤ ਸਰੋਤ ਦੀ ਜਾਂਚ ਕਰੋ'
      ),
    };
  }

  if (!activeTip) return null;

  const dismissCurrent = () => {
    if (activeTip!.id === 'greeting') setGreetingPending(false);
    setDismissedTips((prev) => new Set(prev).add(activeTip!.id));
  };

  const disableAllTips = () => {
    setTipsDisabled(true);
    setGreetingPending(false);
    try {
      window.localStorage.setItem(TIPS_DISABLED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <aside
      className="saathi-companion"
      role="status"
      aria-live="polite"
      aria-label={pick('Saathi tip', 'साथी सुझाव', 'ਸਾਥੀ ਸੁਝਾਅ')}
    >
      <div className="saathi-companion-main">
        <motion.span
          className="saathi-companion-icon"
          aria-hidden="true"
          initial={activeTip.id === 'greeting' && !reduceMotion ? { rotate: 0 } : false}
          animate={activeTip.id === 'greeting' && !reduceMotion ? { rotate: [0, 14, -10, 12, 0] } : undefined}
          transition={{ duration: 0.85, ease: 'easeInOut' }}
        >
          <MessageCircle size={18} />
        </motion.span>
        <p className="saathi-companion-text">{activeTip.text}</p>
      </div>

      <div className="saathi-companion-actions">
        {activeTip.id === 'greeting' && (
          <button type="button" className="btn btn-secondary" onClick={onOpenSaathi}>
            {pick('Ask Saathi', 'साथी से पूछें', 'ਸਾਥੀ ਨੂੰ ਪੁੱਛੋ')}
          </button>
        )}
        <button type="button" className="btn-quiet-link" onClick={disableAllTips}>
          {pick('Disable tips', 'सुझाव बंद करें', 'ਸੁਝਾਅ ਬੰਦ ਕਰੋ')}
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={pick('Dismiss tip', 'सुझाव बंद करें', 'ਸੁਝਾਅ ਹਟਾਓ')}
          onClick={dismissCurrent}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
