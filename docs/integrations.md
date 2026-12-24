# Third-party integration setup

The reminder product works locally without provider credentials. Provider adapters and server endpoints are prepared, but paid account entitlements, cross-device cloud sync, and payment checkout are not live until their server-side services are configured.

## Clerk authentication

1. Create a Clerk application and add `VITE_CLERK_PUBLISHABLE_KEY` to the frontend build environment.
2. Enable Google as a social connection and email verification code sign-in in Clerk. Set the production redirect/origin to `https://ember.miguelyango.com`.
3. Add the Clerk secret key only to Cloudflare server secrets. The client uses Clerk's sign-in/sign-up components when the public key exists.
4. Configure a Clerk webhook at `/api/webhooks/clerk` with `email.created` and `user.created`; store its signing secret as `CLERK_WEBHOOK_SECRET`.
5. Set Brevo sender identity and secrets below. The verified `email.created` event is relayed to Brevo with Clerk's rendered content/code. `user.created` sends the Ember welcome message.

Clerk's standard email OTP lifetime is currently fixed by Clerk rather than this app and is not configurable to two minutes. A strict two-minute expiry requires replacing the built-in OTP verification with a custom server-side OTP flow. Clerk sessions can persist across visits, but no web session can be promised to last forever; configure the session lifetime in Clerk.

## Brevo

Add `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and optionally `BREVO_SENDER_NAME` as Cloudflare secrets/vars. The API key is used only in the server webhook and is never included in browser bundles. Verify the sender domain and test both webhook event types before production.

## SaaSPay

The app defines a `PaymentProvider` contract, but SaaSPay checkout is deliberately not called yet: the provider API origin, request/response schema, signature format, and webhook contract need to be confirmed from the verified merchant documentation. Once confirmed, implement a server-only adapter and verify payment webhooks before calling `applyVerifiedPlan`. Never accept a plan from a browser parameter.

## Plan enforcement and reminder limits

`src/lib/plan-config.ts` is the feature catalog used by the UI. Free includes reminder creation and scheduling, recurrence, snooze, date parsing, daily briefing, offline storage, PWA shortcuts, starter templates, and local notifications. Plus adds browser voice dictation, completion notes, and custom templates. Studio adds location triggers, focus mode, priority controls, expanded briefing, and unlimited templates. `src/lib/entitlements.ts` intentionally defaults to Free; a verified subscription service must set the plan. The sync outbox is only prepared for a future provider and is not a Plus feature until synchronization is live.

The PWA keeps reminders on-device. Browser timers and geolocation work while the app is open; background delivery and system home-screen widgets are platform-limited. Offline changes are queued, but cloud sync is not live until a sync server/provider is configured.
