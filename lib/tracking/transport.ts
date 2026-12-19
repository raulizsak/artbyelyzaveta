// Registration accepts the provider's "already registered" result. Retry the
// same number once on transport failure, without repeating the order update.
export function trackingTransport(fetcher: typeof fetch): typeof fetch {
  return async (input, init) => {
    const attempt = () =>
      fetcher(input, { ...init, signal: AbortSignal.timeout(5_000) });
    let delay = 500;
    let first: Response | undefined;
    try {
      first = await attempt();
    } catch {
      // A timeout or dropped connection can occur after the provider accepted it.
    }
    if (first) {
      if (![408, 429, 500, 502, 503, 504].includes(first.status)) return first;
      const retryAfter = first.headers.get("retry-after");
      if (retryAfter !== null) {
        const ms = /^\d+$/.test(retryAfter)
          ? Number(retryAfter) * 1000
          : Date.parse(retryAfter) - Date.now();
        // Defer longer or unknown waits to the operator's manual retry.
        if (!Number.isFinite(ms) || ms > 1_500) return first;
        delay = Math.max(delay, ms);
      }
      await first.body?.cancel().catch(() => undefined);
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
    return attempt();
  };
}
