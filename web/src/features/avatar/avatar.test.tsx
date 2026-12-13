import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/authorization";
import { updateAvatarAction } from "./actions";
import {
  AVATAR_PRESETS,
  FEMALE_AVATARS,
  getAvatarSrc,
  isValidAvatarId,
  MALE_AVATARS,
} from "./avatar-catalog";
import { AvatarPickerDialog } from "./components/avatar-picker-dialog";

const { updateUserMock, refreshMock } = vi.hoisted(() => ({
  updateUserMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authorization")>();
  return { ...actual, requireUser: vi.fn() };
});
vi.mock("@/lib/db", () => ({
  db: { user: { update: updateUserMock } },
}));

describe("avatar catalog", () => {
  it("provides exactly 12 male and 12 female Disney preset avatars", () => {
    expect(MALE_AVATARS).toHaveLength(12);
    expect(FEMALE_AVATARS).toHaveLength(12);
    expect(AVATAR_PRESETS).toHaveLength(24);
    expect(isValidAvatarId("male-01")).toBe(true);
    expect(isValidAvatarId("female-12")).toBe(true);
    expect(isValidAvatarId("https://evil.example/x.png")).toBe(false);
    expect(getAvatarSrc("female-01")).toBe("/avatars/female-01.webp");
    expect(getAvatarSrc("unknown")).toBeNull();
  });
});

describe("updateAvatarAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue({
      id: "user-1",
      name: "林悦",
      role: "SUPERVISOR",
      teamId: "team-1",
    });
  });

  it("rejects non-preset avatar values without touching the database", async () => {
    const result = await updateAvatarAction("https://evil.example/a.png");
    expect(result).toMatchObject({ ok: false, code: "INVALID_AVATAR" });
    expect(updateUserMock).not.toHaveBeenCalled();
  });

  it("persists a valid preset avatar and revalidates workspace layout", async () => {
    updateUserMock.mockResolvedValue({ id: "user-1", avatar: "female-05" });

    const result = await updateAvatarAction("female-05");
    expect(result).toEqual({ ok: true, avatar: "female-05" });
    expect(updateUserMock).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { avatar: "female-05" },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("allows clearing back to the default initial avatar", async () => {
    updateUserMock.mockResolvedValue({ id: "user-1", avatar: null });

    const result = await updateAvatarAction(null);
    expect(result).toEqual({ ok: true, avatar: null });
    expect(updateUserMock).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { avatar: null },
    });
  });
});

describe("AvatarPickerDialog", () => {
  it("switches between male and female avatar tabs and saves selection", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ ok: true, avatar: "female-03" });
    const onUpdated = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <AvatarPickerDialog
        open
        onOpenChange={onOpenChange}
        userName="林悦"
        currentAvatar="male-01"
        onUpdated={onUpdated}
        onSave={onSave}
      />,
    );

    expect(screen.getByRole("tab", { name: "男生 (12)" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await user.click(screen.getByRole("tab", { name: "女生 (12)" }));
    await user.click(screen.getByRole("button", { name: "选择头像：金丝眼镜女" }));
    await user.click(screen.getByRole("button", { name: "保存头像" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith("female-03"));
    expect(onUpdated).toHaveBeenCalledWith("female-03");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
