import { createFileRoute } from "@tanstack/react-router";
import {
  Crown,
  Eye,
  EyeOff,
  Laptop,
  LogOut,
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
import type { AppFeatureFlags, AppPlanSettings, AppReleaseConfig } from "@/lib/server/app-config-store";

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
    aiToday: number;
    feedbackTotal: number;
  };
  flags: AppFeatureFlags;
  plans: AppPlanSettings;
  release: AppReleaseConfig;
  userPlans: Array<{ email: string; plan: string; note: string; granted_by: string; updated_at: string }>;
  users: Array<{ id: string; name: string; email: string; catches: number; devices: number; plan: string }>;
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
}

type Tab = "overview" | "features" | "plans" | "releases" | "feedback";

function KingConsole() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>("overview");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Form states
  const [vipEmail, setVipEmail] = useState("");
  const [vipPlan, setVipPlan] = useState<"studio" | "plus" | "free">("studio");
  const [vipNote, setVipNote] = useState("");
  const [stagedVersion, setStagedVersion] = useState("");
  const [testerEmails, setTesterEmails] = useState("");
  const [releaseNotes, setReleaseNotes] = useState("");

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
    setTimeout(() => setStatusMsg(""), 3500);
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

  const updateFeedbackStatus = async (id: string, status: "new" | "reviewed" | "resolved") => {
    const res = await fetch("/api/king/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      await loadDashboard();
    }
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
    { id: "features", label: "Features & AI", icon: Sliders },
    { id: "plans", label: "Plans & VIP", icon: Sparkles },
    { id: "releases", label: "Releases", icon: Rocket },
    { id: "feedback", label: `Feedback (${data.feedback.length})`, icon: MessageSquareHeart },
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
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: "Total users", value: data.stats.users },
                { label: "Total catches", value: data.stats.catches },
                { label: "Active reminders", value: data.stats.activeReminders },
                { label: "Devices", value: data.stats.devices },
                { label: "Push enabled", value: data.stats.pushSubscriptions },
                { label: "AI Qs today", value: data.stats.aiToday },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">{s.value}</p>
                </div>
              ))}
            </div>

            <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
              <h2 className="mb-3 text-sm font-semibold">Users ({data.users.length})</h2>
              <div className="space-y-2">
                {data.users.map((u) => (
                  <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">{u.name}</p>
                      <p className="truncate text-muted-foreground">{u.email || u.id}</p>
                    </div>
                    <div className="flex items-center gap-3 text-muted-foreground">
                      <span>{u.catches} catches</span>
                      <span>{u.devices} devices</span>
                      <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold uppercase text-foreground">{u.plan}</span>
                    </div>
                  </div>
                ))}
                {!data.users.length && <p className="text-xs text-muted-foreground">No users recorded yet.</p>}
              </div>
            </section>
          </>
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
                  max={100}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Staged Releases (Test on your phone first)</h2>
                <p className="text-xs text-muted-foreground">
                  Live for all users: <strong>{data.release.liveVersion}</strong> · Staged for testers: <strong>{data.release.stagedVersion}</strong>
                </p>
              </div>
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
      </main>
    </div>
  );
}
