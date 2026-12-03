// Includes loopback HTTP, JWT/session validation and profile retrieval. Synthetic account only.
import { randomUUID } from "node:crypto";
const base = "http://127.0.0.1:5002/api/v1";
async function call(path, body, token) {
  const r = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      "x-requested-with": "tech4society",
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw Error(path + " returned " + r.status);
  return (await r.json()).data;
}
if ((await call("/meta")).integrations.ai)
  throw Error("Run on the AI-disabled loopback server");
const { accessToken } = await call("/auth/register", {
  name: "Synthetic timing sample",
  email: randomUUID() + "@example.test",
  password: randomUUID(),
});
for (const [language, message] of [
  ["en", "How do I apply for Ujjwala?"],
  ["hi", "उज्ज्वला के लिए कौन से दस्तावेज़ चाहिए?"],
  ["pa", "ਉੱਜਵਲਾ ਲਈ ਦਸਤਾਵੇਜ਼?"],
  ["en", "What is a good movie?"],
]) {
  const samples = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now(),
      r = await call("/me/assistant/chat", { language, message }, accessToken);
    samples.push(Number((performance.now() - start).toFixed(2)));
    if (r.mode !== "verified_template")
      throw Error("Expected offline template");
  }
  console.log(
    JSON.stringify({
      language,
      message,
      samplesMs: samples,
      medianMs: [...samples].sort((a, b) => a - b)[1],
      providerCalls: 0,
    }),
  );
}
