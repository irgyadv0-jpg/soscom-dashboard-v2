// ============================================================
// WELL STORE — Configuration
// ============================================================

// ==============================
// DEMO MODE
// Set true untuk jalankan tanpa Supabase (mock data)
// Set false setelah setup Supabase
// ==============================
const DEMO_MODE = true;

// ==============================
// SUPABASE CONFIG
// Ganti dengan URL dan Key dari project Supabase kamu
// ==============================
const SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR-ANON-KEY';

// Initialize Supabase client (skip kalau Demo Mode)
let supabase = null;
try {
  if (!DEMO_MODE && window.supabase) {
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
} catch (e) {
  console.warn('Supabase tidak tersedia, jalan di Demo Mode');
}

// ==============================
// APP CONFIG
// ==============================
const APP_CONFIG = {
  name: 'Well Store',
  version: '4.0',
  currency: 'IDR',
  locale: 'id-ID',
  defaultPeriod: '30days',
  hppDefaultPercent: 0.33,  // Default HPP 33% jika produk belum ada di master
  opsCostCategories: [
    'Gaji CS', 'Gaji Admin', 'Sewa Gudang', 'Packing & Material',
    'Tools & Software', 'Internet & Listrik', 'Transport', 'Lainnya'
  ],
  orderSources: ['shopee', 'tiktok_shop', 'orderonline', 'manual', 'lazada', 'tokopedia'],
  adPlatforms: [
    { id: 'facebook', name: 'Facebook Ads', icon: 'f', color: '#1877f2' },
    { id: 'tiktok', name: 'TikTok Ads', icon: '♫', color: '#00f2ea' },
    { id: 'google', name: 'Google Ads', icon: 'G', color: '#ea4335' }
  ]
};

// ==============================
// DEMO / MOCK DATA
// (Used when DEMO_MODE = true)
// ==============================
const DEMO_DATA = {
  // Product master
  products: [
    { id: 1, name: 'Serum Wajah Glow 30ml', brand: 'Jevarine', sku: 'JEV-001', hpp: 25000, selling_price: 89000, weight_gram: 150, category: 'Skincare' },
    { id: 2, name: 'Facial Wash Brightening 100ml', brand: 'Jevarine', sku: 'JEV-002', hpp: 18000, selling_price: 65000, weight_gram: 200, category: 'Skincare' },
    { id: 3, name: 'Body Lotion Whitening 200ml', brand: 'Torrential', sku: 'TOR-001', hpp: 22000, selling_price: 79000, weight_gram: 350, category: 'Body Care' },
    { id: 4, name: 'Shampoo Anti Dandruff 250ml', brand: 'Hayhaar', sku: 'HAY-001', hpp: 20000, selling_price: 75000, weight_gram: 400, category: 'Hair Care' },
    { id: 5, name: 'Hair Tonic Growth 100ml', brand: 'Hayhaar', sku: 'HAY-002', hpp: 28000, selling_price: 95000, weight_gram: 200, category: 'Hair Care' },
    { id: 6, name: 'Minyak Rambut Traditional 50ml', brand: 'Bali Kultura', sku: 'BAL-001', hpp: 15000, selling_price: 55000, weight_gram: 120, category: 'Hair Care' },
    { id: 7, name: 'Pomade Strong Hold 80g', brand: 'Luckymen', sku: 'LCK-001', hpp: 20000, selling_price: 69000, weight_gram: 180, category: 'Hair Styling' },
    { id: 8, name: 'Parfum EDP Men 50ml', brand: 'Narsis', sku: 'NAR-001', hpp: 35000, selling_price: 129000, weight_gram: 200, category: 'Fragrance' },
    { id: 9, name: 'Parfum EDP Women 50ml', brand: 'Narsis', sku: 'NAR-002', hpp: 35000, selling_price: 129000, weight_gram: 200, category: 'Fragrance' },
    { id: 10, name: 'Sunscreen SPF50 40ml', brand: 'Jevarine', sku: 'JEV-003', hpp: 20000, selling_price: 75000, weight_gram: 100, category: 'Skincare' },
  ],

  // Generate random orders
  generateOrders(count = 200) {
    const statuses = ['Dikemas','Dikirim','Delivered','Delivered','Delivered','Delivered','Retur'];
    const sources = ['shopee','tiktok_shop','orderonline','manual'];
    const couriers = ['JNE','J&T','SiCepat','AnterAja','ID Express'];
    const kecamatans = ['Kuta','Denpasar Barat','Ubud','Seminyak','Canggu','Sanur','Gianyar','Tabanan','Karangasem','Singaraja'];
    const names = ['Dewi Lestari','Putu Agus','Made Suryani','Komang Ayu','Wayan Darma','Kadek Ria','Nyoman Sari','Ketut Budi','Gede Mahendra','Luh Putu'];
    const orders = [];
    const today = new Date();

    for (let i = 0; i < count; i++) {
      const prod = this.products[Math.floor(Math.random() * this.products.length)];
      const qty = Math.random() > 0.8 ? Math.floor(Math.random() * 3) + 2 : 1;
      const gmv = prod.selling_price * qty;
      const ship = Math.floor(Math.random() * 20000) + 8000;
      const disc = Math.random() > 0.7 ? Math.floor(Math.random() * 15000) : 0;
      const adminFee = Math.random() > 0.5 ? Math.round(gmv * 0.02) : 0;
      const d = new Date(today);
      d.setDate(d.getDate() - Math.floor(Math.random() * 30));

      orders.push({
        id: i + 1,
        order_id: `ORD-${String(i+1).padStart(5,'0')}`,
        source: sources[Math.floor(Math.random() * sources.length)],
        customer_name: names[Math.floor(Math.random() * names.length)],
        product_name: prod.name,
        product_id: prod.id,
        brand: prod.brand,
        qty,
        gmv,
        shipping_cost: ship,
        discount: disc,
        admin_fee: adminFee,
        net_gmv: gmv - ship - disc - adminFee,
        hpp_per_unit: prod.hpp,
        total_hpp: prod.hpp * qty,
        status: statuses[Math.floor(Math.random() * statuses.length)],
        courier: couriers[Math.floor(Math.random() * couriers.length)],
        resi: `${['JN','JT','SC','AA','ID'][Math.floor(Math.random()*5)]}${Math.random().toString(36).substring(2,14).toUpperCase()}`,
        kecamatan: kecamatans[Math.floor(Math.random() * kecamatans.length)],
        order_date: d.toISOString().split('T')[0],
      });
    }
    return orders.sort((a, b) => b.order_date.localeCompare(a.order_date));
  },

  // Generate ad spend data
  generateAdSpend(days = 30) {
    const data = [];
    const today = new Date();
    for (let i = 0; i < days; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      ['facebook','tiktok','google'].forEach(platform => {
        const base = platform === 'facebook' ? 400000 : platform === 'tiktok' ? 300000 : 200000;
        const spend = Math.round(base + (Math.random() - 0.3) * base * 0.6);
        const impr = Math.round(spend / (Math.random() * 8 + 4));
        const clicks = Math.round(impr * (Math.random() * 0.04 + 0.01));
        const leads = Math.round(clicks * (Math.random() * 0.15 + 0.05));
        const conv = Math.round(leads * (Math.random() * 0.3 + 0.1));
        data.push({
          platform, spend_date: dateStr, spend, impressions: impr,
          clicks, leads, conversions: conv,
          ctr: impr > 0 ? +(clicks / impr * 100).toFixed(2) : 0,
          cpc: clicks > 0 ? Math.round(spend / clicks) : 0,
          cpl: leads > 0 ? Math.round(spend / leads) : 0,
        });
      });
    }
    return data;
  },

  // Generate leads
  generateLeads(count = 80) {
    const statuses = ['Baru','Follow Up','Follow Up','Closing','Closing','Closing','Lost'];
    const sources = ['facebook','tiktok','google'];
    const csNames = ['CS Ayu','CS Dewi','CS Putu'];
    const names = ['Adi Nugroho','Siti Aminah','Budi Santoso','Rina Wati','Agus Prabowo','Maya Sari','Doni Pratama','Lisa Anggraini'];
    const leads = [];
    const today = new Date();

    for (let i = 0; i < count; i++) {
      const prod = this.products[Math.floor(Math.random() * this.products.length)];
      const d = new Date(today);
      d.setDate(d.getDate() - Math.floor(Math.random() * 30));
      leads.push({
        id: i + 1, name: names[Math.floor(Math.random() * names.length)],
        phone: `08${Math.floor(Math.random()*9e9+1e9)}`,
        source: sources[Math.floor(Math.random() * sources.length)],
        brand: prod.brand, product: prod.name,
        estimated_value: prod.selling_price,
        status: statuses[Math.floor(Math.random() * statuses.length)],
        cs_name: csNames[Math.floor(Math.random() * csNames.length)],
        lead_date: d.toISOString().split('T')[0],
      });
    }
    return leads.sort((a, b) => b.lead_date.localeCompare(a.lead_date));
  },

  // Operational costs
  operationalCosts: {
    'Gaji CS': 4500000,
    'Gaji Admin': 3500000,
    'Sewa Gudang': 2000000,
    'Packing & Material': 1500000,
    'Tools & Software': 500000,
    'Internet & Listrik': 800000,
    'Transport': 600000,
    'Lainnya': 300000,
  },
};
