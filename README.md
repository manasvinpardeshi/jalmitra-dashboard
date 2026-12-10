#  JalMitra — Automated Tanker Pooling & IoT Flow Audit Grid

**JalMitra** coordinates neighboring housing societies across Pune & PCMC into shared water-tanker pools during municipal supply outages—combining a **15-minute WhatsApp dispatch cutoff** with **ESP32 + YF-DN40 inline flow telemetry** to eliminate half-empty truck waste and verify every liter delivered.

---

## Key Capabilities

* **Multi-Cluster Command Center:** Tracks cluster-level supply state across distinct Pune water jurisdictions—**Wakad (`CLUSTER#B4`, PCMC)**, **Baner (`CLUSTER#A2`, PMC)**, and **Hinjawadi Phase 1 (`CLUSTER#C1`, MIDC/PMRDA)**—using sump level gauges and multi-signal outage flags *(committee/operator trigger + sump drop-rate telemetry)*.
* **Cutoff-Based WhatsApp Demand Pooling:** Captures society opt-ins (`YES <liters>` / `NO`) inside a **15-minute WhatsApp polling window** after an outage is flagged. Consolidates partial society requests into full 10 kL / 20 kL tanker loads before dispatch cutoff—avoiding full-truck minimum charges for partial orders and stabilizing pricing *(e.g., ₹950/10 kL scheduled batch baseline vs. ₹1,350/10 kL emergency spot call; illustrative scenario rates)*.
* **Hardware-Verified Delivery & Dispute Flagging:** Streams cumulative and interval flow pulses from an **ESP32 + YF-DN40** inline turbine node into AWS Lambda/DynamoDB *(Wokwi hardware-in-the-loop / live replay in demo)*. Flags short-deliveries as `DISPUTED` and places vendor settlement on review hold rather than auto-releasing disputed funds.
* **Society Split-Invoice & Audit Export:** Generates itemized per-society settlement ledgers from recorded drop events with one-click **CSV** and **Print / PDF** export, locking finalized payout totals whenever a drop is `DISPUTED`.

---

## End-to-End Operational Timeline (How a Dispatch Wave Works)

1. **T + 0 min — Municipal Outage Detected (`POLLING` State):**
   * Expected morning municipal inflow fails to register on sump sensors, or a society committee member triggers an outage flag.
   * JalMitra broadcasts a WhatsApp alert to all societies in the cluster: *"Outage flagged in Wakad. Reply `YES <liters>` or `NO` before the 15-minute dispatch cutoff."*
2. **T + 0 to 15 min — Demand Aggregation Window:**
   * Societies reply with exact partial needs (e.g., Oakwood `10,000 L`, Greenview `8,000 L`, Metro `7,000 L`) while societies with healthy sumps reply `NO` (e.g., Sunshine at `75%`).
   * Potable and non-potable (flushing/STP) orders are segregated into separate pools so drinking water sumps are never cross-contaminated.
3. **T + 15 min — Hard Dispatch Cutoff (`EN_ROUTE` State):**
   * The WhatsApp order window locks (`COLLECTING → LOCKED → DISPATCHED`) so an active truck route is never mutated mid-transit. Late replies automatically roll into the next dispatch wave.
   * Aggregated demand (`25,000 L`) is assigned to a single contracted tanker (`MH-12-AB-1234`) on a multi-stop route.
4. **T + 45 min — Metered Unloading at Society Sumps (`UNLOADING` State):**
   * The tanker connects to each society's sump manifold through the **ESP32 + YF-DN40** flow meter.
   * Pulse gating ignores low-flow air-bubble chatter at the end of a tank drain, and idempotent `(drop_id, seq_no)` writes prevent duplicate counting during underground sump Wi-Fi drops.
5. **T + 60 min — Audit & Split Settlement (`VERIFIED` or `DISPUTED` State):**
   * **Clean Match (`VERIFIED`):** Measured liters match ordered volume; itemized WhatsApp receipts and CSV/PDF split invoices unlock for each society.
   * **Short-Delivery (`DISPUTED`):** If measured volume falls short of ordered volume (e.g., `-1,500 L` deficit), the drop is flagged `DISPUTED`, undelivered value is held back for review, and settlement totals remain locked until resolved.

---

## System Architecture

* **Frontend:** React 19, TypeScript, Vite (`ClusterMap`, `SplitInvoiceModal`, Live WhatsApp Stream)
* **Cloud Backend:** AWS Lambda Function URL + DynamoDB (`GET /state`, `POST /demo/trigger-cron`, `POST /demo/force-cutoff`, `POST /demo/simulate-unload`)
* **Edge Telemetry:** Wokwi Virtual ESP32 + YF-DN40 Hall-Effect Flow Sensor

---

## Local Setup & Demo Controls

```bash
npm install
npm run dev