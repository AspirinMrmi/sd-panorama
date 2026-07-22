import { db } from "@/lib/db";
import { GET } from "./route";

vi.mock("@/lib/db", () => ({
  db: { $queryRaw: vi.fn() },
}));

describe("GET /api/health", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns a minimal no-store response when the database is reachable", async () => {
    vi.mocked(db.$queryRaw).mockResolvedValue([{ ok: 1 }]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });

  it("does not expose database errors or secrets when unavailable", async () => {
    vi.mocked(db.$queryRaw).mockRejectedValue(
      new Error("password=secret host=internal-db"),
    );

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.text()).toBe('{"status":"unavailable"}');
  });
});
