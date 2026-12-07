export function welcome(opt?: { theme?: "light" | "dark"; autoClose?: boolean; holdMs?: number; onDone?: () => void }): { close: () => void; root: HTMLElement };
export function inline(host: HTMLElement, opt?: { size?: number; color?: string }): { el: SVGElement; destroy: () => void };
