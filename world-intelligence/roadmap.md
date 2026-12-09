# World Intelligence Layer — Lộ trình V1

## Nguyên tắc triển khai

Làm theo lát cắt có thể kiểm chứng. Không mở rộng nguồn dữ liệu trước khi chứng minh collector, provenance, freshness và báo cáo hoạt động đúng. Không thay đổi Focus Universe.

## Phase 0 — Contract & baseline

- [x] Chốt charter và kiến trúc WIL.
- [x] Khóa Focus Universe 23 mã và 3 reference indicators.
- [x] Định nghĩa event contract.
- [ ] Kiểm kê nguồn hiện có theo trạng thái active / blocked / stale / partial.
- [ ] Viết validator cho universe và event schema.

**Cổng nghiệm thu:** 23/23 mã đúng; 20 cổ phiếu + 3 crypto; 3 chỉ báo tham chiếu tách riêng; không có mã tự thêm.

## Phase 1 — Reuse existing intelligence

- [ ] Đọc và chuẩn hóa đầu ra Global Credit OS.
- [ ] Đọc GCI: SEC filings/XBRL, ETFIQ daily flows, SEC 13F, asset profiles, strategic alerts.
- [ ] Đọc trạng thái nguồn từ Dai Quan Trac.
- [ ] Đọc Knowledge OS concepts/relations và giữ đúng stance labels.
- [ ] Sinh một world-state snapshot duy nhất, không tạo collector trùng lặp.

**Cổng nghiệm thu:** mỗi field có source, as-of và quality; dữ liệu stale không được trình bày như live; không diễn giải 13F/ETF sai bản chất.

## Phase 2 — World Event Engine

- [ ] Chuẩn hóa event/observation.
- [ ] Khử trùng lặp theo source ID + entity + event date + content hash.
- [ ] Lưu append-only history.
- [ ] Entity resolution theo ticker/CIK/issuer/protocol/chain.
- [ ] Change detection so với baseline.
- [ ] Contradiction queue khi nguồn xung đột.

**Cổng nghiệm thu:** chạy lại cùng một payload không sinh event trùng; revision tạo version mới; không ghi đè lịch sử.

## Phase 3 — Intelligence Synthesis

- [ ] Tạo evidence packet có giới hạn theo chủ đề/tài sản.
- [ ] Sinh impact chain: macro -> industry -> company -> asset.
- [ ] Tách FACT / INTERPRETATION / HYPOTHESIS.
- [ ] Bắt buộc có counter-evidence và invalidation conditions.
- [ ] Chấm materiality/confidence/relevance riêng biệt, không gộp thành xác suất giá.
- [ ] Kiểm tra citation và ngày dữ liệu trước khi xuất báo cáo.

**Cổng nghiệm thu:** không có con số/nguồn không truy xuất; mọi kết luận trọng yếu có bằng chứng; suy luận thiếu căn cứ được gắn nhãn hypothesis.

## Phase 4 — Daily & Weekly Brief

- [ ] Daily World Brief: tối đa 5 thay đổi quan trọng.
- [ ] Focus Universe impact map.
- [ ] Weekly Strategic Report.
- [ ] Material alerts có dedup và cross-source rules.
- [ ] Data health panel: nguồn lỗi, độ trễ, độ phủ.

**Cổng nghiệm thu:** báo cáo trả lời “điều gì thay đổi, vì sao quan trọng, ảnh hưởng tới ai, điều gì có thể làm nhận định sai, cần theo dõi gì tiếp”.

## Phase 5 — Capital OS integration

- [ ] Cung cấp event/thesis feeds cho Alpha Factory.
- [ ] Đẩy opportunity candidates vào Opportunity Bus, chưa tự tạo lệnh.
- [ ] Risk Engine nhận confidence, horizon, counter-evidence và data quality.
- [ ] Capital Allocator chỉ dùng dữ liệu đã qua kiểm tra và các quy tắc riêng.
- [ ] Không kết nối execution trong WIL V1.

**Cổng nghiệm thu:** WIL có thể tạo research candidate nhưng không thể tự đặt lệnh hoặc thay đổi danh mục.

## Việc cần xử lý từ hệ hiện tại

1. **SEC collector:** README GCI ghi nhận trạng thái 403/awaiting `SEC_USER_AGENT`; cần cấu hình User-Agent hợp lệ và kiểm tra request thật từ Actions trước khi coi filings/XBRL là fresh.
2. **13F:** collector có thể đọc bộ dữ liệu chính thức, nhưng phải giữ nhãn delayed snapshot; không suy ra ngày giao dịch, short position hoặc hedge.
3. **ETF flows:** ETFIQ daily fund-level net creations/redemptions có coverage một phần; phải giữ attribution, as-of date và coverage.
4. **Macro:** tái sử dụng Global Credit OS và FRED/ALFRED; không tạo bản macro thứ hai có định nghĩa khác.
5. **Equities realtime:** TradingView widget không phải API dữ liệu có thể tự lưu trữ; cần license/provider phù hợp trước khi xây stock-price backend.
6. **Crypto:** Binance Spot hiện chỉ là phạm vi sàn/cặp được hỗ trợ, không phải dòng vốn ròng toàn thị trường.

## V1 Definition of Done

- 6 miền được biểu diễn trong world-state, kể cả miền chưa có nguồn live phải ghi rõ.
- 23 tài sản đúng theo config; crypto observation-only.
- Mỗi event có nguồn, thời điểm, quality và entity.
- Daily brief có bằng chứng, phản chứng và điều cần theo dõi.
- Không có dữ liệu giả khi provider lỗi.
- Có kiểm thử schema, universe, dedup và freshness.
- Dashboard không báo “live” khi snapshot stale.
- Không có execution/trade action từ WIL.
