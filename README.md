# 💧 JalMitra — Automated Tanker Pooling & IoT Flow Audit Grid

**JalMitra** coordinates neighboring housing societies across Pune & PCMC into automated bulk water-tanker pools during municipal pipeline outages, verified end-to-end with **ESP32 + YF-DN40 inline flow telemetry** and **WhatsApp coordination**.

---

## Key Capabilities

* **Multi-Cluster Command Center:** Real-time visibility across Pune residential clusters (`CLUSTER#B4` Wakad, `CLUSTER#A2` Baner, `CLUSTER#C1` Hinjawadi Phase 1) with live municipal mainline status and sump gauges.
* **Automated WhatsApp Demand Pooling:** Detects municipal supply cuts, collects society opt-ins (`YES <liters>` / `NO`) before cutoff, and dispatches a single bulk jumbo tanker (`₹950 / 10kL` bulk rate vs. `₹1,350 / 10kL` solo surge rate).
* **Hardware-Verified Delivery & Fraud Detection:** Streams live `L/min` pulses from an **ESP32 + YF-DN40 flow meter** into AWS Lambda/DynamoDB—automatically flagging short-deliveries (`DISPUTED` state) and withholding vendor payout for undelivered volume.
* **Society Split-Invoice & Audit Export:** Generates itemized per-society settlement ledgers with one-click **CSV download** and **Print / PDF receipt** export.

---

## Architecture

* **Frontend:** React 19, TypeScript, Vite
* **Cloud Backend:** AWS Lambda Function URL + DynamoDB (`GET /state`, `/demo/trigger-cron`, `/demo/force-cutoff`, `/demo/simulate-unload`)
* **Edge Telemetry:** Wokwi Virtual ESP32 + YF-DN40 Hall-Effect Flow Sensor

---

## Local Setup

```bash
npm install
npm run dev