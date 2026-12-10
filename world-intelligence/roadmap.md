# World Intelligence Layer — Lộ trình V1

## Nguyên tắc triển khai

Làm theo lát cắt có thể kiểm chứng. Không mở rộng nguồn dữ liệu trước khi chứng minh collector, provenance, freshness và báo cáo hoạt động đúng. Không thay đổi Focus Universe.

## Phase 0 — Contract & baseline

- [x] Chốt charter và kiến trúc WIL.
- [x] Khóa Focus Universe 23 mã và 3 reference indicators.
- [x] Định nghĩa event contract.
- [x] Kiểm kê sơ bộ các module và nguồn dữ liệu hiện hữu.
- [x] Định nghĩa Source Registry.
- [x] Viết automated tests cho universe và event schema.

**Cổng nghiệm thu:** 23/23 mã đúng; 20 cổ phiếu + 3 crypto; 3 chỉ báo tham chiếu tách riêng; không có mã tự thêm.

## Phase 1 — Data Integration

- [x] Đọc và lập inventory Global Credit OS / Credit Cycle.
- [x] Đọc GCI: Focus Universe, asset profiles, SEC/Company Facts status, ETFIQ, 13F và strategic alerts.
- [x] Đọc trạng thái dữ liệu Đài Quan Trắc.
- [x] Đọc Knowledge OS và giữ đúng ranh giới source / author_claim / analysis / repo.
- [x] Tạo Source Registry, phân biệt active / partial / blocked / not integrated.
- [x] Tạo World State builder dùng snapshot hiện hữu, không tạo collector trùng lặp.
- [x] Thêm workflow chạy kiểm thử/build World State, event index, evidence packets, daily/weekly brief và Capital OS bridge.
- [x] Workflow scheduled/push commit toàn bộ `world-intelligence/state/` để giữ ledger, brief và các artifact sinh ra qua các lần runner chạy.
- [x] CI xanh: 10/10 tests; syntax check và toàn bộ builders chạy thành công trên GitHub Actions.
- [x] Runner đã sinh World State cho 23 tài sản/8 miền, event index, evidence packets, daily/weekly brief và Capital OS bridge.
- [ ] Nạp event inbox từ collector có provenance và xác minh dữ liệu live; lượt CI hiện tại không có event inbox nên 0/23 tài sản có event.
- [x] Bổ sung freshness policy theo từng nguồn và Source Health monitor cho snapshot macro, ETF, capital alerts, SEC/13F cùng các miền chưa tích hợp.
- [x] Đưa source-health summary và từng source check vào Capital OS Bridge để downstream nhìn thấy dữ liệu stale/blocked/missing.
- [x] Bổ sung contract test xác nhận các collector live có trạng thái unavailable rõ ràng và không tạo giá trị giả.
- [ ] Bổ sung kiểm thử freshness theo timestamp cố định và data-health integration tests.
- [ ] Xác minh SEC_USER_AGENT và chạy một lượt collector thật từ runner.
- [x] Bổ sung collector FRED public CSV cho Fed funds, CPI/PCE, lao động, Treasury curve, Fed balance sheet, USD và proxy năng lượng.
- [x] Bổ sung collector DefiLlama stablecoin supply và chain TVL; CoinGecko BTC/ETH/OKB market snapshot.
- [x] Bổ sung GDELT news discovery cho sáu miền; lưu riêng unverified leads, không tự động nâng thành event đã xác minh.
- [x] Bổ sung collector SEC ticker-to-CIK verification (cần `SEC_USER_AGENT`) và EIA electricity retail-sales API (cần `EIA_API_KEY`).
- [x] Bổ sung Dashboard V1 đọc World Brief, Source Health, World State và Focus Universe; sơ đồ mạng là minh họa, không giả lập dữ liệu địa lý.
- [ ] Hoàn thiện SEC Company Facts/filing extraction, EIA grid/ISO/interconnection coverage và dữ liệu bán dẫn HBM/capacity/order.
- [x] CI xác nhận 18/18 tests, static Pages build, 23-asset World State, 6/7 live source collectors và Source Health report trên PR runner.

**Cổng nghiệm thu:** mỗi miền có trạng thái coverage; mỗi snapshot có source/as-of/status; dữ liệu stale hoặc thiếu không được trình bày như live; Focus Universe khớp tuyệt đối.

## Phase 2 — World Event Engine

- [x] Chuẩn hóa event/observation bằng event contract + JSONL ingestion.
- [x] Khử trùng lặp theo event_id + canonical payload hash; cùng payload không ghi lặp.
- [x] Lưu append-only history; thay đổi payload tạo revision mới và supersedes_hash.
- [x] Entity resolution V1 cho ticker thuộc Focus Universe; entity ngoài universe dùng ID chuẩn hóa, chưa có issuer/CIK/protocol master registry.
- [x] Change detection V1 qua event revision và payload hash; chưa đánh giá độ mới về mặt ngữ nghĩa.
- [x] Contradiction candidate queue cho đánh giá impact trái chiều cùng entity/domain/event_type trong cửa sổ 45 ngày; luôn yêu cầu con người xem xét.

**Cổng nghiệm thu:** chạy lại cùng một payload không sinh event trùng; revision tạo version mới; không ghi đè lịch sử. Ingestion, revision, Focus ticker resolution, event change detection và contradiction candidate queue đã có implementation; automated tests được bổ sung để kiểm tra dedup, revision và đối chiếu.

## Phase 3 — Intelligence Synthesis

- [x] Tạo evidence packet theo từng tài sản trong Focus Universe; asset không có event được ghi rõ là chưa có event đủ điều kiện, không phải không có rủi ro.
- [x] Event contract hỗ trợ causal_chain với stance riêng cho từng cạnh; packet giữ quan hệ entity và cơ chế được khai báo.
- [x] Tách FACT / INTERPRETATION / HYPOTHESIS trong event và packet.
- [x] Hỗ trợ counter_evidence và invalidation_conditions; packet đánh dấu thiếu thay vì tự bịa.
- [x] Giữ materiality và confidence thành hai trường riêng; không suy ra xác suất giá.
- [x] Giữ citation, published_at, observed_at, retrieved_at và quality trong evidence packet.
- [x] Xây deterministic Intelligence Brain: 23 asset assessments, explicit causal edges, cross-domain co-occurrence candidates, contradiction queue và evidence review queue.
- [x] Tách co-occurrence khỏi causation; mọi cạnh nhân quả giữ nguyên stance fact/interpretation/hypothesis từ event gốc.
- [x] Đưa trạng thái Brain, review queue và cross-domain candidates vào World Brief, Dashboard và Capital OS risk context.
- [ ] Kết nối LLM reviewer thật để đánh giá đa sự kiện và trả về structured claims; hiện workflow chỉ tạo review contract, chưa gọi model/API và không phát sinh chi phí API.

**Cổng nghiệm thu:** evidence packet và causal edges có schema; mọi event giữ citation và stance; causal synthesis đa sự kiện và kiểm định độc lập vẫn là phần còn lại.

## Phase 4 — Daily & Weekly Brief

- [x] Daily World Brief: tối đa 5 event đủ điều kiện trong 24 giờ, xếp theo materiality/confidence/time.
- [x] Gắn Intelligence Brain summary, số tài sản có bằng chứng và review queue vào JSON/Markdown brief.
- [x] Render báo cáo Markdown dễ đọc: `latest.md` và bản lưu theo ngày, kèm evidence, counter-evidence, invalidation conditions, cảnh báo và bảng tác động 23 tài sản.
- [x] Focus Universe impact map: 23 tài sản; ghi event liên kết và số lượng theo từng mã.
- [x] Weekly summary: cửa sổ 7 ngày và evidence packets liên quan.
- [x] Data warnings cho ledger trống, freshness và thiếu counter-evidence.
- [ ] Material alerts có dedup nâng cao và cross-source corroboration rules.
- [ ] Data health panel đầy đủ theo từng collector, provider và latency.

**Cổng nghiệm thu:** Daily/Weekly brief V1 đã có generator; cần có collector thật, cross-source corroboration, data-health telemetry và kiểm thử trên dữ liệu live trước khi coi là production.

## Phase 5 — Capital OS integration

- [x] Tạo Capital OS bridge contract với research_candidates, risk_context và data_health.
- [x] Export research candidates có điều kiện lọc quality/materiality/confidence/freshness; không tự sinh candidate khi thiếu evidence.
- [x] Đóng cứng execution_allowed=false và portfolio_mutation_allowed=false.
- [x] Đưa Brain status, review backlog và cross-domain co-occurrences vào riskContext của Capital OS Bridge (read-only).
- [ ] Gắn consumer adapter thật vào Alpha Factory / Opportunity Bus / Risk Engine / Capital Allocator sau khi xác nhận interface của từng module.
- [ ] Capital Allocator chỉ nhận dữ liệu qua risk gate hiện hữu; không ghi đè rule phân bổ vốn.
- [x] Không kết nối execution trong WIL V1.

**Cổng nghiệm thu:** research bridge V1 đã có schema và exporter; adapter consumer thực tế chưa nối vì chưa xác minh được interface các module ở nhánh chính. Execution và portfolio mutation bị khóa.

## V1 Definition of Done

- 6 miền được biểu diễn trong world-state, kể cả miền chưa có nguồn live phải ghi rõ.
- 23 tài sản đúng theo config; crypto observation-only.
- Mỗi event có nguồn, thời điểm, quality và entity.
- Daily brief có bằng chứng, phản chứng và điều cần theo dõi.
- Không có dữ liệu giả khi provider lỗi.
- Có kiểm thử schema, universe, dedup và freshness.
- Dashboard không báo “live” khi snapshot stale.
- Không có execution/trade action từ WIL.
