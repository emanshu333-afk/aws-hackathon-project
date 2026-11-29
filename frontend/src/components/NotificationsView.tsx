import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bell, CheckCheck, ExternalLink, RefreshCw, Settings } from 'lucide-react';
import { describeApiError, fairshareApi } from '../lib/fairshareApi';
import type { NotificationItem } from '../types/backend';
import type { DataMode, Language } from '../types/yojana';

interface NotificationsViewProps {
  lang: Language;
  mode: DataMode;
  authenticated: boolean;
  isDemoSession: boolean;
  onBack: () => void;
  onOpenScheme: (schemeId: string) => void;
  /** Open Explore Schemes (live catalogue) for catalogue-discovery alerts. */
  onOpenExplore?: () => void;
  onOpenSettings: () => void;
  onUnreadCountChange: (count: number) => void;
  onRequireSignIn: () => void;
}

export function NotificationsView({
  lang,
  mode,
  authenticated,
  isDemoSession,
  onBack,
  onOpenScheme,
  onOpenExplore,
  onOpenSettings,
  onUnreadCountChange,
  onRequireSignIn,
}: NotificationsViewProps) {
  const TX = {
    en: { back: 'Back to matches', signin: 'Sign in with your FairShare account to receive alerts for newly unlocked schemes, official rule changes, expiring documents and subscription updates.', settings: 'Notification settings', markAll: 'Mark all read', title: 'Notifications', sub: 'Eligibility unlocks, official rule changes, new schemes and application reminders.', unread: 'Unread only', none: 'No notifications to display.', explore: 'Explore new schemes', inspect: 'Inspect scheme', markRead: 'Mark as read', source: 'Official source', newBadge: 'NEW IN OFFICIAL REGISTERS', found: 'Found by FairShare: ', publisher: 'Publisher updated dataset', notAnnouncement: 'not an announcement date' },
    hi: { back: 'मिलानों पर वापस', signin: 'नई योजनाओं, सरकारी नियम बदलावों, समाप्त होते दस्तावेज़ों और सदस्यता अपडेट की सूचना पाने के लिए अपने FairShare खाते से साइन इन करें।', settings: 'सूचना सेटिंग', markAll: 'सभी पढ़ा हुआ करें', title: 'सूचनाएँ', sub: 'पात्रता, सरकारी नियम बदलाव, नई योजनाएँ और आवेदन रिमाइंडर।', unread: 'केवल अपठित', none: 'दिखाने के लिए कोई सूचना नहीं।', explore: 'नई योजनाएँ देखें', inspect: 'योजना देखें', markRead: 'पढ़ा हुआ करें', source: 'सरकारी स्रोत', newBadge: 'सरकारी रजिस्टर में नई', found: 'FairShare को मिली: ', publisher: 'प्रकाशक ने डेटा अपडेट किया', notAnnouncement: 'घोषणा की तारीख नहीं' },
    pa: { back: 'ਮੇਲਾਂ ਤੇ ਵਾਪਸ', signin: 'ਨਵੀਆਂ ਸਕੀਮਾਂ, ਸਰਕਾਰੀ ਨਿਯਮ ਬਦਲਾਵਾਂ, ਮਿਆਦ ਪੁੱਗਦੇ ਦਸਤਾਵੇਜ਼ਾਂ ਅਤੇ ਸਬਸਕ੍ਰਿਪਸ਼ਨ ਅੱਪਡੇਟਾਂ ਦੀ ਸੂਚਨਾ ਲਈ ਆਪਣੇ FairShare ਖਾਤੇ ਨਾਲ ਸਾਈਨ ਇਨ ਕਰੋ।', settings: 'ਸੂਚਨਾ ਸੈਟਿੰਗਾਂ', markAll: 'ਸਭ ਪੜ੍ਹਿਆ ਕਰੋ', title: 'ਸੂਚਨਾਵਾਂ', sub: 'ਯੋਗਤਾ, ਸਰਕਾਰੀ ਨਿਯਮ ਬਦਲਾਅ, ਨਵੀਆਂ ਸਕੀਮਾਂ ਅਤੇ ਅਰਜ਼ੀ ਰਿਮਾਈਂਡਰ।', unread: 'ਸਿਰਫ਼ ਅਣਪੜ੍ਹੀਆਂ', none: 'ਦਿਖਾਉਣ ਲਈ ਕੋਈ ਸੂਚਨਾ ਨਹੀਂ।', explore: 'ਨਵੀਆਂ ਸਕੀਮਾਂ ਵੇਖੋ', inspect: 'ਸਕੀਮ ਵੇਖੋ', markRead: 'ਪੜ੍ਹਿਆ ਕਰੋ', source: 'ਸਰਕਾਰੀ ਸਰੋਤ', newBadge: 'ਸਰਕਾਰੀ ਰਜਿਸਟਰ ਵਿੱਚ ਨਵੀਂ', found: 'FairShare ਨੂੰ ਮਿਲੀ: ', publisher: 'ਪ੍ਰਕਾਸ਼ਕ ਨੇ ਡੇਟਾ ਅੱਪਡੇਟ ਕੀਤਾ', notAnnouncement: 'ਐਲਾਨ ਦੀ ਮਿਤੀ ਨਹੀਂ' },
  };
  const T = TX[lang as 'en' | 'hi' | 'pa'] ?? TX.en;
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;
  const onUnreadCountChangeRef = useRef(onUnreadCountChange);
  onUnreadCountChangeRef.current = onUnreadCountChange;

  const loadNotifications = useCallback(async () => {
    if (!isLiveCitizen) return;
    setLoading(true);
    setError(null);
    try {
      const [list, count] = await Promise.all([
        fairshareApi.me.notifications.list({
          limit: 30,
          unread: unreadOnly ? true : undefined,
        }),
        fairshareApi.me.notifications.unreadCount(),
      ]);
      setItems(list);
      onUnreadCountChangeRef.current(count.unread);
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setLoading(false);
    }
  }, [isLiveCitizen, unreadOnly]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      await fairshareApi.me.notifications.markRead(id);
      await loadNotifications();
    } catch (err) {
      setError(describeApiError(err).text);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await fairshareApi.me.notifications.markAllRead();
      await loadNotifications();
    } catch (err) {
      setError(describeApiError(err).text);
    }
  };

  if (!isLiveCitizen) {
    return (
      <div style={{ maxWidth: '780px', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <button type="button" className="btn-quiet-link" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{T.back}</span>
        </button>
        <section className="surface-panel" style={{ padding: '24px' }}>
          <h1 className="editorial-heading" style={{ fontSize: '1.65rem', marginBottom: '0.5rem' }}>
            Notifications &amp; Eligibility Alerts
          </h1>
          <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '1rem' }}>
            {T.signin}
          </p>
          <button type="button" className="btn btn-primary" onClick={onRequireSignIn}>
            Sign in / Create account
          </button>
        </section>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '820px', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" className="btn-quiet-link" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{T.back}</span>
        </button>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onOpenSettings}>
            <Settings size={15} aria-hidden="true" />
            <span>{T.settings}</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void loadNotifications()} disabled={loading}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>{loading ? 'Loading…' : 'Refresh'}</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleMarkAllRead()}>
            <CheckCheck size={15} aria-hidden="true" />
            <span>{T.markAll}</span>
          </button>
        </div>
      </div>

      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 className="page-heading" style={{ marginBottom: '4px' }}>
            {T.title}
          </h1>
          <p style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
            {T.sub}
          </p>
        </div>

        <div className="lang-toggle" role="group" aria-label="Filter notifications">
          <button type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>
            All
          </button>
          <button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>
            {T.unread}
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="surface-panel" style={{ padding: '14px', borderColor: 'var(--error)' }}>
          {error}
        </div>
      )}

      <section className="surface-panel" style={{ padding: '18px' }}>
        {items.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
            <Bell size={16} aria-hidden="true" style={{ marginRight: '6px' }} />
            {T.none}
          </p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '10px' }}>
            {items.map((n) => (
              <li
                key={n.id}
                className="compact-scheme-row"
                style={{
                  padding: '14px 16px',
                  alignItems: 'flex-start',
                  background: n.readAt ? undefined : 'var(--bg-new-match)',
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '4px' }}>
                    <span className={`badge ${n.type === 'CATALOG_DISCOVERY' ? 'badge-marigold' : 'badge-neutral'}`}>
                      {n.type === 'CATALOG_DISCOVERY' ? T.newBadge : n.type.replace(/_/g, ' ')}
                    </span>
                    <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                      {n.type === 'CATALOG_DISCOVERY' ? T.found : ''}
                      {new Date(n.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </span>
                    {n.meta?.sourcePublishedAt && (
                      <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }} title={n.meta.dateMeaning}>
                        · {T.publisher}: {new Date(n.meta.sourcePublishedAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })} ({T.notAnnouncement})
                      </span>
                    )}
                  </div>
                  <div style={{ fontWeight: 700, marginBottom: '4px' }}>{n.title}</div>
                  <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginBottom: '8px' }}>
                    {n.body}
                  </p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {n.sourceUrl && /^https:\/\/([a-z0-9-]+\.)*(?:gov|nic)\.in\//i.test(n.sourceUrl) && (
                      <a
                        className="btn btn-ghost"
                        style={{ minHeight: '34px', padding: '0.25rem 0.75rem', fontSize: '0.84rem' }}
                        href={n.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {T.source} <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    )}
                    {n.type === 'CATALOG_DISCOVERY' && onOpenExplore && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '34px', padding: '0.25rem 0.75rem', fontSize: '0.84rem' }}
                        onClick={onOpenExplore}
                      >
                        {T.explore}
                      </button>
                    )}
                    {n.schemeId && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '34px', padding: '0.25rem 0.75rem', fontSize: '0.84rem' }}
                        onClick={() => onOpenScheme(n.schemeId!)}
                      >
                        {T.inspect}
                      </button>
                    )}
                    {!n.readAt && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ minHeight: '34px', padding: '0.25rem 0.75rem', fontSize: '0.84rem' }}
                        onClick={() => void handleMarkRead(n.id)}
                      >
                        {T.markRead}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
