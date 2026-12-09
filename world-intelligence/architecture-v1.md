# World Intelligence Layer — Kiến trúc V1

## 1. Nguyên tắc thiết kế

WIL phải trả lời được năm câu hỏi:
1. Thế giới đang ở trạng thái nào?
2. Điều gì đã thay đổi so với trạng thái trước?
3. Những thay đổi nào liên quan với nhau?
4. Dòng vốn/giá trị kinh tế đang hình thành ở đâu và ai có thể hưởng lợi?
5. Bằng chứng nào xác nhận hoặc bác bỏ luận điểm?

Không xây một “siêu AI” đọc mọi thứ trong một lượt. Xây pipeline có hợp đồng dữ liệu rõ ràng, sau đó dùng AI để diễn giải phần dữ liệu đã chuẩn hóa.

## 2. Sơ đồ logic

```text
OFFICIAL / LICENSED SOURCES
  ├─ Macro: FRED/ALFRED, Fed, Treasury, Global Credit OS
  ├─ Company: SEC EDGAR, company IR, earnings, XBRL
  ├─ ETF/Institutional: ETFIQ daily flows, SEC 13F
  ├─ Energy: EIA + company/regulator releases
  ├─ Semiconductor/AI: company filings, capex, orders, capacity disclosures
  ├─ Crypto: exchange market data, DeFiLlama, chain-native data
  └─ Geopolitics: Dai Quan Trac + primary-source verification
             |
             v
[1] CONNECTORS / COLLECTORS
  Fetch, rate-limit, retry, checkpoint, source status
             |
             v
[2] NORMALIZATION + PROVENANCE
  Units, timestamps, entity IDs, periods, source URL, raw hash
             |
             v
[3] EVENT & OBSERVATION STORE
  Append-only observations + deduplicated events
             |
             v
[4] ENTITY / KNOWLEDGE GRAPH
  Asset -> company -> supplier/customer -> industry -> macro driver
             |
             v
[5] CHANGE DETECTION
  New fact, revision, anomaly, trend break, contradiction
             |
             v
[6] INTELLIGENCE SYNTHESIS
  Evidence extraction -> impact chain -> counter-evidence -> confidence
             |
             v
[7] WORLD STATE + THESIS REGISTRY
  Current state, active thesis, invalidation conditions, history
             |
             v
[8] REPORTS / DASHBOARD / ALERTS
  Daily brief, weekly strategic report, material alerts
             |
             v
Capital OS consumers: Alpha Factory -> Opportunity Bus -> Risk Engine
-> Capital Allocator (no direct execution from WIL)
```

## 3. Các thành phần

### A. Source Registry
Mỗi nguồn có:
- `source_id`, chủ sở hữu, loại nguồn, URL/API, quyền sử dụng.
- Miền dữ liệu và entity coverage.
- Tần suất dự kiến, độ trễ, timezone, đơn vị.
- Phương thức xác thực và secret cần có.
- Trạng thái: active / degraded / blocked / stale / disabled.
- Quy tắc attribution và giới hạn diễn giải.

Nguồn ưu tiên theo thứ tự: dữ liệu gốc của cơ quan/đơn vị phát hành; hồ sơ doanh nghiệp; nhà cung cấp dữ liệu có quyền sử dụng; báo chí uy tín để phát hiện sự kiện; mạng xã hội chỉ là lead cần xác minh.

### B. Collector
Collector chỉ lấy dữ liệu, không kết luận. Mỗi lượt chạy phải ghi:
- thời gian bắt đầu/kết thúc;
- source và endpoint;
- số bản ghi lấy được;
- as-of / published-at;
- lỗi, retry, rate-limit;
- hash của payload;
- trạng thái hoàn chỉnh hay suy giảm.

Nếu nguồn lỗi, giữ snapshot tốt gần nhất và gắn cờ stale. Không thay dữ liệu thiếu bằng 0 hoặc dữ liệu tự tạo.

### C. Normalizer
Chuẩn hóa:
- timestamp UTC và timezone gốc;
- currency/unit và cách quy đổi;
- fiscal period so với calendar period;
- ticker, CIK, ISIN, CUSIP, chain ID, contract address;
- source publication time khác retrieval time;
- revised data phải giữ cả giá trị cũ và giá trị sửa.

Không gộp các đại lượng không tương đương. Ví dụ: ETF AUM change không đồng nghĩa net flow; 13F market value change không đồng nghĩa số cổ phiếu mua/bán; taker-buy pressure không phải net capital inflow.

### D. Event & Observation Store
Hai loại bản ghi:
- **Observation:** số liệu định lượng theo thời điểm/kỳ.
- **Event:** một sự kiện được công bố hoặc xảy ra, liên kết tới các observation và tài liệu gốc.

Lưu theo kiểu append-only. Bản ghi mới không ghi đè lịch sử. Có thể dùng JSON/JSONL trong V1 phù hợp mô hình GitHub Actions + static site hiện tại; chưa cần dựng database server.

### E. Entity & Knowledge Graph
Các node chính:
- Asset (23 mã cố định);
- Company / issuer;
- Industry / technology;
- Supplier / customer;
- Macro driver;
- Energy input / infrastructure;
- Government / regulator / central bank;
- Fund / ETF / institution;
- Protocol / chain / token.

Các cạnh phải có loại quan hệ, nguồn, thời gian hiệu lực và độ tin cậy. Phân biệt quan hệ được công bố (supplier contract) với quan hệ suy luận (có thể hưởng lợi từ nhu cầu ngành).

### F. Change Detection
Phát hiện:
- dữ liệu mới hoặc bị sửa;
- thay đổi vượt ngưỡng;
- lệch khỏi xu hướng nền;
- thay đổi trong hướng dẫn/CapEx/order/backlog;
- sự kiện có tác động lan truyền;
- xung đột giữa các nguồn.

Mỗi cảnh báo phải so sánh với baseline và ghi rõ baseline date. Một chỉ báo đơn lẻ chỉ tạo watch item, không tự động thành strategic signal.

### G. Intelligence Synthesis
LLM chỉ nhận gói dữ liệu có chọn lọc:
1. Sự kiện/observation mới.
2. Snapshot nền liên quan.
3. Hồ sơ entity và quan hệ.
4. Luận điểm đang hoạt động.
5. Bằng chứng ủng hộ và phản bác.

LLM tạo bản nháp có cấu trúc. Bộ kiểm tra xác minh citation, freshness, logic kỳ dữ liệu, trùng lặp và mâu thuẫn. Không cho LLM tự tạo con số hoặc URL.

### H. Thesis Registry
Mỗi luận điểm cần có:
- claim;
- mechanism / causal chain;
- horizon (short / medium / long);
- assets/sectors impacted;
- supporting evidence;
- counter-evidence;
- confidence và lý do;
- assumptions;
- leading indicators;
- invalidation conditions;
- owner/status/last reviewed.

Luận điểm không có điều kiện bác bỏ thì chưa được xem là luận điểm có thể kiểm chứng.

## 4. Sáu miền tình báo và nguồn ưu tiên

| Miền | Nguồn ưu tiên | Dữ liệu cần chuẩn hóa |
|---|---|---|
| Macro | FRED/ALFRED, Fed, Treasury, Global Credit OS | policy rates, CPI/PCE, jobs, GDP, yield curve, liquidity, credit |
| Technology | SEC filings, company IR, earnings transcripts/releases | CapEx, revenue mix, backlog, bookings, deployment, margins |
| Energy | EIA, DOE/FERC/ISO, company filings/IR | generation, demand, grid capacity, interconnection, power prices, fuel |
| Semiconductor | SEC/company IR, foundry/memory/equipment disclosures | wafer capacity, utilization, lead times, HBM, packaging, equipment orders |
| Financial | SEC EDGAR/XBRL, ETFIQ, SEC 13F, CFTC/FRED | revenue/earnings, ownership snapshots, creations/redemptions, credit |
| Crypto | exchange market data, DeFiLlama, chain-native sources | price/volume, stablecoin supply, TVL, fees, active addresses, flows where verifiable |

FRED API hỗ trợ truy vấn series và ALFRED vintage; SEC data.sec.gov cung cấp submissions/XBRL JSON nhưng cần tuân thủ User-Agent và giới hạn truy cập. Không coi nguồn nào là “toàn bộ thị trường”.

## 5. Focus Universe và độ sâu

- Giữ nguyên 23 mã trong `config/focus-universe.json`.
- 20 cổ phiếu là trọng tâm phân tích fundamentals/filings/flows.
- BTC, ETH, OKB là observation-only; không đưa vào DCA/portfolio allocation engine theo quy tắc hiện tại.
- US02Y, US05Y, XAUUSD là reference indicators, không nằm trong 23 tài sản.
- Global coverage dùng để phát hiện xu hướng mới; chỉ nâng độ sâu khi có đường tác động rõ tới Focus Universe hoặc thay đổi lớn về chế độ vĩ mô.

## 6. Ưu tiên và điểm tác động

Không dùng một “AI score” mơ hồ. Mỗi event có các trường riêng:
- relevance: liên quan trực tiếp/gián tiếp/không rõ tới Focus Universe;
- materiality: mức ảnh hưởng kinh tế;
- novelty: mới so với baseline;
- persistence: một lần hay thay đổi cấu trúc;
- confidence: chất lượng và độ độc lập của bằng chứng;
- horizon: ngày/tuần, quý, nhiều năm;
- direction: positive / negative / mixed / unknown.

Có thể xếp hàng ưu tiên bằng công thức minh bạch, nhưng phải hiển thị từng thành phần và không được gọi điểm đó là xác suất giá tăng/giảm.

## 7. Báo cáo

### Daily World Brief
1. Executive summary: tối đa 5 thay đổi quan trọng.
2. What changed: dữ kiện mới, as-of, nguồn.
3. Why it matters: chuỗi tác động.
4. Focus Universe impact: tài sản liên quan và cơ chế.
5. Counter-evidence: điều có thể làm nhận định sai.
6. What to watch: chỉ báo và ngày công bố tiếp theo.
7. Data quality: nguồn lỗi, dữ liệu cũ, độ phủ thiếu.

### Weekly Strategic Report
- thay đổi chế độ macro;
- dịch chuyển CapEx/đơn hàng/năng lực sản xuất;
- điểm nghẽn trong chuỗi giá trị;
- bằng chứng về dòng vốn;
- thesis mới / thesis được củng cố / thesis suy yếu / thesis bị bác bỏ;
- thay đổi định giá và rủi ro;
- việc cần nghiên cứu tuần sau.

### Material alert
Chỉ gửi khi:
- có ít nhất hai nguồn độc lập hoặc một nguồn gốc có tính quyết định;
- có liên hệ rõ tới Focus Universe;
- tác động đủ lớn và chưa được báo trước;
- dữ liệu còn mới;
- có giải thích và counter-evidence.

## 8. Kiểm soát chất lượng và an toàn

- Mọi claim quan trọng phải có citation tới nguồn gốc.
- Tách FACT / INTERPRETATION / HYPOTHESIS.
- Không dùng ngày lấy dữ liệu thay cho ngày dữ liệu có hiệu lực.
- Không suy ra ý định tổ chức từ một filing/flow đơn lẻ.
- Không diễn giải Form 4 nếu chưa parse transaction code và footnotes.
- 13F là snapshot trễ, không phải realtime; không tiết lộ short positions hoặc hedge.
- Nếu hai nguồn mâu thuẫn, hiển thị mâu thuẫn; không tự chọn một nguồn để làm đẹp câu chuyện.
- Nếu nguồn stale hoặc collector lỗi, giữ dữ liệu cũ nhưng gắn nhãn stale.
- AI không được quyền gửi lệnh giao dịch hoặc sửa Focus Universe.

## 9. Triển khai phù hợp repo hiện tại

V1 dùng Node.js scripts + GitHub Actions + JSON snapshots, cùng phong cách hiện có:
- collector chạy theo lịch hoặc workflow_dispatch;
- validator chạy trước khi sinh báo cáo;
- output static JSON để dashboard đọc;
- lịch sử append-only và Git history;
- secrets chỉ đặt trong GitHub Actions Secrets;
- build/deploy Pages theo workflow hiện tại.

Không đưa API keys vào browser, không tạo backend tốn phí trước khi chứng minh nhu cầu. Nếu sau này cần truy vấn lớn/streaming, tách ingestion service và database thành giai đoạn riêng.
