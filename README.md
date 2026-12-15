# FuelGo

A JavaScript fuel delivery app for Sri Lanka. The Expo client uses the red and white FuelGo design and presents a different workspace for each role. Next.js route handlers own the REST API. MongoDB stores users, pricing, station locations, stock, orders and notification jobs. Each order embeds its delivery, payment status and event history.

## Start with your existing Atlas configuration

Use Node 24 and Expo Go SDK 58. Keep your working Atlas URI and JWT secret in `fuelgo-backend/.env.local`. Both standard and SRV connection strings work. Keep this file private. Allow your PC's current public IP in Atlas Network Access.

For a development database with simulated payments, update these lines in that same file once. Leave Stripe settings blank. Use a separate database for real orders because test orders reserve stock and appear in the station queue.

```env
MONGODB_DB=fuelgo
DEMO_PASSWORD=
WEB_ORIGIN=http://localhost:8090
ENABLE_TEST_CHECKOUT=1
```

Stop previous Expo and Next.js terminals with Ctrl+C. From the FG folder containing mobile.mjs, run just one command.

```sh
npm start
```

The launcher installs dependencies when needed, checks indexes and default prices, then runs the Next.js API on port 3000, the order worker and Expo on port 8090. Existing prices, passwords and stock are preserved. Atlas users can skip Docker, Stripe and ngrok. Keep the terminal open.

1. Look for **FuelGo indexes and settings ready on Atlas (fuelgo)**. If you see a local database instead, check the backend file and any exported MongoDB variables.
2. Scan the Expo QR code on the same Wi-Fi or press **w** for web. If the phone cannot reach the API, allow Node on your private network and see the LAN instructions below.
3. Register a customer and check the new email in Atlas Data Explorer under **fuelgo → users**. Select a delivery point near an open station and try **Test card**. The API reads the flag. Changing only the worker environment has no effect.
4. Set `ENABLE_TEST_CHECKOUT=0` and restart to disable simulated payments. Production builds and fully configured Stripe checkout always disable simulation.

## Run locally

Use Node 24, npm and Docker Compose v2. Start in the extracted FG folder. For an existing local MongoDB replica set called rs0 on port 27017, skip the Docker command. Standalone MongoDB cannot run the stock reservation transactions.

```sh
docker compose up -d --wait
node setup.mjs
npm ci --prefix fuelgo-backend
npm ci --prefix fuelgo-frontend
npm run seed --prefix fuelgo-backend
npm run dev --prefix fuelgo-backend
```

Run these in two additional terminals from FG. Keep the worker running for timeouts, refunds and push alerts.

```sh
npm run worker --prefix fuelgo-backend
```

```sh
npm run web --prefix fuelgo-frontend
```

Open http://localhost:8090. For mobile use `npm start --prefix fuelgo-frontend` with a compatible Expo SDK 58 client or development build. On a physical phone use the computer's LAN IP for the API, or an HTTPS development host. Set EXPO_PUBLIC_API_URL in fuelgo-frontend/.env.local including /api and restart Metro if automatic detection fails. Android emulators can reach the host at 10.0.2.2. Production native builds require HTTPS.

Setup creates a new random JWT secret and demo password once. It refuses to overwrite existing configuration. Find DEMO_PASSWORD in fuelgo-backend/.env.local. Seed is idempotent and preserves existing passwords and stock.

| Account | Walkthrough |
| --- | --- |
| customer@example.com | Select a point near the default Kurunegala map centre, enter a fictional address and confirm. Choose fuel, review the fee, submit a cash order and open Activity. |
| operator@example.com | Open the request, accept it and assign a rider after packing. Use Stock to adjust unreserved litres or close the station. |
| rider@example.com | Navigate to the station and confirm pickup. Allow foreground location access. Keep the order open for updates. Confirm delivery and cash collection. |
| admin@example.com | Inspect orders, edit prices, manage stations and assign or disable accounts. Open People → Add person to register staff. Choose a station for each operator. Use Edit role to change an existing account. |

Use separate tabs or devices for concurrent roles. Public sign-up always creates a customer. The sample staff accounts have no phone number. Add one in Account to test contact buttons. Sign out revokes all sessions for that account when online.

## Service rules and assumptions

- Prices are integer LKR. Seed values from the prototype are 380 per litre for Octane 95, 320 for Auto Diesel and a 20 delivery fee. Confirm actual prices before operating.
- Orders contain 1 to 20 sealed one-litre units. The closest open station with enough stock within 15 km is selected by spherical distance. The server checks the quoted station, price and fee before reserving. A UUID makes retries idempotent.
- Cash orders start pending. Card orders start unpaid. Only signed Stripe confirmation moves a card order to pending. An operator must accept before assigning a rider. A rider can hold one active job. Customers can cancel up to acceptance. Administrators can cancel before pickup. A declined order requires a new order.
- The worker cancels unpaid orders after 65 minutes and pending orders after 20 minutes. Cancellation and rejection restore stock. Paid cancellations enter the refund queue. Investigate any refund failed status with the provider.
- Order data refreshes about every six seconds. Rider position updates about every ten seconds while the active delivery screen is open and location is available. Opening external navigation can interrupt updates. ETA uses straight-line distance at 20 km/h plus ten minutes before pickup. It does not include traffic. The app shows a timestamp for the last rider fix.
- The customer address is visible to the assigned rider only during transit. Rider coordinates are removed at completion. Customer addresses remain in order records. Activity shows active orders and recent history from the latest 100 records.

## API and configuration

All paths use /api. Send JSON and Authorization Bearer tokens for authenticated requests. GET state returns the role-specific dashboard. All other actions below use POST.

| Access | Routes |
| --- | --- |
| Public | register, login, forgot, reset |
| Signed in | logout, profile, profile/push |
| Customer | addresses, addresses/remove, orders, orders/pay |
| Order participants | orders/update, orders/location (assigned rider only) |
| Staff | stations, users, users/create and prices (last three admin only) |
| Stripe | stripe (raw signed webhook) |

Use fuelgo-backend/.env.example as the list of server settings. For a real deployment use a new restricted MongoDB replica set, a separate database, a random JWT_SECRET of at least 32 bytes, and no DEMO_PASSWORD. Set ADMIN_EMAIL and ADMIN_PASSWORD for first seed only, then remove bootstrap credentials. Configure a single exact WEB_ORIGIN for cross-origin web clients. Limit request sizes and authentication traffic at the TLS proxy. Enable TRUST_PROXY only if that proxy overwrites X-Real-IP and direct traffic is blocked.

| Integration | Setup and checks |
| --- | --- |
| Card payments | Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and the HTTPS backend origin in PUBLIC_URL. Subscribe /api/stripe to checkout.session.completed and checkout.session.expired. Return from hosted checkout to Activity. Test success, decline, expiry, cancellation, delays and refunds in Stripe test mode. Confirm business, country and LKR support with your payment provider before accepting orders. |
| Password recovery | Supply SMTP_URL and MAIL_FROM. Verify delivery of a single-use 15-minute email code. |
| Maps | Android, iOS and web use Leaflet and OpenStreetMap tiles. No Google Maps key is required. Internet access is required for tiles. Review the OpenStreetMap tile policy before public deployment. |
| Push | Configure an Expo project, EXPO_PUBLIC_PROJECT_ID, Android GOOGLE_SERVICES_FILE and EAS credentials for FCM and APNs. Enable alerts from Account in a device build. Supply EXPO_ACCESS_TOKEN if using Expo push security. In-app history works independently. |

Build the API with npm run build and start with npm start inside fuelgo-backend. Run one worker process separately. In fuelgo-frontend use npm run export to bundle. EAS preview and production profiles are supplied. Set your final app identifiers, icons, signing credentials and production API URL before creating store binaries.

## Verification and release

Run npm test in each package. Backend tests use a uniquely named temporary database on the local rs0 replica set only and remove that database afterwards. They use synthetic signed Stripe events. No live payment is required.

Before accepting real orders, complete native device and accessibility tests, load and security testing, payment and push delivery monitoring, backup and restore drills, staff identity and licensing checks, privacy and data retention policies, account deletion and dispute handling. Obtain applicable Sri Lankan fuel transportation, distribution and payment approvals. The sample configuration is for development only.

## Optional Atlas deployment with a production build

In fuelgo-backend, use .env.atlas.example as the template for the ignored .env.atlas.local file. Store the real URI there or inject it through the hosting provider. Set JWT_SECRET in the server environment or .env.local. Keep DEMO_PASSWORD empty and clear any conflicting exported MongoDB variables.

Allow the backend server's outbound IP in the FuelGo Atlas project. The host needs DNS SRV resolution and outbound TLS to Atlas on TCP 27017. Run npm run build, then npm run start:atlas. The startup script initializes indexes and pricing before starting Next.js. Run npm run worker:atlas in a separate process.

## Start the local Expo Go demo

With Docker Desktop running and Node 24 installed, run `node mobile.mjs` from FG. It starts local MongoDB, installs both packages, seeds the database, waits for the API, starts the worker and displays the Expo QR code. Keep that terminal open. Connect the phone to the same Wi-Fi and scan using an Expo Go version that supports SDK 58. Allow Node.js through the computer's private-network firewall if prompted. If you've set EXPO_PUBLIC_API_URL in a frontend environment file, it must point to the API at your computer's LAN address on port 3000.

Register in the app and choose a location near the sample station in Kurunegala to try cash checkout. The demo uses local MongoDB and can run while Atlas access is being configured.

In the local Expo Go demo, select **Test card** at checkout and choose the approved or declined test card. Approval submits the order to the station for acceptance. A declined test card places no order. No card details are collected and no money moves. For a manual local launch set ENABLE_TEST_CHECKOUT=1 in the backend environment.
