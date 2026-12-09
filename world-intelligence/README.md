# World Intelligence Layer (WIL) — Capital OS

**Trạng thái:** Kiến trúc V1 / nhánh triển khai riêng  
**Mục tiêu:** biến dữ liệu kinh tế, công nghệ, năng lượng, bán dẫn, tài chính và crypto thành một bức tranh thế giới có bằng chứng, có lịch sử thay đổi và có liên hệ trực tiếp với Focus Universe cố định của Capital OS.

## Nguyên tắc cốt lõi

WIL không cố lưu mọi thứ trên Internet. WIL chỉ lưu:
1. **Quan sát có nguồn:** dữ liệu/sự kiện gốc, thời điểm, đơn vị, nguồn và dấu vân tay.
2. **Thay đổi có ý nghĩa:** điều gì mới so với trạng thái trước.
3. **Quan hệ có căn cứ:** sự kiện nào tác động tới ngành, chuỗi cung ứng hoặc tài sản nào.
4. **Luận điểm có thể bác bỏ:** bằng chứng ủng hộ, bằng chứng phản bác, độ tin cậy, thời hạn và điều kiện vô hiệu.
5. **Báo cáo hành động được:** điều cần biết, điều cần kiểm tra tiếp, không tự động ra lệnh giao dịch.

## Phạm vi

Sáu miền tình báo:
- Macro: Fed, ngân hàng trung ương, lạm phát, tăng trưởng, tín dụng, lợi suất, USD và thanh khoản.
- Technology: AI, cloud, data center, robotics, quantum và software.
- Energy: điện, lưới điện, generation, uranium, dầu/khí và hạ tầng năng lượng.
- Semiconductor: GPU/accelerators, foundry, memory/HBM, lithography, thiết bị và advanced packaging.
- Financial: filings, fundamentals, ETF creations/redemptions, 13F, tín dụng và institutional positioning.
- Crypto: BTC/ETH/OKB, stablecoins, DeFi, on-chain activity, exchange liquidity và tokenization.

**Ưu tiên:** Focus Universe cố định 23 tài sản. Không tự thêm, bỏ hoặc đổi mã. US02Y, US05Y và XAUUSD là chỉ báo tham chiếu, không phải tài sản thứ 24–26.

## Tích hợp với repo hiện tại

WIL là tầng điều phối và tổng hợp, không thay thế các hệ đang có:
- `global-capital-intelligence/`: dữ liệu thị trường, SEC/company facts, ETF flows, 13F, hồ sơ tài sản, strategic alerts.
- Global Credit OS: nguồn macro/credit hiện hữu.
- `dai-quan-trac/`: tín hiệu bối cảnh địa chính trị.
- `knowledge-os/`: khái niệm, quan hệ và quy tắc nguồn; giữ ranh giới source / author_claim / analysis / repo.
- Alpha Factory / Opportunity Bus / Risk Engine / Capital Allocator: nhận đầu ra có cấu trúc từ WIL; vẫn giữ quyền kiểm soát quyết định vốn.

## Đầu ra V1

1. `state/world-state.json` — trạng thái mới nhất theo sáu miền.
2. `events/events.jsonl` — nhật ký sự kiện đã chuẩn hóa, có nguồn.
3. `theses/active-theses.json` — luận điểm đang theo dõi và điều kiện bác bỏ.
4. `briefs/daily-brief.json` — báo cáo ngày có cấu trúc.
5. `briefs/weekly-strategy.json` — tổng hợp xu hướng dài hơn.
6. Dashboard đọc các snapshot tĩnh; dữ liệu thiếu/cũ phải được hiển thị rõ, không giả thành dữ liệu live.

## Không nằm trong V1

- Không tự động giao dịch hoặc ký giao dịch.
- Không dùng LLM thay thế phép tính định lượng.
- Không suy diễn ETF flow từ thay đổi AUM đơn thuần.
- Không coi 13F là dữ liệu realtime hoặc bằng chứng về ngày giao dịch/hedge.
- Không gộp tin đồn, ý kiến và dữ kiện đã xác minh thành một loại.
- Không thu thập vô hạn mọi tin tức; ưu tiên thay đổi có tác động tới Focus Universe.

## Tài liệu

- [Kiến trúc và luồng dữ liệu](architecture-v1.md)
- [Focus Universe cố định](config/focus-universe.json)
- [Event contract](schemas/event.schema.json)
- [Lộ trình triển khai](roadmap.md)
