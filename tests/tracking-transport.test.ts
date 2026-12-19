import { afterEach, describe, expect, it, vi } from "vitest";
import { trackingTransport } from "@/lib/tracking/transport";
import { registerAustraliaPostTracking } from "@/supabase/functions/tracking-webhook/seventeen-track";

describe("17TRACK registration retries", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const register = (fetcher: typeof fetch) =>
    registerAustraliaPostTracking(
      trackingTransport(fetcher),
      "test",
      "33ABC1234567",
    );

  it.each([401, 403, 422, 429])(
    "stops for HTTP %i or a long retry window",
    async (status) => {
      const fetcher = vi.fn(
        async () =>
          new Response(null, {
            status,
            headers: status === 429 ? { "Retry-After": "60" } : {},
          }),
      );
      expect((await register(fetcher)).ok).toBe(false);
      expect(fetcher).toHaveBeenCalledOnce();
    },
  );

  it("honours short provider waits and sends the same body only twice", async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(null, { status: 429, headers: { "Retry-After": "1" } }),
      )
      .mockResolvedValue(new Response(null, { status: 503 }));
    const result = register(fetcher);
    await vi.advanceTimersByTimeAsync(999);
    expect(fetcher).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect((await result).ok).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1][1]?.body).toEqual(
      fetcher.mock.calls[0][1]?.body,
    );
  });

  it("recovers an accepted request after its response was lost", async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("connection interrupted"))
      .mockResolvedValue(
        Response.json({
          code: 0,
          data: {
            accepted: [],
            rejected: [
              {
                number: "33ABC1234567",
                carrier: 1151,
                error: { code: -18019901 },
              },
            ],
          },
        }),
      );
    const result = register(fetcher);
    await vi.advanceTimersByTimeAsync(500);
    expect(await result).toMatchObject({ ok: true, alreadyRegistered: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
