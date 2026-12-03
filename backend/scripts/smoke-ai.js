// One uncached public-evidence request, no profile, no provider keys in output.
import { settings } from "../src/config.js";
import { makeAi } from "../src/lib/ai.js";
import { makeAssistant } from "../src/services/assistant.js";
import { SCHEMES } from "../src/data/schemes.js";
const cfg = settings(),
  ai = makeAi(cfg);
const scheme = SCHEMES.find((s) => s.id === "pmsby");
const assistant = makeAssistant({
  ai,
  deadlineMs: cfg.CHAT_DEADLINE_MS,
  store: { activeSchemes: async () => [{ ...scheme, version: scheme }] },
});
const result = await assistant.chat({ message: "Explain PMSBY", profile: {} });
console.log(
  JSON.stringify({
    mode: result.mode,
    model: result.timings.model,
    ms: result.timings.totalMs,
    grounded: result.grounded,
    providerCalls: ai.stats().calls,
    fallbackReason: result.fallbackReason,
  }),
);
if (result.mode !== "ai" || !result.grounded) process.exitCode = 1;
