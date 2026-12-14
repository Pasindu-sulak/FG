# FuelGo verification record

Tested locally with Node 24, MongoDB 8.0.12 running as a single-member replica set and the Next.js production server.

| Check | Result |
| --- | --- |
| React Native Testing Library | 2 passed. Quantity limits, checkout handoff and stale price protection. |
| Node integration suite | 5 passed. JWT access, registration role enforcement, geospatial matching, tampered prices, quantity, delivery, location privacy, concurrent reservations, rejection, callback signature, amount and replay, late refund queue and logout. |
| Next.js production compilation | Passed with the REST route built as a dynamic Node handler. |
| Expo export | Android and iOS Hermes bundles and web assets generated. |
| Chromium, 390 × 844 | Signed in, selected a Kurunegala address, reviewed 5 L petrol at Rs. 1,920 including delivery, placed and cancelled. Map tiles rendered after configuring the test browser with the cloud environment's trusted certificates. |
| Four independent browser sessions | Customer placed a diesel order. Operator accepted and assigned it. Rider confirmed pickup, shared simulated coordinates and confirmed cash delivery. Customer received the position and completion. Admin verified the payment status. |

These checks used local sample accounts, local MongoDB and simulated device coordinates. Stripe tests used SDK-generated signatures. No real payment, refund, fuel dispatch, SMTP delivery or push was made. Android and iOS binaries were not installed or exercised. Docker Compose was syntax checked only. See README for deployment requirements.
