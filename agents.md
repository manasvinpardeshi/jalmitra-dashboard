# JalMitra Frontend Workspace Rules

1. **Preserve Live AWS Lambda Integration:**
   - Keep `liveEndpoint` defaulting to `https://6nuvqllduy6q7jyqg4dwnhuztq0klllm.lambda-url.ap-southeast-2.on.aws`.
   - Preserve the 3-second `GET /state` poller and DynamoDB schema mapping (`buildings`, `live_flow_lpm`, `active_sensor_building`, `live_audit`, `cluster_lead`, `vendor`).
   - NEVER add custom `Content-Type` headers to `fetch` `POST` calls (`/demo/trigger-cron`, `/demo/force-cutoff`, `/demo/simulate-unload`)—doing so triggers CORS preflight blocks on AWS Lambda Function URLs.

2. **Preserve Monotonic Fill Protection & Crisis Baselines:**
   - Keep `Math.max` progression locking during `isActiveSensor` unloads so momentary `0 L/min` Wokwi pulse gaps never drop sump bars backwards.
   - Keep pre-tanker crisis baselines (`OAKWOOD: 18%`, `GREENVIEW: 22%`, `SUNSHINE: 75%`, `METRO: 30%`) and use dynamic device timestamps (`new Date().toLocaleTimeString(...)`) rather than hardcoded clock times.

3. **Keep Stage Controls Accessible:**
   - Keep buttons `1. Simulate Municipal Cut`, `2. Fast-Forward Poll Cutoff`, `3. Simulate Tanker Unload`, `3b. Short-Delivery Fraud`, and `Reset` visible in the top command bar.