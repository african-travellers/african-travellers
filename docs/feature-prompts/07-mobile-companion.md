# Feature Prompt - Mobile Companion (Offline, Safety, Wallet)

> Priority: **Tier 1 for the channel**. The Expo app is the traveller's primary device, and connectivity in Africa can be patchy. Travel apps live or die on offline reliability, quick check-in, and wallet passes.

## Goal

Make the Expo mobile app a true companion: **offline-first expense capture**, **check-in/SOS**, **push notifications**, and **wallet-friendly itinerary passes**, all while keeping the current token-refresh architecture.

## Feature spec

### 1. Offline-first ledger
- Add a local AsyncStorage-backed outbox for **expense creation** and **check-in responses**:
  - Actions write to a local queue with a stable client UUID; worker syncs against the REST API when online (`POST /api/expenses`, `POST /api/trips/:id/checkin`) and reconciles server `convertedAmount`/`tripId` back.
  - Automatic: `@react-native-community/netinfo` listener syncs on reconnect in `src/lib/api.ts`; manual "Sync now" button on Trips/Expenses screens; pending badge shown.
  - Conflicts: server rejects if trip/org no longer matches (e.g. trip completed) -> show error + allow local delete/retry. No server-side two-way editing; keep one-way append-only offline queue for MVP.
- Receipt **photo capture** with expo-image-picker -> upload to existing `/api` upload flow; store the local URI for retry.

### 2. Safety on device
- New screens within `(tabs)` / trip flow: **Check-in** ("I'm safe") button calling check-in endpoint; **SOS** modal that posts `/api/sos` with the active trip; both fall back to offline queue if offline.
- **Push notifications**: use `expo-notifications`; on login fetch the Expo push token (from `Notifications.getExpoPushTokenAsync`) and register it `POST /api/notifications/device` (new tiny table `Device`). The backend's notify helper gains a push channel alongside email outbox (outbox row with type `PUSH`), drained by the existing job loop.
- Trip detail shows insurance + emergency contact prominently (from backend fields).

### 3. Wallet passes (iOS/Android)
- `GET /api/trips/:id/pass` returns a signed pass payload:
  - Apple Wallet `.pkpass` generation on the server (`src/lib/services/wallet.ts`) using the airline pass type with trip/booking ETA data, and an Android boarding-pass intent via a deep link to a web itinerary page (stays app-agnostic).
  - Screen "Add to Wallet" appears when trip is APPROVED with a booking.
- Keep a pure web fallback: `/trips/[id]/itinerary` renders a print-friendly itinerary + QR (boarding-pass style) - no native pass lib on server unless needed.

### 4. Device & push plumbing
```prisma
model Device {
  id         String   @id @default(cuid())
  orgId      String
  userId     String
  token      String   // expo push token
  platform   String?  // ios | android | web
  lastSeenAt DateTime
  createdAt  DateTime @default(now())
  @@unique([userId, token])
}
```
- Notifications service: add `PUSH` dispatch via `expo-server-sdk` in the same helper that drains EmailOutbox (`src/lib/services/mailer.ts` -> generalize to `push.ts` or add `sendPush` in notify). Graceful no-op when `EXPO_ACCESS_TOKEN` unset.
- Web also shows push permission prompt (optional, roadmap).

## Files (mobile + backend)

- `src/lib/api.ts` (netinfo-based queue), `src/lib/offline.ts` (AsyncStorage queue), `src/app/expense/[..].tsx`, `src/app/checkin.tsx`, `src/app/sos.tsx`, `src/app/trip/[id].tsx` (wallet + safety), `src/lib/notifications.ts` (expo token register)
- Backend: `src/lib/services/wallet.ts`, `POST /api/notifications/device`, `src/lib/services/push.ts`, `src/app/api/trips/[id]/pass/route.ts`, `src/app/(app)/trips/[id]/itinerary/page.tsx`
- Notification types: add `CHECKIN_DUE`, `CHECKIN_MISSED`, `SOS_RAISED`, `TRIP_REMINDER`

## Acceptance criteria

- [ ] Offline expense + check-in queued and synced on reconnect; badges reflect pending count
- [ ] Check-in/SOS endpoints callable offline (queue) and online (direct)
- [ ] Push token registered on login; worker drains PUSH outbox when `EXPO_ACCESS_TOKEN` set (no-op otherwise)
- [ ] "Add to Wallet" shown for approved booked trips; web itinerary fallback renders
- [ ] Type-safe: mobile `tsc -noEmit` and backend `npm run build` pass
- [ ] No server dependency keeps the app usable on airplane mode for expense capture

## Out of scope

Biometric SSO into the app, native maps/live-location, offline full trip-store mirroring, wallet passes for hotels beyond flight boarding passes.