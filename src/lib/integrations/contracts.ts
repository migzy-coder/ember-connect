import type { Note } from "../notes-store";
import type { Plan } from "../catch-rules";

export interface AuthIdentity { userId: string; email: string; displayName?: string; }
export interface AuthProvider {
  currentUser(): Promise<AuthIdentity | null>;
  signOut(): Promise<void>;
}

export interface EmailProvider {
  sendWelcome(input: { email: string; name?: string }): Promise<void>;
  sendReminder(input: { email: string; reminder: Note }): Promise<void>;
}

export interface SyncPushResult {
  synced?: number;
  acceptedIds?: string[];
  rejected?: Array<{ id: string; reason: string; serverNote?: Note; deleted?: boolean }>;
  revisions?: Record<string, number>;
  cursor?: string;
}

export interface SyncProvider {
  push(changes: SyncChange[]): Promise<SyncPushResult | void>;
  pull(cursor?: string): Promise<{ changes: Note[]; deletedIds?: string[]; cursor?: string }>;
}
export type SyncChange = { id: string; kind: "upsert" | "delete"; note?: Note; changedAt: string; baseRev?: number };

export interface PaymentProvider {
  createCheckout(input: { userId: string; plan: Exclude<Plan, "free">; phone: string; currency: "XAF" }): Promise<{ checkoutUrl: string; reference: string }>;
  verifyWebhook(request: Request): Promise<{ userId: string; plan: Plan; active: boolean }>;
}

/** SaaSPay and Clerk adapters are server integrations; never place their secret keys in browser code. */
