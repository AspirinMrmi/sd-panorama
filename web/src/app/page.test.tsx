import { render, screen } from "@testing-library/react";
import Home from "./page";

describe("Home", () => {
  it("identifies the SD project workspace", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: "SD 项目工作台" })).toBeInTheDocument();
  });
});
