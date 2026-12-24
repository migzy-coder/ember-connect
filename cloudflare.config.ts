import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "ember-connect",
    entrypoint: "./src/server.ts",
    compatibilityDate: "2026-12-12",
    domains: ["ember.miguelyango.com", "desktop.ember.miguelyango.com"],
    triggers: [triggers.scheduled({ schedule: "* * * * *" })],
    env: {
      EMBER_DB: bindings.d1({ id: "b3f7773a-68c4-4d4a-9bd3-bb47155de3ef", name: "ember-reminders" }),
      BREVO_SENDER_EMAIL: bindings.text("contact@miguelyango.com"),
      BREVO_SENDER_NAME: bindings.text("Ember"),
      VAPID_SUBJECT: bindings.text("mailto:contact@miguelyango.com"),
    },
    observability: { enabled: true },
  },
});
