import { getNodeException } from "./exceptions";

describe("getNodeException", () => {
  const shanghaiMidnight = new Date("2026-07-21T16:00:00.000Z");

  it("marks an unfinished node planned before the Shanghai current day as overdue", () => {
    expect(
      getNodeException(
        {
          status: "IN_PROGRESS",
          plannedCompletedAt: "2026-07-21T15:59:59.999Z",
          actualCompletedAt: null,
        },
        shanghaiMidnight,
      ),
    ).toBe("OVERDUE");
  });

  it("does not mark an unfinished node planned on the Shanghai current day as overdue", () => {
    expect(
      getNodeException(
        {
          status: "BLOCKED",
          plannedCompletedAt: "2026-07-21T16:00:00.000Z",
          actualCompletedAt: null,
        },
        new Date("2026-07-22T15:59:59.999Z"),
      ),
    ).toBeNull();
  });

  it("marks a completed node whose actual Shanghai day is after its planned day as completed late", () => {
    expect(
      getNodeException(
        {
          status: "COMPLETED",
          plannedCompletedAt: "2026-07-20T15:59:59.999Z",
          actualCompletedAt: "2026-07-20T16:00:00.000Z",
        },
        shanghaiMidnight,
      ),
    ).toBe("COMPLETED_LATE");
  });

  it("does not mark a completed node finished later on the same Shanghai day", () => {
    expect(
      getNodeException(
        {
          status: "COMPLETED",
          plannedCompletedAt: "2026-07-20T00:00:00.000Z",
          actualCompletedAt: "2026-07-20T15:59:59.999Z",
        },
        shanghaiMidnight,
      ),
    ).toBeNull();
  });

  it("ignores nodes without a planned date", () => {
    expect(
      getNodeException(
        {
          status: "BLOCKED",
          plannedCompletedAt: null,
          actualCompletedAt: null,
        },
        shanghaiMidnight,
      ),
    ).toBeNull();
  });

  it("does not infer completed-late without an actual completion date", () => {
    expect(
      getNodeException(
        {
          status: "COMPLETED",
          plannedCompletedAt: "2026-07-20T00:00:00.000Z",
          actualCompletedAt: null,
        },
        shanghaiMidnight,
      ),
    ).toBeNull();
  });
});
