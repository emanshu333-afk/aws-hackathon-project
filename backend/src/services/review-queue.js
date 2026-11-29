// Human review queue: every active or pending rule version that a team member has not yet
// signed off, flattened to one item per condition so reviewers can check quickly.
const leaves = (n) => (n.all || n.any ? (n.all ?? n.any).flatMap(leaves) : n.not ? leaves(n.not).map((l) => ({ ...l, negated: true })) : [n]);

export const describeCondition = (l) => `${l.negated ? "NOT " : ""}${l.field} ${l.op}${l.value === undefined ? "" : " " + JSON.stringify(l.value)}`;

export async function humanReviewItems(db) {
  const versions = await db.schemeRuleVersion.findMany({
    where: { humanVerifiedAt: null, status: { in: ["APPROVED", "PENDING_REVIEW"] } },
    orderBy: [{ schemeId: "asc" }, { version: "desc" }],
    include: { scheme: { select: { name: true, activeVersionId: true } } },
  });
  return versions
    .filter((v) => v.status === "PENDING_REVIEW" || v.scheme.activeVersionId === v.id)
    .map((v) => ({
      versionId: v.id, schemeId: v.schemeId, schemeName: v.scheme.name, version: v.version, status: v.status, origin: v.origin,
      action: v.status === "APPROVED" ? "POST /api/v1/admin/rule-versions/{versionId}/human-verify" : "POST /api/v1/admin/rule-versions/{versionId}/approve",
      openQuestions: [...(v.sourceUrl?.startsWith("https://sswcd.punjab.gov.in/") ? ["Legacy transport was used during curation. Independently corroborate all passages on a trusted official channel and record that source before signing."] : []), ...(v.assurance?.knownGaps ?? []), ...(v.reviewNotes ? [v.reviewNotes] : [])],
      missingConditions: v.extractionNotes?.unmapped ?? [],
      droppedConditions: (v.extractionNotes?.dropped ?? []).map((d) => ({ reason: d.reason, label: d.condition?.label ?? null })),
      differencesFromActive: v.extractionNotes?.diffFromActive ?? null,
      applicationWindow: v.assurance?.applicationWindow ?? { status: "UNKNOWN" },
      ruleTree: v.rules,
      conditions: leaves(v.rules).map((l) => ({ ruleId: l.id, plainLanguage: l.label, structuredCondition: describeCondition(l), officialPassage: l.citation?.quote ?? null, sourceUrl: l.citation?.url ?? null })),
    }));
}

export function toMarkdown(items) {
  const out = ["# Human review queue", "", "Generated from the database. Each condition shows the official passage it was encoded from. Approve with the endpoint shown once checked against the source.", ""];
  for (const it of items) {
    out.push(`## ${it.schemeName} (\`${it.schemeId}\` v${it.version}, ${it.status}, ${it.origin})`, "", `Action: \`${it.action.replace("{versionId}", it.versionId)}\``, "");
    if (it.openQuestions.length) out.push("**Open questions:**", ...it.openQuestions.map((q) => `- ${q}`), "");
    out.push("| Rule | Condition | Official passage | Source |", "|---|---|---|---|");
    for (const c of it.conditions) out.push(`| ${c.plainLanguage} | \`${c.structuredCondition}\` | “${(c.officialPassage ?? "—").replace(/\|/g, "/")}” | ${c.sourceUrl ?? "—"} |`);
    out.push("");
  }
  return out.join("\n");
}
