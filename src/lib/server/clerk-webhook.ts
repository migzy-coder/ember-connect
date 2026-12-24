import { Webhook } from "svix";

type Env = { CLERK_WEBHOOK_SECRET?: string; BREVO_API_KEY?: string; BREVO_SENDER_EMAIL?: string; BREVO_SENDER_NAME?: string };
type EventPayload = { type?: string; data?: Record<string, unknown> };
const value = (data: Record<string, unknown>, key: string) => typeof data[key] === "string" ? data[key] as string : "";

async function sendBrevo(env: Env, input: { to: string; subject: string; html: string; text: string }) {
  if (!env.BREVO_API_KEY || !env.BREVO_SENDER_EMAIL) throw new Error("Brevo server credentials are not configured.");
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { email: env.BREVO_SENDER_EMAIL, name: env.BREVO_SENDER_NAME || "Ember" }, to: [{ email: input.to }], subject: input.subject, htmlContent: input.html, textContent: input.text }),
  });
  if (!response.ok) throw new Error(`Brevo rejected the message (${response.status}).`);
}

export async function handleClerkWebhook(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
  if (!env.CLERK_WEBHOOK_SECRET) return new Response("Webhook is not configured", { status: 503 });
  const raw = await request.text();
  let event: EventPayload;
  try {
    const verified = new Webhook(env.CLERK_WEBHOOK_SECRET).verify(raw, {
      "svix-id": request.headers.get("svix-id") ?? "",
      "svix-timestamp": request.headers.get("svix-timestamp") ?? "",
      "svix-signature": request.headers.get("svix-signature") ?? "",
    });
    if (!verified || typeof verified !== "object") return new Response("Invalid webhook payload", { status: 400 });
    event = verified as unknown as EventPayload;
  } catch {
    return new Response("Invalid webhook signature", { status: 401 });
  }

  const data = event.data ?? {};
  if (event.type === "email.created") {
    const to = value(data, "to_email_address");
    if (!to) return new Response("Missing recipient", { status: 400 });
    const html = value(data, "body") || `<p>${value(data, "body_plain")}</p>`;
    await sendBrevo(env, { to, subject: value(data, "subject") || "Your Ember sign-in code", html, text: value(data, "body_plain") || "Use the sign-in code in this email to continue to Ember." });
  } else if (event.type === "user.created") {
    const emailAddresses = data["email_addresses"];
    const email = Array.isArray(emailAddresses) ? (emailAddresses[0] as Record<string, unknown> | undefined) : undefined;
    const to = value(email ?? {}, "email_address");
    if (to) {
      const firstName = value(data, "first_name");
      await sendBrevo(env, { to, subject: "Welcome to Ember", html: `<p>Welcome${firstName ? `, ${firstName}` : ""}!</p><p>Your reminders have a new home. Open Ember to get started.</p>`, text: `Welcome${firstName ? `, ${firstName}` : ""}! Your reminders have a new home. Open Ember to get started.` });
    }
  }
  return new Response("ok", { status: 200 });
}
