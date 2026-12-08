import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useKeyboardViewport } from "./keyboard";

afterEach(() => vi.restoreAllMocks());

describe("visible editor viewport", () => {
  it("follows keyboard resizing and viewport panning", () => {
    const viewport = new EventTarget();
    Object.assign(viewport, { height: 844, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport });
    const { result, unmount } = renderHook(() => useKeyboardViewport());
    expect(result.current).toEqual({ height: 844, top: 0 });
    act(() => { Object.assign(viewport, { height: 480, offsetTop: 24 }); viewport.dispatchEvent(new Event("resize")); });
    expect(result.current).toEqual({ height: 480, top: 24 });
    unmount();
  });
});