import { Link } from "@tanstack/react-router";
import { Laptop, Moon, Sun, SunMoon } from "lucide-react";
import { useState } from "react";
import { setThemePref, useThemePref, type ThemePref } from "@/lib/theme";
import { Pressable } from "./Pressable";
import { Segmented } from "./Segmented";
import { Sheet } from "./Sheet";
import logo from "@/assets/ember-logo-medallion.png.asset.json";

/** Profile button in the header: opens a sheet with appearance and device settings. */
export function AppMenu() {
  const [open, setOpen] = useState(false);
  const pref = useThemePref();
  const Icon = pref === "light" ? Sun : pref === "dark" ? Moon : SunMoon;
  return (
    <>
      <Pressable aria-label="Settings" onClick={() => setOpen(true)} className="size-10 overflow-hidden rounded-full ring-1 ring-border">
        <img src={logo.url} alt="" className="size-full object-cover" />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title="Settings">
        <div className="flex flex-col gap-5 px-2 pb-3">
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
              <Icon className="size-4" /> Appearance
            </p>
            <Segmented<ThemePref>
              label="Appearance"
              value={pref}
              onChange={setThemePref}
              options={[
                { id: "light", label: "Light" },
                { id: "dark", label: "Dark" },
                { id: "system", label: "Automatic" },
              ]}
            />
          </div>
          <Link
            to="/connect"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 rounded-2xl bg-secondary px-4 py-3.5 font-medium active:opacity-70"
          >
            <Laptop className="size-5" /> Connect to your PC
          </Link>
        </div>
      </Sheet>
    </>
  );
}
