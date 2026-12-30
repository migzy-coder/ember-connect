import { bindings, defineConfig, exports, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "ember-connect",
    entrypoint: "./src/server.ts",
    compatibilityDate: "2026-12-12",
    domains: ["ember.miguelyango.com", "desktop.ember.miguelyango.com", "king.ember.miguelyango.com"],
    triggers: [triggers.scheduled({ schedule: "* * * * *" })],
    exports: {
      EmberSyncHub: exports.durableObject({ storage: "sqlite" }),
    },
    env: {
      EMBER_DB: bindings.d1({ id: "b3f7773a-68c4-4d4a-9bd3-bb47155de3ef", name: "ember-reminders" }),
      SYNC_HUB: bindings.durableObject({ worker: "ember-connect", exportName: "EmberSyncHub" }),
      BREVO_SENDER_EMAIL: bindings.text("contact@miguelyango.com"),
      BREVO_SENDER_NAME: bindings.text("Ember"),
      VAPID_SUBJECT: bindings.text("mailto:contact@miguelyango.com"),
    },
    observability: { enabled: true },
  },
});
