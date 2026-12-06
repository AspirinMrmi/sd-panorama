import {
  ENCOURAGEMENT_MESSAGES,
  pickDailyEncouragement,
  pickDailyEncouragementWithStorage,
} from "./encouragements";

describe("ENCOURAGEMENT_MESSAGES", () => {
  it("contains 120 unique non-empty messages with zero overdue wording", () => {
    expect(ENCOURAGEMENT_MESSAGES.length).toBeGreaterThanOrEqual(120);
    expect(ENCOURAGEMENT_MESSAGES).toHaveLength(120);
    expect(new Set(ENCOURAGEMENT_MESSAGES).size).toBe(
      ENCOURAGEMENT_MESSAGES.length,
    );

    for (const msg of ENCOURAGEMENT_MESSAGES) {
      expect(msg.trim().length).toBeGreaterThan(0);
      expect(msg).not.toContain("逾期");
    }
  });
});

describe("pickDailyEncouragement", () => {
  it("excludes used indices and lastIndex when candidates are available", () => {
    const used = new Set<number>([0, 1]);
    const result = pickDailyEncouragement("2026-12-06", used, 2, () => 0);

    expect(result.index).toBe(3);
    expect(result.message).toBe(ENCOURAGEMENT_MESSAGES[3]);
    expect(used.has(3)).toBe(true);
  });

  it("cycles through all 120 messages without repeats and reshuffles after exhaustion", () => {
    const used = new Set<number>();
    const firstRoundIndices: number[] = [];
    let lastIndex = -1;

    for (let i = 0; i < ENCOURAGEMENT_MESSAGES.length; i += 1) {
      const picked = pickDailyEncouragement("2026-12-06", used, lastIndex);
      expect(picked.index).not.toBe(lastIndex);
      expect(ENCOURAGEMENT_MESSAGES[picked.index]).toBe(picked.message);
      firstRoundIndices.push(picked.index);
      lastIndex = picked.index;
    }

    expect(new Set(firstRoundIndices).size).toBe(ENCOURAGEMENT_MESSAGES.length);
    expect(used.size).toBe(ENCOURAGEMENT_MESSAGES.length);

    // 全部用完后清空重抽，且紧接着的这一条不与上一条重复
    const nextRoundFirst = pickDailyEncouragement(
      "2026-12-06",
      used,
      lastIndex,
      () => 0,
    );
    expect(nextRoundFirst.index).not.toBe(lastIndex);
    expect(used.size).toBe(1);
    expect(used.has(nextRoundFirst.index)).toBe(true);
  });

  it("handles edge cases where only lastIndex remains unused or randomFn is out of range", () => {
    const allExceptLast = new Set(
      Array.from({ length: ENCOURAGEMENT_MESSAGES.length - 1 }, (_, i) => i),
    );
    const remaining = ENCOURAGEMENT_MESSAGES.length - 1;

    const picked = pickDailyEncouragement(
      "2026-12-06",
      allExceptLast,
      remaining,
      () => 1,
    );
    expect(picked.index).toBe(remaining);
    expect(picked.message).toBe(ENCOURAGEMENT_MESSAGES[remaining]);
  });
});

describe("pickDailyEncouragementWithStorage", () => {
  const storageKey = "test-sd-todo-encouragements";

  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("persists daily state in localStorage across calls and resets on a new day", () => {
    const seenToday: string[] = [];

    for (let i = 0; i < ENCOURAGEMENT_MESSAGES.length; i += 1) {
      seenToday.push(
        pickDailyEncouragementWithStorage("2026-12-06", storageKey),
      );
    }

    expect(new Set(seenToday).size).toBe(ENCOURAGEMENT_MESSAGES.length);

    const stored = JSON.parse(
      window.localStorage.getItem(storageKey) ?? "{}",
    ) as {
      date: string;
      used: number[];
      lastIndex: number;
    };
    expect(stored.date).toBe("2026-12-06");
    expect(stored.used).toHaveLength(ENCOURAGEMENT_MESSAGES.length);

    const lastMessageDay1 = seenToday[seenToday.length - 1];
    const firstMessageDay2 = pickDailyEncouragementWithStorage(
      "2026-12-07",
      storageKey,
    );

    expect(firstMessageDay2).not.toBe(lastMessageDay1);
    const storedDay2 = JSON.parse(
      window.localStorage.getItem(storageKey) ?? "{}",
    ) as {
      date: string;
      used: number[];
    };
    expect(storedDay2.date).toBe("2026-12-07");
    expect(storedDay2.used).toHaveLength(1);
  });

  it("recovers cleanly from malformed localStorage JSON", () => {
    window.localStorage.setItem(storageKey, "{broken-json");

    const message = pickDailyEncouragementWithStorage("2026-12-06", storageKey);
    expect(ENCOURAGEMENT_MESSAGES).toContain(message);

    const stored = JSON.parse(
      window.localStorage.getItem(storageKey) ?? "{}",
    ) as {
      date: string;
      used: number[];
    };
    expect(stored.date).toBe("2026-12-06");
    expect(stored.used).toHaveLength(1);
  });

  it("degrades gracefully to in-memory state when localStorage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });

    const fallbackKey = "test-broken-storage-key";
    const picks: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      picks.push(pickDailyEncouragementWithStorage("2026-12-06", fallbackKey));
    }

    expect(new Set(picks).size).toBe(10);
    for (const msg of picks) {
      expect(ENCOURAGEMENT_MESSAGES).toContain(msg);
    }
  });

  it("degrades gracefully in SSR when window is undefined", () => {
    vi.stubGlobal("window", undefined);

    const ssrKey = "test-ssr-key";
    const first = pickDailyEncouragementWithStorage("2026-12-06", ssrKey);
    const second = pickDailyEncouragementWithStorage("2026-12-06", ssrKey);

    expect(ENCOURAGEMENT_MESSAGES).toContain(first);
    expect(ENCOURAGEMENT_MESSAGES).toContain(second);
    expect(second).not.toBe(first);
  });
});
