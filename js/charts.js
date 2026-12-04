/**
 * charts.js — Grafici, costruiti con la libreria Chart.js (in vendor/).
 *
 * I colori non sono scritti qui: vengono letti dalle variabili CSS
 * (css/style.css), così tema chiaro e scuro cambiano tutto in un colpo.
 * Ogni grafico viene "distrutto" prima di ridisegnarlo, altrimenti
 * Chart.js ne sovrapporrebbe due sullo stesso riquadro.
 */
import { money, moneyShort, esc } from './utils.js';

const registry = new Map();
const Chart = window.Chart;

export function theme() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => cs.getPropertyValue(n).trim();
  return {
    mode: document.documentElement.dataset.themeResolved || 'light',
    surface: v('--surface-1'), text: v('--text-primary'), text2: v('--text-secondary'),
    grid: v('--grid'), axis: v('--axis'), font: v('--font-sans'),
    good: v('--status-good'), critical: v('--status-critical'),
  };
}

function mount(canvas, config) {
  const key = canvas.id || canvas;
  registry.get(key)?.destroy();
  const chart = new Chart(canvas, config);
  registry.set(key, chart);
  return chart;
}
export function destroyAll() { registry.forEach((c) => c.destroy()); registry.clear(); }

function base(t) {
  Chart.defaults.font.family = t.font;
  Chart.defaults.font.size = 12;
  Chart.defaults.color = t.text2;
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 250 },
    plugins: {
      legend: { display: false }, // le legende sono in HTML, sotto il titolo del riquadro
      tooltip: {
        backgroundColor: t.surface, titleColor: t.text2, bodyColor: t.text, borderColor: t.grid, borderWidth: 1,
        padding: 10, boxPadding: 6, usePointStyle: true, titleFont: { weight: '500' }, bodyFont: { weight: '600' },
        callbacks: {
          label: (ctx) => ` ${money(ctx.parsed.y ?? ctx.parsed)}   ${ctx.dataset.label || ctx.label || ''}`,
          labelPointStyle: () => ({ pointStyle: 'line', rotation: 0 }),
        },
      },
    },
  };
}

const yAxis = (t, extra = {}) => ({
  border: { display: false }, grid: { color: t.grid, drawTicks: false },
  ticks: { padding: 8, callback: (v) => moneyShort(v), maxTicksLimit: 6 }, ...extra,
});
const xAxis = (t, extra = {}) => ({ grid: { display: false }, border: { color: t.axis }, ticks: { padding: 6, maxRotation: 0, autoSkipPadding: 12 }, ...extra });

// ---------------------------------------------------------------------
// Barre impilate (spese per categoria nel tempo)
// ---------------------------------------------------------------------
export function stackedBars(canvas, { labels, series, onClick }) {
  const t = theme();
  // arrotonda solo il segmento più in alto di ogni colonna
  const topIndex = labels.map((_, i) => { let top = -1; series.forEach((s, si) => { if (s.data[i] > 0) top = si; }); return top; });
  return mount(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: series.map((s, si) => ({
        label: s.label, data: s.data, backgroundColor: s.color, hoverBackgroundColor: s.color,
        borderColor: t.surface, borderWidth: { top: 2 }, borderSkipped: 'bottom',
        borderRadius: (ctx) => (topIndex[ctx.dataIndex] === si ? { topLeft: 4, topRight: 4 } : 0),
        maxBarThickness: 34, categoryPercentage: 0.7, barPercentage: 0.9,
      })),
    },
    options: {
      ...base(t),
      interaction: { mode: 'index', intersect: false },
      // senza dati l'asse andrebbe da 0 a 1 con etichette ripetute: fissiamo un minimo sensato
      scales: { x: xAxis(t, { stacked: true }), y: yAxis(t, { stacked: true, beginAtZero: true, suggestedMax: series.some((s) => s.data.some((v) => v > 0)) ? undefined : 1000 }) },
      onClick: onClick ? (_, els) => { if (els[0]) onClick(els[0].index); } : undefined,
      plugins: {
        ...base(t).plugins,
        tooltip: {
          ...base(t).plugins.tooltip,
          filter: (item) => item.parsed.y > 0,
          itemSort: (a, b) => b.parsed.y - a.parsed.y,
          callbacks: {
            ...base(t).plugins.tooltip.callbacks,
            footer: (items) => `Totale ${money(items.reduce((a, i) => a + i.parsed.y, 0))}`,
          },
        },
      },
    },
  });
}

// ---------------------------------------------------------------------
// Ciambella (ripartizione per categoria)
// ---------------------------------------------------------------------
export function donut(canvas, { labels, data, colors, center }) {
  const t = theme();
  const centerText = {
    id: 'centerText',
    afterDraw(chart) {
      const { ctx, chartArea: a } = chart;
      const x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = t.text2; ctx.font = `500 12px ${t.font}`;
      ctx.fillText(center.label, x, y - 12);
      ctx.fillStyle = t.text; ctx.font = `650 20px ${t.font}`;
      ctx.fillText(center.value, x, y + 12);
      ctx.restore();
    },
  };
  return mount(canvas, {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderColor: t.surface, borderWidth: 2, hoverOffset: 6, borderRadius: 3 }] },
    options: { ...base(t), cutout: '70%', plugins: { ...base(t).plugins, tooltip: { ...base(t).plugins.tooltip, callbacks: { label: (c) => ` ${money(c.parsed)}   ${c.label}` } } } },
    plugins: [centerText],
  });
}

// ---------------------------------------------------------------------
// Linee (saldi nel tempo e previsioni) con linea verticale che segue il mouse
// ---------------------------------------------------------------------
const crosshair = {
  id: 'crosshair',
  afterDatasetsDraw(chart) {
    const act = chart.tooltip?.getActiveElements?.();
    if (!act?.length) return;
    const { ctx, chartArea: a } = chart;
    const x = act[0].element.x;
    ctx.save();
    ctx.strokeStyle = theme().axis; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke();
    ctx.restore();
  },
};

export function lines(canvas, { labels, series, zeroLine = true }) {
  const t = theme();
  return mount(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: series.map((s) => ({
        label: s.label, data: s.data, borderColor: s.color, backgroundColor: s.fill ? s.color + '22' : s.color,
        fill: s.fill ? 'origin' : false, borderWidth: 2, borderDash: s.dash || [], tension: 0.25,
        pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: t.surface, pointHoverBackgroundColor: s.color,
        spanGaps: true,
      })),
    },
    options: {
      ...base(t),
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: xAxis(t),
        y: yAxis(t, { grid: { color: (c) => (zeroLine && c.tick.value === 0 ? t.axis : t.grid), drawTicks: false } }),
      },
    },
    plugins: [crosshair],
  });
}

// ---------------------------------------------------------------------
// Legenda HTML (rettangolo per barre/aree, trattino per linee)
// ---------------------------------------------------------------------
// Una voce con `dash: true` mostra il trattino tratteggiato, come la linea del grafico.
export function legendHTML(items, kind = 'rect') {
  return `<ul class="legend">${items.map((i) => `<li><span class="key key-${kind}${i.dash ? ' key-dash' : ''}" style="--c:${i.color}"></span>${esc(i.label)}</li>`).join('')}</ul>`;
}
