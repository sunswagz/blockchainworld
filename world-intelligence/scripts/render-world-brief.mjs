import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIR = path.join(ROOT, "world-intelligence/state/briefs");
const INPUT = path.join(DIR, "latest.json");
if (!fs.existsSync(INPUT)) throw new Error("World Brief JSON is missing; run build-world-brief.mjs first.");
const brief = JSON.parse(fs.readFileSync(INPUT, "utf8"));
const date = brief.generatedAt.slice(0, 10);
const fmt = (value) => value ? String(value) : "Chưa có dữ liệu";
const list = (items, render) => Array.isArray(items) && items.length ? items.map(render).join("\n") : "- Không có dữ liệu đủ điều kiện trong ledger hiện tại.";
const evidenceLines = (items) => list(items, (item) => {
  const label = [item.source_id, item.source_type].filter(Boolean).join(" · ") || "Nguồn";
  return item.url ? `  - [${label}](${item.url})` : `  - ${label}`;
});
const eventBlock = (item) => [
  `### ${item.title}`,
  `- **Event ID:** ${item.eventId}`,
  `- **Phân loại:** ${item.stance} · **Miền:** ${(item.domains ?? []).join(", ") || "Chưa phân loại"} · **Tài sản:** ${(item.assets ?? []).join(", ") || "Chưa liên kết"}`,
  `- **Công bố:** ${fmt(item.publishedAt)} · **Quality:** ${item.quality?.status ?? "unknown"} / ${item.quality?.freshness ?? "unknown"}`,
  `- **Tóm tắt:** ${item.summary ?? "Chưa có tóm tắt."}`,
  item.impact ? `- **Tác động:** hướng ${item.impact.direction ?? "unknown"}; materiality ${item.impact.materiality ?? "n/a"}/5; confidence ${item.impact.confidence ?? "n/a"}; horizon ${item.impact.horizon ?? "unknown"}.` : "- **Tác động:** Chưa có đánh giá.",
  "- **Bằng chứng:**",
  evidenceLines(item.evidence),
  "- **Phản chứng:**",
  list(item.counterEvidence, (value) => `  - ${value}`),
  "- **Điều kiện vô hiệu luận điểm:**",
  list(item.invalidationConditions, (value) => `  - ${value}`),
  "- **Chuỗi nhân quả được khai báo:**",
  list(item.causalChain, (value) => `  - ${typeof value === "string" ? value : JSON.stringify(value)}`)
].join("\n");
const impactRows = Object.entries(brief.weekly?.focusUniverseImpact ?? {}).map(([symbol, data]) => `| ${symbol} | ${data.eventCount} | ${data.eventIds.join(", ") || "—"} |`);
const markdown = [
  "# World Brief",
  "",
  `- **Tạo lúc:** ${brief.generatedAt}`,
  `- **Trạng thái:** ${brief.status}`,
  `- **Chính sách:** tối đa ${brief.policy?.maxDailyItems ?? 5} event/ngày; không phải dự báo giá; không thực thi giao dịch.`,
  "",
  "## Kết luận điều hành",
  "",
  brief.executiveMessage,
  "",
  "## Thay đổi trong 24 giờ",
  "",
  `Số event đủ điều kiện: **${brief.daily?.qualifyingEventCount ?? 0}**.`,
  "",
  list(brief.daily?.items, eventBlock),
  "",
  "## Bức tranh 7 ngày",
  "",
  `Số event đủ điều kiện: **${brief.weekly?.qualifyingEventCount ?? 0}**.`,
  "",
  list(brief.weekly?.items, eventBlock),
  "",
  "## Tác động tới Focus Universe",
  "",
  "| Tài sản | Số event liên kết trong 7 ngày | Event IDs |",
  "|---|---:|---|",
  ...(impactRows.length ? impactRows : ["| Chưa có | 0 | — |"]),
  "",
  "## Intelligence Brain — tổng hợp bằng chứng",
  "",
  brief.intelligenceBrain?.executiveSummary ?? "Intelligence Brain chưa được chạy.",
  "",
  `- **Trạng thái:** ${brief.intelligenceBrain?.status ?? "not_available"} · **Tài sản có bằng chứng:** ${brief.intelligenceBrain?.counts?.assetsWithEvents ?? 0}/23 · **Điểm cần review:** ${brief.intelligenceBrain?.counts?.eventsNeedingReview ?? 0} · **Đồng xuất hiện đa miền cần xem xét:** ${brief.intelligenceBrain?.counts?.crossDomainCoOccurrences ?? 0}.`,
  "",
  "Các cụm đồng xuất hiện chỉ là gợi ý kiểm tra, không phải quan hệ nhân quả. Không có kết luận do LLM tạo ra trong workflow này.",
  "",
  "## Cảnh báo chất lượng dữ liệu",
  "",
  list(brief.dataWarnings, (warning) => `- ${warning}`),
  "",
  "---",
  "Báo cáo chỉ phản ánh dữ liệu đã ingest vào World Intelligence Layer. Không có event trong ledger không đồng nghĩa thị trường không có thay đổi hoặc không có rủi ro.",
  ""
].join("\n");
fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(path.join(DIR, `world-brief-${date}.md`), markdown);
fs.writeFileSync(path.join(DIR, "latest.md"), markdown);
console.log(`Readable World Brief rendered: ${brief.daily?.qualifyingEventCount ?? 0} daily events, ${brief.weekly?.qualifyingEventCount ?? 0} weekly events.`);
