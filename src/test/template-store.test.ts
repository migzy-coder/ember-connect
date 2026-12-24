import { describe, expect, it } from "vitest";
import { templateStore } from "@/lib/template-store";

describe("reminder template snapshots", () => {
  it("keeps its snapshot stable until a template is saved", () => {
    const first = templateStore.list();
    expect(templateStore.list()).toBe(first);

    templateStore.save({ name: "Test reminder", title: "Test reminder", body: "", category: "other" });

    const updated = templateStore.list();
    expect(updated).not.toBe(first);
    expect(updated.at(-1)?.name).toBe("Test reminder");
    expect(templateStore.list()).toBe(updated);
  });
});
