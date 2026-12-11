# World Intelligence Layer (WIL) — Capital OS

**Trạng thái:** Kiến trúc V1 / Phase 1 Data Integration  
**Mục tiêu:** biến dữ liệu kinh tế, công nghệ, năng lượng, bán dẫn, tài chính và crypto thành một bức tranh thế giới có bằng chứng, có lịch sử thay đổi và có liên hệ trực tiếp với Focus Universe cố định của Capital OS.

## Nguyên tắc cốt lõi

WIL không cố lưu mọi thứ trên Internet. WIL chỉ lưu:
1. **Quan sát có nguồn:** dữ liệu/sự kiện gốc, thời điểm, đơn vị, nguồn và dấu vân tay.
2. **Thay đổi có ý nghĩa:** điều gì mới so với trạng thái trước.
3. **Quan hệ có căn cứ:** sự kiện nào tác động tới ngành, chuỗi cung ứng hoặc tài sản nào.
4. **Luận điểm có thể bác bỏ:** bằng chứng ủng hộ, bằng chứng phản bác, độ tin cậy, thời hạn và điều kiện vô hiệu.
5. **Báo cáo hành động được:** điều cần biết, điều cần kiểm tra tiếp, không tự động ra lệnh giao dịch.

## Phase 1 — Data Integration

WIL tái sử dụng các nguồn hiện hữu, không tạo collector trùng lặp:
- `global-capital-intelligence/`: Focus Universe, asset profiles, SEC/Company Facts pipeline, ETFIQ flows, 13F, capital alerts và Binance Spot observations.
- `global-capital-intelligence/credit-cycle/`: 29 chuỗi macro từ FRED graph CSV (OECD series), giữ ngày quan sát theo từng chuỗi.
- `dai-quan-trac/`: nguồn bối cảnh địa chính trị hiện hữu; không tự suy rộng phạm vi của cung này thành toàn cầu.
- `knowledge-os/`: khái niệm, quan hệ, bridge và nguyên tắc phân biệt source / author_claim / analysis / repo.

### Kết quả kiểm kê ban đầu

- Focus Universe GCI khớp 23/23 tài sản WIL; 3 reference indicators được giữ riêng.
- Macro: 29/29 chuỗi trong snapshot Credit Cycle có trạng thái thành công; đây là độ phủ hiện tại, không đồng nghĩa toàn bộ macro.
- ETFIQ: dữ liệu daily flow có 24 quỹ khớp trong snapshot kiểm tra; coverage vẫn partial và phải hiển thị danh sách mã thiếu.
- SEC: README GCI ghi access gate `awaiting_sec_user_agent` sau HTTP 403. Lane metadata `pipeline_on_merge` không được coi là bằng chứng SEC đã refresh thành công. Cần secret và xác minh request từ runner.
- 13F: dữ liệu snapshot theo quý, có độ trễ; không suy ra ngày giao dịch, short hoặc hedges.
- Energy: có CEG/VST/GEV trong universe nhưng chưa có integrated power/grid/generation dataset.
- Semiconductor: có 8 tài sản và ETF theme context nhưng chưa có integrated HBM/capacity/packaging/equipment-order dataset.
- Crypto: market observations giới hạn trong Binance Spot scope; chưa có comprehensive on-chain/stablecoin/DEX flow layer.
- Geopolitics: tái sử dụng Dai Quan Trắc theo đúng phạm vi nguồn và lăng kính của nó.
- Knowledge: tái sử dụng Knowledge OS; không nhập nhằng dữ kiện nguồn với phân tích.

### World Event Engine — V1 ingestion contract

Collector hoặc analyst có thể đưa event đã chuẩn hóa vào `world-intelligence/inbox/*.jsonl` (mỗi dòng là một event theo `schemas/event.schema.json`).

```bash
node world-intelligence/scripts/ingest-events.mjs
```

Engine kiểm tra provenance, stance, entity, evidence và freshness; lưu revision vào append-only ledger `world-intelligence/state/events.jsonl`. Cùng một `event_id` và payload không bị ghi lặp; payload thay đổi tạo revision mới có `supersedes_hash`, không ghi đè lịch sử. Không có inbox thì engine không làm thay đổi ledger.



Sau ingestion, workflow tạo entity index, contradiction candidate queue và evidence packets cho toàn bộ 23 tài sản. Các đánh giá impact trái chiều chỉ được đưa vào hàng đợi kiểm tra, không tự động kết luận nguồn nào sai. Evidence packet giữ nguyên citation, stance, freshness, phản chứng và điều kiện vô hiệu nếu nguồn cung cấp; phần thiếu được ghi rõ.

### World Brief V1

Workflow tạo `world-intelligence/state/briefs/latest.json` và bản lưu theo ngày. Daily brief giới hạn tối đa 5 event trong 24 giờ; weekly brief tổng hợp 7 ngày và impact map cho 23 tài sản. Xếp hạng theo materiality, confidence và publication time; không suy ra xác suất giá. Nếu ledger không có event đủ điều kiện, báo cáo nói rõ chưa có bằng chứng mới từ dữ liệu đã ingest, không kết luận thế giới không có thay đổi.

### Source Health & Freshness Monitor V1

Workflow tạo `world-intelligence/state/source-health.json`, theo dõi snapshot tuổi dữ liệu và tình trạng tích hợp cho macro, ETF flows, capital alerts, SEC/13F, energy, semiconductor và crypto on-chain. Ngưỡng tuổi snapshot được định nghĩa riêng trong `config/freshness-policy.json`; đây là guardrail vận hành, không phải cam kết SLA của provider. Báo cáo phân biệt `fresh`, `stale`, `blocked`, `not_integrated` và `delayed_by_design`; không coi workflow xanh là bằng chứng dữ liệu mới, cũng không biến dữ liệu thiếu thành số 0. Capital OS Bridge mang theo summary và từng source check để Risk Engine có thể đọc trạng thái nguồn.

### Intelligence Brain V1 — evidence-first synthesis

Chạy sau World State và Source Health:

```bash
node world-intelligence/scripts/build-intelligence-brain.mjs
```

Sinh `state/intelligence-brain.json` với 23 asset assessments, các causal edges được khai báo trực tiếp trong event, cross-domain co-occurrence candidates (chỉ là câu hỏi cần review), contradiction queue, review queue và source-health warnings. Không có event thì 23 mã vẫn xuất hiện với trạng thái `no_qualifying_event_in_ledger`.

Đây là deterministic preprocessor, chưa phải LLM reviewer. Workflow không gọi model API, không tạo chi phí API và không tự viết thesis. Trường `llmReviewContract` mô tả đầu ra cần có khi kết nối LLM hoặc analyst: claim, cơ chế, supporting evidence refs, phản chứng, giả định, điều kiện vô hiệu, confidence rationale và câu hỏi còn mở. Mọi kết luận do LLM tạo sau này phải qua citation/provenance validation và human review trước khi vào Event Ledger.

### Capital OS Bridge V1

Workflow xuất `world-intelligence/state/capital-os-bridge.json`. Chỉ event có evidence, chất lượng verified/partially_verified, freshness fresh/delayed, materiality từ 3 và confidence từ 0.6 mới được đưa vào `researchCandidates`. Output có `riskContext` và `dataHealth`; schema khóa `executionAllowed=false` và `portfolioMutationAllowed=false`. Đây là adapter contract/exporter, chưa tự nhận là đã nối consumer vào các module Capital OS hiện hữu.

### Lệnh tạo World State

```bash
node world-intelligence/scripts/build-world-state.mjs
```

Script kiểm tra Focus Universe WIL khớp chính xác GCI, xác thực các snapshot đầu vào và sinh:
`world-intelligence/state/world-state.json`.

Nếu universe lệch, snapshot thiếu cấu trúc hoặc macro source không đạt điều kiện, script dừng thay vì tạo trạng thái giả.

## Dashboard V1

Mở `site/index.html` (sau khi deploy: `/world-intelligence/site/`) hoặc `dashboard.html` để xem Focus Universe 23 tài sản, World Brief, tình trạng nguồn, các miền coverage và watch items. Dashboard đọc trực tiếp các artifact JSON đã được workflow tạo; nếu chưa có snapshot, giao diện hiển thị trạng thái chưa có dữ liệu thay vì tạo số liệu mẫu. Sơ đồ mạng lưới trong Dashboard là minh họa, không phải bản đồ địa lý có dữ liệu tọa độ.

### Secrets tùy chọn cho collector

- `SEC_USER_AGENT`: chuỗi nhận diện ứng dụng và email liên hệ theo chính sách SEC. Collector hiện xác minh endpoint ticker-to-CIK; chưa trích xuất Company Facts/filings.
- `EIA_API_KEY`: khóa EIA để lấy dữ liệu bán lẻ điện Hoa Kỳ theo tháng. Không có khóa thì lane được ghi unavailable, không tạo dữ liệu thay thế.

FRED graph CSV collector giữ từng series độc lập: một series lỗi không làm mất các series còn lại (cần tối thiểu 8/14 series thành công). GDELT DOC 2.0 thu thập news leads theo sáu miền macro, technology, energy, semiconductor, financial và crypto; đây chỉ là đầu mối chưa xác minh, không tự động đưa vào Event Ledger hoặc kết luận đầu tư. FRED graph CSV, DefiLlama và CoinGecko được gọi qua endpoint công khai; nhà cung cấp có thể giới hạn truy cập hoặc thay đổi chính sách. Mỗi lần chạy đều ghi status/error và thời điểm truy xuất.

## Tài liệu

- [Kiến trúc và luồng dữ liệu](architecture-v1.md)
- [Focus Universe cố định](config/focus-universe.json)
- [Source Registry](config/source-registry.json)
- [Event contract](schemas/event.schema.json)
- [Lộ trình triển khai](roadmap.md)


### Lưu trữ state trong GitHub Actions

Ở các lượt chạy theo lịch hoặc push lên `main`, workflow commit toàn bộ thư mục `world-intelligence/state/` (event ledger, entity/contradiction indexes, evidence packets, daily/weekly briefs, World State và Capital OS bridge), không chỉ riêng `world-state.json`. Pull request chỉ build và test, không ghi state vào nhánh.

### Báo cáo đọc trực tiếp

Sau khi tạo JSON brief, workflow chạy `render-world-brief.mjs` để tạo `world-intelligence/state/briefs/latest.md` và `world-brief-YYYY-MM-DD.md`. Báo cáo Markdown hiển thị kết luận điều hành, event 24 giờ/7 ngày, nguồn bằng chứng, phản chứng, điều kiện vô hiệu luận điểm, tác động tới đủ 23 mã và cảnh báo dữ liệu. Nếu ledger trống, báo cáo nói rõ giới hạn đó.


## Phase 4 — LLM Intelligence Reviewer, Thesis Registry & Capital OS Consumers

### LLM Intelligence Reviewer
Workflow chạy `scripts/run-llm-review.mjs` sau deterministic Brain. Nó chỉ gửi các event `verified` / `partially_verified` đã được ingest, kèm evidence, counter-evidence, causal chain và quality metadata. Model phải trả đủ 23 asset reviews; mọi event ID được kiểm tra lại với ledger. ID không tồn tại, verdict sai hoặc thiếu phản chứng sẽ làm job thất bại thay vì chấp nhận kết quả.

Để bật gọi model thật, thêm GitHub Actions secret `OPENAI_API_KEY`. Có thể đặt repository variable `OPENAI_MODEL` (mặc định `gpt-4.1-mini`) và `OPENAI_BASE_URL` nếu dùng endpoint tương thích OpenAI. Không có secret hoặc không có event đủ điều kiện thì artifact ghi rõ `skipped_*`; không tạo kết quả AI giả. API call có thể phát sinh chi phí theo nhà cung cấp.

### Thesis Registry
`scripts/build-thesis-registry.mjs` chuyển review có evidence refs thành thesis có ID ổn định, revision, trạng thái strengthening / weakening / rejected, assumptions, counter-evidence, invalidation conditions và confidence rationale. Lịch sử append-only ở `state/theses.jsonl`; bản mới nhất ở `state/thesis-registry.json`. Mọi thesis vẫn yêu cầu human review và không tự thành lệnh giao dịch.

### Capital OS Consumer / Risk Engine boundary
`scripts/run-existing-risk-engine.py` là adapter gọi trực tiếp `tu-cam-thanh-runtime/trader/risk.py` hiện hữu, không sửa module runtime. Nó chỉ đánh giá proposal đã được cung cấp rõ ràng trong `state/capital-os-risk-input.json`, kèm market state live, account/equity, ATR, thesis có SL/TP và risk config. Kết quả được ghi vào `state/capital-os-risk-decisions.json`.

**Giới hạn tương thích phải giữ rõ:** RiskEngine hiện hữu là trade-proposal gate cho runtime giao dịch/perpetual; nó không phải portfolio-level risk allocator. Focus Universe WIL có 20 cổ phiếu và BTC/ETH/OKB ở chế độ observation-only. Vì vậy `config/risk-engine-compatibility.json` hiện để `supportedAssets: []` và khóa BTC/ETH/OKB; không có tài sản WIL nào được tự ý chuyển thành lệnh. Các candidate thiếu proposal, live price, account context hoặc asset được cho phép sẽ bị chặn. Không được tự tạo SL/TP, ATR, equity hay trạng thái tài khoản từ LLM.

`scripts/build-capital-os-consumers.mjs` chỉ đưa candidate sang trạng thái risk-review-passed khi có strengthening thesis và risk decision có decisionId, timestamp, engine version. Dù qua RiskEngine, candidate vẫn là research-only; allocator eligibility và execution vẫn tắt, chờ một portfolio Risk Engine tương thích cùng quyết định phân bổ vốn riêng.

### Artifact đầu ra mới
- `state/llm-review.json`
- `state/theses.jsonl` và `state/thesis-registry.json`
- `state/capital-os-risk-decisions.json`
- `state/capital-os-consumers.json`

Nếu không có API key, event đã xác minh hoặc ngữ cảnh giao dịch hợp lệ, pipeline vẫn chạy kín vòng nhưng phải hiển thị trạng thái chờ/chặn chính xác. Đó là fail-closed có chủ đích, không phải lỗi cần che đi.
