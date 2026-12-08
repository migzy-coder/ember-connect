import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";

const NavigationDirection = createContext(1);

/** History owns direction so back buttons, edge gestures and browser Back agree. */
export function NavigationMotion({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [direction, setDirection] = useState(1);
  useEffect(() => router.history.subscribe(({ action }) => {
    setDirection(action.type === "BACK" || (action.type === "GO" && action.index < 0) ? -1 : 1);
  }), [router]);
  return <NavigationDirection.Provider value={direction}>{children}</NavigationDirection.Provider>;
}

export const useNavigationDirection = () => useContext(NavigationDirection);