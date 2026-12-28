# Phase 27 — Smart Inventory & Stock Management

## 27A: review-only workflow and ledger prototype

The business has exact variant keys [product ID, brand, size, occurrence, unit] in its private purchase-rate system. Registered order item payloads contain the original identifiers; signed Orders detail alone does not include product IDs or occurrence. Financial Manager already reads the exact registered lines from a bound private Orders source and validates completed state and completion time. This means a future isolated inventory bridge can reuse the same identity and verification approach without changing Product Editor, order registration or fulfilment. Historical buying rates are not inventory counts or actual stock-lot costs.

The preview at /inventory.html is fictional, in memory only, with no network calls and no persistence. Production and other hosts show a disabled page. No dashboard navigation, server endpoint, credentials, data file, or production settings are added. Do not merge the review-only PR yet; owner review should inform the production implementation.

### Review checklist

- Distinguish product variants with the same product ID and different brands. Search by name, brand, size.
- Count physical stock once; unknown stays unknown until counted, including zero only after an explicit count.
- Receive actual stock, record an unbilled counter sale, adjust minimum quantity, see alert list.
- Complete sample order once and repeat it: stock cannot deduct twice. Multiple lines of the same variant are aggregated.
- Negative recorded balances are discrepancies needing a physical count, not silently clamped to zero.
- Reset samples to start again. No real orders, catalogue or spreadsheet are read or changed.
- Preview amounts are integer thousandths of the catalogue unit, while existing order quantities are integer catalogue units. Pieces/boxes require whole units; meter/kg/litre may use up to three decimal places. No automatic unit conversion (box/piece, pipe length, etc.).

## Planned production stages (not implemented or activated)

**27B — Private inventory ledger.** Use one new private sheet and isolated Apps Script, with a dedicated key, signed owner-only Netlify read/write bridge, append-only events, stable unique event IDs, strict catalogue variant verification, optimistic revision plus lock, safe replay, read-only source binding, no public product availability claims. Opening counts are explicit physical counts (actual zero allowed, unknown never assumed). Count only the variants ready to manage; leave others untracked. Quick intake and threshold entry should accept optional private supplier/invoice reference; do not require daily expense-style forms. Add efficient mobile bulk counts/purchases, confirmation and immutable correction history. Supplier/purchase records should be a natural part of stock receipt, not duplicated typing. No new commercial services.

**27C — Automated order deductions and offline reconciliation.** Read production Estimate Register/Order Activity through dedicated read-only binding. Only COMPLETED orders (including existing shop-mode bills) are eligible; do not decrement on unconfirmed/confirmed/cancelled. Use stable immutable order ID/line identity and order fingerprint, reject ambiguous/exact mismatch to a review queue, aggregate duplicate lines, commit an entire order atomically and idempotently. Do not deduct a manually recorded sale again. The owner must explicitly choose the unbilled-counter-sale action only for sales which will not enter the normal billing system. For an offline sale that will later be billed, use that bill instead of manually recording the stock movement. Returns require reviewed physical return-in/correction events; money refunds alone do not prove goods were received.

Critical: opening or reconciliation counts require a reliable cutover/watermark; the physical count represents goods present at that time, not earlier historical sales. Drain/inspect pending completions before counting and persist a verified cutoff including ties at the timestamp (preview uses simple date cutoff solely for demonstration). An order already physically reflected in the count must not be deducted again. Orders with unknown variants/baselines require review, and late or ambiguous events must be quarantined, not guessed. Schedule bounded replay with backfill from cutoff, per-order idempotency, kill switch and source read-only guarantees. Handle partial failures and concurrency via atomic ledger append. No changes to existing order state machine, financial calculations or catalogue pricing. Test in isolated fixtures first and enable only after owner checks real opening counts, with no fictional production transactions.

**27D — Analytics and purchasing.** Low-stock recommendations from minimum stock and recorded demand; differentiate low/out/unknown/negative/recount. Supplier history and purchase list per receipt, product/variant movement and completed-sales trends. Slow-moving labels require enough post-baseline observation and verified coverage; no false recommendations from unknown counts or unrecorded sales. Financial cost-of-goods integration deferred until accurate actual-stock evidence and an explicitly reviewed costing method.

## Limitations and rollback

No system can accurately track offline stock if neither a bill nor a stock movement is recorded. Do not show precise customer stock availability until online/offline coverage is trustworthy; reconcile periodically. Preview uses local fixture event IDs, cutoff and catalogue list; it is not a production-security implementation, supplier database, automated trigger or persistent ledger. No service charges or API usage added. Close the review PR or remove the preview files to roll back; no external system changes.
