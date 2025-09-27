(function(){
  const API_BASE = '/api';
  const moneyFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
  const money = v => moneyFmt.format(Number(v)||0);

  function $(sel, root=document){ return root.querySelector(sel); }

  async function fetchJSON(path, opts={}){
    const res = await fetch(path, { headers: { 'Content-Type':'application/json', ...(opts.headers||{}) }, ...opts });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }

  document.addEventListener('DOMContentLoaded', init);

  async function init(){
    const go = $('#go');
    go.addEventListener('click', generate);
    // Prefill from query params if provided, then auto-run once
    const params = new URLSearchParams(window.location.search);
    const qBudget = params.get('budget');
    const qPurpose = params.get('purpose');
    if (qBudget) { const n = Number(qBudget); if (Number.isFinite(n) && n > 0) { $('#budget').value = String(n); } }
    if (qPurpose) { $('#purpose').value = qPurpose; }
    try { await generate(); } catch {}
  }

  async function generate(){
    const budget = Number($('#budget').value) || 70000;
    if (budget < 20000) { alert('Please enter a budget more than ₹20,000.'); return; }
    const purpose = $('#purpose').value || 'gaming';

    const [cats, all] = await Promise.all([
      fetchJSON(`${API_BASE}/categories`),
      fetchJSON(`${API_BASE}/components`)
    ]);

    const compsById = new Map(all.map(c => [Number(c.id), c]));
    const compsByCat = {};
    for (const c of all){
      const k = c.category_name; if (!compsByCat[k]) compsByCat[k] = []; compsByCat[k].push(c);
    }

    const res = await fetchJSON(`${API_BASE}/build/suggest`, {
      method: 'POST',
      body: JSON.stringify({ budget, purpose })
    });

    renderBuild(res, compsById);
    renderUpgrades(res.selected||{}, compsByCat);
  }

  function renderBuild(suggest, compsById){
    const table = $('#build-table');
    const summary = $('#build-summary');
    const issues = $('#build-issues');
    if (!suggest) { table.innerHTML = ''; summary.textContent = ''; issues.textContent=''; return; }

    const sel = suggest.selected || {};
    const rows = [];
    rows.push('<div class="row head" style="display:grid;grid-template-columns:160px 1fr 120px;gap:8px"><div>Category</div><div>Component</div><div>Price</div></div>');
    let total = 0;
    for (const [cat, id] of Object.entries(sel)){
      const c = compsById.get(Number(id));
      if (!c) continue;
      total += Number(c.price)||0;
      rows.push(`<div class="row" style="display:grid;grid-template-columns:160px 1fr 120px;gap:8px"><div>${cat}</div><div>${escapeHtml(c.name)}</div><div>${money(c.price)}</div></div>`);
    }
    rows.push(`<div class="row" style="display:flex;justify-content:space-between;border-top:1px solid rgba(255,255,255,0.06);margin-top:6px;padding-top:6px"><strong>Total</strong><strong>${money(total)}</strong></div>`);
    table.innerHTML = rows.join('');

    summary.textContent = suggest.summary || '';

    if (suggest.issues && suggest.issues.length){
      issues.innerHTML = `<div class="issues"><strong>Issues</strong><ul>${suggest.issues.map(x=>`<li>${escapeHtml(x)}</li>`).join('')}</ul></div>`;
    } else {
      issues.textContent = '';
    }
  }

  function renderUpgrades(selectedMap, compsByCat){
    const container = $('#upgrade-ideas');
    const THRESH_ADD = 2000;
    const THRESH_CUT = 2000;

    const lines = [];

    function byPrice(cat){
      return (compsByCat[cat]||[]).slice().sort((a,b)=>Number(a.price)-Number(b.price));
    }

    for (const [cat, id] of Object.entries(selectedMap)){
      const list = byPrice(cat);
      const idx = list.findIndex(x => Number(x.id) === Number(id));
      if (idx === -1) continue;
      const current = list[idx];
      const higher = list[idx+1];
      const lower = list[idx-1];
      if (higher){
        const extra = Number(higher.price) - Number(current.price);
        if (extra > 0 && extra <= THRESH_ADD){
          lines.push(`For ${money(extra)} more: upgrade <strong>${cat}</strong> from <em>${escapeHtml(current.name)}</em> → <strong>${escapeHtml(higher.name)}</strong>.`);
        }
      }
      if (lower){
        const save = Number(current.price) - Number(lower.price);
        if (save > 0 && save <= THRESH_CUT){
          lines.push(`Save ${money(save)}: switch <strong>${cat}</strong> from <em>${escapeHtml(current.name)}</em> → <strong>${escapeHtml(lower.name)}</strong>.`);
        }
      }
    }

    if (!lines.length){
      container.innerHTML = '<div class="hint">No small-change ideas found. Try a different budget or purpose.</div>';
    } else {
      container.innerHTML = '<ul>' + lines.map(x => `<li>${x}</li>`).join('') + '</ul>';
    }
  }

  function escapeHtml(s){
    return String(s).replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;','\'':'&#39;'}[c]||c));
  }
})();