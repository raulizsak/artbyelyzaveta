import { expect, test, type BrowserContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { createHmac, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { localSupabaseConfig } from "../../scripts/local-supabase.cjs";

const config = localSupabaseConfig();
const admin = createClient(config.API_URL, config.SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const users: string[] = [];
const paintings: string[] = [];
const discounts: string[] = [];
const orders: string[] = [];
const events: string[] = [];

function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "").toUpperCase()]
    .map((letter) => alphabet.indexOf(letter).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(
    bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  return String(
    (digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 1_000_000,
  ).padStart(6, "0");
}

async function identity(
  context: BrowserContext,
  role: "admin" | "customer",
  aal2: boolean,
) {
  const email = `local-qa-${randomUUID()}@example.test`;
  const password = `LocalQa-${randomUUID()}`;
  const result = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  expect(result.error).toBeNull();
  const id = result.data.user!.id;
  users.push(id);
  expect(
    (await admin.from("profiles").update({ role }).eq("id", id)).error,
  ).toBeNull();
  let jar: { name: string; value: string }[] = [];
  const client = createServerClient(config.API_URL, config.ANON_KEY, {
    cookies: {
      getAll: () => jar,
      setAll: (values) => {
        for (const value of values) {
          jar = jar.filter((item) => item.name !== value.name);
          jar.push({ name: value.name, value: value.value });
        }
      },
    },
  });
  expect(
    (await client.auth.signInWithPassword({ email, password })).error,
  ).toBeNull();
  if (aal2) {
    const factor = await client.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Local isolated QA",
    });
    expect(factor.error).toBeNull();
    if (!factor.data || factor.data.type !== "totp")
      throw new Error("Local TOTP enrollment failed");
    expect(
      (
        await client.auth.mfa.challengeAndVerify({
          factorId: factor.data.id,
          code: totp(factor.data.totp.secret),
        })
      ).error,
    ).toBeNull();
  }
  await context.addCookies(
    jar
      .filter((cookie) => cookie.value)
      .map((cookie) => ({
        ...cookie,
        domain: "127.0.0.1",
        path: "/",
        sameSite: "Lax" as const,
      })),
  );
  return client;
}

test.afterEach(async () => {
  for (const id of orders.splice(0)) {
    await admin.from("order_items").delete().eq("order_id", id);
    await admin.from("orders").delete().eq("id", id);
  }
  for (const id of events.splice(0))
    await admin.from("stripe_events").delete().eq("stripe_event_id", id);
  for (const id of discounts.splice(0))
    await admin.from("discounts").delete().eq("id", id);
  for (const id of paintings.splice(0)) {
    // IDs below were returned by this test's local painting-create response.
    for (const bucket of ["artwork-public", "artwork-originals"]) {
      const { data: groups } = await admin.storage.from(bucket).list(id);
      const paths: string[] = [];
      for (const group of groups ?? []) {
        if (!/^[a-f0-9-]{36}$/.test(group.name)) continue;
        const { data: files } = await admin.storage
          .from(bucket)
          .list(`${id}/${group.name}`);
        for (const file of files ?? [])
          if (
            /^(original\.(jpg|png|webp)|(thumbnail|card|main|large)\.webp)$/.test(
              file.name,
            )
          )
            paths.push(`${id}/${group.name}/${file.name}`);
      }
      if (paths.length) await admin.storage.from(bucket).remove(paths);
    }
    await admin.from("paintings").delete().eq("id", id);
  }
  for (const id of users.splice(0)) await admin.auth.admin.deleteUser(id);
});

test("real local admin creates, uploads, reorders, publishes, edits and archives artwork", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(180_000);
  await identity(context, "admin", true);
  await page.goto("/admin/paintings/new");
  await expect(
    page.getByRole("heading", { name: "Add a painting" }),
  ).toBeVisible();
  const title = `Local QA ${randomUUID().slice(0, 8)}`;
  const discountCode = `QA${randomUUID().slice(0, 8).toUpperCase()}`;
  const discount = await admin
    .from("discounts")
    .insert({
      code: discountCode,
      discount_type: "fixed_amount",
      amount_off_cents: 10000,
      starts_at: new Date(Date.now() - 60000).toISOString(),
    })
    .select("id")
    .single();
  expect(discount.error).toBeNull();
  discounts.push(discount.data!.id);
  const slug = title.toLowerCase().replaceAll(" ", "-");
  await page.getByLabel("Painting title", { exact: true }).fill(title);
  await page.getByLabel("Price (AUD)", { exact: true }).fill("850.25");
  const cost = page.getByLabel("Shipping cost (AUD)", { exact: true });
  await page.getByLabel("Width", { exact: true }).fill("30");
  for (const [height, expected] of [
    ["40", "15.00"],
    ["41", "20.00"],
    ["60", "20.00"],
    ["61", "30.00"],
  ]) {
    await page.getByLabel("Height", { exact: true }).fill(height);
    await expect(cost).toHaveValue(expected);
  }
  await page.getByLabel("Override automatic shipping").check();
  await page.getByLabel("Shipping cost (AUD)", { exact: true }).fill("25.50");
  await page.getByLabel("Width", { exact: true }).fill("60");
  await page.getByLabel("Height", { exact: true }).fill("80");
  await expect(
    page.getByLabel("Artwork orientation", { exact: true }),
  ).toHaveValue("portrait");
  await page
    .getByLabel("Short description", { exact: true })
    .fill("Isolated local QA only. Never published to the live store.");
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .filter({ visible: true })
    .selectOption("available");
  await page
    .locator('input[type="file"]')
    .setInputFiles([
      resolve("public/optimized/artwork/cows-at-dusk-gallery-wall-main.webp"),
      resolve("public/optimized/artwork/cows-at-dusk-warm-room-main.webp"),
    ]);
  await page
    .getByRole("button", { name: "Move image earlier", exact: true })
    .nth(1)
    .click();
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/admin/paintings") &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Save painting", exact: true })
    .first()
    .click();
  const response = await created;
  expect(response.status()).toBe(201);
  const id = (await response.json()).id as string;
  paintings.push(id);
  await expect(page).toHaveURL(new RegExp(`/admin/paintings/${id}$`), {
    timeout: 30_000,
  });
  await expect(
    page.getByRole("button", { name: "Save painting", exact: true }).first(),
  ).toBeEnabled();
  const saved = await admin.from("paintings").select("*").eq("id", id).single();
  expect(saved.data).toMatchObject({
    status: "available",
    price_cents: 85025,
    shipping_cents: 2550,
    width_cm: 60,
    height_cm: 80,
    orientation: "portrait",
    slug,
  });
  const { data: media } = await admin
    .from("painting_media")
    .select("*")
    .eq("painting_id", id);
  expect(media).toHaveLength(10);
  expect(
    media!
      .filter((item) => item.variant === "main")
      .map((item) => item.position)
      .sort(),
  ).toEqual([0, 1]);
  const publicImage = media!.find((item) => item.variant === "main")!;
  expect(
    (
      await page.request.get(
        `${config.API_URL}/storage/v1/object/public/artwork-public/${publicImage.storage_path}`,
      )
    ).status(),
  ).toBe(200);
  await page.goto(`/shop?orientation=portrait&q=${encodeURIComponent(title)}`);
  await expect(page.getByRole("link", { name: `View ${title}` })).toBeVisible();
  await page.getByRole("link", { name: `View ${title}` }).click();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Show view/ })).toHaveCount(2);
  await page
    .getByRole("button", { name: "Add original to bag", exact: true })
    .click();
  await page.getByRole("button", { name: "Close drawer", exact: true }).click();
  await page.goto("/checkout");
  await page.getByLabel("First name", { exact: true }).fill("Local");
  await page.getByLabel("Last name", { exact: true }).fill("QA");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("collection-qa@example.test");
  await page.getByLabel("Phone number", { exact: true }).fill("0400000000");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel(/Personal collection/).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Review and payment", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".checkout-totals").getByText("$0.00", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Discount code", { exact: true }).fill(discountCode);
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.locator(".checkout-summary__total")).toContainText(
    "$750.25",
  );
  await page.getByLabel("Discount code", { exact: true }).fill("INVALIDCODE");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByText("This discount code isn't valid.")).toBeVisible();
  await page
    .locator(".review-grid")
    .getByRole("button", { name: "Edit", exact: true })
    .nth(1)
    .click();
  await page.getByLabel(/Shipping/).check();
  await page
    .getByLabel("Street address", { exact: true })
    .fill("1 Local Test Street");
  await page.getByLabel("Suburb / city", { exact: true }).fill("Melbourne");
  await page.getByLabel("Postcode", { exact: true }).fill("3000");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".checkout-summary__total")).toContainText(
    "$775.75",
  );
  await expect(page.locator(".checkout-totals")).toContainText("$25.50");
  expect(
    (await page.request.post("/api/checkout/session", { data: {} })).status(),
  ).toBe(503);
  await page.goto(`/admin/paintings/${id}`);
  await page
    .getByRole("textbox", { name: "Painting title", exact: true })
    .fill(`${title} Edited`);
  await page
    .getByLabel("Price (AUD)", { exact: true })
    .filter({ visible: true })
    .fill("900.50");
  await page
    .locator('.painting-editor__form:visible input[type="file"]')
    .setInputFiles(
      resolve("public/optimized/artwork/cows-at-dusk-modern-room-main.webp"),
    );
  await page
    .getByRole("button", { name: "Move image earlier", exact: true })
    .nth(2)
    .click();
  await page
    .getByRole("button", { name: "Move image earlier", exact: true })
    .nth(1)
    .click();
  await page
    .getByRole("button", { name: "Remove image", exact: true })
    .nth(2)
    .click();
  await page
    .getByRole("button", { name: "Save painting", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Save painting", exact: true }).first(),
  ).toBeEnabled({ timeout: 30_000 });
  await expect(
    page.locator(".painting-editor__form > .form-error"),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Painting title", exact: true }),
  ).toHaveValue(`${title} Edited`);
  await expect(page.locator(".painting-media-item")).toHaveCount(2);
  expect(
    (
      await admin
        .from("paintings")
        .select("slug,price_cents")
        .eq("id", id)
        .single()
    ).data,
  ).toMatchObject({ slug, price_cents: 90050 });
  await page.screenshot({
    path: testInfo.outputPath("admin-edited.png"),
    fullPage: true,
  });
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .filter({ visible: true })
    .selectOption("sold");
  await page
    .getByRole("button", { name: "Save painting", exact: true })
    .first()
    .click();
  await expect
    .poll(
      async () =>
        (await admin.from("paintings").select("status").eq("id", id).single())
          .data?.status,
    )
    .toBe("sold");
  await page.reload();
  await expect(
    page
      .getByRole("combobox", { name: "Status", exact: true })
      .filter({ visible: true }),
  ).toHaveValue("sold");
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .filter({ visible: true })
    .selectOption("archived");
  await page
    .getByRole("button", { name: "Save painting", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Save painting", exact: true }).first(),
  ).toBeEnabled();
  await expect(
    page.locator(".painting-editor__form > .form-error"),
  ).toHaveCount(0);
  await page.goto(`/shop?q=${encodeURIComponent(title)}`);
  await expect(
    page.getByRole("heading", { name: "No works found" }),
  ).toBeVisible();
  for (const route of [
    "/admin",
    "/admin/paintings",
    "/admin/orders",
    "/admin/enquiries",
    "/admin/enquiries?view=commissions",
    "/admin/notifications",
    "/admin/notifications?view=history",
    "/admin/orders/ABE-2026-A1B2C3D4E5",
    "/admin/discounts",
    "/admin/discounts/new",
    "/admin/returns",
    "/admin/subscribers",
    "/account",
    "/account/addresses",
    "/account/profile",
    "/account/security",
    "/account/payment-methods",
    "/account/returns",
    "/account/orders",
  ]) {
    await page.goto(route);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.locator("h1").first()).toBeVisible();
    if (route === "/account/security")
      await expect(
        page.getByRole("button", { name: "Verify this session" }),
      ).toBeVisible();
    for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      if (overflow > 1)
        console.log(
          route,
          width,
          await page.evaluate(() =>
            Array.from(document.querySelectorAll("main *"))
              .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
              .slice(-10)
              .map((e) => [e.tagName, e.className, e.clientWidth]),
          ),
        );
      expect.soft(overflow, route + " at " + width).toBeLessThanOrEqual(1);
    }
    await expect(
      page.getByText("This page could not be shown.", { exact: true }),
    ).toHaveCount(0);
  }
  expect((await page.request.get("/api/health")).status()).toBe(200);
});

for (const method of ["collection", "shipping"] as const) {
  test(`one concurrent buyer and ordered fulfilment for ${method}`, async ({
    page,
    context,
  }) => {
    const shipping = method === "shipping" ? 2500 : 0;
    const id = randomUUID();
    paintings.push(id);
    expect(
      (
        await admin.from("paintings").insert({
          id,
          slug: `local-qa-${id}`,
          title: "Isolated concurrency fixture",
          price_cents: 50000,
          shipping_cents: 2500,
          shipping_override: true,
          currency: "AUD",
          status: "available",
          published_at: new Date().toISOString(),
        })
      ).error,
    ).toBeNull();
    const attempts = await Promise.all(
      [0, 1].map((buyer) =>
        admin.rpc("create_commerce_checkout", {
          p_painting_ids: [id],
          p_customer_user_id: null,
          p_customer_email: `concurrency-${buyer}@example.test`,
          p_customer_first_name: "Local",
          p_customer_last_name: "QA",
          p_customer_phone: null,
          p_shipping_address:
            method === "shipping"
              ? {
                  line1: "1 Gallery Lane",
                  suburb: "Melbourne",
                  state: "VIC",
                  postcode: "3000",
                  country: "AU",
                }
              : {},
          p_delivery_method: method,
          p_delivery_notes: null,
          p_discount_codes: [],
          p_reservation_minutes: 30,
        }),
      ),
    );
    expect(attempts.filter((result) => result.error === null)).toHaveLength(1);
    expect(attempts.filter((result) => result.error !== null)).toHaveLength(1);
    const winner = attempts.find((result) => result.error === null)!.data[0];
    orders.push(winner.order_id);
    expect(winner.shipping_cents).toBe(shipping);
    const event = `evt_local_qa_${randomUUID()}`;
    events.push(event);
    const payment = await admin.rpc("process_commerce_stripe_event", {
      p_event_id: event,
      p_event_type: "checkout.session.completed",
      p_mode: "test",
      p_data: {
        order_id: winner.order_id,
        payment_status: "paid",
        amount_total: 50000 + shipping,
        amount_shipping: shipping,
        amount_discount: 0,
        currency: "aud",
      },
    });
    expect(payment.error).toBeNull();
    expect(payment.data.status).toBe("processed");
    expect(
      (await admin.from("paintings").select("status").eq("id", id).single())
        .data!.status,
    ).toBe("sold");
    expect(
      (
        await admin
          .from("email_outbox")
          .select("id", { count: "exact" })
          .eq("order_id", winner.order_id)
      ).count,
    ).toBe(2);
    await identity(context, "admin", true);
    const url = "/admin/orders/" + winner.order_reference;
    await page.goto(url);
    const stage = page.getByRole("combobox", {
      name: "Fulfillment",
      exact: true,
    });
    await expect(stage).toHaveValue("unfulfilled");
    await expect(stage.locator('option[value="delivered"]')).toHaveJSProperty(
      "disabled",
      true,
    );
    await expect(
      page.getByLabel("Tracking number", { exact: true }),
    ).toHaveCount(method === "shipping" ? 1 : 0);
    for (const next of ["preparing", "shipped", "delivered"]) {
      await stage.selectOption(next);
      const saved = page.waitForResponse(
        (r) =>
          r.request().method() === "PATCH" && r.url().endsWith(winner.order_id),
      );
      await page
        .getByRole("button", { name: "Save update", exact: true })
        .click();
      expect((await saved).status()).toBe(200);
      await page.reload();
      await expect(stage).toHaveValue(next);
    }
    const order = await admin
      .from("orders")
      .select(
        "order_status,fulfillment_status,tracking_provider,tracking_number,next_tracking_check_at",
      )
      .eq("id", winner.order_id)
      .single();
    expect(order.data).toMatchObject({
      order_status: "completed",
      fulfillment_status: "delivered",
      tracking_provider: null,
      tracking_number: null,
      next_tracking_check_at: null,
    });
    if (method === "collection") {
      await expect(
        page
          .getByText("Your artwork has been collected.", { exact: true })
          .filter({ visible: true }),
      ).toHaveCount(1);
      await expect(
        page.getByRole("heading", { name: "Tracking", exact: true }),
      ).toHaveCount(0);
    }
    const notifications = await admin
      .from("email_outbox")
      .select("template")
      .eq("order_id", winner.order_id);
    expect(notifications.data?.map((r) => r.template).sort()).toEqual([
      "admin_new_order",
      "delivered",
      "order_confirmation",
      "order_update",
      "shipment",
    ]);
    const buyer = await identity(context, "customer", false);
    const buyerId = (await buyer.auth.getUser()).data.user!.id;
    const link = await admin
      .from("orders")
      .update({ customer_user_id: buyerId })
      .eq("id", winner.order_id);
    expect(link.error).toBeNull();
    await page.goto("/account/orders/" + winner.order_reference);
    await expect(page.locator("#order-progress-title:visible")).toHaveText(
      method === "collection" ? "Collected" : "Delivered",
    );
    await page.goto("/account/orders");
    await expect(
      page
        .getByText(winner.order_reference, { exact: false })
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
  });
}

test("customer confirms signup, recovers a password and signs in again", async ({
  page,
}) => {
  const email = "local-qa-" + randomUUID() + "@example.test";
  const password = "Local1-" + randomUUID();
  const replacement = "New2-" + randomUUID();
  const inbox = "http://127.0.0.1:55434/api/v1";
  async function followMail(type: string) {
    let link = "";
    await expect
      .poll(
        async () => {
          const result = await (
            await fetch(
              inbox + "/search?query=" + encodeURIComponent("to:" + email),
            )
          ).json();
          for (const { ID } of result.messages) {
            const message = await (
              await fetch(inbox + "/message/" + ID)
            ).json();
            const match = String(message.HTML).match(
              /href="([^"]*verify[^"]+)"/,
            );
            if (!match) continue;
            const url = new URL(match[1].replaceAll("&amp;", "&"));
            if (
              url.origin === config.API_URL &&
              url.searchParams.get("type") === type
            ) {
              link = url.href;
              return true;
            }
          }
          return false;
        },
        { timeout: 12000 },
      )
      .toBe(true);
    await page.goto(link);
  }
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Local");
  await page.getByLabel("Last name").fill("Collector");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  const signup = page.waitForResponse(
    (r) =>
      r.url().startsWith(config.API_URL + "/auth/v1/signup") &&
      r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByText("One more step")).toBeVisible();
  const created = await (await signup).json();
  expect(created.email).toBe(email);
  users.push(created.id);
  await followMail("signup");
  await expect(page).toHaveURL(/\/account$/);
  await page
    .getByRole("button", { name: "Sign out", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL("http://127.0.0.1:3000/");
  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("One more step")).toBeVisible();
  await followMail("recovery");
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("New password", { exact: true }).fill(replacement);
  await page.getByLabel("Confirm password").fill(replacement);
  await page
    .getByRole("button", { name: "Update password", exact: true })
    .click();
  await expect(page).toHaveURL(/\/account\/security$/);
  await page
    .getByRole("button", { name: "Sign out", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL("http://127.0.0.1:3000/");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(replacement);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
});

test("MFA admin reads both enquiry types without sending a message", async ({
  page,
  context,
}) => {
  await identity(context, "admin", true);
  const id = randomUUID();
  const base = {
    id,
    name: "Local tester",
    subject: "Local enquiry",
    consent: true,
    email: "local@example.test",
  };
  try {
    expect(
      (
        await admin
          .from("contact_enquiries")
          .insert({ ...base, message: "Contact example" })
      ).error,
    ).toBeNull();
    expect(
      (
        await admin
          .from("commission_enquiries")
          .insert({ ...base, notes: "Commission example" })
      ).error,
    ).toBeNull();
    await page.goto("/admin/enquiries");
    await page
      .locator("summary")
      .filter({ hasText: base.subject })
      .first()
      .click();
    await expect(
      page.getByText("Contact example", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Commissions", exact: true }).click();
    await page
      .locator("details")
      .filter({ hasText: "Commission example" })
      .locator("summary")
      .filter({ hasText: base.subject })
      .first()
      .click();
    await expect(
      page.getByText("Commission example", { exact: true }),
    ).toBeVisible();
  } finally {
    await admin.from("commission_enquiries").delete().eq("id", id);
    await admin.from("contact_enquiries").delete().eq("id", id);
  }
});

test("anonymous visitors, customers and AAL1 admins cannot use protected actions", async ({
  page,
  context,
}) => {
  expect(
    (await page.request.post("/api/admin/paintings", { data: {} })).status(),
  ).toBe(403);
  expect(
    (
      await page.request.get("/api/orders/ABE-2026-A1B2C3D4E5/invoice")
    ).status(),
  ).toBe(404);
  await identity(context, "customer", false);
  await page.goto("/admin/enquiries");
  await expect(page).toHaveURL(/\/account$/);
  expect(
    (await page.request.post("/api/admin/paintings", { data: {} })).status(),
  ).toBe(403);
  await context.clearCookies();
  await identity(context, "admin", false);
  await page.goto("/admin/enquiries");
  await expect(page).toHaveURL(/\/account\/security/);
  expect(
    (await page.request.post("/api/admin/paintings", { data: {} })).status(),
  ).toBe(403);
});
