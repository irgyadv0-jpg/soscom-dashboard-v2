-- ============================================================
-- WELL STORE — Full Database Schema
-- Supabase (PostgreSQL) + Row Level Security
-- ============================================================

-- 1. PROFILES (extends Supabase auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'cs', 'advertiser')),
  is_active BOOLEAN DEFAULT true,
  invited_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'role', 'cs')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. PRODUCTS (Master Data — HPP & Harga Jual)
CREATE TABLE public.products (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT,
  sku TEXT,
  hpp NUMERIC(15,2) NOT NULL DEFAULT 0,          -- Harga Pokok Produksi
  selling_price NUMERIC(15,2) NOT NULL DEFAULT 0, -- Harga Jual
  weight_gram INTEGER DEFAULT 0,
  category TEXT,
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_products_name ON public.products USING gin(to_tsvector('indonesian', name));
CREATE INDEX idx_products_brand ON public.products(brand);

-- 3. ORDERS (dari upload admin — Shopee, orderonline, custom)
CREATE TABLE public.orders (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT,                                   -- ID order dari platform
  source TEXT DEFAULT 'manual',                    -- shopee, orderonline, manual, tiktok
  customer_name TEXT,
  phone TEXT,
  address TEXT,
  kecamatan TEXT,
  kode_pos TEXT,

  -- Produk
  product_name TEXT,
  product_id BIGINT REFERENCES public.products(id),
  brand TEXT,
  qty INTEGER DEFAULT 1,

  -- Nilai
  gmv NUMERIC(15,2) DEFAULT 0,                    -- Gross Merchandise Value
  shipping_cost NUMERIC(15,2) DEFAULT 0,           -- Ongkos kirim
  discount NUMERIC(15,2) DEFAULT 0,                -- Diskon/voucher
  admin_fee NUMERIC(15,2) DEFAULT 0,               -- Potongan marketplace
  net_gmv NUMERIC(15,2) GENERATED ALWAYS AS (gmv - shipping_cost - discount - admin_fee) STORED,

  -- HPP (auto dari product master atau manual)
  hpp_per_unit NUMERIC(15,2) DEFAULT 0,
  total_hpp NUMERIC(15,2) GENERATED ALWAYS AS (hpp_per_unit * qty) STORED,

  -- Status
  status TEXT DEFAULT 'Dikemas' CHECK (status IN ('Dikemas','Dikirim','Delivered','Retur','Batal')),
  courier TEXT,
  resi TEXT,

  -- Timestamps
  order_date DATE DEFAULT CURRENT_DATE,
  uploaded_by UUID REFERENCES public.profiles(id),
  upload_batch TEXT,                                -- Group uploads together
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_orders_date ON public.orders(order_date);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_orders_brand ON public.orders(brand);
CREATE INDEX idx_orders_source ON public.orders(source);
CREATE INDEX idx_orders_product ON public.orders(product_name);

-- 4. AD ACCOUNTS (koneksi ke Facebook/TikTok/Google)
CREATE TABLE public.ad_accounts (
  id BIGSERIAL PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('facebook', 'tiktok', 'google')),
  account_id TEXT NOT NULL,                        -- Platform account ID
  account_name TEXT,
  access_token TEXT,                               -- Encrypted in production
  refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  is_connected BOOLEAN DEFAULT true,
  connected_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_ad_accounts_platform ON public.ad_accounts(platform);

-- 5. AD SPEND (data spending harian per platform)
CREATE TABLE public.ad_spend (
  id BIGSERIAL PRIMARY KEY,
  ad_account_id BIGINT REFERENCES public.ad_accounts(id),
  platform TEXT NOT NULL CHECK (platform IN ('facebook', 'tiktok', 'google')),
  spend_date DATE NOT NULL,
  spend NUMERIC(15,2) DEFAULT 0,
  impressions INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  leads INTEGER DEFAULT 0,
  conversions INTEGER DEFAULT 0,
  ctr NUMERIC(8,4) DEFAULT 0,
  cpc NUMERIC(15,2) DEFAULT 0,
  cpl NUMERIC(15,2) DEFAULT 0,
  source TEXT DEFAULT 'api',                       -- api atau manual
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(platform, ad_account_id, spend_date)
);

CREATE INDEX idx_ad_spend_date ON public.ad_spend(spend_date);
CREATE INDEX idx_ad_spend_platform ON public.ad_spend(platform);

-- 6. OPERATIONAL COSTS (biaya operasional bulanan)
CREATE TABLE public.operational_costs (
  id BIGSERIAL PRIMARY KEY,
  period_month DATE NOT NULL,                      -- 1st of month (2026-06-01)
  category TEXT NOT NULL,
  amount NUMERIC(15,2) DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(period_month, category)
);

-- Default categories
-- gaji_cs, gaji_admin, sewa_gudang, packing, tools, internet, lainnya

-- 7. LEADS (data leads dari iklan)
CREATE TABLE public.leads (
  id BIGSERIAL PRIMARY KEY,
  name TEXT,
  phone TEXT,
  source TEXT DEFAULT 'facebook',                  -- facebook, tiktok, google, organic
  brand TEXT,
  product TEXT,
  estimated_value NUMERIC(15,2) DEFAULT 0,
  status TEXT DEFAULT 'Baru' CHECK (status IN ('Baru','Follow Up','Closing','Lost')),
  cs_id UUID REFERENCES public.profiles(id),
  notes TEXT,
  lead_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_leads_status ON public.leads(status);
CREATE INDEX idx_leads_date ON public.leads(lead_date);

-- ============================================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_spend ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operational_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- Helper: get current user's role
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- PROFILES: everyone can read active profiles, owner can manage
CREATE POLICY "Profiles: read all active" ON public.profiles
  FOR SELECT USING (is_active = true);
CREATE POLICY "Profiles: owner manages" ON public.profiles
  FOR ALL USING (get_my_role() = 'owner');
CREATE POLICY "Profiles: own profile" ON public.profiles
  FOR UPDATE USING (id = auth.uid());

-- PRODUCTS: all can read, owner/admin can manage
CREATE POLICY "Products: read all" ON public.products
  FOR SELECT USING (true);
CREATE POLICY "Products: owner/admin manage" ON public.products
  FOR ALL USING (get_my_role() IN ('owner', 'admin'));

-- ORDERS: all can read, owner/admin can manage
CREATE POLICY "Orders: read all" ON public.orders
  FOR SELECT USING (true);
CREATE POLICY "Orders: owner/admin manage" ON public.orders
  FOR ALL USING (get_my_role() IN ('owner', 'admin'));

-- AD_ACCOUNTS: owner/advertiser can manage
CREATE POLICY "Ad accounts: read all" ON public.ad_accounts
  FOR SELECT USING (true);
CREATE POLICY "Ad accounts: owner/advertiser manage" ON public.ad_accounts
  FOR ALL USING (get_my_role() IN ('owner', 'advertiser'));

-- AD_SPEND: all can read, owner/advertiser can manage
CREATE POLICY "Ad spend: read all" ON public.ad_spend
  FOR SELECT USING (true);
CREATE POLICY "Ad spend: owner/advertiser manage" ON public.ad_spend
  FOR ALL USING (get_my_role() IN ('owner', 'advertiser'));

-- OPERATIONAL_COSTS: owner can manage
CREATE POLICY "Ops costs: read all" ON public.operational_costs
  FOR SELECT USING (true);
CREATE POLICY "Ops costs: owner manages" ON public.operational_costs
  FOR ALL USING (get_my_role() = 'owner');

-- LEADS: all can read, cs/owner can manage
CREATE POLICY "Leads: read all" ON public.leads
  FOR SELECT USING (true);
CREATE POLICY "Leads: cs/owner manage" ON public.leads
  FOR ALL USING (get_my_role() IN ('owner', 'cs'));

-- ============================================================
-- VIEWS for Dashboard Queries
-- ============================================================

-- P&L Summary view
CREATE OR REPLACE VIEW public.pnl_summary AS
SELECT
  o.order_date,
  COUNT(*) AS total_orders,
  COUNT(*) FILTER (WHERE o.status = 'Delivered') AS delivered_orders,
  COUNT(*) FILTER (WHERE o.status = 'Retur') AS retur_orders,
  SUM(o.gmv) AS total_gmv,
  SUM(o.shipping_cost) AS total_shipping,
  SUM(o.discount) AS total_discount,
  SUM(o.admin_fee) AS total_admin_fee,
  SUM(o.net_gmv) AS total_net_gmv,
  SUM(o.total_hpp) AS total_hpp,
  SUM(o.net_gmv) - SUM(o.total_hpp) AS gross_profit
FROM public.orders o
WHERE o.status != 'Batal'
GROUP BY o.order_date
ORDER BY o.order_date DESC;

-- Daily ad spend summary
CREATE OR REPLACE VIEW public.daily_ad_spend AS
SELECT
  spend_date,
  SUM(spend) AS total_spend,
  SUM(spend) FILTER (WHERE platform = 'facebook') AS fb_spend,
  SUM(spend) FILTER (WHERE platform = 'tiktok') AS tt_spend,
  SUM(spend) FILTER (WHERE platform = 'google') AS g_spend,
  SUM(impressions) AS total_impressions,
  SUM(clicks) AS total_clicks,
  SUM(leads) AS total_leads,
  SUM(conversions) AS total_conversions
FROM public.ad_spend
GROUP BY spend_date
ORDER BY spend_date DESC;
