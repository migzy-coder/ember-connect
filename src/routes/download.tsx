import { createFileRoute } from "@tanstack/react-router";
import { Download, Laptop, RefreshCw, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BackHeader, LargeTitle, Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
import { pageHead } from "@/components/ember/meta";
import { useLocale } from "@/lib/locale";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const WINDOWS_RELEASE_URL = "https://github.com/migzy-coder/ember-connect/releases/latest";

export const Route = createFileRoute("/download")({
  head: () => pageHead("Download Ember", "Get Ember on Windows, iPhone, and Android with automatic updates."),
  component: DownloadPage,
});

function DownloadPage() {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const installEvent = useRef<InstallEvent | null>(null);
  const [canInstallPwa, setCanInstallPwa] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    if (standalone) setInstalled(true);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      installEvent.current = event as InstallEvent;
      setCanInstallPwa(true);
    };
    const onInstalled = () => {
      setInstalled(true);
      setCanInstallPwa(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const installMobile = async () => {
    if (!installEvent.current) {
      setStatusMessage(
        fr
          ? "Sur iPhone (Safari) : touchez Partager puis « Sur l’écran d’accueil ». Sur Android (Chrome) : ouvrez le menu ⋮ puis « Installer l’application »."
          : "On iPhone (Safari): tap Share, then “Add to Home Screen”. On Android (Chrome): open the ⋮ menu, then “Install app”.",
      );
      return;
    }
    await installEvent.current.prompt();
    const choice = await installEvent.current.userChoice;
    installEvent.current = null;
    if (choice.outcome === "accepted") {
      setInstalled(true);
      setCanInstallPwa(false);
    }
  };

  return (
    <Screen>
      <BackHeader title={fr ? "Télécharger" : "Download"} />
      <LargeTitle
        title={fr ? "Ember sur tous vos appareils" : "Get Ember everywhere"}
        subtitle={
          fr
            ? "Installez une fois — les mises à jour arrivent automatiquement."
            : "Install once — updates arrive automatically without reinstalling."
        }
      />

      <div className="space-y-4 pb-10">
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-3">
            <Laptop className="mt-0.5 size-6 shrink-0 text-sage" />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">{fr ? "Ember pour Windows (.exe)" : "Ember for Windows (.exe)"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {fr
                  ? "Tourne discrètement dans la barre des tâches avec notifications natives et mises à jour automatiques."
                  : "Runs in your system tray with native Windows notifications and automatic updates."}
              </p>
              <a
                href={WINDOWS_RELEASE_URL}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                <Download className="size-4" />
                {fr ? "Télécharger pour Windows" : "Download for Windows"}
              </a>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 size-6 shrink-0 text-sage" />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">{fr ? "Mobile (iPhone & Android)" : "Mobile (iPhone & Android)"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {fr
                  ? "S’installe directement sur votre écran d’accueil avec notifications push même quand l’application est fermée."
                  : "Installs directly to your home screen with background push notifications even when closed."}
              </p>
              <div className="mt-4">
                {installed ? (
                  <p className="text-sm font-medium text-sage">
                    {fr ? "Ember est déjà installé sur cet appareil." : "Ember is already installed on this device."}
                  </p>
                ) : (
                  <Pressable onClick={() => void installMobile()} className="inline-flex items-center gap-2 rounded-xl bg-secondary px-4 py-2.5 text-sm font-semibold">
                    <Download className="size-4" />
                    {canInstallPwa
                      ? fr ? "Installer sur cet appareil" : "Install on this device"
                      : fr ? "Comment installer sur iPhone / Android" : "How to install on iPhone / Android"}
                  </Pressable>
                )}
              </div>
              {statusMessage && <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{statusMessage}</p>}
            </div>
          </div>
        </section>

        <div className="flex items-start gap-3 rounded-xl bg-secondary/50 p-4 text-xs leading-relaxed text-muted-foreground">
          <RefreshCw className="mt-0.5 size-4 shrink-0 text-sage" />
          <p>
            {fr
              ? "Connectez-vous avec le même compte Ember sur votre téléphone et votre PC pour synchroniser vos rappels en temps réel."
              : "Sign in with the same Ember account on your phone and PC to sync reminders and receive alerts across devices."}
          </p>
        </div>
      </div>
    </Screen>
  );
}
