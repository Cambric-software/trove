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

// â”€â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

// â”€â”€â”€ mark_payment_paid â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
    expect(["late_payment", "past_deadline"]).toContain(res.orders[0].reason);

    const [order] = await sql<{ status: string }[]>`SELECT status FROM public.orders WHERE id = ${orderId}`;
    expect(order.status).toBe("refund_pending");
  });

  it("two concurrent calls crossing the threshold fund exactly once", async () => {
    // sqlA acquires the payments row lock first. sqlB blocks on
    // `SELECT â€¦ FOR UPDATE` until sqlA commits. This serialises both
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

// â”€â”€â”€ close_expired_campaigns â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

// â”€â”€â”€ cancel_order_by_customer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
    await sql.unsafe(`SET "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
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

    await sql.unsafe(`SET "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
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

    await sql.unsafe(`SET "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
    await callFn(sql, `public.cancel_order_by_customer('${ord[0].id}')`);
    await sql.unsafe(`RESET "request.jwt.claim.sub"`);

    const [redemption] = await sql<{ status: string }[]>`
      SELECT status FROM public.coupon_redemptions WHERE order_id = ${ord[0].id}`;
    expect(redemption.status).toBe("reserved");
  });
});

// â”€â”€â”€ apply_coupon â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

describe("apply_coupon", () => {
  it("returns a valid percentage discount", async () => {
    // Use customer3 â€” fresh user with no prior redemptions.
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

    // Open campaign (product in apparel) â†’ should succeed.
    const ok: unknown = await callFn(
      sql,
      `public.apply_coupon('CATSCOPE_TEST', '${SEED.users.customer3}', 50000, ARRAY['${SEED.campaigns.open}']::uuid[])`,
    );
    expect((ok as { ok: boolean }).ok).toBe(true);

    // Funded campaign uses product 7 (electronics) â†’ should fail.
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

// â”€â”€â”€ wallet functions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

describe("wallet functions", () => {
  it("credits the wallet and updates the balance", async () => {
    const before = await sql<{ wallet_balance: string }[]>`
      SELECT wallet_balance FROM public.profiles WHERE id = ${SEED.users.customer2}`;

    await callFn(sql,
      `public.wallet_credit('${SEED.users.customer2}', 10000, 'test', null, 'ط§ط®طھط¨ط§ط±', 'test')`);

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

// â”€â”€â”€ RLS: profiles column restriction â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

describe("RLS: profiles column restriction", () => {
  it("customer cannot change their own role to super_admin", async () => {
    await sql.unsafe(`SET "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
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
    await sql.unsafe(`SET "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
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

// â”€â”€â”€ Function permission tests â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// An authenticated user (non-service-role) must be denied EXECUTE on
// server-only functions. We switch to the `authenticated` role and attempt
// each call; every one must throw a permission-denied error.

describe("function permissions: authenticated role cannot call server-only functions", () => {
  async function runAsCustomer(
    expression: string,
  ): Promise<{ threw: boolean; code?: string }> {
    await sql.unsafe(`SET "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
    await sql.unsafe(`SET ROLE authenticated`);
    let threw = false;
    let code: string | undefined;
    try {
      await sql.unsafe(`SELECT ${expression}`);
    } catch (err: unknown) {
      threw = true;
      code = (err as { code?: string }).code;
    } finally {
      await sql.unsafe(`RESET ROLE`);
      await sql.unsafe(`RESET "request.jwt.claim.sub"`);
    }
    return { threw, code };
  }

  it("wallet_credit is denied to authenticated users", async () => {
    const { threw, code } = await runAsCustomer(
      `public.wallet_credit('${SEED.users.customer1}', 1000, 'test', null, '', '')`,
    );
    expect(threw).toBe(true);
    expect(code).toBe("42501"); // permission_denied
  });

  it("wallet_spend is denied to authenticated users", async () => {
    const { threw, code } = await runAsCustomer(
      `public.wallet_spend('${SEED.users.customer1}', 100, 'test', null, '', '')`,
    );
    expect(threw).toBe(true);
    expect(code).toBe("42501");
  });

  it("mark_payment_paid is denied to authenticated users", async () => {
    // Use a dummy UUID â€” the permission check fires before any DB lookup.
    const dummyId = "00000000-0000-4000-8000-999999999999";
    const { threw, code } = await runAsCustomer(
      `public.mark_payment_paid('${dummyId}'::uuid, 'evt_perm_test', null)`,
    );
    expect(threw).toBe(true);
    expect(code).toBe("42501");
  });

  it("create_full_refund is denied to authenticated users", async () => {
    const dummyId = "00000000-0000-4000-8000-999999999999";
    const { threw, code } = await runAsCustomer(
      `public.create_full_refund('${dummyId}'::uuid, 'admin_cancel')`,
    );
    expect(threw).toBe(true);
    expect(code).toBe("42501");
  });

  it("close_expired_campaigns is denied to authenticated users", async () => {
    const { threw, code } = await runAsCustomer(
      `public.close_expired_campaigns()`,
    );
    expect(threw).toBe(true);
    expect(code).toBe("42501");
  });

  it("settle_campaign_tiers is denied to authenticated users", async () => {
    const dummyId = "00000000-0000-4000-8000-999999999999";
    const { threw, code } = await runAsCustomer(
      `public.settle_campaign_tiers('${dummyId}'::uuid)`,
    );
    expect(threw).toBe(true);
    expect(code).toBe("42501");
  });
});

// â”€â”€â”€ cancel_order_by_customer: ownership enforcement â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

describe("cancel_order_by_customer: ownership enforcement", () => {
  it("customer cannot cancel another user's order", async () => {
    // Reset campaign so cancellation would normally be allowed.
    await sql`UPDATE public.campaigns SET paid_units=6, status='open' WHERE id=${SEED.campaigns.open}`;

    // Create a PAID order owned by customer2 on the OPEN campaign.
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer2}, 'mock', 41400, 'paid') RETURNING id`;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer2}, ${pay[0].id}, 'paid',
         37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;

    await sql`INSERT INTO public.order_items
      (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
      VALUES (${ord[0].id}, ${SEED.variants.teeMBlack}, 1, 37900, 37900)`;

    // Attempt cancellation as customer1 (not the owner).
    // Use SET (session-level) not SET LOCAL â€” the function runs in
    // its own implicit transaction and SET LOCAL would be lost.
    await sql.unsafe(`SET "request.jwt.claim.sub" = '${SEED.users.customer1}'`);
    let threw = false;
    let sqlstate: string | undefined;
    try {
      await sql.unsafe(
        `SELECT public.cancel_order_by_customer('${ord[0].id}'::uuid)`,
      );
    } catch (err: unknown) {
      threw = true;
      sqlstate = (err as { code?: string }).code;
    } finally {
      await sql.unsafe(`RESET "request.jwt.claim.sub"`);
    }

    // The function raises SQLSTATE 42501 for ownership violations.
    expect(threw).toBe(true);
    expect(sqlstate).toBe("42501");

    // The order must still be 'paid' â€” not cancelled.
    const [order] = await sql<{ status: string }[]>`
      SELECT status FROM public.orders WHERE id = ${ord[0].id}`;
    expect(order.status).toBe("paid");
  });

  it("cancel_order_by_customer checks auth.uid() ownership directly", async () => {
    await sql`UPDATE public.campaigns SET paid_units=6, status='open' WHERE id=${SEED.campaigns.open}`;

    // Order owned by customer2.
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer2}, 'mock', 41400, 'paid') RETURNING id`;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer2}, ${pay[0].id}, 'paid',
         37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;

    await sql`INSERT INTO public.order_items
      (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
      VALUES (${ord[0].id}, ${SEED.variants.teeMBlack}, 1, 37900, 37900)`;

    // Set auth.uid() to customer3 (yet another non-owner).
    await sql.unsafe(`SET "request.jwt.claim.sub" = '${SEED.users.customer3}'`);
    let threw = false;
    let sqlstate: string | undefined;
    try {
      await sql.unsafe(
        `SELECT public.cancel_order_by_customer('${ord[0].id}'::uuid)`,
      );
    } catch (err: unknown) {
      threw = true;
      sqlstate = (err as { code?: string }).code;
    } finally {
      await sql.unsafe(`RESET "request.jwt.claim.sub"`);
    }
    expect(threw).toBe(true);
    expect(sqlstate).toBe("42501");
  });
});

// â”€â”€â”€ Immutability: UPDATE, DELETE, TRUNCATE on append-only tables â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

describe("immutable tables: wallet_ledger, payment_events, audit_log", () => {
  async function tryOp(table: string, op: string): Promise<{ threw: boolean }> {
    let threw = false;
    try {
      if (op === "UPDATE") {
        // Use a WHERE TRUE so the per-row trigger fires on any existing row.
        // Every append-only table should have at least one row after resetDb + seed.
        await sql.unsafe(`UPDATE public.${table} SET created_at = now() WHERE true`);
      } else if (op === "DELETE") {
        await sql.unsafe(`DELETE FROM public.${table} WHERE true`);
      } else if (op === "TRUNCATE") {
        await sql.unsafe(`TRUNCATE TABLE public.${table}`);
      }
    } catch {
      threw = true;
    }
    return { threw };
  }

  // --- wallet_ledger ---
  it("wallet_ledger rejects UPDATE", async () => {
    // Ensure a row exists.
    await sql`INSERT INTO public.wallet_ledger
      (profile_id, amount_piastres, type, description_ar, description_en)
      VALUES (${SEED.users.customer1}, 100, 'credit', 'immut_test', 'immut_test')`;

    const { threw } = await tryOp("wallet_ledger", "UPDATE");
    expect(threw).toBe(true);
  });

  it("wallet_ledger rejects DELETE", async () => {
    await sql`INSERT INTO public.wallet_ledger
      (profile_id, amount_piastres, type, description_ar, description_en)
      VALUES (${SEED.users.customer1}, 100, 'credit', 'immut_test', 'immut_test')`;

    const { threw } = await tryOp("wallet_ledger", "DELETE");
    expect(threw).toBe(true);
  });

  it("wallet_ledger rejects TRUNCATE", async () => {
    const { threw } = await tryOp("wallet_ledger", "TRUNCATE");
    expect(threw).toBe(true);
  });

  // --- payment_events ---
  it("payment_events rejects UPDATE", async () => {
    // Insert a minimal row so the per-row trigger fires.
    const evtId = `perm_test_upd_pe_${Date.now()}`;
    await sql.unsafe(
      `INSERT INTO public.payment_events (provider, provider_event_id, event_type, raw_payload) VALUES ('mock', '${evtId}', 'test', '{}')`,
    );
    const { threw } = await tryOp("payment_events", "UPDATE");
    expect(threw).toBe(true);
  });

  it("payment_events rejects DELETE", async () => {
    const evtId = `perm_test_del_pe_${Date.now()}`;
    await sql.unsafe(
      `INSERT INTO public.payment_events (provider, provider_event_id, event_type, raw_payload) VALUES ('mock', '${evtId}', 'test', '{}')`,
    );
    const { threw } = await tryOp("payment_events", "DELETE");
    expect(threw).toBe(true);
  });

  it("payment_events rejects TRUNCATE", async () => {
    const { threw } = await tryOp("payment_events", "TRUNCATE");
    expect(threw).toBe(true);
  });

  // --- audit_log ---
  it("audit_log rejects UPDATE", async () => {
    await sql.unsafe(
      `INSERT INTO public.audit_log (actor_role, action, entity_type) VALUES ('test', 'immut_upd', 'test')`,
    );
    const { threw } = await tryOp("audit_log", "UPDATE");
    expect(threw).toBe(true);
  });

  it("audit_log rejects DELETE", async () => {
    await sql.unsafe(
      `INSERT INTO public.audit_log (actor_role, action, entity_type) VALUES ('test', 'immut_del', 'test')`,
    );
    const { threw } = await tryOp("audit_log", "DELETE");
    expect(threw).toBe(true);
  });

  it("audit_log rejects TRUNCATE", async () => {
    const { threw } = await tryOp("audit_log", "TRUNCATE");
    expect(threw).toBe(true);
  });
});

// â”€â”€â”€ Account deletion: anonymise_profile â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

describe("anonymise_profile", () => {
  it("wipes PII from profiles, keeps all financial rows intact", async () => {
    // Create a fresh auth user + profile for this test so we don't
    // corrupt the seed users.
    const profileId = "00000001-0000-4000-9999-000000000099";
    await sql.unsafe(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES ('${profileId}', 'delete_me@trove.test', '{"full_name":"Delete Me"}')
      ON CONFLICT (id) DO NOTHING;
    `);
    // Profile is created by the trigger; in case it isn't (conflict), upsert.
    await sql`
      INSERT INTO public.profiles (id, email, full_name, referral_code)
      VALUES (${profileId}, 'delete_me@trove.test', 'Delete Me', 'DELETEME')
      ON CONFLICT (id) DO NOTHING`;

    // Give the profile a wallet balance via a ledger insert.
    await callFn(sql,
      `public.wallet_credit('${profileId}', 5000, 'test', null, '', '')`);

    // Verify the wallet row exists and links to the profile.
    const [ledgerBefore] = await sql<{ profile_id: string }[]>`
      SELECT profile_id::text FROM public.wallet_ledger
      WHERE profile_id = ${profileId}
      ORDER BY created_at DESC LIMIT 1`;
    expect(ledgerBefore.profile_id).toBe(profileId);

    // Record the number of wallet_ledger rows before.
    const [countBefore] = await sql<{ n: string }[]>`
      SELECT count(*)::text AS n FROM public.wallet_ledger WHERE profile_id = ${profileId}`;

    // Run anonymisation as service role.
    await callFn(sql, `public.anonymise_profile('${profileId}'::uuid)`);

    // Profile PII must be wiped.
    const [profile] = await sql<{ full_name: string; email: string; deleted_at: string | null }[]>`
      SELECT full_name, email, deleted_at::text FROM public.profiles WHERE id = ${profileId}`;
    expect(profile.full_name).toBe("[deleted]");
    expect(profile.email).toContain("[deleted-");
    expect(profile.deleted_at).not.toBeNull();

    // Wallet ledger rows must still be there (not deleted or nulled).
    const [countAfter] = await sql<{ n: string }[]>`
      SELECT count(*)::text AS n FROM public.wallet_ledger WHERE profile_id = ${profileId}`;
    expect(Number(countAfter.n)).toBe(Number(countBefore.n));

    // Addresses must be gone.
    const addrs = await sql<{ id: string }[]>`
      SELECT id FROM public.addresses WHERE profile_id = ${profileId}`;
    expect(addrs.length).toBe(0);
  });

  it("is idempotent: calling anonymise_profile twice does not throw", async () => {
    const profileId = "00000001-0000-4000-9999-000000000099";
    // First call was done in the previous test; second call must be a no-op.
    let threw = false;
    try {
      await callFn(sql, `public.anonymise_profile('${profileId}'::uuid)`);
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
  });

  it("wallet_ledger profile_id FK is SET NULL (not CASCADE) so deleting auth.users keeps ledger rows", async () => {
    // Verify the FK constraint rule directly from the catalog.
    const [fk] = await sql<{ delete_rule: string }[]>`
      SELECT rc.delete_rule
      FROM information_schema.table_constraints tc
      JOIN information_schema.referential_constraints rc
        ON tc.constraint_name = rc.constraint_name
      WHERE tc.table_name = 'wallet_ledger'
        AND tc.constraint_type = 'FOREIGN KEY'`;
    expect(fk.delete_rule).toBe("SET NULL");
  });
});

// ─── mark_payment_paid v2 — new edge cases ───────────────────────────────────

describe("mark_payment_paid v2: expired order, wrong amount, past deadline, tier credit", () => {
  // Helper: create a payment + order in the given status on the given campaign.
  async function makeOrderWithStatus(
    profileId: string,
    campaignId: string,
    orderStatus: string,
    totalPiastres = 41400,
  ) {
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${profileId}, 'mock', ${totalPiastres}, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${campaignId}, ${profileId}, ${paymentId}, ${orderStatus},
         37900, 3500, ${totalPiastres}, now() + interval '30 minutes')
      RETURNING id`;
    const orderId = ord[0].id;

    await sql`INSERT INTO public.order_items
      (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
      VALUES (${orderId}, ${SEED.variants.teeMBlack}, 1, 37900, 37900)`;

    return { paymentId, orderId };
  }

  it("creates a refund for an expired order instead of silently skipping", async () => {
    const { paymentId, orderId } = await makeOrderWithStatus(
      SEED.users.customer1,
      SEED.campaigns.open,
      "expired",
    );

    const evtId = `v2_expired_${Date.now()}`;
    const result: unknown = await callFn(
      sql,
      `public.mark_payment_paid('${paymentId}', '${evtId}')`,
    );
    const res = result as {
      orders: Array<{ outcome: string; reason: string; order_status: string }>;
    };

    expect(res.orders[0].outcome).toBe("refunded");
    expect(res.orders[0].reason).toBe("order_not_pending");
    expect(res.orders[0].order_status).toBe("expired");

    // A refund row must exist.
    const refunds = await sql<{ id: string }[]>`
      SELECT id FROM public.refunds WHERE order_id = ${orderId}`;
    expect(refunds.length).toBeGreaterThanOrEqual(1);
  });

  it("creates a refund for a cancelled order instead of silently skipping", async () => {
    const { paymentId, orderId } = await makeOrderWithStatus(
      SEED.users.customer1,
      SEED.campaigns.open,
      "cancelled",
    );

    const evtId = `v2_cancelled_${Date.now()}`;
    const result: unknown = await callFn(
      sql,
      `public.mark_payment_paid('${paymentId}', '${evtId}')`,
    );
    const res = result as { orders: Array<{ outcome: string }> };
    expect(res.orders[0].outcome).toBe("refunded");

    const refunds = await sql<{ id: string }[]>`
      SELECT id FROM public.refunds WHERE order_id = ${orderId}`;
    expect(refunds.length).toBeGreaterThanOrEqual(1);
  });

  it("flags amount mismatch: provider charged less than expected", async () => {
    // Expected: 41400 piastres.  Provider sends only 10000.
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer2}, 'mock', 41400, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer2}, ${paymentId},
         'pending_payment', 37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;
    const orderId = ord[0].id;

    const evtId = `v2_mismatch_${Date.now()}`;
    const result: unknown = await callFn(
      sql,
      `public.mark_payment_paid('${paymentId}', '${evtId}', null, 10000)`,
    );
    const res = result as { status: string; expected_piastres: number; received_piastres: number };
    expect(res.status).toBe("amount_mismatch");
    expect(Number(res.expected_piastres)).toBe(41400);
    expect(Number(res.received_piastres)).toBe(10000);

    // Order should be refund_pending.
    const [order] = await sql<{ status: string }[]>`
      SELECT status FROM public.orders WHERE id = ${orderId}`;
    expect(order.status).toBe("refund_pending");

    // Payment status should be 'amount_mismatch'.
    const [payment] = await sql<{ status: string }[]>`
      SELECT status FROM public.payments WHERE id = ${paymentId}`;
    expect(payment.status).toBe("amount_mismatch");
  });

  it("amount within 1 piastre tolerance is accepted (rounding)", async () => {
    await sql`UPDATE public.campaigns SET paid_units=6, status='open' WHERE id=${SEED.campaigns.open}`;

    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer2}, 'mock', 41400, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    await sql`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer2}, ${paymentId},
         'pending_payment', 37900, 3500, 41400, now() + interval '30 minutes')`;

    const evtId = `v2_tolerance_${Date.now()}`;
    // Send 41401 (1 piastre over tolerance) — should still process.
    const result: unknown = await callFn(
      sql,
      `public.mark_payment_paid('${paymentId}', '${evtId}', null, 41401)`,
    );
    const res = result as { status: string };
    expect(res.status).toBe("processed");
  });

  it("refunds order when payment arrives after campaign deadline", async () => {
    // Create a campaign whose deadline is in the past.
    const [prod] = await sql<{ id: string }[]>`SELECT id FROM public.products LIMIT 1`;
    const [camp] = await sql<{ id: string }[]>`
      INSERT INTO public.campaigns
        (product_id, slug, status, unit_price_piastres, shipping_fee_piastres,
         min_units, start_at, deadline, paid_units)
      VALUES
        (${prod.id}, 'test-past-deadline-' || gen_random_uuid(), 'open',
         10000, 2000, 10, now() - interval '20 days', now() - interval '1 hour', 5)
      RETURNING id`;

    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 12000, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${camp.id}, ${SEED.users.customer1}, ${paymentId}, 'pending_payment',
         10000, 2000, 12000, now() + interval '30 minutes')
      RETURNING id`;

    const evtId = `v2_pastdeadline_${Date.now()}`;
    const result: unknown = await callFn(
      sql,
      `public.mark_payment_paid('${paymentId}', '${evtId}')`,
    );
    const res = result as { orders: Array<{ outcome: string; reason: string }> };
    expect(res.orders[0].outcome).toBe("refunded");
    expect(res.orders[0].reason).toBe("past_deadline");

    const [order] = await sql<{ status: string }[]>`
      SELECT status FROM public.orders WHERE id = ${ord[0].id}`;
    expect(order.status).toBe("refund_pending");
  });

  it("tier credit: buyer charged full price gets correct credit at close when tier is reached", async () => {
    // Create a FRESH campaign and customer isolated from other tests,
    // so settle_campaign_tiers only sees this one order.
    const [prod] = await sql<{ id: string }[]>`SELECT id FROM public.products LIMIT 1`;

    // Fresh campaign: min_units=1 so it funds immediately, tier at paid_units=20.
    const [camp] = await sql<{ id: string }[]>`
      INSERT INTO public.campaigns
        (product_id, slug, status, unit_price_piastres, shipping_fee_piastres,
         min_units, start_at, deadline, paid_units)
      VALUES
        (${prod.id}, 'test-tier-credit-' || gen_random_uuid(), 'open',
         37900, 3500, 1, now() - interval '1 day',
         now() + interval '10 days', 0)
      RETURNING id`;

    // Add a tier at min_units=1 so it's immediately reachable.
    await sql`INSERT INTO public.campaign_price_tiers (campaign_id, min_units, unit_price_piastres)
      VALUES (${camp.id}, 1, 34900)`;

    // Record customer2's wallet balance before.
    const [balBefore] = await sql<{ wallet_balance: string }[]>`
      SELECT wallet_balance FROM public.profiles WHERE id = ${SEED.users.customer2}`;

    // Create a pending_payment order at the full base price (37900).
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer2}, 'mock', 41400, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${camp.id}, ${SEED.users.customer2}, ${paymentId},
         'pending_payment', 37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;

    await sql`INSERT INTO public.order_items
      (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
      VALUES (${ord[0].id}, ${SEED.variants.teeMBlack}, 1, 37900, 37900)`;

    // Pay — this funds the campaign (paid_units goes 0 → 1 ≥ min_units=1).
    const evtId = `v2_tier_credit_${Date.now()}`;
    await callFn(sql, `public.mark_payment_paid('${paymentId}', '${evtId}')`);

    // Confirm order_items.unit_price_piastres is UNCHANGED (must stay at 37900).
    const [item] = await sql<{ unit_price_piastres: string }[]>`
      SELECT unit_price_piastres FROM public.order_items WHERE order_id = ${ord[0].id}`;
    expect(Number(item.unit_price_piastres)).toBe(37900);

    // Close the campaign by advancing the deadline into the past.
    await sql`UPDATE public.campaigns SET deadline = now() - interval '1 second' WHERE id = ${camp.id}`;
    await callFn(sql, `public.close_expired_campaigns()`);

    // Credit = (37900 - 34900) × 1 = 3000 piastres.
    const [balAfter] = await sql<{ wallet_balance: string }[]>`
      SELECT wallet_balance FROM public.profiles WHERE id = ${SEED.users.customer2}`;
    const credited = Number(balAfter.wallet_balance) - Number(balBefore.wallet_balance);
    expect(credited).toBe(3000);
  });
});

// ─── Item 2: catch-all permission tests ──────────────────────────────────────
// For every function in the public schema, anon and authenticated must NOT
// have EXECUTE unless they are on the allow-list.

describe("function permission catch-all: no anon/authenticated execute except allow-list", () => {
  // Functions that authenticated IS allowed to call.
  const AUTHENTICATED_ALLOWLIST = new Set([
    "cancel_order_by_customer",
    "apply_coupon",
    "is_staff",
    "has_permission",
    "normalize_arabic",
    "best_tier_price",
  ]);

  // Extension functions owned by pg_catalog — these always have public execute.
  const EXTENSION_FUNCTIONS = new Set([
    "armor","crypt","dearmor","decrypt","decrypt_iv","digest",
    "encrypt","encrypt_iv","gen_random_bytes","gen_random_uuid","gen_salt","hmac",
    "pgp_armor_headers","pgp_key_id",
    "pgp_pub_decrypt","pgp_pub_decrypt_bytea","pgp_pub_encrypt","pgp_pub_encrypt_bytea",
    "pgp_sym_decrypt","pgp_sym_decrypt_bytea","pgp_sym_encrypt","pgp_sym_encrypt_bytea",
    "set_limit","show_limit","show_trgm",
    "similarity","similarity_dist","similarity_op",
    "strict_word_similarity","strict_word_similarity_commutator_op",
    "strict_word_similarity_dist_commutator_op",
    "strict_word_similarity_dist_op","strict_word_similarity_op",
    "word_similarity","word_similarity_commutator_op",
    "word_similarity_dist_commutator_op","word_similarity_dist_op","word_similarity_op",
    "uuid_generate_v1","uuid_generate_v1mc","uuid_generate_v3",
    "uuid_generate_v4","uuid_generate_v5",
    "uuid_nil","uuid_ns_dns","uuid_ns_oid","uuid_ns_url","uuid_ns_x500",
    "gin_extract_query_trgm","gin_extract_value_trgm",
    "gin_trgm_consistent","gin_trgm_triconsistent",
    "gtrgm_compress","gtrgm_consistent","gtrgm_decompress","gtrgm_distance",
    "gtrgm_in","gtrgm_options","gtrgm_out","gtrgm_penalty","gtrgm_picksplit",
    "gtrgm_same","gtrgm_union",
  ]);

  it("no anon has EXECUTE on any Trove function", async () => {
    const rows = await sql<{ proname: string; has_priv: boolean }[]>`
      SELECT p.proname,
             has_function_privilege('anon', p.oid, 'EXECUTE') AS has_priv
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'`;

    const violations = rows.filter(
      (r) => r.has_priv && !EXTENSION_FUNCTIONS.has(r.proname),
    );
    expect(violations.map((r) => r.proname)).toEqual([]);
  });

  it("authenticated has EXECUTE only on the allow-list", async () => {
    const rows = await sql<{ proname: string; has_priv: boolean }[]>`
      SELECT p.proname,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') AS has_priv
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'`;

    const violations = rows.filter(
      (r) =>
        r.has_priv &&
        !EXTENSION_FUNCTIONS.has(r.proname) &&
        !AUTHENTICATED_ALLOWLIST.has(r.proname),
    );
    expect(violations.map((r) => r.proname)).toEqual([]);
  });

  it("anon calling mark_payment_paid directly gets permission denied", async () => {
    // Switch to the anon role.
    await sql.unsafe(`SET ROLE anon`);
    let threw = false;
    let code: string | undefined;
    try {
      const dummyId = "00000000-0000-4000-8000-000000000001";
      await sql.unsafe(
        `SELECT public.mark_payment_paid('${dummyId}'::uuid, 'evt_anon_test', null, null)`,
      );
    } catch (err: unknown) {
      threw = true;
      code = (err as { code?: string }).code;
    } finally {
      await sql.unsafe(`RESET ROLE`);
    }
    expect(threw).toBe(true);
    expect(code).toBe("42501");
  });
});

// ─── Item 4: amount_mismatch — refund only received amount ───────────────────

describe("mark_payment_paid v3: amount_mismatch proportional refund", () => {
  it("refunds only the provider amount (not the full order total)", async () => {
    // Single order: total = 41400. Provider sends 20000.
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 41400, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer1}, ${paymentId},
         'pending_payment', 37900, 3500, 41400, now() + interval '30 minutes')
      RETURNING id`;

    const evtId = `v3_mismatch_${Date.now()}`;
    const result: unknown = await callFn(
      sql,
      `public.mark_payment_paid('${paymentId}', '${evtId}', null, 20000)`,
    );
    const res = result as {
      status: string;
      orders: Array<{ refund_piastres: number }>;
    };

    expect(res.status).toBe("amount_mismatch");
    // Refund should be 20000 (what was received), not 41400.
    expect(Number(res.orders[0].refund_piastres)).toBe(20000);

    // Order must be refund_pending.
    const [order] = await sql<{ status: string }[]>`
      SELECT status FROM public.orders WHERE id = ${ord[0].id}`;
    expect(order.status).toBe("refund_pending");

    // Refund row reason must be 'amount_mismatch'.
    const [refund] = await sql<{ reason: string; status: string }[]>`
      SELECT reason, status FROM public.refunds WHERE order_id = ${ord[0].id}`;
    expect(refund.reason).toBe("amount_mismatch");
    expect(refund.status).toBe("pending_provider_verification");
  });

  it("sets expired/cancelled orders to refund_pending during mismatch", async () => {
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer2}, 'mock', 41400, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    // Create an EXPIRED order (not pending_payment) on the payment.
    const ord = await sql<{ id: string }[]>`
      INSERT INTO public.orders
        (campaign_id, profile_id, payment_id, status,
         subtotal_piastres, shipping_piastres, total_piastres, expires_at)
      VALUES
        (${SEED.campaigns.open}, ${SEED.users.customer2}, ${paymentId},
         'expired', 37900, 3500, 41400, now() - interval '30 minutes')
      RETURNING id`;

    const evtId = `v3_mismatch_expired_${Date.now()}`;
    await callFn(sql, `public.mark_payment_paid('${paymentId}', '${evtId}', null, 10000)`);

    // The expired order must be set to refund_pending.
    const [order] = await sql<{ status: string }[]>`
      SELECT status FROM public.orders WHERE id = ${ord[0].id}`;
    expect(order.status).toBe("refund_pending");
  });

  it("proportional split across two orders on two campaigns", async () => {
    const [prod] = await sql<{ id: string }[]>`SELECT id FROM public.products LIMIT 1`;

    // Create two separate campaigns so the unique (payment_id, campaign_id) index is not hit.
    async function makeCamp(): Promise<string> {
      const [c] = await sql<{ id: string }[]>`
        INSERT INTO public.campaigns
          (product_id, slug, status, unit_price_piastres, shipping_fee_piastres,
           min_units, start_at, deadline, paid_units)
        VALUES
          (${prod.id}, 'test-split-' || gen_random_uuid(), 'open',
           10000, 2000, 1, now() - interval '1 day', now() + interval '10 days', 0)
        RETURNING id`;
      return c.id;
    }
    const campA = await makeCamp();
    const campB = await makeCamp();

    // One payment covering orders on both campaigns, equal totals = 24 000.
    const pay = await sql<{ id: string }[]>`
      INSERT INTO public.payments (profile_id, provider, amount_piastres, status)
      VALUES (${SEED.users.customer1}, 'mock', 24000, 'pending') RETURNING id`;
    const paymentId = pay[0].id;

    for (const campId of [campA, campB]) {
      await sql`
        INSERT INTO public.orders
          (campaign_id, profile_id, payment_id, status,
           subtotal_piastres, shipping_piastres, total_piastres, expires_at)
        VALUES
          (${campId}, ${SEED.users.customer1}, ${paymentId},
           'pending_payment', 10000, 2000, 12000, now() + interval '30 minutes')`;
    }

    // Provider sends 12000 instead of 24000.
    const evtId = `v3_split_${Date.now()}`;
    const result: unknown = await callFn(
      sql,
      `public.mark_payment_paid('${paymentId}', '${evtId}', null, 12000)`,
    );
    const res = result as { orders: Array<{ refund_piastres: number }> };

    // Each order: 12000 * 12000 / 24000 = 6000.
    expect(res.orders).toHaveLength(2);
    res.orders.forEach((o) => {
      expect(Number(o.refund_piastres)).toBe(6000);
    });
  });
});

