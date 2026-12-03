import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, api } from "./api";

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api client", () => {
  it("requests the public node directory from the configured base URL", async () => {
    const fetchMock = mockFetch(200, []);
    const nodes = await api.getNodes();

    expect(nodes).toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/api/nodes",
      expect.objectContaining({ headers: expect.objectContaining({ "Content-Type": "application/json" }) }),
    );
  });

  it("attaches the bearer token to authenticated calls", async () => {
    const fetchMock = mockFetch(200, { user_id: 1, username: "ana", role: "motorist", created_at: "" });
    await api.me("token-123");

    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers.Authorization).toBe("Bearer token-123");
  });

  it("surfaces the API error detail instead of throwing a bare status", async () => {
    mockFetch(401, { detail: "Invalid or missing X-Gateway-Key gateway credential" });

    await expect(api.getNodes()).rejects.toBeInstanceOf(ApiError);
    await expect(api.getNodes()).rejects.toMatchObject({
      status: 401,
      message: "Invalid or missing X-Gateway-Key gateway credential",
    });
  });

  it("sends report submissions as JSON with the chosen status", async () => {
    const fetchMock = mockFetch(201, { report_id: 9 });
    await api.submitReport(
      { node_id: 2, reported_status: "Submerged / Not Passable", remarks: "Knee deep" },
      "token-abc",
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/api/reports");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      node_id: 2,
      reported_status: "Submerged / Not Passable",
      remarks: "Knee deep",
    });
    expect(init.headers.Authorization).toBe("Bearer token-abc");
  });
});
