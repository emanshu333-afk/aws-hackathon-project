import { useEffect, useState } from 'react';
import { MessageSquare, Send, Trash2 } from 'lucide-react';
import { describeApiError, fairshareApi } from '../lib/fairshareApi';
import type { SchemeCommentItem } from '../types/backend';
import type { DataMode, Language } from '../types/yojana';

interface SchemeCommentsPanelProps {
  schemeId: string;
  schemeName: string;
  lang: Language;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  currentUserName?: string;
}

const LOCAL_PREFIX = 'fairshare_scheme_comments_';

function readLocalComments(schemeId: string): SchemeCommentItem[] {
  try {
    const raw = window.localStorage.getItem(`${LOCAL_PREFIX}${schemeId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalComments(schemeId: string, items: SchemeCommentItem[]) {
  try {
    window.localStorage.setItem(`${LOCAL_PREFIX}${schemeId}`, JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

export function SchemeCommentsPanel({
  schemeId,
  schemeName,
  lang,
  mode = 'demo',
  authenticated = false,
  isDemoSession = mode === 'demo',
  currentUserName = 'Citizen',
}: SchemeCommentsPanelProps) {
  const [comments, setComments] = useState<SchemeCommentItem[]>([]);
  const [sourceMode, setSourceMode] = useState<'backend' | 'local'>('local');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const pick = (en: string, hi: string, pa: string) => (lang === 'hi' ? hi : lang === 'pa' ? pa : en);
  const canPostToBackend = mode === 'api' && authenticated && !isDemoSession;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setStatusMsg(null);

    void fairshareApi.schemes.comments
      .list(schemeId)
      .then((res) => {
        if (cancelled) return;
        setComments(res.items ?? []);
        setSourceMode('backend');
      })
      .catch(() => {
        if (cancelled) return;
        setComments(readLocalComments(schemeId));
        setSourceMode('local');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [schemeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (trimmed.length < 2) {
      setError(
        pick(
          'Please write at least 2 characters before posting.',
          'पोस्ट करने से पहले कम से कम 2 अक्षर लिखें।',
          'ਪੋਸਟ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਘੱਟੋ-ਘੱਟ 2 ਅੱਖਰ ਲਿਖੋ।'
        )
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    setStatusMsg(null);

    if (sourceMode === 'backend' && canPostToBackend) {
      try {
        const res = await fairshareApi.schemes.comments.create(schemeId, trimmed);
        setComments((prev) => [res.comment, ...prev]);
        setBody('');
        setStatusMsg(
          pick(
            'Comment posted to shared discussion.',
            'टिप्पणी साझा चर्चा में पोस्ट हो गई।',
            'ਟਿੱਪਣੀ ਸਾਂਝੀ ਚਰਚਾ ਵਿੱਚ ਪੋਸਟ ਹੋ ਗਈ।'
          )
        );
      } catch (err) {
        setError(describeApiError(err).text);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const localComment: SchemeCommentItem = {
      id: `local-${Date.now()}`,
      schemeId,
      authorName: currentUserName || 'Citizen',
      body: trimmed,
      createdAt: new Date().toISOString(),
    };
    const next = [localComment, ...comments];
    setComments(next);
    writeLocalComments(schemeId, next);
    setBody('');
    setSubmitting(false);
    setStatusMsg(
      sourceMode === 'backend'
        ? pick(
            'Saved on this device. Sign in with a citizen account to share with other users on the backend.',
            'इस डिवाइस पर सहेजा गया। बैकएंड पर अन्य उपयोगकर्ताओं के साथ साझा करने के लिए लॉगिन करें।',
            'ਇਸ ਡਿਵਾਈਸ ਤੇ ਸੁਰੱਖਿਅਤ ਕੀਤਾ ਗਿਆ। ਬੈਕਐਂਡ ਤੇ ਹੋਰਾਂ ਨਾਲ ਸਾਂਝਾ ਕਰਨ ਲਈ ਲੌਗਇਨ ਕਰੋ।'
          )
        : pick(
            'Saved locally while backend is offline. Connect the backend to see and share comments with other people.',
            'बैकएंड ऑफ़लाइन होने पर स्थानीय रूप से सहेजा गया। अन्य लोगों की टिप्पणियाँ देखने के लिए बैकएंड जोड़ें।',
            'ਬੈਕਐਂਡ ਆਫ਼ਲਾਈਨ ਹੋਣ ਕਰਕੇ ਸਥਾਨਕ ਤੌਰ ਤੇ ਸੁਰੱਖਿਅਤ ਕੀਤਾ ਗਿਆ। ਹੋਰ ਲੋਕਾਂ ਦੀਆਂ ਟਿੱਪਣੀਆਂ ਵੇਖਣ ਲਈ ਬੈਕਐਂਡ ਜੋੜੋ।'
          )
    );
  };

  const handleDeleteLocal = (id: string) => {
    const next = comments.filter((c) => c.id !== id);
    setComments(next);
    writeLocalComments(schemeId, next);
  };

  return (
    <section
      aria-label={pick('Scheme comments', 'योजना टिप्पणियाँ', 'ਸਕੀਮ ਟਿੱਪਣੀਆਂ')}
      style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
    >
      <div
        className="surface-panel"
        style={{
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.45rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MessageSquare size={17} aria-hidden="true" color="var(--neel)" />
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
              {pick('Community comments', 'समुदाय टिप्पणियाँ', 'ਭਾਈਚਾਰਕ ਟਿੱਪਣੀਆਂ')} — {schemeName}
            </h2>
          </div>
          <span className={sourceMode === 'backend' ? 'badge badge-sage' : 'badge'}>
            {sourceMode === 'backend'
              ? pick('Connected to backend', 'बैकएंड से जुड़ा है', 'ਬੈਕਐਂਡ ਨਾਲ ਜੁੜਿਆ ਹੋਇਆ')
              : pick('Offline local notes', 'ऑफ़लाइन स्थानीय नोट्स', 'ਆਫ਼ਲਾਈਨ ਸਥਾਨਕ ਨੋਟ')}
          </span>
        </div>
        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
          {pick(
            'Share application tips or office experiences. Comments reflect citizen experiences and never replace official .gov.in eligibility rules.',
            'आवेदन अनुभव साझा करें। टिप्पणियाँ नागरिकों के अनुभव हैं और आधिकारिक .gov.in पात्रता नियमों का स्थान नहीं लेतीं।',
            'ਅਰਜ਼ੀ ਦੇ ਤਜਰਬੇ ਸਾਂਝੇ ਕਰੋ। ਟਿੱਪਣੀਆਂ ਅਧਿਕਾਰਤ .gov.in ਯੋਗਤਾ ਨਿਯਮਾਂ ਦੀ ਥਾਂ ਨਹੀਂ ਲੈਂਦੀਆਂ।'
          )}
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="surface-panel"
        style={{
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.65rem',
        }}
      >
        <label htmlFor="scheme-comment-input" className="field-label" style={{ marginBottom: 0 }}>
          {pick('Write a comment', 'टिप्पणी लिखें', 'ਟਿੱਪਣੀ ਲਿਖੋ')}
        </label>
        <textarea
          id="scheme-comment-input"
          className="field-input"
          rows={3}
          maxLength={800}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          disabled={submitting}
          placeholder={pick(
            'Share helpful office details, document tips, or processing timelines…',
            'कार्यालय अनुभव, दस्तावेज़ सुझाव या समय-सीमा साझा करें…',
            'ਦਫ਼ਤਰ ਦੇ ਤਜਰਬੇ, ਦਸਤਾਵੇਜ਼ ਸੁਝਾਅ ਜਾਂ ਸਮਾਂ-ਸੀਮਾ ਸਾਂਝੀ ਕਰੋ…'
          )}
          style={{ resize: 'vertical', minHeight: '84px', padding: '0.65rem 0.85rem' }}
        />
        {error && (
          <div role="alert" className="badge badge-danger" style={{ padding: '0.45rem 0.7rem' }}>
            {error}
          </div>
        )}
        {statusMsg && (
          <div role="status" className="badge badge-sage" style={{ padding: '0.45rem 0.7rem' }}>
            {statusMsg}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
            {body.trim().length} / 800
          </span>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Send size={15} aria-hidden="true" />
            <span>{submitting ? '...' : pick('Post comment', 'टिप्पणी पोस्ट करें', 'ਟਿੱਪਣੀ ਪੋਸਟ ਕਰੋ')}</span>
          </button>
        </div>
      </form>

      {loading ? (
        <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
          {pick('Loading comments…', 'टिप्पणियाँ लोड हो रही हैं…', 'ਟਿੱਪਣੀਆਂ ਲੋਡ ਹੋ ਰਹੀਆਂ ਹਨ…')}
        </p>
      ) : comments.length === 0 ? (
        <div className="surface-panel" style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
          {pick(
            'No comments yet for this scheme. Be the first to share your experience.',
            'इस योजना के लिए अभी कोई टिप्पणी नहीं है।',
            'ਇਸ ਸਕੀਮ ਲਈ ਅਜੇ ਕੋਈ ਟਿੱਪਣੀ ਨਹੀਂ ਹੈ।'
          )}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {comments.map((c) => (
            <li
              key={c.id}
              className="surface-panel"
              style={{
                padding: '0.95rem 1.1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <strong style={{ fontSize: '0.92rem', color: 'var(--ink-primary)' }}>{c.authorName}</strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    {new Date(c.createdAt).toLocaleDateString()}
                  </span>
                  {c.id.startsWith('local-') && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ minHeight: '28px', padding: '0.15rem 0.4rem' }}
                      aria-label={pick('Delete local comment', 'स्थानीय टिप्पणी हटाएँ', 'ਸਥਾਨਕ ਟਿੱਪਣੀ ਮਿਟਾਓ')}
                      onClick={() => handleDeleteLocal(c.id)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.5, color: 'var(--ink-secondary)', whiteSpace: 'pre-wrap' }}>
                {c.body}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
