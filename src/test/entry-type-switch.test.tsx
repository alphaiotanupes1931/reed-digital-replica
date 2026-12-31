import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Choice } from "@/components/home-office/ui";

const LISTS: Record<string, string[]> = { Bill: ["Housing", "Food"], "Business expense": ["Software", "Travel"], Income: ["Salary", "Freelance"] };
const seen: string[] = [];

function EntryForm() {
  const [type, setType] = useState("Bill");
  const [category, setCategory] = useState("Housing");
  const list = LISTS[type];
  return (
    <form>
      {Object.keys(LISTS).map((t) => <button key={t} type="button" onClick={() => { setType(t); setCategory(LISTS[t][0]); }}>{t}</button>)}
      <Choice aria-label="Category" value={category} onChange={(v) => { seen.push(v); setCategory(v); }} options={list.includes(category) ? list : [category, ...list]} />
    </form>
  );
}

describe("switching the entry type", () => {
  it("never empties the category or blanks the screen, in any order", () => {
    render(<MemoryRouter><EntryForm /></MemoryRouter>);
    for (const t of ["Business expense", "Income", "Business expense", "Bill", "Income", "Bill"]) {
      fireEvent.click(screen.getByRole("button", { name: t }));
      expect(screen.getByRole("combobox", { name: "Category" })).toHaveTextContent(LISTS[t][0]);
    }
    expect(seen).not.toContain("");
  });
});
