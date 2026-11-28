// First-login onboarding contract. Text is reviewed, stored locally and works offline (no AI).
// `target` values are STABLE frontend element ids (data-tour-id); `route` is the app section.
// Hindi and Punjabi strings were drafted by the development team's AI assistant and should be
// proof-read by a native speaker before production use (flagged via `reviewStatus`).
export const ONBOARDING_VERSION = "2026-11-28.1";

const STEPS = [
  { id: "welcome", target: "tour-assistant-button", route: "assistant",
    en: "Welcome to Fairshare. I will help you find government schemes you qualify for and guide you step by step.",
    hi: "Fairshare में आपका स्वागत है। मैं आपको वे सरकारी योजनाएँ ढूँढने में मदद करूँगा जिनके लिए आप पात्र हैं, और कदम-दर-कदम मार्गदर्शन दूँगा।",
    pa: "Fairshare ਵਿੱਚ ਤੁਹਾਡਾ ਸੁਆਗਤ ਹੈ। ਮੈਂ ਤੁਹਾਨੂੰ ਉਹ ਸਰਕਾਰੀ ਸਕੀਮਾਂ ਲੱਭਣ ਵਿੱਚ ਮਦਦ ਕਰਾਂਗਾ ਜਿਨ੍ਹਾਂ ਲਈ ਤੁਸੀਂ ਯੋਗ ਹੋ, ਅਤੇ ਕਦਮ-ਦਰ-ਕਦਮ ਰਾਹ ਦਿਖਾਵਾਂਗਾ।" },
  { id: "language", target: "tour-language-picker", route: "profile",
    en: "Choose your language here. You can change it at any time.",
    hi: "यहाँ अपनी भाषा चुनें। आप इसे कभी भी बदल सकते हैं।",
    pa: "ਇੱਥੇ ਆਪਣੀ ਭਾਸ਼ਾ ਚੁਣੋ। ਤੁਸੀਂ ਇਸਨੂੰ ਕਦੇ ਵੀ ਬਦਲ ਸਕਦੇ ਹੋ।" },
  { id: "profile", target: "tour-nav-profile", route: "profile",
    en: "Profile: answer a few simple questions. Your answers are encrypted and used only to check scheme rules.",
    hi: "प्रोफ़ाइल: कुछ आसान सवालों के जवाब दें। आपके जवाब एन्क्रिप्ट किए जाते हैं और केवल योजना के नियम जाँचने के लिए उपयोग होते हैं।",
    pa: "ਪ੍ਰੋਫਾਈਲ: ਕੁਝ ਆਸਾਨ ਸਵਾਲਾਂ ਦੇ ਜਵਾਬ ਦਿਓ। ਤੁਹਾਡੇ ਜਵਾਬ ਇਨਕ੍ਰਿਪਟ ਕੀਤੇ ਜਾਂਦੇ ਹਨ ਅਤੇ ਸਿਰਫ਼ ਸਕੀਮ ਦੇ ਨਿਯਮ ਜਾਂਚਣ ਲਈ ਵਰਤੇ ਜਾਂਦੇ ਹਨ।" },
  { id: "dashboard", target: "tour-nav-dashboard", route: "dashboard",
    en: "Dashboard: shows only schemes whose official rules you meet right now. Others appear in separate sections.",
    hi: "डैशबोर्ड: केवल वे योजनाएँ दिखाता है जिनके सरकारी नियम आप अभी पूरे करते हैं। बाकी अलग हिस्सों में दिखती हैं।",
    pa: "ਡੈਸ਼ਬੋਰਡ: ਸਿਰਫ਼ ਉਹ ਸਕੀਮਾਂ ਦਿਖਾਉਂਦਾ ਹੈ ਜਿਨ੍ਹਾਂ ਦੇ ਸਰਕਾਰੀ ਨਿਯਮ ਤੁਸੀਂ ਹੁਣ ਪੂਰੇ ਕਰਦੇ ਹੋ। ਬਾਕੀ ਵੱਖਰੇ ਹਿੱਸਿਆਂ ਵਿੱਚ ਹਨ।" },
  { id: "receipt", target: "tour-scheme-receipt", route: "schemes",
    en: "Open any scheme to see why you qualify: every rule shows the exact sentence from the official government page.",
    hi: "किसी भी योजना को खोलकर देखें कि आप क्यों पात्र हैं: हर नियम के साथ सरकारी पेज का सटीक वाक्य दिखता है।",
    pa: "ਕੋਈ ਵੀ ਸਕੀਮ ਖੋਲ੍ਹ ਕੇ ਦੇਖੋ ਕਿ ਤੁਸੀਂ ਕਿਉਂ ਯੋਗ ਹੋ: ਹਰ ਨਿਯਮ ਨਾਲ ਸਰਕਾਰੀ ਪੰਨੇ ਦਾ ਸਹੀ ਵਾਕ ਦਿਖਦਾ ਹੈ।" },
  { id: "pathfinder", target: "tour-nav-pathfinder", route: "pathfinder",
    en: "Document plan: we work out the fewest steps to get the documents you need for all your schemes together.",
    hi: "दस्तावेज़ योजना: हम आपकी सभी योजनाओं के लिए ज़रूरी दस्तावेज़ पाने के सबसे कम कदम बताते हैं।",
    pa: "ਦਸਤਾਵੇਜ਼ ਯੋਜਨਾ: ਅਸੀਂ ਤੁਹਾਡੀਆਂ ਸਾਰੀਆਂ ਸਕੀਮਾਂ ਲਈ ਲੋੜੀਂਦੇ ਦਸਤਾਵੇਜ਼ ਲੈਣ ਦੇ ਸਭ ਤੋਂ ਘੱਟ ਕਦਮ ਦੱਸਦੇ ਹਾਂ।" },
  { id: "documents", target: "tour-nav-documents", route: "documents",
    en: "Documents: upload a document and check the details we read. Nothing is saved until you confirm.",
    hi: "दस्तावेज़: दस्तावेज़ अपलोड करें और हमारे पढ़े गए विवरण जाँचें। आपकी पुष्टि के बिना कुछ भी सेव नहीं होता।",
    pa: "ਦਸਤਾਵੇਜ਼: ਦਸਤਾਵੇਜ਼ ਅੱਪਲੋਡ ਕਰੋ ਅਤੇ ਸਾਡੇ ਪੜ੍ਹੇ ਵੇਰਵੇ ਜਾਂਚੋ। ਤੁਹਾਡੀ ਪੁਸ਼ਟੀ ਤੋਂ ਬਿਨਾਂ ਕੁਝ ਵੀ ਸੇਵ ਨਹੀਂ ਹੁੰਦਾ।" },
  { id: "compatibility", target: "tour-nav-compatibility", route: "compatibility",
    en: "Combine benefits: see which schemes official rules allow together. 'Unknown' means please confirm with the office.",
    hi: "लाभ मिलाएँ: देखें कि सरकारी नियम किन योजनाओं को साथ में अनुमति देते हैं। 'अज्ञात' का अर्थ है कार्यालय से पुष्टि करें।",
    pa: "ਲਾਭ ਮਿਲਾਓ: ਦੇਖੋ ਕਿ ਸਰਕਾਰੀ ਨਿਯਮ ਕਿਹੜੀਆਂ ਸਕੀਮਾਂ ਨੂੰ ਇਕੱਠੇ ਮਨਜ਼ੂਰੀ ਦਿੰਦੇ ਹਨ। 'ਅਣਜਾਣ' ਦਾ ਮਤਲਬ ਹੈ ਦਫ਼ਤਰ ਤੋਂ ਪੁਸ਼ਟੀ ਕਰੋ।" },
  { id: "alerts", target: "tour-nav-notifications", route: "notifications",
    en: "Alerts: we tell you when you become eligible for a scheme, for example when you reach a required age.",
    hi: "सूचनाएँ: जब आप किसी योजना के लिए पात्र हो जाते हैं, जैसे ज़रूरी उम्र पूरी होने पर, हम आपको बताते हैं।",
    pa: "ਸੂਚਨਾਵਾਂ: ਜਦੋਂ ਤੁਸੀਂ ਕਿਸੇ ਸਕੀਮ ਲਈ ਯੋਗ ਹੋ ਜਾਂਦੇ ਹੋ, ਜਿਵੇਂ ਲੋੜੀਂਦੀ ਉਮਰ ਹੋਣ 'ਤੇ, ਅਸੀਂ ਤੁਹਾਨੂੰ ਦੱਸਦੇ ਹਾਂ।" },
  { id: "help", target: "tour-assistant-button", route: "assistant",
    en: "Ask me anything, for example: 'How do I apply for Ujjwala?' Final approval always comes from the government office.",
    hi: "मुझसे कुछ भी पूछें, जैसे: 'उज्ज्वला के लिए आवेदन कैसे करें?' अंतिम मंज़ूरी हमेशा सरकारी कार्यालय देता है।",
    pa: "ਮੈਨੂੰ ਕੁਝ ਵੀ ਪੁੱਛੋ, ਜਿਵੇਂ: 'ਉੱਜਵਲਾ ਲਈ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ?' ਅੰਤਿਮ ਮਨਜ਼ੂਰੀ ਹਮੇਸ਼ਾ ਸਰਕਾਰੀ ਦਫ਼ਤਰ ਦਿੰਦਾ ਹੈ।" },
];

export const OFFLINE_LANGUAGES = ["en", "hi", "pa"];

/** Steps in a language. Offline languages need no network; others use the translator (cached). */
export async function onboardingSteps(language, translator) {
  if (OFFLINE_LANGUAGES.includes(language) || !translator) {
    const lang = OFFLINE_LANGUAGES.includes(language) ? language : "en";
    return {
      version: ONBOARDING_VERSION, language: lang, source: "LOCAL_REVIEWED", reviewStatus: lang === "en" ? "REVIEWED" : "DRAFT_TRANSLATION_NEEDS_NATIVE_REVIEW",
      steps: STEPS.map((s, i) => ({ id: s.id, order: i + 1, target: s.target, route: s.route, text: s[lang], speechText: s[lang], speechLang: { en: "en-IN", hi: "hi-IN", pa: "pa-IN" }[lang] })),
    };
  }
  const t = await translator.translate(STEPS.map((s) => s.en), language);
  return {
    version: ONBOARDING_VERSION, language: t.translated ? language : "en", source: t.translated ? `MACHINE_TRANSLATION_${t.provider.toUpperCase()}` : "LOCAL_REVIEWED_FALLBACK_EN", reviewStatus: t.translated ? "MACHINE_TRANSLATED" : "REVIEWED",
    steps: STEPS.map((s, i) => ({ id: s.id, order: i + 1, target: s.target, route: s.route, text: t.texts[i], speechText: t.texts[i], speechLang: t.translated ? `${language}-IN` : "en-IN" })),
  };
}
