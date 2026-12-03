import { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ExternalLink,
  Info,
  MessageSquareText,
  Send,
} from 'lucide-react';
import type { Language, SchemeRecommendation } from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import { getDisplayHost, sanitizeCitationUrl, sanitizeGovUrl } from '../utils/urlPolicy';
import {
  ASSISTANT_MODE_LABELS,
  describeApiError,
  fairshareApi,
  generateIdempotencyKey,
  summarizeAssistantQuota,
} from '../lib/fairshareApi';
import type { AssistantChatResponse } from '../types/backend';
import type { DataMode } from '../types/yojana';

interface ApplicationGuidePanelProps {
  lang: Language;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  scheme: SchemeRecommendation;
}

export function ApplicationGuidePanel({
  lang,
  mode = 'demo',
  authenticated = false,
  isDemoSession = true,
  scheme,
}: ApplicationGuidePanelProps) {
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(
    scheme.guideAnswers[0]?.questionId ?? ''
  );
  const [simulateModelDown, setSimulateModelDown] = useState(false);
  const [customQuery, setCustomQuery] = useState('');
  const [customLoading, setCustomLoading] = useState(false);
  const [customResponse, setCustomResponse] = useState<{
    question: string;
    answer: string;
    foundInSources: boolean;
    modeLabel?: string;
    modelTag?: string;
    fallbackReason?: string | null;
    note?: string | null;
    citations?: AssistantChatResponse['citations'];
    quota?: AssistantChatResponse['quota'];
    retryPayload?: { message: string; idempotencyKey: string; question: string };
  } | null>(null);

  const activeAnswer =
    scheme.guideAnswers.find((q) => q.questionId === selectedQuestionId) ??
    scheme.guideAnswers[0] ??
    null;

  const safeApplyUrl = sanitizeGovUrl(scheme.applyDestinationUrl);

  const runLiveSchemeAsk = async (
    displayQuestion: string,
    payloadMessage: string,
    idempotencyKey: string
  ) => {
    setCustomLoading(true);
    try {
      const res = await fairshareApi.me.assistant.chat(
        {
          message: payloadMessage,
          language: lang,
        },
        { idempotencyKey }
      );
      setCustomResponse({
        question: displayQuestion,
        answer: res.answer,
        foundInSources: res.grounded !== false,
        modeLabel: ASSISTANT_MODE_LABELS[res.mode] ?? res.mode,
        modelTag: res.timings?.model ? String(res.timings.model) : undefined,
        fallbackReason: res.fallbackReason ?? null,
        note: res.note ?? res.groundingNote ?? null,
        citations: res.citations ?? [],
        quota: res.quota ?? null,
      });
    } catch (err) {
      setCustomResponse({
        question: displayQuestion,
        answer: describeApiError(err).text,
        foundInSources: false,
        retryPayload: {
          message: payloadMessage,
          idempotencyKey,
          question: displayQuestion,
        },
      });
    } finally {
      setCustomLoading(false);
    }
  };

  const handleCustomAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = customQuery.trim();
    if (!q) return;

    if (mode === 'api' && authenticated && !isDemoSession) {
      const idempotencyKey = generateIdempotencyKey();
      const payloadMessage = `${getText(scheme.title, lang)}: ${q}`.slice(0, 1000);
      setCustomQuery('');
      await runLiveSchemeAsk(q, payloadMessage, idempotencyKey);
      return;
    }

    const lower = q.toLowerCase();

    if (lower.includes('where') || lower.includes('portal') || lower.includes('apply') || lower.includes('कहाँ')) {
      const first = scheme.guideAnswers[0];
      setCustomResponse({
        question: q,
        answer: first
          ? first.steps.map((s) => getText(s.text, lang)).join(' ')
          : getText(scheme.applyDestinationName, lang),
        foundInSources: true,
      });
    } else if (lower.includes('combine') || lower.includes('stack') || lower.includes('other') || lower.includes('साथ')) {
      setCustomResponse({
        question: q,
        answer: getText(scheme.compatibilityDetail, lang),
        foundInSources: true,
      });
    } else {
      setCustomResponse({
        question: q,
        answer:
          lang === 'hi'
            ? `"${q}" के लिए कोई सत्यापित जानकारी आधिकारिक .gov.in परिपत्र में नहीं मिली। साथी अनुमान नहीं लगाता।`
            : lang === 'pa'
              ? `"${q}" ਲਈ ਕੋਈ ਪੁਸ਼ਟ ਜਾਣਕਾਰੀ ਅਧਿਕਾਰਤ .gov.in ਸਰੋਤ ਵਿੱਚ ਨਹੀਂ ਮਿਲੀ। ਸਾਥੀ ਅੰਦਾਜ਼ਾ ਨਹੀਂ ਲਗਾਉਂਦਾ।`
              : `Not found in official sources: no reviewed .gov.in / .nic.in clause answers "${q}".`,
        foundInSources: false,
      });
    }
    setCustomQuery('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Explicit scheme title header in panel */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          paddingBottom: '0.85rem',
          borderBottom: '1px solid var(--border-rule)',
        }}
      >
        <div>
          <div className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <MessageSquareText size={15} aria-hidden="true" />
            {t(lang, 'guidePanelTitle')}
          </div>
          <div style={{ fontWeight: 700, fontSize: '1.08rem', marginTop: '0.15rem' }}>
            {t(lang, 'guidePanelSubtitle')} {getText(scheme.title, lang)}
          </div>
        </div>

        {mode === 'demo' && (
          <button
            type="button"
            className="btn btn-ghost"
            aria-pressed={simulateModelDown}
            style={{ fontSize: '0.82rem', minHeight: '36px' }}
            onClick={() => setSimulateModelDown((v) => !v)}
          >
            {t(lang, 'guideUnavailableToggle')}
          </button>
        )}
      </div>

      {simulateModelDown && (
        <div
          role="status"
          style={{
            padding: '0.8rem 1rem',
            background: 'var(--sheet-sunk)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-sm)',
            color: 'var(--ink-secondary)',
            fontSize: '0.9rem',
          }}
        >
          {t(lang, 'guideUnavailableNotice')}
        </div>
      )}

      {/* Starter practical questions */}
      <div
        role="group"
        aria-label={t(lang, 'guidePanelTitle')}
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
      >
        {scheme.guideAnswers.map((item) => {
          const active = activeAnswer?.questionId === item.questionId;
          return (
            <button
              key={item.questionId}
              type="button"
              className={active ? 'btn btn-primary' : 'btn btn-secondary'}
              style={{ minHeight: '40px', fontSize: '0.88rem', textAlign: 'left' }}
              aria-pressed={active}
              onClick={() => setSelectedQuestionId(item.questionId)}
            >
              {getText(item.question, lang)}
            </button>
          );
        })}
      </div>

      {/* Answer steps with citations beside every factual claim */}
      {activeAnswer && (
        <div
          style={{
            background: 'var(--bg-sage-soft)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-md)',
            padding: '1.2rem',
          }}
        >
          <h3 style={{ fontSize: '1.05rem', marginBottom: '0.75rem' }}>
            {getText(activeAnswer.question, lang)}
          </h3>

          <ol style={{ paddingLeft: '1.25rem', margin: 0, display: 'grid', gap: '0.7rem' }}>
            {activeAnswer.steps.map((step, index) => {
              const citeUrl = sanitizeGovUrl(step.citation.url);
              return (
                <li key={index} style={{ fontSize: '0.95rem' }}>
                  <span>{getText(step.text, lang)} </span>
                  {citeUrl ? (
                    <a
                      href={citeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        marginLeft: '0.25rem',
                      }}
                    >
                      [{getText(step.citation.label, lang)}]
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  ) : (
                    <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                      [{getText(step.citation.label, lang)}]
                    </span>
                  )}
                </li>
              );
            })}
          </ol>

          {activeAnswer.missingDetailsNotice && (
            <div
              style={{
                marginTop: '0.9rem',
                padding: '0.7rem 0.85rem',
                background: 'var(--bg-surface)',
                borderLeft: '3px solid var(--accent-marigold)',
                borderRadius: '0 var(--radius-sm) var(--radius-sm) 0',
                fontSize: '0.88rem',
                color: 'var(--ink-secondary)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.45rem',
              }}
            >
              <Info size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{getText(activeAnswer.missingDetailsNotice, lang)}</span>
            </div>
          )}
        </div>
      )}

      {/* Ask Saathi Custom Question (Citations or Silence) */}
      {!simulateModelDown && (
        <div
          className="civic-card"
          style={{ padding: '1rem 1.15rem', background: 'var(--bg-surface-warm)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.5rem' }}>
            <Bot size={16} aria-hidden="true" color="var(--ink-primary)" />
            <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>
              {lang === 'hi'
                ? 'इस योजना पर साथी से अपना प्रश्न पूछें (उद्धरण या मौन)'
                : lang === 'pa'
                  ? 'ਇਸ ਯੋਜਨਾ ਬਾਰੇ ਸਾਥੀ ਤੋਂ ਆਪਣਾ ਸਵਾਲ ਪੁੱਛੋ (ਹਵਾਲਾ ਜਾਂ ਚੁੱਪ)'
                  : 'Ask Saathi a specific question about this scheme (Citations or Silence)'}
            </span>
          </div>

          <form onSubmit={handleCustomAsk} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <label htmlFor={`guide-ask-${scheme.schemeId}`} className="visually-hidden">
              Ask Saathi about {getText(scheme.title, lang)}
            </label>
            <input
              id={`guide-ask-${scheme.schemeId}`}
              type="text"
              className="field-input"
              style={{ flex: '1 1 240px', minHeight: '42px' }}
              placeholder={
                lang === 'hi'
                  ? 'जैसे: आवेदन कहाँ करें, या क्या अन्य छात्रवृत्ति के साथ चलेगा?'
                  : lang === 'pa'
                    ? 'ਜਿਵੇਂ: ਅਰਜ਼ੀ ਕਿੱਥੇ ਦੇਣੀ ਹੈ, ਜਾਂ ਹੋਰ ਵਜ਼ੀਫ਼ੇ ਨਾਲ ਚੱਲੇਗਾ?'
                    : 'e.g. Where to apply, can I combine with another grant, or hostel mess fee?'
              }
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary" style={{ minHeight: '42px' }} disabled={customLoading}>
              <Send size={15} aria-hidden="true" />
              <span>{customLoading ? 'Asking…' : lang === 'hi' ? 'पूछें' : lang === 'pa' ? 'ਪੁੱਛੋ' : 'Ask'}</span>
            </button>
          </form>

          {customLoading && (
            <div role="status" aria-live="polite" style={{ marginTop: '0.65rem', fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
              Checking official sources &amp; waiting for backend response…
            </div>
          )}

          {customResponse && (
            <div
              role="status"
              style={{
                marginTop: '0.75rem',
                padding: '0.75rem 0.9rem',
                borderRadius: 'var(--radius-sm)',
                background: customResponse.foundInSources
                  ? 'var(--bg-sage)'
                  : 'var(--sheet-sunk)',
                border: customResponse.foundInSources
                  ? '1px solid color-mix(in srgb, var(--eligible) 28%, transparent)'
                  : '1px solid var(--border-strong)',
                fontSize: '0.88rem',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '0.2rem' }}>
                Q: {customResponse.question}
              </div>
              {customResponse.modeLabel && (
                <div style={{ marginBottom: '0.35rem', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                    {customResponse.modeLabel}
                    {customResponse.modelTag ? ` · ${customResponse.modelTag}` : ''}
                  </span>
                  {customResponse.fallbackReason && (
                    <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                      Fallback: {customResponse.fallbackReason}
                    </span>
                  )}
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem' }}>
                {!customResponse.foundInSources && (
                  <AlertTriangle size={15} aria-hidden="true" color="var(--ink-secondary)" style={{ marginTop: '2px', flexShrink: 0 }} />
                )}
                <span style={{ whiteSpace: 'pre-line' }}>{customResponse.answer}</span>
              </div>
              {customResponse.note && (
                <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                  {customResponse.note}
                </div>
              )}
              {summarizeAssistantQuota(customResponse.quota) && (
                <div style={{ marginTop: '0.35rem', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                  {summarizeAssistantQuota(customResponse.quota)}
                </div>
              )}
              {customResponse.citations && customResponse.citations.length > 0 && (
                <ol style={{ margin: '0.45rem 0 0', paddingLeft: '1.15rem', fontSize: '0.78rem', display: 'grid', gap: '3px' }}>
                  {customResponse.citations.map((c, idx) => {
                    const safeUrl = sanitizeCitationUrl(c.url);
                    return (
                      <li key={idx} value={typeof c.n === 'number' ? c.n : idx + 1}>
                        “{c.quote}”{' '}
                        {safeUrl && (
                          <a href={safeUrl} target="_blank" rel="noopener noreferrer">
                            Official source <ExternalLink size={11} aria-hidden="true" />
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
              {customResponse.retryPayload && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ marginTop: '0.5rem', minHeight: '32px', fontSize: '0.78rem', padding: '0.25rem 0.7rem' }}
                  disabled={customLoading}
                  onClick={() =>
                    void runLiveSchemeAsk(
                      customResponse.retryPayload!.question,
                      customResponse.retryPayload!.message,
                      customResponse.retryPayload!.idempotencyKey
                    )
                  }
                >
                  {lang === 'hi' ? 'फिर से कोशिश करें' : lang === 'pa' ? 'ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ' : 'Retry request'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Official External Portal Action */}
      <div
        className="civic-card"
        style={{
          padding: '1rem 1.15rem',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.9rem',
        }}
      >
        <div style={{ flex: '1 1 280px' }}>
          <div style={{ fontWeight: 700, fontSize: '0.98rem', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {getText(scheme.applyDestinationName, lang)}
            {scheme.applyModeLabel && (
              <span className={`badge ${scheme.applyMode === 'ONLINE_DIRECT' ? 'badge-sage' : scheme.applyMode === 'UNKNOWN' || scheme.applyMode === 'CLOSED' ? 'badge-danger' : 'badge-neutral'}`}>
                {scheme.applyModeLabel}
              </span>
            )}
          </div>
          {scheme.applyNote && (
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', margin: '0.35rem 0 0' }}>{scheme.applyNote}</p>
          )}
          {!safeApplyUrl && (
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', margin: '0.35rem 0 0' }}>
              {lang === 'hi' ? 'इस योजना के लिए कोई सत्यापित ऑनलाइन आवेदन लिंक नहीं है। ऊपर दिए सरकारी चरणों का पालन करें और कार्यालय से पुष्टि करें।' : lang === 'pa' ? 'ਇਸ ਸਕੀਮ ਲਈ ਕੋਈ ਪ੍ਰਮਾਣਿਤ ਆਨਲਾਈਨ ਅਰਜ਼ੀ ਲਿੰਕ ਨਹੀਂ ਹੈ। ਉੱਪਰ ਦਿੱਤੇ ਸਰਕਾਰੀ ਕਦਮਾਂ ਦੀ ਪਾਲਣਾ ਕਰੋ ਅਤੇ ਦਫ਼ਤਰ ਤੋਂ ਪੁਸ਼ਟੀ ਕਰੋ।' : 'No verified online application link is available for this scheme. Follow the official steps above and confirm with the office.'}
            </p>
          )}
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', margin: '0.25rem 0 0' }}>
            {t(lang, 'guideExternalWarning')}
          </p>
        </div>
        {safeApplyUrl && (
          <a
            href={safeApplyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
          >
            <span>
              {scheme.applyMode === 'ONLINE_DIRECT'
                ? lang === 'hi' ? 'ऑनलाइन आवेदन करें' : lang === 'pa' ? 'ਆਨਲਾਈਨ ਅਰਜ਼ੀ ਦਿਓ' : 'Apply online'
                : scheme.applyMode === 'REGISTRATION_ENTRY'
                  ? lang === 'hi' ? 'पंजीकरण / लॉगिन करें' : lang === 'pa' ? 'ਰਜਿਸਟਰ / ਲੌਗਇਨ ਕਰੋ' : 'Register / log in to apply'
                  : scheme.applyMode === 'OFFLINE' || scheme.applyMode === 'OFFICIAL_INSTRUCTIONS'
                    ? lang === 'hi' ? 'सरकारी निर्देश पढ़ें' : lang === 'pa' ? 'ਸਰਕਾਰੀ ਹਦਾਇਤਾਂ ਪੜ੍ਹੋ' : 'Read official instructions'
                    : t(lang, 'guideExternalButton')}{' '}
              ({getDisplayHost(safeApplyUrl)})
            </span>
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
