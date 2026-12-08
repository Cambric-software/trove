/**
 * SQL function tests.
 *
 * Run with:  npm run test:sql
 * Requires:  TEST_DATABASE_URL pointing at a local Postgres instance.
 *            In CI, Supabase is started via `supabase start`.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgresLib from "postgres";
import { getSql, resetDb, callFn, SEED, DB_URL_DIRECT } from "./helpers";
import type postgres from "postgres";

let sql: ReturnType<typeof getSql>;

beforeAll(async () => {
  sql = getSql();
  await resetDb(sql);
}, 120_000);

afterAll(async () => {
  await sql.end();
});

// ─── Helpers ────────────────────────────────────────────────────────────────

async function newPayment(opts: {
  profileId: string;
  amountPiastres: number;
  eventId: string;
  campaignId?: string;
}) {
  const campaignId = opts.campaignId ?? SEED.campaigns.open;
  const rows = await sql<{ id: string }[]>`
    INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
    VALUES (${opts.profileId}, 'mock', ${opts.amountPiastres}, 'pending')
    RETURNING id`;
  const paymentId = rows[0].id;

  const orows = await sql<{ id: string }[]>`
    INSERT INTO public.orders
      (campaign_id, profile_id, payment_id, status,
       subtotal_piastres, shipping_piastres, total_piastres,
       expires_at)
    VALUES
      (${campaignId}, ${opts.profileId}, ${paymentId}, 'pending_payment',
       37900, 3500, 41400, now() + interval '30 minutes')
    RETURNING id`;
  const orderId = orows[0].id;

  // Always insert an order_item so paid_units increments correctly.
  await sql`
    INSERT INTO public.order_items
      (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
    VALUES
      (${orderId}, ${SEED.variants.teeMBlack}, 1, 37900, 37900)`;

  return { paymentId, orderId };
}

// ─── mark_payment_paid ──────────────────────────────────────────────────────

describe("mark_payment_paid", () => {
  it("marks a pending order as paid and increments campaign paid_units", async () => {
    const { paymentId, orderId } = await newPayment({
      profileId: SEED.users.customer1,
      amountPiastres: 41400,
      eventId: "evt_basic_01",
    });

    const before = await sql<{ paid_units: number }[]>`
      SELECT paid_units FROM public.campaigns WHERE id = ${SEED.campaigns.open}`;

    const result: unknown = await callFn(
      sql,
      `public.mark_payment_paid('${paymentId}', 'evt_basic_01')`,
    );
    const res = result as { status: string; orders: Array<{ order_id: string; outcome: string }> };

    expect(res.status).toBe("processed");
    expect(res.orders[0].outcome).toBe("paid");

    const [order] = await sql<{ status: string }[]>`
      SELECT status FROM public.orders WHERE id = ${orderId}`;
    expect(order.status).toBe("paid");

    const [campaign] = await sql<{ paid_units: number }[]>`
      SELECT paid_units FROM public.campaigns WHERE id = ${SEED.campaigns.open}`;
    expect(campaign.paid_units).toBe(before[0].paid_units + 1);
  });

  it("is idempotent: duplicate webhook has no effect", async () => {
    const { paymentId } = await newPayment({
      profileId: SEED.users.customer1,
      amountPiastres: 41400,
      eventId: "evt_dup_01",
    });

    await callFn(sql, `public.mark_payment_paid('${paymentId}', 'evt_dup_01')`);

    const [unitsBefore] = await sql<{ paid_units: number }[]>`
      SELECT paid_units FROM public.campaigns WHERE id = ${SEED.campaigns.open}`;

    // Call again with the same event id.
    const result: unknown = await callFn(
      sql,
      `public.mark_payment_paid('${paymentId}', 'evt_dup_01')`,
    );
    expect((result as { status: string }).status).toBe("already_processed");

    const [unitsAfter] = await sql<{ paid_units: number }[]>`
      SELECT paid_units FROM public.campaigns WHERE id = ${SEED.campaigns.open}`;
    // Units must not have changed.
    expect(unitsAfter.paid_units).toBe(unitsBefore.paid_units);
  });

  it("sets campaign to funded when paid_units reaches min_units", async () => {
    // The open campaign has min_units=10. We need to push it over.
    // Reset paid_units to 9 to control the test precisely.
    await sql`UPDATE public.campaigns
              SET paid_units = 9, status = 'open', tiers_settled = false
              WHERE id = ${SEED.campaigns.open}`;

    const { paymentId } = await newPayment({
      profileId: SEED.users.customer2,
      amountPiastres: 41400,
      eventId: "evt_fund_01",
    });

    await callFn(sql, `public.mark_payment_paid('${paymentId}', 'evt_fund_01')`);

    const [campaign] = await sql<{ status: string; paid_units: number }[]>`
      SELECT status, paid_units FROM public.campaigns WHERE id = ${SEED.campaigns.open}`;
    expect(campaign.status).toBe("funded");
    expect(campaign.paid_units).toBe(10);

    // Restore for subsequent tests.
    await sql`UPDATE public.campaigns SET status = 'open', paid_units = 6 WHERE id = ${SEED.campaigns.open}`;
  });

  it("sets campaign to closed when paid_units reaches max_units", async () => {
    // Use the funded campaign (max_units=50, currently paid=12).
    await sql`UPDATE public.campaigns SET paid_units = 49, status = 'funded' WHERE id = ${SEED.campaigns.funded}`;

    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 63400, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.funded}, ${SEED.users.customer1}, ${paymentId}, 'pending_payment',
         59900, 3500, 63400, now() + interval '30 minutes')
      RETURNING id`;

    await sql`INSERT INTO public.order_items
      (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
      VALUES (${ord[0].id}, ${SEED.variants.powerbank10k}, 1, 59900, 59900)`;

    const eventId = `evt_cap_${Date.now()}`;
    await callFn(sql, `public.mark_payment_paid('${paymentId}', '${eventId}')`);

    const [campaign] = await sql<{ status: string }[]>`
      SELECT status FROM public.campaigns WHERE id = ${SEED.campaigns.funded}`;
    expect(campaign.status).toBe("closed");

    // Restore.
    await sql`UPDATE public.campaigns SET status='funded', paid_units=12, tiers_settled=false WHERE id=${SEED.campaigns.funded}`;
  });

  it("refunds order when payment arrives after campaign closed", async () => {
    // The 'closed' seed campaign (campaign 5) is already closed.
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer3}, 'mock', 44800, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.closed}, ${SEED.users.customer3}, ${paymentId}, 'pending_payment',
         37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;
    const orderId = ord[0].id;

    const eventId = `evt_late_${Date.now()}`;
    const result: unknown = await callFn(sql, `public.mark_payment_paid('${paymentId}', '${eventId}')`);
    const res = result as { orders: Array<{ outcome: string; reason: string }> };

    expect(res.orders[0].outcome).toBe("refunded");
    expect(res.orders[0].reason).toBe("late_payment");

    const [order] = await sql<{ status: string }[]>`SELECT status FROM public.orders WHERE id = ${orderId}`;
    expect(order.status).toBe("refund_pending");
  });

  it("two concurrent calls crossing the threshold fund exactly once", async () => {
    // sqlA acquires the payments row lock first. sqlB blocks on
    // `SELECT … FOR UPDATE` until sqlA commits. This serialises both
    // updates and verifies the row-lock prevents double-counting.
    await sql`UPDATE public.campaigns SET paid_units=9, status='open', tiers_settled=false WHERE id=${SEED.campaigns.open}`;

    // Create two separate orders on the open campaign (at paid_units=9),
    // one per customer. We use the shared connection only for setup.
    const makePayment = async (profileId: string) => {
      const pay = await sql<{ id: string }[]>`
        INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
        VALUES (${profileId}, 'mock', 41400, 'pending') RETURNING id`;
      const paymentId = pay[0].id;
      const ord = await sql<{ id: string }[]>`
        INSERT INTO public.orders
          (campaign_id, profile_id, payment_id, status,
           subtotal_piastres, shipping_piastres, total_piastres, expires_at)
        VALUES
          (${SEED.campaigns.open}, ${profileId}, ${paymentId},
           'pending_payment', 37900, 3500, 41400, now() + interval '30 minutes')
        RETURNING id`;
      await sql`INSERT INTO public.order_items
        (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
        VALUES (${ord[0].id}, ${SEED.variants.teeMBlack}, 1, 37900, 37900)`;
      return paymentId;
    };

    const idA = await makePayment(SEED.users.customer1);
    const idB = await makePayment(SEED.users.customer2);
    const evtA = `evt_concA_${Date.now()}`;
    const evtB = `evt_concB_${Date.now() + 1}`;

    // Open two separate database connections so each transaction runs
    // on its own backend. Both call mark_payment_paid with BEGIN on the
    // SAME payment-locked row at the same instant.
    const sqlA = postgresLib(DB_URL_DIRECT, { max: 1, idle_timeout: 10 });
    const sqlB = postgresLib(DB_URL_DIRECT, { max: 1, idle_timeout: 10 });

    try {
      // Run both transactions concurrently. sqlA acquires the payments
      // row lock first; sqlB blocks until sqlA commits, then proceeds.
      await Promise.all([
        sqlA.begin(async (txA) => {
          await txA.unsafe(`SELECT public.mark_payment_paid('${idA}', '${evtA}')`);
        }),
        sqlB.begin(async (txB) => {
          await txB.unsafe(`SELECT public.mark_payment_paid('${idB}', '${evtB}')`);
        }),
      ]);
    } finally {
      await sqlA.end();
      await sqlB.end();
    }

    const [campaign] = await sql<{ paid_units: number; status: string }[]>`
      SELECT paid_units, status FROM public.campaigns WHERE id = ${SEED.campaigns.open}`;
    expect(campaign.paid_units).toBe(11);
    expect(campaign.status).toBe("funded");

    await sql`UPDATE public.campaigns SET status='open', paid_units=6, tiers_settled=false WHERE id=${SEED.campaigns.open}`;
  });

  it("multi-campaign payment: closed campaign order is refunded, open order is paid", async () => {
    // Create one payment that covers orders on two campaigns:
    // campaign 3 (open) and campaign 5 (closed).
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer3}, 'mock', 85200, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    const ordOpen = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer3}, ${paymentId},
         'pending_payment', 37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;

    const ordClosed = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.closed}, ${SEED.users.customer3}, ${paymentId},
         'pending_payment', 37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;

    const eventId = `evt_multi_${Date.now()}`;
    const result: unknown = await callFn(sql, `public.mark_payment_paid('${paymentId}', '${eventId}')`);
    const res = result as { orders: Array<{ order_id: string; outcome: string }> };

    const openResult = res.orders.find((o) => o.order_id === ordOpen[0].id);
    const closedResult = res.orders.find((o) => o.order_id === ordClosed[0].id);

    expect(openResult?.outcome).toBe("paid");
    expect(closedResult?.outcome).toBe("refunded");
  });
});

// ─── close_expired_campaigns ────────────────────────────────────────────────

describe("close_expired_campaigns", () => {
  it("closes a funded campaign past its deadline", async () => {
    // Create a temporary funded campaign with an expired deadline.
    const [camp] = await sql<{ id: string }[]>`
      INSERT INTO public.campaigns
        (product_id, slug, status, unit_price_piastres, shipping_fee_piastres,
         min_units, start_at, deadline, paid_units)
      VALUES
        (${(await sql<{ id: string }[]>`SELECT id FROM public.products LIMIT 1`)[0].id},
         'test-close-funded-' || gen_random_uuid(), 'funded',
         10000, 2000, 5, now() - interval '20 days', now() - interval '1 hour', 7)
      RETURNING id`;

    const result: unknown = await callFn(sql, `public.close_expired_campaigns()`);
    const res = result as { closed: number; failed: number };
    expect(res.closed).toBeGreaterThanOrEqual(1);

    const [campaign] = await sql<{ status: string }[]>`
      SELECT status FROM public.campaigns WHERE id = ${camp.id}`;
    expect(campaign.status).toBe("closed");
  });

  it("fails and refunds an open campaign that missed its deadline below min", async () => {
    // Create a product to reference.
    const [prod] = await sql<{ id: string }[]>`SELECT id FROM public.products LIMIT 1`;

    const [camp] = await sql<{ id: string }[]>`
      INSERT INTO public.campaigns
        (product_id, slug, status, unit_price_piastres, shipping_fee_piastres,
         min_units, start_at, deadline, paid_units)
      VALUES
        (${prod.id}, 'test-fail-' || gen_random_uuid(), 'open',
         10000, 2000, 10, now() - interval '20 days', now() - interval '1 hour', 3)
      RETURNING id`;

    // Create a paid order on this campaign so we can check refund creation.
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 12000, 'paid') RETURNING id`;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${camp.id}, ${SEED.users.customer1}, ${pay[0].id}, 'paid',
         10000, 2000, 12000, now() + interval '1 hour')
      RETURNING id`;

    await callFn(sql, `public.close_expired_campaigns()`);

    const [campaign] = await sql<{ status: string }[]>`
      SELECT status FROM public.campaigns WHERE id = ${camp.id}`;
    expect(campaign.status).toBe("failed");

    const refunds = await sql<{ id: string }[]>`
      SELECT id FROM public.refunds WHERE order_id = ${ord[0].id}`;
    expect(refunds.length).toBeGreaterThanOrEqual(1);
  });

  it("releases coupon slots when campaign fails", async () => {
    const [prod] = await sql<{ id: string }[]>`SELECT id FROM public.products LIMIT 1`;
    const [camp] = await sql<{ id: string }[]>`
      INSERT INTO public.campaigns
        (product_id, slug, status, unit_price_piastres, shipping_fee_piastres,
         min_units, start_at, deadline, paid_units)
      VALUES
        (${prod.id}, 'test-coupon-fail-' || gen_random_uuid(), 'open',
         10000, 2000, 10, now() - interval '20 days', now() - interval '1 hour', 2)
      RETURNING id`;

    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 12000, 'paid') RETURNING id`;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${camp.id}, ${SEED.users.customer1}, ${pay[0].id}, 'paid',
         10000, 2000, 12000, now() + interval '1 hour')
      RETURNING id`;

    // Plant a reserved coupon redemption.
    await sql`
      INSERT INTO public.coupon_redemptions (coupon_id, profile_id, order_id, status)
      VALUES (${SEED.coupons.welcome10}, ${SEED.users.customer1}, ${ord[0].id}, 'reserved')`;

    await callFn(sql, `public.close_expired_campaigns()`);

    const [redemption] = await sql<{ status: string }[]>`
      SELECT status FROM public.coupon_redemptions WHERE order_id = ${ord[0].id}`;
    expect(redemption.status).toBe("released");
  });
});

// ─── cancel_order_by_customer ───────────────────────────────────────────────

describe("cancel_order_by_customer", () => {
  it("cancels a paid order on an open campaign and decrements units", async () => {
    await sql`UPDATE public.campaigns SET paid_units=6, status='open' WHERE id=${SEED.campaigns.open}`;

    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 41400, 'paid') RETURNING id`;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer1}, ${pay[0].id}, 'paid',
         37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;

    await sql`INSERT INTO public.order_items
      (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
      VALUES (${ord[0].id}, ${SEED.variants.teeMBlack}, 1, 37900, 37900)`;

    // Set the acting user via unsafe to avoid the $1 parameter restriction.
    await sql.unsafe(`SET LOCAL "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
    const result: unknown = await callFn(sql, `public.cancel_order_by_customer('${ord[0].id}')`);
    await sql.unsafe(`RESET "request.jwt.claim.sub"`);

    expect((result as { ok: boolean }).ok).toBe(true);

    const [order] = await sql<{ status: string }[]>`SELECT status FROM public.orders WHERE id=${ord[0].id}`;
    expect(order.status).toBe("refund_pending");

    const [campaign] = await sql<{ paid_units: number }[]>`SELECT paid_units FROM public.campaigns WHERE id=${SEED.campaigns.open}`;
    expect(campaign.paid_units).toBe(5);
  });

  it("blocks cancellation when campaign is funded", async () => {
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 63400, 'paid') RETURNING id`;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.funded}, ${SEED.users.customer1}, ${pay[0].id}, 'paid',
         59900, 3500, 63400, now() + interval '30 minutes')
      RETURNING id`;

    await sql.unsafe(`SET LOCAL "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
    const result: unknown = await callFn(sql, `public.cancel_order_by_customer('${ord[0].id}')`);
    await sql.unsafe(`RESET "request.jwt.claim.sub"`);

    expect((result as { ok: boolean }).ok).toBe(false);
    expect((result as { reason: string }).reason).toBe("campaign_not_open");
  });

  it("does not release the coupon slot on single-order cancel", async () => {
    await sql`UPDATE public.campaigns SET paid_units=6, status='open' WHERE id=${SEED.campaigns.open}`;

    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 41400, 'paid') RETURNING id`;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer1}, ${pay[0].id}, 'paid',
         37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;

    await sql`INSERT INTO public.order_items
      (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
      VALUES (${ord[0].id}, ${SEED.variants.teeMBlack}, 1, 37900, 37900)`;

    await sql`
      INSERT INTO public.coupon_redemptions (coupon_id, profile_id, order_id, status)
      VALUES (${SEED.coupons.welcome10}, ${SEED.users.customer1}, ${ord[0].id}, 'reserved')`;

    await sql.unsafe(`SET LOCAL "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
    await callFn(sql, `public.cancel_order_by_customer('${ord[0].id}')`);
    await sql.unsafe(`RESET "request.jwt.claim.sub"`);

    const [redemption] = await sql<{ status: string }[]>`
      SELECT status FROM public.coupon_redemptions WHERE order_id = ${ord[0].id}`;
    expect(redemption.status).toBe("reserved");
  });
});

// ─── apply_coupon ───────────────────────────────────────────────────────────

describe("apply_coupon", () => {
  it("returns a valid percentage discount", async () => {
    // Use customer3 — fresh user with no prior redemptions.
    const result: unknown = await callFn(
      sql,
      `public.apply_coupon('WELCOME10', '${SEED.users.customer3}', 50000, ARRAY['${SEED.campaigns.open}']::uuid[])`,
    );
    const res = result as { ok: boolean; discount_piastres: number };
    expect(res.ok).toBe(true);
    expect(Number(res.discount_piastres)).toBe(5000);
  });

  it("rejects an expired coupon", async () => {
    const result: unknown = await callFn(
      sql,
      `public.apply_coupon('EXPIRED', '${SEED.users.customer1}', 50000)`,
    );
    expect((result as { ok: boolean; reason: string }).ok).toBe(false);
    expect((result as { reason: string }).reason).toBe("expired");
  });

  it("rejects when global usage limit is exhausted", async () => {
    // MAXEDOUT has max_uses=2 and two consumed redemptions from seed.
    const result: unknown = await callFn(
      sql,
      `public.apply_coupon('MAXEDOUT', '${SEED.users.customer3}', 50000)`,
    );
    expect((result as { ok: boolean; reason: string }).ok).toBe(false);
    expect((result as { reason: string }).reason).toBe("usage_limit_reached");
  });

  it("rejects when below minimum order", async () => {
    const result: unknown = await callFn(
      sql,
      `public.apply_coupon('FLAT50', '${SEED.users.customer1}', 1000)`,
    );
    expect((result as { ok: boolean; reason: string }).ok).toBe(false);
    expect((result as { reason: string }).reason).toBe("below_min_order");
  });

  it("per-user limit: rejects after the limit is consumed", async () => {
    // WELCOME10 has per_user_limit=1. Insert a 'consumed' redemption
    // for customer1 manually, then try to apply again.
    const payRows = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 41400, 'pending')
      RETURNING id`;
    const dummyPaymentId = payRows[0].id;

    const ordRows = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer1}, ${dummyPaymentId},
         'paid', 37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;
    const dummyOrderId = ordRows[0].id;

    await sql`
      INSERT INTO public.coupon_redemptions
        (coupon_id, profile_id, order_id, status)
      VALUES
        (${SEED.coupons.welcome10}, ${SEED.users.customer1},
         ${dummyOrderId}, 'consumed')`;

    const result: unknown = await callFn(
      sql,
      `public.apply_coupon('WELCOME10', '${SEED.users.customer1}', 50000, ARRAY['${SEED.campaigns.open}']::uuid[])`,
    );
    expect((result as { ok: boolean }).ok).toBe(false);
    expect((result as { reason: string }).reason).toBe("per_user_limit_reached");
  });

  it("campaign scope: succeeds for the right campaign, fails for a different one", async () => {
    // Create a fresh campaign-scoped coupon pointing at the open campaign.
    const [coupon] = await sql<{ id: string }[]>`
      INSERT INTO public.coupons
        (code, type, value, min_order_piastres, per_user_limit,
         scope, campaign_id, is_active,
         starts_at, ends_at)
      VALUES
        ('CAMPSCOPE_TEST', 'fixed', 1000, 0, 10,
         'campaign', ${SEED.campaigns.open}, true,
         now() - interval '1 day', now() + interval '7 days')
      RETURNING id`;

    // Should succeed with the correct campaign.
    const ok: unknown = await callFn(
      sql,
      `public.apply_coupon('CAMPSCOPE_TEST', '${SEED.users.customer3}', 50000, ARRAY['${SEED.campaigns.open}']::uuid[])`,
    );
    expect((ok as { ok: boolean }).ok).toBe(true);

    // Should fail with a different campaign.
    const fail: unknown = await callFn(
      sql,
      `public.apply_coupon('CAMPSCOPE_TEST', '${SEED.users.customer3}', 50000, ARRAY['${SEED.campaigns.funded}']::uuid[])`,
    );
    expect((fail as { ok: boolean }).ok).toBe(false);
    expect((fail as { reason: string }).reason).toBe("out_of_scope");

    // Clean up.
    await sql`DELETE FROM public.coupons WHERE id = ${coupon.id}`;
  });

  it("category scope: succeeds for a campaign in the category, fails for a different category", async () => {
    // Create a category-scoped coupon for the apparel category.
    // The open campaign (campaign 3) uses product 3 which is apparel.
    const apparelCategoryId = "20000000-0000-4000-8000-000000000001";
    const [coupon] = await sql<{ id: string }[]>`
      INSERT INTO public.coupons
        (code, type, value, min_order_piastres, per_user_limit,
         scope, category_id, is_active,
         starts_at, ends_at)
      VALUES
        ('CATSCOPE_TEST', 'fixed', 1000, 0, 10,
         'category', ${apparelCategoryId}, true,
         now() - interval '1 day', now() + interval '7 days')
      RETURNING id`;

    // Open campaign (product in apparel) → should succeed.
    const ok: unknown = await callFn(
      sql,
      `public.apply_coupon('CATSCOPE_TEST', '${SEED.users.customer3}', 50000, ARRAY['${SEED.campaigns.open}']::uuid[])`,
    );
    expect((ok as { ok: boolean }).ok).toBe(true);

    // Funded campaign uses product 7 (electronics) → should fail.
    const fail: unknown = await callFn(
      sql,
      `public.apply_coupon('CATSCOPE_TEST', '${SEED.users.customer3}', 50000, ARRAY['${SEED.campaigns.funded}']::uuid[])`,
    );
    expect((fail as { ok: boolean }).ok).toBe(false);
    expect((fail as { reason: string }).reason).toBe("out_of_scope");

    // Clean up.
    await sql`DELETE FROM public.coupons WHERE id = ${coupon.id}`;
  });
});

// ─── wallet functions ────────────────────────────────────────────────────────

describe("wallet functions", () => {
  it("credits the wallet and updates the balance", async () => {
    const before = await sql<{ wallet_balance: string }[]>`
      SELECT wallet_balance FROM public.profiles WHERE id = ${SEED.users.customer2}`;

    await callFn(sql,
      `public.wallet_credit('${SEED.users.customer2}', 10000, 'test', null, 'اختبار', 'test')`);

    const after = await sql<{ wallet_balance: string }[]>`
      SELECT wallet_balance FROM public.profiles WHERE id = ${SEED.users.customer2}`;

    expect(Number(after[0].wallet_balance)).toBe(Number(before[0].wallet_balance) + 10000);
  });

  it("debits the wallet and updates the balance", async () => {
    await callFn(sql, `public.wallet_credit('${SEED.users.customer2}', 20000, 'test', null, '', '')`);

    const before = await sql<{ wallet_balance: string }[]>`
      SELECT wallet_balance FROM public.profiles WHERE id = ${SEED.users.customer2}`;

    const ok: unknown = await callFn(sql,
      `public.wallet_spend('${SEED.users.customer2}', 5000, 'test', null, '', '')`);
    expect(ok).toBe(true);

    const after = await sql<{ wallet_balance: string }[]>`
      SELECT wallet_balance FROM public.profiles WHERE id = ${SEED.users.customer2}`;

    expect(Number(after[0].wallet_balance)).toBe(Number(before[0].wallet_balance) - 5000);
  });

  it("returns false when balance is insufficient", async () => {
    await sql`UPDATE public.profiles SET wallet_balance = 0 WHERE id = ${SEED.users.customer3}`;

    const ok: unknown = await callFn(sql,
      `public.wallet_spend('${SEED.users.customer3}', 99999999, 'test', null, '', '')`);
    expect(ok).toBe(false);
  });
});

// ─── RLS: profiles column restriction ────────────────────────────────────────

describe("RLS: profiles column restriction", () => {
  it("customer cannot change their own role to super_admin", async () => {
    await sql.unsafe(`SET LOCAL "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
    await sql.unsafe(`SET ROLE authenticated`);

    let threw = false;
    try {
      await sql`
        UPDATE public.profiles
        SET role = 'super_admin'
        WHERE id = ${SEED.users.customer1}`;
    } catch {
      threw = true;
    } finally {
      await sql.unsafe(`RESET ROLE`);
      await sql.unsafe(`RESET "request.jwt.claim.sub"`);
    }

    expect(threw).toBe(true);

    const [profile] = await sql<{ role: string }[]>`
      SELECT role FROM public.profiles WHERE id = ${SEED.users.customer1}`;
    expect(profile.role).toBe("customer");
  });

  it("customer cannot change their own wallet_balance directly", async () => {
    await sql.unsafe(`SET LOCAL "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
    await sql.unsafe(`SET ROLE authenticated`);

    let threw = false;
    try {
      await sql`
        UPDATE public.profiles
        SET wallet_balance = 9999999
        WHERE id = ${SEED.users.customer1}`;
    } catch {
      threw = true;
    } finally {
      await sql.unsafe(`RESET ROLE`);
      await sql.unsafe(`RESET "request.jwt.claim.sub"`);
    }

    expect(threw).toBe(true);

    const [profile] = await sql<{ wallet_balance: string }[]>`
      SELECT wallet_balance FROM public.profiles WHERE id = ${SEED.users.customer1}`;
    expect(Number(profile.wallet_balance)).not.toBe(9999999);
  });
});
