import { render, screen } from "@testing-library/react";
import { enUS } from "date-fns/locale";

import { Calendar } from "@/components/ui/calendar";

const july2026 = new Date(2026, 6, 1);

describe("Calendar locale", () => {
  it("shows a Simplified Chinese month and weekdays by default", () => {
    render(<Calendar month={july2026} />);

    expect(screen.getByText("2026年7月")).toBeVisible();
    expect(screen.getByText("一", { selector: "th" })).toBeVisible();
  });

  it("preserves an explicit caller locale", () => {
    render(<Calendar locale={enUS} month={july2026} />);

    expect(screen.getByText("July 2026")).toBeVisible();
    expect(screen.getByText("Mo", { selector: "th" })).toBeVisible();
  });
});
