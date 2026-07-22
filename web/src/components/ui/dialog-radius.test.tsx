import { render, screen } from "@testing-library/react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";

const oversizedRadius = /rounded-(?:[trblxy]+-)?(?:xl|2xl|3xl)/;

function expectNoOversizedRadius(element: HTMLElement) {
  expect(element.className).not.toMatch(oversizedRadius);
}

describe("shared dialog radius", () => {
  it("keeps DialogContent and its visible footer at 8px or less", () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>编辑项目</DialogTitle>
          <DialogDescription>项目资料</DialogDescription>
          <DialogFooter>操作</DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    const content = screen.getByRole("dialog");
    const footer = document.querySelector(
      '[data-slot="dialog-footer"]',
    ) as HTMLElement;
    expect(content).toHaveClass("rounded-lg");
    expect(footer).toHaveClass("rounded-b-lg");
    expectNoOversizedRadius(content);
    expectNoOversizedRadius(footer);
  });

  it("keeps AlertDialogContent and its visible footer at 8px or less", () => {
    render(
      <AlertDialog defaultOpen>
        <AlertDialogContent>
          <AlertDialogTitle>确认完成</AlertDialogTitle>
          <AlertDialogDescription>完成后项目将归档</AlertDialogDescription>
          <AlertDialogFooter>操作</AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    const content = screen.getByRole("alertdialog");
    const footer = document.querySelector(
      '[data-slot="alert-dialog-footer"]',
    ) as HTMLElement;
    expect(content).toHaveClass("rounded-lg");
    expect(footer).toHaveClass("rounded-b-lg");
    expectNoOversizedRadius(content);
    expectNoOversizedRadius(footer);
  });
});
