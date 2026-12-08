-- Seed email templates, homepage sections, banners, content pages.
-- Auth users are created here (first seed to run) so later seeds
-- can reference profile IDs.
-- Repeatability: fixed ids + ON CONFLICT everywhere.

-- Auth users + explicit profile inserts.
-- handle_new_user trigger creates profiles on INSERT into auth.users.
-- For ON CONFLICT DO NOTHING cases (re-seeding) we also insert profiles
-- directly so they always exist.
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000001-0000-4000-8000-000000000001', 'superadmin@trove.test', '{"full_name":"Super Admin"}'),
  ('00000001-0000-4000-8000-000000000002', 'catalog@trove.test',    '{"full_name":"Catalog Manager"}'),
  ('00000001-0000-4000-8000-000000000003', 'fulfill@trove.test',    '{"full_name":"Fulfillment"}'),
  ('00000001-0000-4000-8000-000000000004', 'support@trove.test',    '{"full_name":"Support"}'),
  ('00000001-0000-4000-8000-000000000005', 'finance@trove.test',    '{"full_name":"Finance"}'),
  ('00000001-0000-4000-8000-000000000006', 'customer1@trove.test',  '{"full_name":"Ahmed Hassan"}'),
  ('00000001-0000-4000-8000-000000000007', 'customer2@trove.test',  '{"full_name":"Sara Nour"}'),
  ('00000001-0000-4000-8000-000000000008', 'customer3@trove.test',  '{"full_name":"Mohamed Ali"}')
ON CONFLICT (id) DO NOTHING;

-- Ensure profiles exist even when auth.users ON CONFLICT skipped.
INSERT INTO public.profiles (id, email, full_name, referral_code) VALUES
  ('00000001-0000-4000-8000-000000000001', 'superadmin@trove.test', 'Super Admin',    'SUPERADM'),
  ('00000001-0000-4000-8000-000000000002', 'catalog@trove.test',    'Catalog Manager','CATALOGM'),
  ('00000001-0000-4000-8000-000000000003', 'fulfill@trove.test',    'Fulfillment',    'FULFILLM'),
  ('00000001-0000-4000-8000-000000000004', 'support@trove.test',    'Support',        'SUPPORTT'),
  ('00000001-0000-4000-8000-000000000005', 'finance@trove.test',    'Finance',        'FINANCEE'),
  ('00000001-0000-4000-8000-000000000006', 'customer1@trove.test',  'Ahmed Hassan',   'CUSTOMER'),
  ('00000001-0000-4000-8000-000000000007', 'customer2@trove.test',  'Sara Nour',      'CUSTOMER2'),
  ('00000001-0000-4000-8000-000000000008', 'customer3@trove.test',  'Mohamed Ali',    'CUSTOMER3')
ON CONFLICT (id) DO NOTHING;

-- Set roles for staff (service role bypasses RLS).
UPDATE public.profiles SET role = 'super_admin'    WHERE id = '00000001-0000-4000-8000-000000000001';
UPDATE public.profiles SET role = 'catalog_manager' WHERE id = '00000001-0000-4000-8000-000000000002';
UPDATE public.profiles SET role = 'fulfillment'    WHERE id = '00000001-0000-4000-8000-000000000003';
UPDATE public.profiles SET role = 'support'        WHERE id = '00000001-0000-4000-8000-000000000004';
UPDATE public.profiles SET role = 'finance'        WHERE id = '00000001-0000-4000-8000-000000000005';

-- ─── Email templates ───────────────────────────────────────────────────────
INSERT INTO public.email_templates (id, code, subject_ar, subject_en, body_html_ar, body_html_en, variables) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'order_confirmation',
   'تأكيد طلبك من Trove', 'Your Trove order is confirmed',
   '<h1>شكراً لك!</h1><p>تم تأكيد طلبك رقم {{order_id}}.</p>',
   '<h1>Thank you!</h1><p>Your order {{order_id}} is confirmed.</p>',
   '[{"name":"order_id"},{"name":"campaign_title"},{"name":"total"}]'),
  ('a0000000-0000-4000-8000-000000000002', 'campaign_funded',
   'وصل الحد الأدنى! 🎉', 'The campaign reached its goal! 🎉',
   '<h1>وصل الحد الأدنى</h1><p>حملة {{campaign_title}} تم تمويلها. سيبدأ الإنتاج الآن.</p>',
   '<h1>Goal reached</h1><p>{{campaign_title}} is funded. Production starts now.</p>',
   '[{"name":"campaign_title"},{"name":"paid_units"},{"name":"min_units"}]'),
  ('a0000000-0000-4000-8000-000000000003', 'campaign_failed',
   'لم تصل الحملة للحد الأدنى — ستُسترد أموالك', 'Campaign did not reach its goal — your refund is on the way',
   '<h1>استرداد تلقائي</h1><p>حملة {{campaign_title}} لم تكتمل. سيتم رد المبلغ تلقائياً.</p>',
   '<h1>Automatic refund</h1><p>{{campaign_title}} did not complete. Your money will be refunded automatically.</p>',
   '[{"name":"campaign_title"},{"name":"refund_amount"}]'),
  ('a0000000-0000-4000-8000-000000000004', 'refund_issued',
   'تم رد المبلغ', 'Refund issued',
   '<p>تم رد {{refund_amount}} إلى طريقة الدفع الأصلية.</p>',
   '<p>{{refund_amount}} has been returned to your original payment method.</p>',
   '[{"name":"refund_amount"},{"name":"order_id"}]'),
  ('a0000000-0000-4000-8000-000000000005', 'welcome',
   'أهلاً بك في Trove', 'Welcome to Trove',
   '<h1>أهلاً {{full_name}}!</h1><p>اشترِ مع الجماعة ووفّر أكثر.</p>',
   '<h1>Welcome {{full_name}}!</h1><p>Buy together, save more.</p>',
   '[{"name":"full_name"},{"name":"referral_link"}]')
ON CONFLICT (code) DO NOTHING;

-- ─── Homepage sections ─────────────────────────────────────────────────────
INSERT INTO public.homepage_sections (id, section_type, title_ar, title_en, config, sort_order) VALUES
  ('b0000000-0000-4000-8000-000000000001', 'hero_banner', 'اشترِ جماعة، وفّر أكثر', 'Buy together, save more',
   '{"image_url":"/images/hero.jpg","cta_slug":"premium-cotton-tees"}', 0),
  ('b0000000-0000-4000-8000-000000000002', 'trust_strip', NULL, NULL, '{}', 1),
  ('b0000000-0000-4000-8000-000000000003', 'almost_funded', 'على وشك الوصول للحد الأدنى', 'Almost funded',
   '{"limit":4}', 2),
  ('b0000000-0000-4000-8000-000000000004', 'ending_soon', 'ينتهي قريباً', 'Ending soon',
   '{"limit":4,"hours_left":48}', 3),
  ('b0000000-0000-4000-8000-000000000005', 'category_grid', 'تصفح الفئات', 'Browse categories', '{}', 4),
  ('b0000000-0000-4000-8000-000000000006', 'campaign_carousel', 'الأكثر انضماماً', 'Most joined',
   '{"limit":6}', 5),
  ('b0000000-0000-4000-8000-000000000007', 'new_arrivals', 'وصل حديثاً', 'New arrivals',
   '{"limit":6}', 6),
  ('b0000000-0000-4000-8000-000000000008', 'faq_teaser', 'كيف تعمل Trove؟', 'How does Trove work?',
   '{"faq_count":3}', 7)
ON CONFLICT (id) DO NOTHING;

-- ─── Banners ────────────────────────────────────────────────────────────────
INSERT INTO public.banners (id, placement, text_ar, text_en, start_at, end_at) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'top_bar',
   'استرداد تلقائي إذا لم تصل الحملة للحد الأدنى', 'Automatic refund if the campaign misses its goal',
   now() - interval '1 day', now() + interval '30 days')
ON CONFLICT (id) DO NOTHING;

-- ─── Content pages ─────────────────────────────────────────────────────────
INSERT INTO public.content_pages (id, slug, title_ar, title_en, body_ar, body_en, status) VALUES
  ('d0000000-0000-4000-8000-000000000001', 'about',
   'عن Trove', 'About Trove',
   '<p>Trove يجمع المشترين معاً لطلب المنتجات مباشرة من المصنع بسعر أفضل.</p>',
   '<p>Trove brings buyers together to order directly from the factory at a better price.</p>',
   'published'),
  ('d0000000-0000-4000-8000-000000000002', 'how-it-works',
   'كيف تعمل؟', 'How it works',
   '<ol><li>اختر منتجاً وادفع</li><li>عند وصول الحد الأدنى نطلب من المصنع</li><li>نرسل لك المنتج</li><li>إن لم يكتمل، نرد المال تلقائياً</li></ol>',
   '<ol><li>Pick a product and pay</li><li>When the minimum is reached we order from the factory</li><li>We ship it to you</li><li>If it misses the goal, everyone is refunded automatically</li></ol>',
   'published'),
  ('d0000000-0000-4000-8000-000000000003', 'faq',
   'الأسئلة الشائعة', 'FAQ', '<p>الأسئلة الشائعة</p>', '<p>Frequently asked questions</p>', 'published'),
  ('d0000000-0000-4000-8000-000000000004', 'terms',
   'الشروط والأحكام', 'Terms', '<p>الشروط والأحكام</p>', '<p>Terms and conditions</p>', 'published'),
  ('d0000000-0000-4000-8000-000000000005', 'privacy',
   'سياسة الخصوصية', 'Privacy Policy', '<p>سياسة الخصوصية</p>', '<p>Privacy policy</p>', 'published'),
  ('d0000000-0000-4000-8000-000000000006', 'refund-policy',
   'سياسة الاسترداد', 'Refund Policy',
   '<p>المنتجات تُصنع حسب الطلب، لذلك لا نسترد لأسباب الرضا. المنتجات المعطوبة أو الخاطئة تُستبدل أو تُرد كاملة.</p>',
   '<p>Items are made to order, so change-of-mind returns are not accepted. Defective or wrong items get a full refund or replacement.</p>',
   'published')
ON CONFLICT (slug) DO NOTHING;
