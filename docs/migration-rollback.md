# Migration Rollback Notes

Each migration lists what it adds and how to roll it back if needed.

> **Warning:** Rolling back migrations in production that have live data requires extra care. Always take a Supabase database backup before applying or rolling back migrations.

## How to Rollback

```bash
# Rollback the most recent migration
npx supabase db reset   # WARNING: drops and recreates the database
# or manually run the down script listed below for each migration
```

For production, run the DOWN script manually via the Supabase SQL editor rather than a full reset.

---

## 001 — Extensions
**Adds:** `uuid-ossp`, `pg_trgm`, `pgcrypto`
**Rollback:** `DROP EXTENSION IF EXISTS "uuid-ossp"; DROP EXTENSION IF EXISTS pg_trgm; DROP EXTENSION IF EXISTS pgcrypto;`
**Risk:** Low — only needed if no other tables use these extensions.

## 002 — Profiles
**Adds:** `profiles` table
**Rollback:** `DROP TABLE IF EXISTS profiles;`
**Risk:** Medium — requires all foreign key tables that reference profiles to be dropped first.

## 003 — Addresses
**Adds:** `addresses` table
**Rollback:** `DROP TABLE IF EXISTS addresses;`

## 004 — Roles
**Adds:** `roles`, `permissions`, `role_permissions` tables
**Rollback:** `DROP TABLE IF EXISTS role_permissions; DROP TABLE IF EXISTS permissions; DROP TABLE IF EXISTS roles;`

## 005 — Categories
**Adds:** `categories` table
**Rollback:** `DROP TABLE IF EXISTS categories;` — cascade will also drop child categories.

## 006 — Attributes
**Adds:** `attribute_definitions`, `attribute_options`, `category_attributes`
**Rollback:** `DROP TABLE IF EXISTS category_attributes; DROP TABLE IF EXISTS attribute_options; DROP TABLE IF EXISTS attribute_definitions;`

## 007 — Products
**Adds:** `products`, `product_variants`
**Rollback:** `DROP TABLE IF EXISTS product_variants; DROP TABLE IF EXISTS products;`

## 008 — Campaigns
**Adds:** `campaigns`, `campaign_price_tiers`, `campaign_events`
**Rollback:** `DROP TABLE IF EXISTS campaign_events; DROP TABLE IF EXISTS campaign_price_tiers; DROP TABLE IF EXISTS campaigns;`

## 009 — Orders
**Adds:** `orders`, `order_items`
**Rollback:** `DROP TABLE IF EXISTS order_items; DROP TABLE IF EXISTS orders;`

## 010 — Payments
**Adds:** `payment_events`, `refunds`, `returns`
**Rollback:** `DROP TABLE IF EXISTS returns; DROP TABLE IF EXISTS refunds; DROP TABLE IF EXISTS payment_events;`

## 011 — Cart
**Adds:** `carts`, `cart_items`
**Rollback:** `DROP TABLE IF EXISTS cart_items; DROP TABLE IF EXISTS carts;`

## 012 — Promotions
**Adds:** `coupons`, `coupon_redemptions`
**Rollback:** `DROP TABLE IF EXISTS coupon_redemptions; DROP TABLE IF EXISTS coupons;`

## 013 — Wallet
**Adds:** `wallet_ledger`
**Rollback:** `DROP TABLE IF EXISTS wallet_ledger;`
**Risk:** High — this is the source of truth for wallet balances. Never roll back in production with live data.

## 014 — Referrals
**Adds:** `referrals`
**Rollback:** `DROP TABLE IF EXISTS referrals;`

## 015 — Reviews
**Adds:** `reviews`, `review_votes`
**Rollback:** `DROP TABLE IF EXISTS review_votes; DROP TABLE IF EXISTS reviews;`

## 016 — Q&A
**Adds:** `questions`, `answers`
**Rollback:** `DROP TABLE IF EXISTS answers; DROP TABLE IF EXISTS questions;`

## 017 — Wishlist
**Adds:** `wishlists`, `follows`
**Rollback:** `DROP TABLE IF EXISTS follows; DROP TABLE IF EXISTS wishlists;`

## 018 — Support
**Adds:** `support_tickets`, `ticket_messages`
**Rollback:** `DROP TABLE IF EXISTS ticket_messages; DROP TABLE IF EXISTS support_tickets;`

## 019 — Notifications
**Adds:** `notifications`, `notification_preferences`, `notifications_log`
**Rollback:** `DROP TABLE IF EXISTS notifications_log; DROP TABLE IF EXISTS notification_preferences; DROP TABLE IF EXISTS notifications;`

## 020 — Content
**Adds:** `content_pages`, `content_page_versions`, `homepage_sections`, `banners`
**Rollback:** `DROP TABLE IF EXISTS banners; DROP TABLE IF EXISTS homepage_sections; DROP TABLE IF EXISTS content_page_versions; DROP TABLE IF EXISTS content_pages;`

## 021 — Settings
**Adds:** `site_settings`, `feature_flags`, `email_templates`
**Rollback:** `DROP TABLE IF EXISTS email_templates; DROP TABLE IF EXISTS feature_flags; DROP TABLE IF EXISTS site_settings;`

## 022 — Jobs
**Adds:** `jobs`
**Rollback:** `DROP TABLE IF EXISTS jobs;`

## 023 — Audit
**Adds:** `audit_log`
**Rollback:** `DROP TABLE IF EXISTS audit_log;`

## 024 — Search
**Adds:** `search_queries`
**Rollback:** `DROP TABLE IF EXISTS search_queries;`
