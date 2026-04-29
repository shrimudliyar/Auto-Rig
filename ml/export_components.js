/**
 * Export components from SQLite DB → components.json for the ML pipeline.
 *
 * Derives `performance_score` and `power_usage_watts` from the existing
 * specs blob so the Python recommendation engine has uniform features.
 *
 * Run:  node ml/export_components.js
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '..', 'src', 'server', 'data', 'pcbuilder.db');
const OUT_PATH = path.join(__dirname, 'data', 'components.json');

// ── Derived scoring heuristics ──────────────────────────────────────────────

function derivePerformanceScore(categoryName, specs, price) {
  const s = specs || {};
  switch (categoryName) {
    case 'CPU': {
      const cores = Number(s.cores) || 4;
      const threads = Number(s.threads) || cores;
      const ghz = Number(s.base_ghz) || 3.0;
      // Multi-threaded workload proxy
      return Math.round(((cores * 0.35) + (threads * 0.25) + (ghz * 10)) * 10) / 10;
    }
    case 'GPU': {
      const vram = Number(s.vram_gb) || 4;
      // Higher price correlates with perf tier for GPUs
      return Math.round((vram * 6 + price / 1000) * 10) / 10;
    }
    case 'Motherboard': {
      const isATX = String(s.form_factor || '').toLowerCase() === 'atx';
      const isDDR5 = String(s.memory_type || '').toUpperCase() === 'DDR5';
      return (isATX ? 60 : 45) + (isDDR5 ? 20 : 0);
    }
    case 'RAM': {
      const sizeGB = Number(s.size_gb) || 8;
      const speed = Number(s.speed_mhz) || 2666;
      const isDDR5 = String(s.type || '').toUpperCase() === 'DDR5';
      return Math.round(sizeGB * 1.5 + speed / 100 + (isDDR5 ? 15 : 0));
    }
    case 'Storage': {
      const isNVMe = String(s.interface || '').toUpperCase() === 'NVME';
      const cap = Number(s.capacity_gb) || 240;
      return Math.round((isNVMe ? 70 : 40) + cap / 50);
    }
    case 'PSU': {
      const wattage = Number(s.wattage) || 450;
      const effMap = { '80+ gold': 30, '80+ bronze': 15, '80+': 5 };
      const effKey = String(s.efficiency || '').toLowerCase();
      const effBonus = effMap[effKey] || 0;
      return Math.round(wattage / 10 + effBonus);
    }
    case 'Case': {
      const isATX = String(s.form_factor || '').toLowerCase().includes('atx')
        && !String(s.form_factor || '').toLowerCase().includes('mini');
      return isATX ? 55 : 40;
    }
    default:
      return 50;
  }
}

function derivePowerUsage(categoryName, specs) {
  const s = specs || {};
  switch (categoryName) {
    case 'CPU': {
      const cores = Number(s.cores) || 4;
      const ghz = Number(s.base_ghz) || 3.0;
      return Math.round(cores * 8 + ghz * 10);
    }
    case 'GPU':
      return Number(s.recommended_psu_watts) || 150;
    case 'Motherboard':
      return 30;
    case 'RAM':
      return Math.round((Number(s.size_gb) || 8) * 0.5 + 3);
    case 'Storage': {
      const isNVMe = String(s.interface || '').toUpperCase() === 'NVME';
      return isNVMe ? 8 : 4;
    }
    case 'PSU':
      return 0;   // PSU *supplies* power, consumption N/A
    case 'Case':
      return 0;
    default:
      return 10;
  }
}

// ── Main ────────────────────────────────────────────────────────────────────

const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
  if (err) { console.error('Cannot open DB:', err); process.exit(1); }
});

const query = `
  SELECT c.id, c.name, cat.name AS type, c.price, c.specs
  FROM components c
  JOIN categories cat ON c.category_id = cat.id
  ORDER BY c.id
`;

db.all(query, [], (err, rows) => {
  if (err) { console.error(err); process.exit(1); }

  const output = rows.map(row => {
    let specs = {};
    try { specs = JSON.parse(row.specs || '{}'); } catch { /* ignore */ }
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      price: row.price,
      performance_score: derivePerformanceScore(row.type, specs, row.price),
      power_usage_watts: derivePowerUsage(row.type, specs),
    };
  });

  // Ensure output directory exists
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2));
  console.log(`✅  Exported ${output.length} components → ${OUT_PATH}`);
  db.close();
});
