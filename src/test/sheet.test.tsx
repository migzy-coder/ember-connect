import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Sheet } from "@/components/ember/Sheet";

function EditableSheet() {
  const [name, setName] = useState("");
  const [open, setOpen] = useState(true);
  return (
    <Sheet open={open} onClose={() => setOpen(false)} title="Edit name">
      <label>
        Name
        <input aria-label="Name" value={name} onChange={(event) => setName(event.target.value)} />
      </label>
    </Sheet>
  );
}

describe("Sheet form focus", () => {
  it("keeps the text field focused as controlled input state changes", async () => {
    render(<EditableSheet />);
    const input = await screen.findByRole("textbox", { name: "Name" });
    input.focus();

    fireEvent.change(input, { target: { value: "Miguel Yango" } });

    expect(input).toHaveValue("Miguel Yango");
    expect(input).toHaveFocus();
  });
});
