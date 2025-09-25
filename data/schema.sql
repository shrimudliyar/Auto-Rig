PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS components (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category_id INTEGER NOT NULL,
  price REAL NOT NULL,
  specs TEXT,
  socket TEXT,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_components_category ON components(category_id);
CREATE INDEX IF NOT EXISTS idx_components_name ON components(name);

-- Seed categories (stable IDs)
INSERT OR IGNORE INTO categories (id, name) VALUES
  (1, 'CPU'),
  (2, 'Motherboard'),
  (3, 'GPU'),
  (4, 'PSU'),
  (5, 'RAM'),
  (6, 'Storage'),
  (7, 'Case');

-- Seed components (sample data)
INSERT OR IGNORE INTO components (id, name, category_id, price, specs, socket) VALUES
  (101, 'Intel Core i5-12400', 1, 180.00, '{"cores":6,"threads":12,"base_ghz":2.5}', 'LGA1700'),
  (102, 'AMD Ryzen 5 5600X', 1, 160.00, '{"cores":6,"threads":12,"base_ghz":3.7}', 'AM4'),

  (201, 'ASUS TUF Gaming B660-PLUS WIFI D4', 2, 150.00, '{"form_factor":"ATX","memory_type":"DDR4"}', 'LGA1700'),
  (202, 'MSI MAG B550 TOMAHAWK', 2, 140.00, '{"form_factor":"ATX","memory_type":"DDR4"}', 'AM4'),
  (203, 'ASUS ROG Strix Z690-A Gaming WiFi D5', 2, 300.00, '{"form_factor":"ATX","memory_type":"DDR5"}', 'LGA1700'),

  (301, 'NVIDIA GeForce RTX 3060 12GB', 3, 320.00, '{"vram_gb":12,"chip":"GA106","recommended_psu_watts":550}', NULL),
  (302, 'AMD Radeon RX 6700 XT 12GB', 3, 350.00, '{"vram_gb":12,"chip":"Navi22","recommended_psu_watts":650}', NULL),

  (401, 'Corsair RM650x (650W) 80+ Gold', 4, 110.00, '{"wattage":650,"efficiency":"80+ Gold"}', NULL),
  (402, 'EVGA SuperNOVA 750 G5 (750W) 80+ Gold', 4, 130.00, '{"wattage":750,"efficiency":"80+ Gold"}', NULL),

  (501, 'G.Skill Ripjaws V 16GB (2x8GB) DDR4-3200', 5, 60.00, '{"size_gb":16,"speed_mhz":3200,"type":"DDR4"}', NULL),
  (502, 'Corsair Vengeance 32GB (2x16GB) DDR5-6000', 5, 150.00, '{"size_gb":32,"speed_mhz":6000,"type":"DDR5"}', NULL);

-- Additional seed components (auto-inserted on startup)
INSERT OR IGNORE INTO components (id, name, category_id, price, specs, socket) VALUES
  -- CPUs (LGA1700 / AM4 / AM5)
  (103, 'Intel Core i7-12700F', 1, 300.00, '{"cores":12,"threads":20,"base_ghz":2.1}', 'LGA1700'),
  (104, 'Intel Core i9-12900K', 1, 550.00, '{"cores":16,"threads":24,"base_ghz":3.2}', 'LGA1700'),
  (105, 'AMD Ryzen 7 5800X', 1, 240.00, '{"cores":8,"threads":16,"base_ghz":3.8}', 'AM4'),
  (106, 'AMD Ryzen 9 5900X', 1, 380.00, '{"cores":12,"threads":24,"base_ghz":3.7}', 'AM4'),
  (107, 'AMD Ryzen 5 7600', 1, 230.00, '{"cores":6,"threads":12,"base_ghz":3.8}', 'AM5'),
  (108, 'AMD Ryzen 7 7700X', 1, 350.00, '{"cores":8,"threads":16,"base_ghz":4.5}', 'AM5'),
  (109, 'Intel Core i5-13400F', 1, 230.00, '{"cores":10,"threads":16,"base_ghz":2.5}', 'LGA1700'),
  (110, 'Intel Core i7-13700K', 1, 420.00, '{"cores":16,"threads":24,"base_ghz":3.4}', 'LGA1700'),
  (111, 'AMD Ryzen 5 5600G', 1, 140.00, '{"cores":6,"threads":12,"base_ghz":3.9}', 'AM4'),
  (112, 'Intel Core i3-12100F', 1, 100.00, '{"cores":4,"threads":8,"base_ghz":3.3}', 'LGA1700'),

  -- Motherboards
  (204, 'Gigabyte B660M DS3H AX DDR4', 2, 120.00, '{"form_factor":"mATX","memory_type":"DDR4"}', 'LGA1700'),
  (205, 'MSI PRO Z690-A DDR5', 2, 260.00, '{"form_factor":"ATX","memory_type":"DDR5"}', 'LGA1700'),
  (206, 'ASUS PRIME B550-PLUS', 2, 120.00, '{"form_factor":"ATX","memory_type":"DDR4"}', 'AM4'),
  (207, 'Gigabyte X570 AORUS ELITE', 2, 180.00, '{"form_factor":"ATX","memory_type":"DDR4"}', 'AM4'),
  (208, 'MSI PRO B650M-A WiFi', 2, 190.00, '{"form_factor":"mATX","memory_type":"DDR5"}', 'AM5'),
  (209, 'ASUS TUF Gaming B650-PLUS WiFi', 2, 220.00, '{"form_factor":"ATX","memory_type":"DDR5"}', 'AM5'),
  (210, 'ASRock B660M Pro RS', 2, 110.00, '{"form_factor":"mATX","memory_type":"DDR4"}', 'LGA1700'),
  (211, 'ASUS PRIME Z790-P WiFi', 2, 320.00, '{"form_factor":"ATX","memory_type":"DDR5"}', 'LGA1700'),
  (212, 'Gigabyte B550M DS3H', 2, 90.00, '{"form_factor":"mATX","memory_type":"DDR4"}', 'AM4'),
  (213, 'ASRock B650E Steel Legend', 2, 270.00, '{"form_factor":"ATX","memory_type":"DDR5"}', 'AM5'),

  -- GPUs
  (303, 'NVIDIA GeForce RTX 3050 8GB', 3, 220.00, '{"vram_gb":8,"recommended_psu_watts":450}', NULL),
  (304, 'NVIDIA GeForce RTX 3060 Ti 8GB', 3, 400.00, '{"vram_gb":8,"recommended_psu_watts":600}', NULL),
  (305, 'NVIDIA GeForce RTX 3070 8GB', 3, 500.00, '{"vram_gb":8,"recommended_psu_watts":650}', NULL),
  (306, 'NVIDIA GeForce RTX 4060 8GB', 3, 300.00, '{"vram_gb":8,"recommended_psu_watts":550}', NULL),
  (307, 'NVIDIA GeForce RTX 4070 12GB', 3, 600.00, '{"vram_gb":12,"recommended_psu_watts":650}', NULL),
  (308, 'AMD Radeon RX 6600 8GB', 3, 230.00, '{"vram_gb":8,"recommended_psu_watts":500}', NULL),
  (309, 'AMD Radeon RX 6700 10GB', 3, 320.00, '{"vram_gb":10,"recommended_psu_watts":600}', NULL),
  (310, 'AMD Radeon RX 6800 16GB', 3, 520.00, '{"vram_gb":16,"recommended_psu_watts":650}', NULL),
  (311, 'AMD Radeon RX 7600 8GB', 3, 270.00, '{"vram_gb":8,"recommended_psu_watts":550}', NULL),
  (312, 'NVIDIA GeForce GTX 1660 Super 6GB', 3, 180.00, '{"vram_gb":6,"recommended_psu_watts":450}', NULL),

  -- PSUs
  (403, 'Corsair CX550M (550W) 80+ Bronze', 4, 70.00, '{"wattage":550,"efficiency":"80+ Bronze"}', NULL),
  (404, 'Seasonic Focus GX-650 (650W) 80+ Gold', 4, 110.00, '{"wattage":650,"efficiency":"80+ Gold"}', NULL),
  (405, 'EVGA 600 BR (600W) 80+ Bronze', 4, 55.00, '{"wattage":600,"efficiency":"80+ Bronze"}', NULL),
  (406, 'Cooler Master MWE Gold 750 V2 (750W)', 4, 105.00, '{"wattage":750,"efficiency":"80+ Gold"}', NULL),
  (407, 'Corsair RM850x (850W) 80+ Gold', 4, 140.00, '{"wattage":850,"efficiency":"80+ Gold"}', NULL),
  (408, 'be quiet! Pure Power 12 M (750W)', 4, 130.00, '{"wattage":750,"efficiency":"80+ Gold"}', NULL),
  (409, 'Thermaltake Toughpower GF1 (650W)', 4, 95.00, '{"wattage":650,"efficiency":"80+ Gold"}', NULL),

  -- RAM
  (503, 'Kingston Fury Beast 16GB (2x8) DDR4-3200', 5, 45.00, '{"size_gb":16,"speed_mhz":3200,"type":"DDR4"}', NULL),
  (504, 'Corsair Vengeance LPX 32GB (2x16) DDR4-3600', 5, 95.00, '{"size_gb":32,"speed_mhz":3600,"type":"DDR4"}', NULL),
  (505, 'Crucial Ballistix 16GB (2x8) DDR4-3200', 5, 42.00, '{"size_gb":16,"speed_mhz":3200,"type":"DDR4"}', NULL),
  (506, 'G.Skill Trident Z5 32GB (2x16) DDR5-6000', 5, 170.00, '{"size_gb":32,"speed_mhz":6000,"type":"DDR5"}', NULL),
  (507, 'Kingston Fury Beast 32GB (2x16) DDR5-6000', 5, 160.00, '{"size_gb":32,"speed_mhz":6000,"type":"DDR5"}', NULL),
  (508, 'Corsair Vengeance 64GB (2x32) DDR5-5600', 5, 280.00, '{"size_gb":64,"speed_mhz":5600,"type":"DDR5"}', NULL),
  (509, 'Team T-Force Vulcan Z 16GB (2x8) DDR4-3200', 5, 38.00, '{"size_gb":16,"speed_mhz":3200,"type":"DDR4"}', NULL),

  -- Storage (not shown in user panel by default)
  (601, 'Samsung 970 EVO Plus 1TB NVMe', 6, 80.00, '{"interface":"NVMe","capacity_gb":1000}', NULL),
  (602, 'WD Blue SN570 1TB NVMe', 6, 65.00, '{"interface":"NVMe","capacity_gb":1000}', NULL),
  (603, 'Crucial MX500 1TB SATA SSD', 6, 60.00, '{"interface":"SATA","capacity_gb":1000}', NULL),
  (604, 'Samsung 980 Pro 2TB NVMe', 6, 180.00, '{"interface":"NVMe","capacity_gb":2000}', NULL),
  (605, 'Seagate Barracuda 2TB HDD', 6, 50.00, '{"interface":"SATA","capacity_gb":2000}', NULL),
  (606, 'WD Black SN850X 1TB NVMe', 6, 120.00, '{"interface":"NVMe","capacity_gb":1000}', NULL),
  (607, 'Kingston NV2 1TB NVMe', 6, 60.00, '{"interface":"NVMe","capacity_gb":1000}', NULL),

  -- Cases (not used in validation rules)
  (701, 'NZXT H510 (ATX Mid Tower)', 7, 80.00, '{"form_factor":"ATX"}', NULL),
  (702, 'Corsair 4000D Airflow (ATX Mid Tower)', 7, 100.00, '{"form_factor":"ATX"}', NULL),
  (703, 'Cooler Master NR200 (Mini-ITX)', 7, 90.00, '{"form_factor":"Mini-ITX"}', NULL),
  (704, 'Fractal Design Meshify C (ATX Mid Tower)', 7, 110.00, '{"form_factor":"ATX"}', NULL);
