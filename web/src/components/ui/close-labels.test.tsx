import { render, screen } from "@testing-library/react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";

describe("shared close labels", () => {
  it("labels dialog close controls in Simplified Chinese", () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>对话框标题</DialogTitle>
          <DialogDescription>对话框说明</DialogDescription>
          <DialogFooter showCloseButton />
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getAllByRole("button", { name: "关闭" })).toHaveLength(2);
    expect(screen.getByText("关闭", { selector: "button" })).toBeVisible();
  });

  it("labels the sheet close control in Simplified Chinese", () => {
    render(
      <Sheet defaultOpen>
        <SheetContent>
          <SheetTitle>抽屉标题</SheetTitle>
          <SheetDescription>抽屉说明</SheetDescription>
        </SheetContent>
      </Sheet>,
    );

    expect(screen.getByRole("button", { name: "关闭" })).toBeVisible();
  });
});
