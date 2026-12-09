import { Link } from "@tanstack/react-router";
import { UserRound } from "lucide-react";

/** Profile button in the header: opens a sheet with appearance and device settings. */
export function AppMenu() {
  return (
    <Link to="/profile" aria-label="Profile and settings" className="grid size-11 place-items-center rounded-full bg-secondary text-foreground"><UserRound className="size-5" /></Link>
  );
}
