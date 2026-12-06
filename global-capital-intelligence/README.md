# Global Capital Intelligence — Market Data Engine

## Data pipeline hiện tại
- **Crypto live board:** Binance Spot public REST snapshot mỗi 60 giây + WebSocket ticker stream cho các cặp đang theo dõi (tick cập nhật theo luồng sàn, thường khoảng 1 giây), không cần API key.
- **History:** Binance Spot Klines khi chọn một tài sản, các khung 1D / 7D / 30D.
- **Equities:** TradingView Symbol Info widget + link OPEN CHART. Data level phụ thuộc quyền dữ liệu từng sàn/TradingView.
- **Flow proxy:** Binance taker-buy quote volume trừ phần còn lại; không đồng nghĩa dòng vốn ròng toàn thị trường.
- **Breadth:** số cặp tăng/giảm trong universe có dữ liệu.
- **Relative strength:** bình quân hiệu suất 24h của các cặp crypto đang có dữ liệu.
- **GCI score:** thang 0–100 gồm Trend 25%, Momentum 25%, Volume tương đối 20%, Buyer pressure 15%, Liquidity 15%. Đây là bộ lọc quan sát kỹ thuật ngắn hạn, không phải dự báo/khuyến nghị.
- **Watchlist:** lưu local trên trình duyệt; CSV và copy symbols giữ nguyên.

## Nguồn và giới hạn
- Binance Spot public market endpoints: `/api/v3/ticker/24hr`, `/api/v3/klines`. Chỉ phản ánh thanh khoản/cặp trên Binance Spot; cặp không tồn tại hoặc đã delist sẽ không có dữ liệu.
- TradingView widgets không phải API giá cho phép tự lưu trữ. Widget có branding và dữ liệu theo quyền dữ liệu của từng exchange; nâng cấp TradingView account không làm dữ liệu nhúng thành realtime.
- Volume, buyer pressure và breadth là proxy giao dịch; không gọi là ETF flows, on-chain net flows hay institutional flows.
- Stock API riêng chưa bật. Twelve Data Basic công bố real-time US equities nhưng gắn giới hạn “internal non-display usage”; trước khi hiển thị dữ liệu cổ phiếu qua API riêng cần kiểm tra license/display rights phù hợp. Không đưa API key vào browser.
- Nếu muốn snapshot server-side, cần GitHub Actions/backend và provider key được thêm vào GitHub Secrets bởi chủ repository.

## Thực hành
- WebSocket crypto: chỉ subscribe các cặp trong universe; REST snapshot/flow metrics refresh 60 giây (throttled); lịch sử tải theo yêu cầu.
- Historical klines: tải khi người dùng chọn tài sản/khung thời gian.
- Cache service worker chỉ cache app shell, không cache phản hồi thị trường như thể đó là live.
- Không có dữ liệu: hiển thị trạng thái lỗi hoặc thiếu cặp, không tự điền giá giả.

## Roadmap tiếp
1. Xác minh mapping của từng symbol với exchange/provider ID.
2. Thêm provider cổ phiếu có quyền hiển thị phù hợp (có thể Twelve Data Grow trở lên tùy license/điều khoản).
3. Lưu snapshots OHLCV và trạng thái provider phía server.
4. Tách module ETF flows, on-chain flows và macro liquidity khi có nguồn xác minh.
5. Alert engine cho ngưỡng giá, biến động, volume anomaly và scoring.

## Kiểm thử
```bash
node scripts/check-gci.mjs
node --check global-capital-intelligence/assets/js/app.js
node scripts/build-dist.mjs
```

## Capital Flow Intelligence (đang triển khai)
- Daily GitHub Actions collector lấy SEC submissions và Company Facts cho 20 cổ phiếu trong Focus Universe.
- Filing feed phát hiện 8-K, 10-Q, 10-K, Form 4, 20-F và 6-K; Form 4 mới là filing alert, chưa được diễn giải thành giao dịch insider mua/bán cho tới khi đọc transaction code và footnotes.
- XBRL snapshot giữ tag, form, ngày nộp, kỳ kết thúc và giá trị nguồn; không gộp các kỳ YTD thành quarterly run-rate.
- 13F: dùng bộ dữ liệu SEC công bố theo quý; đây là ảnh chụp sở hữu có độ trễ, không phải realtime. Dataset catalog đã được liên kết, parser holdings chưa bật.
- ETF flows: chưa có provider flow đã được cấp quyền; không dùng thay đổi AUM đơn thuần làm net flow. Cần tách creations/redemptions khỏi biến động giá.
- CFTC COT và FRED được ghi là nguồn positioning/macro riêng; không coi chúng là stock/ETF flows. Global Credit OS hiện có tiếp tục là nguồn macro.
- Actor lens: central banks, government/regulators, institutional funds, corporations và strategic suppliers/customers. Chỉ phát tín hiệu ý đồ khi có nhiều bằng chứng độc lập theo chuỗi Narrative → Commitment → Action → Outcome.

## Asset profiles & valuation
- assets/data/asset-profiles.json chứa 23 hồ sơ cấu trúc: vai trò, phương pháp định giá phù hợp, metrics, risks, catalysts và câu hỏi bác bỏ luận điểm.
- Đây là research checklist, không tự điền dữ liệu tài chính chưa xác minh.
- Valuation/DCA Engine nhận giá và fair-value scenarios do người dùng nhập, tính weighted fair value, upside/downside, margin of safety, entry threshold và lịch chia ngân sách.
- Crypto là OBSERVATION ONLY; không được đưa vào kế hoạch DCA.
- Các giả định định giá được lưu trong localStorage của trình duyệt hiện tại, không đồng bộ lên server.

## SEC data limitations
- SEC submissions và Company Facts được lấy server-side qua GitHub Actions; SEC data.sec.gov không hỗ trợ CORS cho truy cập browser trực tiếp.
- Form 4 cần parse transaction code/footnotes trước khi gắn nhãn giao dịch. 13F dataset được công bố hàng quý và có độ trễ; chưa thể suy ra thời điểm giao dịch/hedges.
- ETF net flow chưa được tích hợp do chưa chọn provider có dữ liệu creations/redemptions đáng tin cậy và quyền sử dụng phù hợp.
- Không phát cảnh báo chiến lược chỉ từ một filing hoặc một chỉ báo đơn lẻ.


## SEC collector access gate (current operational status)
- GitHub Actions received HTTP 403 from `data.sec.gov` when attempting submissions for the 20 tracked issuers. Pinning CIKs resolved ticker mapping but did not resolve SEC access.
- The current snapshot is explicitly marked `awaiting_sec_user_agent`; no company filings or XBRL facts are claimed as freshly retrieved.
- The weekday schedule is paused to prevent repeated empty refresh attempts. Manual `workflow_dispatch` remains available.
- To enable a real refresh, add a repository Actions secret named `SEC_USER_AGENT` containing an identifying application name and a monitored contact email, then run the workflow manually. SEC access may still need to be verified from the runner after this is configured.
- The collector preserves the existing snapshot when the secret is absent. A successful CI or Pages deployment is not evidence of a successful SEC data refresh.
- Form 4 interpretation, 13F holdings ingestion and ETF creations/redemptions remain separate unfinished data tasks; their source references and limitations are shown rather than synthetic numbers.


## ETF flow intelligence
- Daily ETF fund-level net creations/redemptions are sourced from ETFIQ's open JSON feed. The computed flow fields are free to use with attribution to ETFIQ and an as-of date; issuer-owned source data remains subject to its owner's terms.
- The collector stores only a curated set of sector/theme proxies relevant to the fixed Focus Universe. It does not add ETFs to the 23-asset investment universe.
- A selected ETF's flow is not a direct flow into every stock it holds and does not identify the ultimate investor. Leveraged/inverse ETFs are labelled tactical instruments and must not be read as long-term institutional conviction.
- Coverage is partial: daily-flow funds only; funds with monthly-only reporting or no daily share-count feed are not included in the daily total.
- Refresh is independent of SEC_USER_AGENT and runs via a separate GitHub Actions workflow. Snapshots carry provider, as-of date, coverage and attribution.
- Source/method: https://etfiq.com/data/ and https://etfiq.com/methodology/flows


## Institutional holdings — SEC Form 13F
- A quarterly collector reads the SEC's official flattened Form 13F datasets (SUBMISSION, COVERPAGE, INFOTABLE) and compares the latest two available report periods for the fixed 20-stock universe.
- Position changes are computed from reported share counts, while reported market value is displayed separately because market-price movement changes value without a change in shares.
- The parser handles restatement amendments as replacements and new-holdings amendments as additions; notice-only filings are not treated as full holdings.
- Issuer-name aliases are curated for the 20 stock tickers. Ambiguous or unmatched names are not silently guessed. The CUSIP and original filing URL remain available for audit.
- 13F is a delayed snapshot, generally due within 45 days after quarter end; it excludes short positions and does not reveal the manager's full hedges or exact trade dates. Review the original SEC filing before interpreting a position.
- SEC User-Agent secret is required to download the official datasets from GitHub Actions. Workflow supports manual dispatch and quarterly refresh.
- Source: https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets and https://www.sec.gov/files/form_13f_readme.pdf


## Strategic alert engine and Telegram
- The alert evaluator reads SEC company filings/fundamentals, 13F share-count changes and ETFIQ daily flows.
- A cross-source alert requires at least two independent lanes. 13F position changes are delayed quarterly snapshots; ETF flows are daily fund-level proxies. Their different time bases are shown in every alert and do not prove a manager's intention.
- Single-source large ETF flow changes remain watch items, not confirmed strategic signals.
- Telegram delivery requires repository Actions secrets `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`; the system deduplicates sent signal signatures. If secrets are absent, it records `awaiting_telegram_secrets` and does not fail or send fabricated messages.
- Thresholds are explicit in the evaluator and are meant to reduce noise, not guarantee detection of every event. No trade execution is connected.


## Deployment propagation
- Data collector workflows run with GitHub Actions' token, so their own data commits do not reliably trigger a second push workflow.
- The Pages workflow therefore listens for successful completion of the SEC refresh, 13F, ETF flow and strategic alert workflows, then rebuilds and deploys the current main branch.
- A collector's green status means its job completed; each source's own data status and as-of timestamp still determine whether fresh data was actually obtained.


## Corporate-action normalization and alert policy
- 13F quarter-to-quarter share comparisons normalize disclosed stock splits effective between report dates. KLA (KLAC)'s 10-for-1 split effective 2026-06-12 is recorded with its SEC filing source; prior-quarter shares are adjusted to the current-quarter basis.
- Managers who held a Focus Universe stock in the prior report but no longer report it in the current filing are represented as exited reported positions, rather than silently omitted.
- Sector ETF flows are contextual theme evidence only. They do not confirm a particular company's institutional accumulation and cannot alone trigger Telegram.
- Telegram delivery errors are persisted in the alert snapshot. A separate manual Telegram connection-test workflow validates the destination without waiting for an investment signal.
