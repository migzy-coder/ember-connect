import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  Bell,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Laptop,
  LogOut,
  Mail,
  Megaphone,
  MessageSquareHeart,
  RefreshCw,
  Rocket,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { pageHead } from "@/components/ember/meta";
import type {
  AppAnnouncement,
  AppFeatureFlags,
  AppPlanSettings,
  AppReleaseConfig,
} from "@/lib/server/app-config-store";

export const Route = createFileRoute("/king")({
  head: () => pageHead("Ember King Console", "Control center for Ember."),
  component: KingConsole,
});

interface DashboardData {
  adminEmail: string;
  stats: {
    users: number;
    catches: number;
    activeReminders: number;
    devices: number;
    pushSubscriptions: number;
    pushesSentToday?: number;
    aiToday: number;
    feedbackTotal: number;
  };
  deviceBreakdown?: { windows: number; android: number; iphone: number; other: number };
  flags: AppFeatureFlags;
  plans: AppPlanSettings;
  release: AppReleaseConfig;
  announcement?: AppAnnouncement;
  userPlans: Array<{ email: string; plan: string; note: string; granted_by: string; updated_at: string }>;
  users: Array<{
    id: string;
    name: string;
    email: string;
    catches: number;
    devices: number;
    plan: string;
    suspended?: boolean;
    aiDailyLimit?: number | null;
  }>;
  feedback: Array<{
    id: string;
    user_id: string;
    user_email: string;
    message: string;
    audio_data_url: string;
    device_kind: string;
    status: string;
    created_at: string;
  }>;
  auditLogs?: Array<{ id: string; admin_email: string; action: string; detail: string; created_at: string }>;
  errorLogs?: Array<{ id: string; source: string; message: string; stack: string; created_at: string }>;
}

type Tab = "overview" | "broadcasts" | "features" | "plans" | "releases" | "feedback" | "health";

function KingConsole() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>("overview");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const [vipEmail, setVipEmail] = useState("");
  const [vipPlan, setVipPlan] = useState<"studio" | "plus" | "free">("studio");
  const [vipNote, setVipNote] = useState("");
  const [stagedVersion, setStagedVersion] = useState("");
  const [testerEmails, setTesterEmails] = useState("");
  const [releaseNotes, setReleaseNotes] = useState("");

  // Broadcasts & Announcements
  const [senderEmail, setSenderEmail] = useState("migzyyango@gmail.com");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [testEmailAddr, setTestEmailAddr] = useState("migzyyango@gmail.com");
  const [pushTitle, setPushTitle] = useState("");
  const [pushMessage, setPushMessage] = useState("");
  const [pushUrl, setPushUrl] = useState("/home");
  const [annEnabled, setAnnEnabled] = useState(false);
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annTone, setAnnTone] = useState<"info" | "warning">("info");

  // Health checks
  const [aiChecks, setAiChecks] = useState<Array<{ provider: string; status: string; detail: string; ms: number }>>([]);
  const [probingAi, setProbingAi] = useState(false);

  const loadDashboard = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/king/dashboard", { credentials: "include" });
      if (!res.ok) {
        setData(null);
        return;
      }
      const json = (await res.json()) as DashboardData;
      setData(json);
      setStagedVersion(json.release.stagedVersion);
      setTesterEmails(json.release.testerEmails.join(", "));
      setReleaseNotes(json.release.notes);
      if (json.announcement) {
        setAnnEnabled(json.announcement.enabled);
        setAnnTitle(json.announcement.title);
        setAnnBody(json.announcement.body);
        setAnnTone(json.announcement.tone);
      }
    } catch {
      setData(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    const res = await fetch("/api/king/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const out = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !out.ok) {
      setLoginError(out.error || "Sign in failed.");
      return;
    }
    setPassword("");
    await loadDashboard();
  };

  const logout = async () => {
    await fetch("/api/king/logout", { method: "POST", credentials: "include" });
    setData(null);
  };

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 4500);
  };

  const toggleFlag = async (key: keyof AppFeatureFlags) => {
    if (!data) return;
    const next = !data.flags[key];
    const res = await fetch("/api/king/flags", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ [key]: next }),
    });
    if (res.ok) {
      const out = (await res.json()) as { flags: AppFeatureFlags };
      setData({ ...data, flags: out.flags });
      flash(`Updated ${key}`);
    }
  };

  const savePlans = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    const res = await fetch("/api/king/plans", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify(data.plans),
    });
    if (res.ok) {
      flash("Plan settings & AI daily limit saved.");
      await loadDashboard();
    }
  };

  const grantPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vipEmail.trim()) return;
    const res = await fetch("/api/king/user-plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email: vipEmail.trim(), plan: vipPlan, note: vipNote.trim() }),
    });
    if (res.ok) {
      setVipEmail("");
      setVipNote("");
      flash("User plan access updated.");
      await loadDashboard();
    }
  };

  const userControl = async (userId: string, action: string, aiDailyLimit?: number | null) => {
    const res = await fetch("/api/king/user-control", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ userId, action, ...(aiDailyLimit !== undefined ? { aiDailyLimit } : {}) }),
    });
    if (res.ok) {
      flash(`Updated user (${action}).`);
      await loadDashboard();
    }
  };

  const saveRelease = async (promoteStaged = false) => {
    const res = await fetch("/api/king/release", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        stagedVersion,
        testerEmails: testerEmails.split(",").map((s) => s.trim()).filter(Boolean),
        notes: releaseNotes,
        promoteStaged,
      }),
    });
    if (res.ok) {
      flash(promoteStaged ? "Staged release promoted to ALL users!" : "Staged release saved for testers.");
      await loadDashboard();
    }
  };

  const saveAnnouncement = async (enabledOverride?: boolean) => {
    const enabled = enabledOverride ?? annEnabled;
    const res = await fetch("/api/king/announcement", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ enabled, title: annTitle, body: annBody, tone: annTone }),
    });
    if (res.ok) {
      setAnnEnabled(enabled);
      flash(enabled ? "Global banner published." : "Global banner turned off.");
      await loadDashboard();
    }
  };

  const sendEmailBroadcast = async (mode: "test" | "all") => {
    if (mode === "all" && !window.confirm(`Send this email to ALL ${data?.users.filter((u) => u.email).length ?? 0} users?`)) {
      return;
    }
    const res = await fetch("/api/king/email-broadcast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        subject: emailSubject,
        message: emailBody,
        senderEmail,
        mode,
        testEmail: testEmailAddr,
      }),
    });
    const out = (await res.json().catch(() => ({}))) as { ok?: boolean; sent?: number; failed?: number; error?: string; lastError?: string };
    if (!res.ok) {
      flash(out.error || "Email send failed.");
      return;
    }
    flash(`Email broadcast: sent ${out.sent ?? 0}, failed ${out.failed ?? 0}${out.lastError ? ` (${out.lastError})` : ""}`);
  };

  const sendPushBroadcast = async (mode: "test" | "all") => {
    if (mode === "all" && !window.confirm(`Send push notification to ALL ${data?.stats.pushSubscriptions ?? 0} subscribed devices?`)) {
      return;
    }
    const res = await fetch("/api/king/push-broadcast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ title: pushTitle, message: pushMessage, url: pushUrl, mode }),
    });
    const out = (await res.json().catch(() => ({}))) as { ok?: boolean; sent?: number; total?: number; removed?: number; error?: string };
    if (!res.ok) {
      flash(out.error || "Push send failed.");
      return;
    }
    flash(`Push sent to ${out.sent ?? 0}/${out.total ?? 0} devices (cleaned ${out.removed ?? 0} expired).`);
    await loadDashboard();
  };

  const probeAi = async () => {
    setProbingAi(true);
    try {
      const res = await fetch("/api/king/ai-health", { method: "POST", credentials: "include" });
      const out = (await res.json()) as { checks?: typeof aiChecks };
      if (out.checks) setAiChecks(out.checks);
    } finally {
      setProbingAi(false);
    }
  };

  const clearErrors = async () => {
    await fetch("/api/king/errors/clear", { method: "POST", credentials: "include" });
    flash("Server error logs cleared.");
    await loadDashboard();
  };

  const updateFeedbackStatus = async (id: string, status: "new" | "reviewed" | "resolved") => {
    const res = await fetch("/api/king/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) await loadDashboard();
  };

  const exportUsersCsv = () => {
    if (!data) return;
    const rows = [
      ["id", "name", "email", "catches", "devices", "plan", "suspended"].join(","),
      ...data.users.map((u) =>
        [u.id, u.name, u.email, u.catches, u.devices, u.plan, u.suspended ? "yes" : "no"]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(","),
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ember-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
        Loading Ember King Console…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
        <form onSubmit={(e) => void login(e)} className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-card p-6 shadow-xl">
          <div className="flex items-center gap-2.5">
            <div className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Crown className="size-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-foreground">Ember Control</h1>
              <p className="text-xs text-muted-foreground">Authorized owner access only</p>
            </div>
          </div>

          <label className="block text-xs font-medium text-muted-foreground">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contact@miguelyango.com"
              className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            Password
            <div className="relative mt-1">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 w-full rounded-xl border border-border bg-background pr-11 pl-3 text-sm text-foreground outline-none"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </label>
          {loginError && <p role="alert" className="text-xs text-bug">{loginError}</p>}
          <button type="submit" className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
            Sign in
          </button>
        </form>
      </div>
    );
  }

  const tabs: Array<{ id: Tab; label: string; icon: typeof Crown }> = [
    { id: "overview", label: "Overview", icon: Users },
    { id: "broadcasts", label: "Marketing & Push", icon: Megaphone },
    { id: "features", label: "Features & AI", icon: Sliders },
    { id: "plans", label: "Plans & VIP", icon: Sparkles },
    { id: "releases", label: "Releases", icon: Rocket },
    { id: "feedback", label: `Feedback (${data.feedback.length})`, icon: MessageSquareHeart },
    { id: "health", label: "Health & Logs", icon: Activity },
  ];

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-card/90 px-4 py-3 backdrop-blur-xl md:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Crown className="size-5 text-sage" />
            <div>
              <h1 className="text-base font-semibold leading-none">Ember King Console</h1>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{data.adminEmail}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {statusMsg && <span className="hidden rounded-full bg-sage/20 px-3 py-1 text-xs font-medium text-sage sm:inline">{statusMsg}</span>}
            <button type="button" onClick={() => void loadDashboard()} className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground hover:text-foreground" aria-label="Refresh">
              <RefreshCw className="size-4" />
            </button>
            <button type="button" onClick={() => void logout()} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-medium text-muted-foreground hover:text-foreground">
              <LogOut className="size-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        <nav className="mx-auto mt-3 flex max-w-6xl gap-1.5 overflow-x-auto pb-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                  active ? "bg-primary text-primary-foreground" : "bg-secondary/70 text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="size-3.5" />
                {t.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-16 md:px-8">
        {statusMsg && <p className="rounded-xl bg-sage/15 px-3 py-2 text-xs font-medium text-sage sm:hidden">{statusMsg}</p>}

        {tab === "overview" && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {[
                { label: "Total users", value: data.stats.users },
                { label: "Total catches", value: data.stats.catches },
                { label: "Active reminders", value: data.stats.activeReminders },
                { label: "Devices", value: data.stats.devices },
                { label: "Push enabled", value: data.stats.pushSubscriptions },
                { label: "Pushes today", value: data.stats.pushesSentToday ?? 0 },
                { label: "AI Qs today", value: data.stats.aiToday },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">{s.value}</p>
                </div>
              ))}
            </div>

            {data.deviceBreakdown && (
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Windows PC (.exe)", value: data.deviceBreakdown.windows },
                  { label: "Android", value: data.deviceBreakdown.android },
                  { label: "iPhone / iPad", value: data.deviceBreakdown.iphone },
                  { label: "Other browsers", value: data.deviceBreakdown.other },
                ].map((d) => (
                  <div key={d.label} className="rounded-2xl border border-border bg-card/60 px-4 py-3 text-xs">
                    <p className="text-muted-foreground">{d.label}</p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums">{d.value}</p>
                  </div>
                ))}
              </section>
            )}

            <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Users ({data.users.length})</h2>
                <button type="button" onClick={exportUsersCsv} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-medium hover:bg-secondary">
                  <Download className="size-3.5" /> Export CSV
                </button>
              </div>
              <div className="space-y-2.5">
                {data.users.map((u) => (
                  <div key={u.id} className="space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-foreground">
                          {u.name} {u.suspended && <span className="ml-1 rounded bg-bug/20 px-1.5 py-0.5 text-[10px] text-bug">SUSPENDED</span>}
                        </p>
                        <p className="truncate text-muted-foreground">{u.email || u.id}</p>
                      </div>
                      <div className="flex items-center gap-3 text-muted-foreground">
                        <span>{u.catches} catches</span>
                        <span>{u.devices} devices</span>
                        <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold uppercase text-foreground">{u.plan}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
                      <button
                        type="button"
                        onClick={() => void userControl(u.id, u.suspended ? "unsuspend" : "suspend")}
                        className="rounded-lg border border-border px-2.5 py-1 text-[11px] hover:bg-secondary"
                      >
                        {u.suspended ? "Unsuspend" : "Suspend"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const val = window.prompt(`Custom daily AI limit for ${u.email || u.id} (blank = default ${data.plans.aiDailyLimit}):`, u.aiDailyLimit ? String(u.aiDailyLimit) : "");
                          if (val === null) return;
                          const num = val.trim() ? Number(val) : null;
                          void userControl(u.id, "set-ai-limit", num);
                        }}
                        className="rounded-lg border border-border px-2.5 py-1 text-[11px] hover:bg-secondary"
                      >
                        AI Limit: {u.aiDailyLimit ?? `Default (${data.plans.aiDailyLimit})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => void userControl(u.id, "reset-ai-today")}
                        className="rounded-lg border border-border px-2.5 py-1 text-[11px] hover:bg-secondary"
                      >
                        Reset AI today
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Disconnect all devices for ${u.email || u.id}?`)) {
                            void userControl(u.id, "disconnect-devices");
                          }
                        }}
                        className="rounded-lg border border-border px-2.5 py-1 text-[11px] text-bug hover:bg-secondary"
                      >
                        Disconnect devices
                      </button>
                    </div>
                  </div>
                ))}
                {!data.users.length && <p className="text-xs text-muted-foreground">No users recorded yet.</p>}
              </div>
            </section>
          </>
        )}

        {tab === "broadcasts" && (
          <div className="grid gap-6 md:grid-cols-2">
            <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-2">
                <Mail className="size-4 text-sage" />
                <h2 className="text-sm font-semibold">Email Marketing (All Users)</h2>
              </div>
              <p className="text-xs text-muted-foreground">Write an announcement or feature guide to send via Brevo.</p>
              <label className="block text-xs font-medium text-muted-foreground">
                Sender Email
                <input type="email" value={senderEmail} onChange={(e) => setSenderEmail(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Subject
                <input type="text" value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder="What’s new in Ember" className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Email Message
                <textarea rows={5} value={emailBody} onChange={(e) => setEmailBody(e.target.value)} placeholder="Write your message to Ember users…" className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-sm text-foreground" />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Test Recipient Email
                <input type="email" value={testEmailAddr} onChange={(e) => setTestEmailAddr(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void sendEmailBroadcast("test")} className="h-10 rounded-xl border border-border bg-secondary px-4 text-xs font-semibold">
                  Send Test Email
                </button>
                <button type="button" onClick={() => void sendEmailBroadcast("all")} className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground">
                  Send to All Users
                </button>
              </div>
            </section>

            <div className="space-y-6">
              <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-2">
                  <Bell className="size-4 text-sage" />
                  <h2 className="text-sm font-semibold">Push Notification Broadcast</h2>
                </div>
                <p className="text-xs text-muted-foreground">Send a push notification directly to users’ phones and desktops.</p>
                <label className="block text-xs font-medium text-muted-foreground">
                  Title
                  <input type="text" value={pushTitle} onChange={(e) => setPushTitle(e.target.value)} placeholder="New Ember feature!" className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
                </label>
                <label className="block text-xs font-medium text-muted-foreground">
                  Message
                  <textarea rows={2} value={pushMessage} onChange={(e) => setPushMessage(e.target.value)} placeholder="Tap to try the new voice capture…" className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-sm text-foreground" />
                </label>
                <label className="block text-xs font-medium text-muted-foreground">
                  Open Route on Tap
                  <input type="text" value={pushUrl} onChange={(e) => setPushUrl(e.target.value)} placeholder="/home" className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void sendPushBroadcast("test")} className="h-10 rounded-xl border border-border bg-secondary px-4 text-xs font-semibold">
                    Test on My Devices
                  </button>
                  <button type="button" onClick={() => void sendPushBroadcast("all")} className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground">
                    Send to All ({data.stats.pushSubscriptions})
                  </button>
                </div>
              </section>

              <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-2">
                  <Megaphone className="size-4 text-sage" />
                  <h2 className="text-sm font-semibold">Global In-App Banner</h2>
                </div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Banner Title
                  <input type="text" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Scheduled update tonight" className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
                </label>
                <label className="block text-xs font-medium text-muted-foreground">
                  Banner Message
                  <input type="text" value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="Your catches stay safe on your device." className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
                </label>
                <select value={annTone} onChange={(e) => setAnnTone(e.target.value as "info" | "warning")} className="h-10 w-full rounded-xl border border-border bg-background px-3 text-xs">
                  <option value="info">Info (Sage)</option>
                  <option value="warning">Warning (Alert)</option>
                </select>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void saveAnnouncement(true)} className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground">
                    Publish Banner
                  </button>
                  {annEnabled && (
                    <button type="button" onClick={() => void saveAnnouncement(false)} className="h-10 rounded-xl border border-border px-4 text-xs font-semibold">
                      Turn Off Banner
                    </button>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {tab === "features" && (
          <div className="grid gap-6 md:grid-cols-2">
            <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
              <h2 className="text-sm font-semibold">App Functionalities</h2>
              <p className="text-xs text-muted-foreground">Turn features on or off globally across mobile and desktop.</p>
              {(
                [
                  ["aiEnabled", "Ember AI (Chat & Reflections)"],
                  ["voiceCaptureEnabled", "Voice Capture"],
                  ["photoCaptureEnabled", "Photo Capture"],
                  ["fileAttachmentsEnabled", "File Attachments"],
                  ["notchEnabled", "Desktop Floating Notch"],
                  ["syncEnabled", "Cloud Sync"],
                  ["enforcePlans", "Enforce Paid Plan Gates"],
                ] as Array<[keyof AppFeatureFlags, string]>
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/50 px-3.5 py-3 text-sm">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={data.flags[key]}
                    onChange={() => void toggleFlag(key)}
                    className="size-5 accent-primary"
                  />
                </label>
              ))}
            </section>

            <form onSubmit={(e) => void savePlans(e)} className="space-y-4 rounded-2xl border border-border bg-card p-5">
              <h2 className="text-sm font-semibold">AI Quota & Pricing</h2>
              <label className="block text-xs font-medium text-muted-foreground">
                Max AI questions per user / day
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={data.plans.aiDailyLimit}
                  onChange={(e) => setData({ ...data, plans: { ...data.plans, aiDailyLimit: Number(e.target.value) } })}
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Plus plan price (FCFA / month)
                <input
                  type="number"
                  min={0}
                  value={data.plans.plusPriceXaf}
                  onChange={(e) => setData({ ...data, plans: { ...data.plans, plusPriceXaf: Number(e.target.value) } })}
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Studio (Full Premium) price (FCFA / month)
                <input
                  type="number"
                  min={0}
                  value={data.plans.studioPriceXaf}
                  onChange={(e) => setData({ ...data, plans: { ...data.plans, studioPriceXaf: Number(e.target.value) } })}
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <button type="submit" className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
                Save AI & Plan Settings
              </button>
            </form>
          </div>
        )}

        {tab === "plans" && (
          <div className="grid gap-6 md:grid-cols-2">
            <form onSubmit={(e) => void grantPlan(e)} className="space-y-3 rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-2">
                <Shield className="size-4 text-sage" />
                <h2 className="text-sm font-semibold">Grant Free Premium Access</h2>
              </div>
              <p className="text-xs text-muted-foreground">Give your designer or team members full Studio access without paying.</p>
              <label className="block text-xs font-medium text-muted-foreground">
                User Email
                <input
                  type="email"
                  required
                  value={vipEmail}
                  onChange={(e) => setVipEmail(e.target.value)}
                  placeholder="designer@example.com"
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Plan Tier
                <select
                  value={vipPlan}
                  onChange={(e) => setVipPlan(e.target.value as "studio" | "plus" | "free")}
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="studio">Studio (Full Premium Access)</option>
                  <option value="plus">Plus</option>
                  <option value="free">Revoke back to Free</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Note (optional)
                <input
                  type="text"
                  value={vipNote}
                  onChange={(e) => setVipNote(e.target.value)}
                  placeholder="Website designer"
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <button type="submit" className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
                Save User Access
              </button>
            </form>

            <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
              <h2 className="text-sm font-semibold">Granted VIP Accounts ({data.userPlans.length})</h2>
              <div className="space-y-2">
                {data.userPlans.map((up) => (
                  <div key={up.email} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/50 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{up.email}</p>
                      {up.note && <p className="truncate text-muted-foreground">{up.note}</p>}
                    </div>
                    <span className="rounded-full bg-sage/20 px-2.5 py-0.5 font-semibold uppercase text-sage">{up.plan}</span>
                  </div>
                ))}
                {!data.userPlans.length && <p className="text-xs text-muted-foreground">No manual plan grants yet.</p>}
              </div>
            </section>
          </div>
        )}

        {tab === "releases" && (
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
            <div>
              <h2 className="text-sm font-semibold">Staged Releases (Test on your phone first)</h2>
              <p className="text-xs text-muted-foreground">
                Live for all users: <strong>{data.release.liveVersion}</strong> · Staged for testers: <strong>{data.release.stagedVersion}</strong>
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-xs font-medium text-muted-foreground">
                Staged Version (e.g. 1.0.12)
                <input
                  type="text"
                  value={stagedVersion}
                  onChange={(e) => setStagedVersion(e.target.value)}
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Tester Emails (comma-separated)
                <input
                  type="text"
                  value={testerEmails}
                  onChange={(e) => setTesterEmails(e.target.value)}
                  placeholder="contact@miguelyango.com"
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
            </div>

            <label className="block text-xs font-medium text-muted-foreground">
              Release Notes
              <textarea
                rows={3}
                value={releaseNotes}
                onChange={(e) => setReleaseNotes(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-sm text-foreground"
              />
            </label>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void saveRelease(false)}
                className="h-11 rounded-xl border border-border bg-secondary px-4 text-xs font-semibold text-foreground"
              >
                Save Staged (Testers Only)
              </button>
              <button
                type="button"
                onClick={() => void saveRelease(true)}
                className="h-11 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
              >
                Promote Staged → Live for All Users
              </button>
            </div>
          </section>
        )}

        {tab === "feedback" && (
          <section className="space-y-3">
            {data.feedback.map((fb) => (
              <div key={fb.id} className="space-y-2 rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    {fb.device_kind === "computer" ? <Laptop className="size-3.5 text-sage" /> : <Smartphone className="size-3.5 text-sage" />}
                    <span className="font-semibold">{fb.user_email || fb.user_id}</span>
                    <span className="text-muted-foreground">· {new Date(fb.created_at).toLocaleString()}</span>
                  </div>
                  <select
                    value={fb.status}
                    onChange={(e) => void updateFeedbackStatus(fb.id, e.target.value as "new" | "reviewed" | "resolved")}
                    className="h-8 rounded-lg border border-border bg-background px-2 text-xs"
                  >
                    <option value="new">New</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{fb.message}</p>
                {fb.audio_data_url && <audio controls src={fb.audio_data_url} className="h-10 w-full" />}
              </div>
            ))}
            {!data.feedback.length && (
              <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                No user feedback submitted yet.
              </div>
            )}
          </section>
        )}

        {tab === "health" && (
          <div className="space-y-6">
            <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">AI Providers & Sentry</h2>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="https://sentry.io"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-medium hover:bg-secondary"
                  >
                    Open Sentry <ExternalLink className="size-3.5" />
                  </a>
                  <button
                    type="button"
                    disabled={probingAi}
                    onClick={() => void probeAi()}
                    className="h-9 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    {probingAi ? "Checking…" : "Check AI Providers"}
                  </button>
                </div>
              </div>
              {aiChecks.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {aiChecks.map((c) => (
                    <div key={c.provider} className="rounded-xl border border-border bg-background/60 p-3 text-xs">
                      <p className="font-semibold">{c.provider}</p>
                      <p className={c.status === "ok" ? "text-sage" : "text-bug"}>{c.status}</p>
                      <p className="text-muted-foreground">{c.detail}{c.ms ? ` · ${c.ms}ms` : ""}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Server Error Log ({data.errorLogs?.length ?? 0})</h2>
                  {(data.errorLogs?.length ?? 0) > 0 && (
                    <button type="button" onClick={() => void clearErrors()} className="text-xs text-muted-foreground underline">
                      Clear
                    </button>
                  )}
                </div>
                <div className="max-h-80 space-y-2 overflow-y-auto">
                  {data.errorLogs?.map((err) => (
                    <div key={err.id} className="rounded-xl border border-bug/30 bg-background/60 p-3 text-xs">
                      <p className="font-semibold text-bug">{err.source} · {new Date(err.created_at).toLocaleString()}</p>
                      <p className="mt-1">{err.message}</p>
                    </div>
                  ))}
                  {!data.errorLogs?.length && <p className="text-xs text-muted-foreground">No server errors logged.</p>}
                </div>
              </section>

              <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
                <h2 className="text-sm font-semibold">Admin Audit Log ({data.auditLogs?.length ?? 0})</h2>
                <div className="max-h-80 space-y-2 overflow-y-auto">
                  {data.auditLogs?.map((a) => (
                    <div key={a.id} className="rounded-xl border border-border bg-background/60 p-3 text-xs">
                      <p className="font-semibold">{a.action} · <span className="text-muted-foreground">{new Date(a.created_at).toLocaleString()}</span></p>
                      <p className="mt-0.5 break-all text-muted-foreground">{a.detail}</p>
                    </div>
                  ))}
                  {!data.auditLogs?.length && <p className="text-xs text-muted-foreground">No admin actions yet.</p>}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
