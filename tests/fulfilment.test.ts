import { expect, it } from "vitest";
import { canSetFulfilment, canSetOrderStatus } from "../lib/fulfilment";
import { shouldCheckForAlert } from "../lib/email/reminders";

it("only permits the next paid stage and never reopens a final order", () => {
  expect(canSetFulfilment("unfulfilled", "preparing", false)).toBe(false);
  expect(canSetFulfilment("preparing", "shipped", true)).toBe(true);
  expect(canSetFulfilment("preparing", "delivered", true)).toBe(false);
  expect(canSetFulfilment("shipped", "preparing", true)).toBe(false);
  expect(canSetFulfilment("cancelled", "unfulfilled", true)).toBe(false);
  expect(canSetOrderStatus("confirmed", "completed", "preparing", true)).toBe(
    false,
  );
  expect(canSetOrderStatus("confirmed", "completed", "delivered", true)).toBe(
    true,
  );
  expect(canSetOrderStatus("confirmed", "cancelled", "unfulfilled", true)).toBe(
    false,
  );
  expect(canSetOrderStatus("refunded", "confirmed", "shipped", true)).toBe(
    false,
  );
});
it("checks unchanged issues weekly, new or delayed failures immediately", () => {
  const now = Date.now();
  const yesterday = new Date(now - 86400000).toISOString();
  expect(shouldCheckForAlert(null, now, false, false)).toBe(true);
  expect(shouldCheckForAlert(yesterday, now, false, false)).toBe(false);
  expect(shouldCheckForAlert(yesterday, now, true, false)).toBe(true);
  expect(shouldCheckForAlert(yesterday, now, false, true)).toBe(true);
  expect(shouldCheckForAlert(yesterday, now + 6 * 86400000, false, false)).toBe(
    true,
  );
});
