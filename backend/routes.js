const express = require('express');
const path = require('path');
const fs = require('fs');
const {
  listCategories,
  getAllComponents,
  getComponentById,
  createComponent,
  updateComponent,
  deleteComponent,
  getComponentsByIds,
  loadCompatibility,
} = require('./database');

const router = express.Router();

// INR currency formatter for consistent pricing
const INR_FORMATTER = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const fmtMoney = (n) => INR_FORMATTER.format(Number(n)||0);

// Simple admin middleware via header token
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'dev-admin';
function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'];
  if (token && token === ADMIN_TOKEN) return next();
  return res.status(401).json({ error: 'Unauthorized: invalid admin token' });
}

// Categories
router.get('/categories', async (req, res) => {
  try {
    const cats = await listCategories();
    res.json(cats);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch categories', details: String(err) });
  }
});

// Components CRUD
router.get('/components', async (req, res) => {
  try {
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const items = await getAllComponents(categoryId);
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch components', details: String(err) });
  }
});

router.get('/components/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const item = await getComponentById(id);
    if (!item) return res.status(404).json({ error: 'Not found' });
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch component', details: String(err) });
  }
});

router.post('/components', requireAdmin, async (req, res) => {
  try {
    const { name, category_id, price, specs, socket } = req.body;
    if (!name || !category_id || price === undefined) {
      return res.status(400).json({ error: 'name, category_id and price are required' });
    }
    const created = await createComponent({ name, category_id, price, specs, socket });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create component', details: String(err) });
  }
});

router.put('/components/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updated = await updateComponent(id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update component', details: String(err) });
  }
});

router.delete('/components/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const ok = await deleteComponent(id);
    if (!ok) return res.status(404).json({ error: 'Not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete component', details: String(err) });
  }
});

// Build validation
const compat = loadCompatibility();

function getField(comp, field) {
  if (field in comp) return comp[field];
  return comp.specs ? comp.specs[field] : undefined;
}

async function validateBuild(selectedMap, budget) {
  const result = { success: true, totalPrice: 0, budgetExceeded: false, issues: [] };
  
  // Check minimum budget requirement (20,000 INR)
  const MIN_BUDGET_INR = 20000;
  if (typeof budget === 'number' && budget > 0 && budget < MIN_BUDGET_INR) {
    result.success = false;
    result.issues.push(`Minimum budget of ${fmtMoney(MIN_BUDGET_INR)} required. Please increase your budget.`);
    return result;
  }

  // Fetch selected components by IDs
  const ids = Object.values(selectedMap).filter(Boolean);
  const comps = await getComponentsByIds(ids);
  const byCategory = {};
  for (const c of comps) {
    byCategory[c.category_name] = c;
  }

  // Sum price
  result.totalPrice = comps.reduce((sum, c) => sum + (Number(c.price) || 0), 0);
  if (typeof budget === 'number' && budget > 0 && result.totalPrice > budget) {
    result.budgetExceeded = true;
    result.issues.push(`Budget exceeded by ${fmtMoney(result.totalPrice - budget)}`);
  }

  // Evaluate rules
  for (const rule of compat.rules || []) {
    if (rule.type === 'field-equality') {
      const fromC = byCategory[rule.fromCategory];
      const toC = byCategory[rule.toCategory];
      if (fromC && toC) {
        const a = getField(fromC, rule.fromField);
        const b = getField(toC, rule.toField);
        if (!a || !b || String(a).toLowerCase() !== String(b).toLowerCase()) {
          result.issues.push(rule.message || `${rule.fromCategory} ${rule.fromField} must match ${rule.toCategory} ${rule.toField}`);
        }
      }
    } else if (rule.type === 'psu-min-wattage') {
      const gpu = byCategory['GPU'];
      const psu = byCategory['PSU'];
      if (gpu && psu) {
        const need = Number(getField(gpu, rule.gpuField));
        const have = Number(getField(psu, rule.psuField));
        if (Number.isFinite(need) && Number.isFinite(have)) {
          if (have < need) {
            result.issues.push(rule.message || `PSU wattage ${have}W is less than GPU requirement ${need}W`);
          }
        }
      }
    }
  }

  result.success = result.issues.length === 0;
  return result;
}

router.post('/build/validate', async (req, res) => {
  try {
    const { selected = {}, budget = null } = req.body || {};
    const result = await validateBuild(selected, typeof budget === 'number' ? budget : null);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Failed to validate build', details: String(err) });
  }
});

// --- Build Suggestion (AI-like heuristic) ---
function getWeights(purpose) {
  const presets = {
    gaming:      { GPU: 50, CPU: 20, Motherboard: 10, RAM: 8,  Storage: 7,  PSU: 4, Case: 1 },
    workstation: { GPU: 25, CPU: 30, Motherboard: 12, RAM: 14, Storage: 12, PSU: 5, Case: 2 },
    balanced:    { GPU: 35, CPU: 25, Motherboard: 12, RAM: 10, Storage: 12, PSU: 5, Case: 1 },
    office:      { GPU: 5,  CPU: 30, Motherboard: 15, RAM: 20, Storage: 20, PSU: 8, Case: 2 },
    coders:      { GPU: 20, CPU: 30, Motherboard: 12, RAM: 18, Storage: 15, PSU: 4, Case: 1 },
  };
  return presets[purpose] || presets.balanced;
}

function normalizePurpose(p) {
  const s = String(p||'').toLowerCase().trim();
  if (s.includes('office')) return 'office';
  if (s.includes('coder') || s.includes('dev') || s.includes('program')) return 'coders';
  if (s.includes('game')) return 'gaming';
  if (s.includes('work')) return 'workstation';
  if (!s) return 'balanced';
  return s;
}

function groupByCategoryName(items) {
  const out = {};
  for (const it of items) {
    const k = it.category_name;
    if (!out[k]) out[k] = [];
    out[k].push(it);
  }
  return out;
}

function pickBestUnder(list, target) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const byPriceAsc = [...list].sort((a,b) => Number(a.price) - Number(b.price));
  let best = byPriceAsc[0];
  for (const item of byPriceAsc) {
    if (Number(item.price) <= target) best = item; else break;
  }
  return best;
}

function pickCheapest(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return [...list].sort((a,b) => Number(a.price) - Number(b.price))[0];
}

function chooseCpuMobo(cpus, mobos, cpuTarget, moboTarget, opts = {}) {
  const preferAPU = !!opts.preferAPU;
  const pairs = [];
  for (const cpu of cpus || []) {
    for (const mb of (mobos || []).filter(m => m.socket && cpu.socket && m.socket === cpu.socket)) {
      const price = Number(cpu.price) + Number(mb.price);
      const isAPU = /\b(\d+G)\b/i.test(cpu.name) || /apu/i.test(cpu.name);
      const score = price + (preferAPU ? (isAPU ? -50 : 30) : 0); // nudge toward APUs for office
      pairs.push({ cpu, mb, price, score });
    }
  }
  if (pairs.length === 0) return { cpu: pickCheapest(cpus), mb: pickCheapest(mobos) };
  const target = (cpuTarget || 0) + (moboTarget || 0);
  // Sort by score first, then by price proximity to target
  const byScore = pairs.sort((a,b) => a.score - b.score || a.price - b.price);
  // Prefer the best-scored pair under target; otherwise the best overall
  let chosen = byScore[0];
  for (const p of byScore) {
    if (p.price <= target) { chosen = p; break; }
  }
  return { cpu: chosen.cpu, mb: chosen.mb };
}

router.post('/build/suggest', async (req, res) => {
    try {
      const { budget = 100000, purpose = 'balanced' } = req.body || {}; // Default 1 lakh INR
    const normPurpose = normalizePurpose(purpose);
    const weights = getWeights(normPurpose);

    // Budget profile factors: office uses less, coders mid, gaming full
    const budgetFactor = normPurpose === 'office' ? 0.7 : normPurpose === 'coders' ? 0.85 : 1.0;
    const effBudget = Math.min(Number(budget) || 0, Math.round((Number(budget) || 0) * budgetFactor));

    const allComponents = await getAllComponents(null);
    const compsByCat = groupByCategoryName(allComponents);

    const gpuTarget = (weights.GPU || 0) / 100 * effBudget;
    const cpuTarget = (weights.CPU || 0) / 100 * effBudget;
    const mbTarget  = (weights.Motherboard || 0) / 100 * effBudget;
    const ramTarget = (weights.RAM || 0) / 100 * effBudget;
    const psuTarget = (weights.PSU || 0) / 100 * effBudget;
    const stoTarget = (weights.Storage || 0) / 100 * effBudget;
    const caseTarget = (weights.Case || 0) / 100 * effBudget;

    const result = { selected: {}, notes: [], purpose: normPurpose, budget, effectiveBudget: effBudget, weights, issues: [], totalPrice: 0 };

    // 1) CPU + Motherboard as a pair (for office, prefer APUs to skip GPU)
    const preferAPU = normPurpose === 'office';
    const cpuMobo = chooseCpuMobo(compsByCat['CPU'], compsByCat['Motherboard'], cpuTarget, mbTarget, { preferAPU });
    if (cpuMobo.cpu) result.selected['CPU'] = cpuMobo.cpu.id; else result.notes.push('No CPU available');
    if (cpuMobo.mb) result.selected['Motherboard'] = cpuMobo.mb.id; else result.notes.push('No Motherboard available');

    // 2) GPU: for office, try to skip if CPU is an APU; gaming prefers best under target; coders moderate
    let gpu = null;
    const cpuIsAPU = cpuMobo.cpu && (/\b(\d+G)\b/i.test(cpuMobo.cpu.name) || /apu/i.test(cpuMobo.cpu.name));
    if (normPurpose === 'office' && cpuIsAPU) {
      // skip GPU to keep efficiency and cost low
    } else {
      const gpuList = compsByCat['GPU'] || [];
      if (normPurpose === 'office') {
        // pick lowest power, cheapest GPU under tiny target if needed
        const byWattThenPrice = [...gpuList].sort((a,b) => (Number(a.specs?.recommended_psu_watts||9999) - Number(b.specs?.recommended_psu_watts||9999)) || (Number(a.price)-Number(b.price)));
        gpu = pickBestUnder(byWattThenPrice, gpuTarget) || byWattThenPrice[0];
      } else if (normPurpose === 'gaming') {
        gpu = pickBestUnder(gpuList, gpuTarget) || pickCheapest(gpuList);
      } else {
        // coders / others
        gpu = pickBestUnder(gpuList, gpuTarget) || pickCheapest(gpuList);
      }
      if (gpu) result.selected['GPU'] = gpu.id; else result.notes.push('No GPU available');
    }

    // 3) RAM: must match motherboard memory_type
    let ram = null;
    let mbSpecs = (cpuMobo.mb && cpuMobo.mb.specs) || {};
    const needType = (mbSpecs && mbSpecs.memory_type) ? String(mbSpecs.memory_type).toUpperCase() : null;
    const ramList = (compsByCat['RAM'] || []).filter(r => !needType || (r.specs && String(r.specs.type).toUpperCase() === needType));
    ram = pickBestUnder(ramList, ramTarget) || pickCheapest(ramList) || pickCheapest(compsByCat['RAM']);
    if (ram) result.selected['RAM'] = ram.id; else result.notes.push('No RAM available');

    // 4) Storage: prefer NVMe and >= 1TB
    const storageCandidates = (compsByCat['Storage'] || []).filter(s => {
      const iface = s.specs && String(s.specs.interface||'');
      const cap = s.specs && Number(s.specs.capacity_gb || 0);
      return (iface.toUpperCase() === 'NVMe'.toUpperCase()) && cap >= 1000;
    });
    const storage = pickBestUnder(storageCandidates, stoTarget) || pickCheapest(storageCandidates) || pickCheapest(compsByCat['Storage']);
    if (storage) result.selected['Storage'] = storage.id;

    // 5) PSU: must meet GPU recommended_psu_watts
    let needWatts = 0;
    if (gpu && gpu.specs && Number(gpu.specs.recommended_psu_watts)) needWatts = Number(gpu.specs.recommended_psu_watts);
    const psuCandidates = (compsByCat['PSU'] || []).filter(p => Number(p.specs && p.specs.wattage) >= needWatts);
    const psu = pickBestUnder(psuCandidates, psuTarget) || pickCheapest(psuCandidates) || pickCheapest(compsByCat['PSU']);
    if (psu) result.selected['PSU'] = psu.id; else result.notes.push('No PSU available');

    // 6) Case: pick affordable
    const pcCase = pickBestUnder(compsByCat['Case'], caseTarget) || pickCheapest(compsByCat['Case']);
    if (pcCase) result.selected['Case'] = pcCase.id;

    // Compute total and validate
    const ids = Object.values(result.selected).filter(Boolean);
    const chosen = await getComponentsByIds(ids);
    result.totalPrice = chosen.reduce((s, c) => s + Number(c.price||0), 0);

    const validation = await validateBuild(result.selected, budget);
    result.issues = validation.issues || [];
    result.success = validation.success;
    result.budgetExceeded = validation.budgetExceeded || (result.totalPrice > (Number(budget)||0));

    // Rationale / summary
    const byCat = {};
    for (const c of chosen) byCat[c.category_name] = c;
    const lines = [];
    const prettyMoney = (n) => fmtMoney(n);
    lines.push(`Purpose: ${result.purpose} — using ${prettyMoney(result.effectiveBudget)} of your ${prettyMoney(result.budget)} budget.`);
    lines.push(`Budget allocation by category: ${Object.entries(result.weights).map(([k,v]) => `${k} ${v}%`).join(', ')}.`);

    if (byCat['CPU'] && byCat['Motherboard']) {
      lines.push(`CPU ${byCat['CPU'].name} with ${byCat['Motherboard'].name} because their sockets match (${byCat['CPU'].socket}).`);
    } else if (byCat['CPU']) {
      lines.push(`CPU ${byCat['CPU'].name} selected to fit target spend.`);
    }

    if (normPurpose === 'office' && cpuIsAPU && !byCat['GPU']) {
      lines.push(`No discrete GPU selected to maximize efficiency and reduce cost (APU provides integrated graphics).`);
    } else if (byCat['GPU']) {
      const needW = Number(byCat['GPU'].specs?.recommended_psu_watts||0);
      lines.push(`GPU ${byCat['GPU'].name} chosen to match purpose within budget${needW?`, requiring ~${needW}W PSU`:''}.`);
    }

    if (byCat['RAM'] && byCat['Motherboard']) {
      const rType = byCat['RAM'].specs?.type;
      const mType = byCat['Motherboard'].specs?.memory_type;
      if (rType && mType) lines.push(`RAM type ${rType} matches motherboard memory type ${mType}.`);
    }

    if (byCat['PSU'] && byCat['GPU']) {
      const need = Number(byCat['GPU'].specs?.recommended_psu_watts||0);
      const have = Number(byCat['PSU'].specs?.wattage||0);
      if (need && have) lines.push(`PSU ${have}W meets or exceeds GPU recommended ${need}W.`);
    } else if (byCat['PSU']) {
      lines.push(`PSU selected conservatively to balance efficiency and headroom.`);
    }

    if (byCat['Storage']) {
      const iface = byCat['Storage'].specs?.interface;
      const cap = byCat['Storage'].specs?.capacity_gb;
      if (iface) lines.push(`Storage favors ${iface} for responsiveness${cap?`, capacity ${cap}GB`:''}.`);
    }

    lines.push(`Estimated total: ${prettyMoney(result.totalPrice)}${result.budgetExceeded?' (over budget)':''}.`);
    if (result.issues?.length) lines.push(`Compatibility check surfaced ${result.issues.length} issue(s). You can tweak parts in the UI.`);
    result.summary = lines.join('\n');

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Failed to suggest build', details: String(err) });
  }
});

module.exports = router;
