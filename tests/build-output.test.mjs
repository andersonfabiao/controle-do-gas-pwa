import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const outRoot = new URL("../out/", import.meta.url);

test("exports static HTML with Meus Controles PWA metadata", async () => {
  const html = await readFile(new URL("index.html", outRoot), "utf8");

  assert.match(html, /<html lang="pt-BR">/i);
  assert.match(html, /<title>Meus Controles<\/title>/);
  assert.match(html, /href="\/controle-do-gas-pwa\/manifest\.json"/);
  assert.match(html, /Abrindo Meus Controles/);
  assert.doesNotMatch(html, /COMPATIBILIDADE ANDROID/i);
});

test("includes required PWA and GitHub Pages assets", async () => {
  const requiredFiles = [
    ".nojekyll",
    "manifest.json",
    "sw.js",
    "icons/apple-touch-icon.png",
    "icons/icon-192.png",
    "icons/icon-512.png",
  ];

  await Promise.all(
    requiredFiles.map((file) => access(new URL(file, outRoot))),
  );
});

test("supports light, dark and automatic theme styles", async () => {
  const css = await readFile(
    new URL("../app/globals.css", import.meta.url),
    "utf8",
  );

  assert.match(css, /:root\[data-theme="light"\]/);
  assert.match(
    css,
    /@media \(prefers-color-scheme: light\)\s*\{\s*:root:not\(\[data-theme="dark"\]\)/,
  );
  assert.match(css, /color-scheme:\s*light/);
  assert.match(css, /color-scheme:\s*dark/);
});

test("implements Phase 1 dashboard labels, chart details, and bottom nav clearance", async () => {
  const [page, css] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(page, /SEU BOTIJÃO ATUAL/);
  assert.match(page, /Última reposição/);
  assert.match(page, /Próxima reposição estimada/);
  assert.match(page, /Intervalo médio/);
  assert.doesNotMatch(page, /label="Frequência"/);
  assert.match(page, /chart-avg-line/);
  assert.match(css, /padding-bottom:\s*calc\(108px \+ env\(safe-area-inset-bottom\)\)/);
});

test("implements Phase 3 navigation labels, supplier comparison, and savings card", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");

  assert.match(page, /full:\s*"Início"/);
  assert.match(page, /full:\s*"Registrar compra"/);
  assert.match(page, /full:\s*"Fornecedores"/);
  assert.match(page, /full:\s*"Ajustes"/);
  assert.doesNotMatch(page, /nav-primary/);
  assert.match(page, /ECONOMIA NA ÚLTIMA COMPRA/);
  assert.match(page, /MENOR PREÇO NOS SEUS REGISTROS/);
  assert.match(page, /Observações/);
});

test("implements Phase 4 consumption stats, reminders, and report exports", async () => {
  const [page, settings] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../components/settings-module.tsx", import.meta.url), "utf8"),
  ]);
  const source = page + settings;

  assert.match(source, /Estatísticas de consumo/);
  assert.match(source, /Gasto mensal estimado/);
  assert.match(source, /LEMBRETES DE REPOSIÇÃO/);
  assert.match(source, /Adicionar ao calendário \(\.ics\)/);
  assert.match(source, /Exportar relatório PDF/);
  assert.match(source, /Exportar planilha Excel \(\.csv\)/);
});

test("supports top Gas / Water 20L switcher, water theme, 3-jug inventory, Indaiá exclusivity, and swaps", async () => {
  const [page, css, manifest] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../public/manifest.json", import.meta.url), "utf8"),
  ]);

  assert.match(manifest, /"name":"Meus Controles"/);
  assert.match(page, /Água 20L/);
  assert.match(page, /MEUS GARRAFÕES 20L/);
  assert.match(page, /Trocar garrafão/);
  assert.match(page, /Autonomia do estoque/);
  assert.match(page, /Usar este/);
  assert.match(page, /useState<WaterPeriodOption>\("1 ano"\)/);
  assert.match(page, /Indaiá/);
  assert.match(page, /category-bar/);
  assert.match(page, /qty-stepper/);
  assert.match(css, /:root\[data-category="water"\]/);
  assert.match(css, /\.water-fleet-card/);
  assert.match(css, /\.jug-hero/);
  assert.match(css, /\.water-vendor-quick/);
  assert.match(css, /\.mini-jug/);
});

test("supports Energy, Car (fuel + maintenance), and Consolidated Overview modules", async () => {
  const [page, css, energyMod, carMod, overviewMod] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../components/energy-module.tsx", import.meta.url), "utf8"),
    readFile(new URL("../components/car-module.tsx", import.meta.url), "utf8"),
    readFile(new URL("../components/overview-module.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(page, /category-pill-overview/);
  assert.match(page, /category-pill-energy/);
  assert.match(page, /category-pill-car/);
  assert.match(css, /:root\[data-category="overview"\]/);
  assert.match(css, /:root\[data-category="energy"\]/);
  assert.match(css, /:root\[data-category="car"\]/);
  assert.match(energyMod, /Energia Elétrica/);
  assert.match(energyMod, /Bandeira tarifária/);
  assert.match(carMod, /Abastecimento/);
  assert.match(carMod, /Manutenção/);
  assert.match(carMod, /ETANOL VS\. GASOLINA/);
  assert.match(overviewMod, /Visão Geral/);
  assert.match(overviewMod, /TOTAL CONSOLIDADO/);
});

test("supports Saúde module with Benjamin Unimed JP initial health plan", async () => {
  const [page, css, storage, healthMod] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../lib/storage.ts", import.meta.url), "utf8"),
    readFile(new URL("../components/health-expenses-module.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(page, /category-pill-health/);
  assert.match(page, /<span>Saúde<\/span>/);
  assert.match(css, /:root\[data-category="health"\]/);
  assert.match(css, /\.cat-pill-health/);
  assert.match(storage, /healthBills/);
  assert.match(storage, /Plano de Saúde do Benjamin/);
  assert.match(storage, /Unimed JP/);
  assert.match(storage, /282\.9/);
  assert.match(storage, /2026-12-25/);
  assert.match(healthMod, /HealthExpensesModule/);
  assert.match(healthMod, /Novo registro de saúde/);
  assert.match(healthMod, /EditHealthBillModal/);
});

test("supports grouped Assinaturas with Anderson/Juliana holder, mensalidades and presets", async () => {
  const [subMod, subMetrics, css] = await Promise.all([
    readFile(new URL("../components/fixed-expenses-module.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/subscription-metrics.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(subMetrics, /Claro Residencial/);
  assert.match(subMetrics, /Claro Telefone Anderson/);
  assert.match(subMetrics, /Claro Telefone Juliana/);
  assert.match(subMetrics, /Google One/);
  assert.match(subMetrics, /ChatGPT/);
  assert.match(subMetrics, /Netflix/);
  assert.match(subMetrics, /Amazon Prime/);
  assert.match(subMetrics, /F1 TV/);
  assert.match(subMetrics, /iCloud/);
  assert.match(subMod, /Titular da assinatura/);
  assert.match(subMod, /Lançar mensalidade/);
  assert.match(css, /\.sub-group-card/);
  assert.match(css, /\.sub-holder-strip/);
  assert.match(css, /\.sub-mensalidades-box/);
});

test("supports Car Insurance UI and defaults all non-overview period filters to 1 ano", async () => {
  const [page, carMod, energyMod, condoMod, fixedMod, healthMod, overviewMod, settingsMod] =
    await Promise.all([
      readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
      readFile(new URL("../components/car-module.tsx", import.meta.url), "utf8"),
      readFile(new URL("../components/energy-module.tsx", import.meta.url), "utf8"),
      readFile(new URL("../components/condo-expenses-module.tsx", import.meta.url), "utf8"),
      readFile(new URL("../components/fixed-expenses-module.tsx", import.meta.url), "utf8"),
      readFile(new URL("../components/health-expenses-module.tsx", import.meta.url), "utf8"),
      readFile(new URL("../components/overview-module.tsx", import.meta.url), "utf8"),
      readFile(new URL("../components/settings-module.tsx", import.meta.url), "utf8"),
    ]);

  assert.match(carMod, /SEGURO DO VEÍCULO/);
  assert.match(carMod, /car-donut-card/);
  assert.match(carMod, /car-spend-grid/);
  assert.match(carMod, /Gastos · \{periodLabel\}/);
  assert.match(carMod, /Indicadores · \{periodLabel\}/);
  assert.match(carMod, /onOpenHistory/);
  assert.match(carMod, /initialTypeFilter/);
  assert.match(carMod, /Progresso da vigência/);
  assert.match(carMod, /Despesas do veículo por categoria/);
  assert.match(carMod, /Evolução do custo por km/);
  assert.match(carMod, /CarInsuranceForm/);
  assert.match(carMod, /Km rodados \/ dia/);
  assert.match(carMod, /computador de bordo/);
  assert.match(settingsMod, /COMPUTADOR DE BORDO \(AUTOMÓVEL\)/);
  assert.doesNotMatch(settingsMod, /LEMBRETES DE MANUTENÇÃO \(AUTOMÓVEL\)/);

  for (const src of [page, carMod, energyMod, condoMod, fixedMod, healthMod, overviewMod, settingsMod]) {
    assert.doesNotMatch(src, /useState<PeriodOption>\("6 meses"\)/);
    assert.doesNotMatch(src, /useState<PeriodOption>\("Tudo"\)/);
  }
  // Overview main dashboard remains scoped to currentMonthKey by default
  assert.match(overviewMod, /useState<string>\(currentMonthKey\)/);
  // Car main dashboard defaults to 1 mês while other period filters default to 1 ano
  assert.match(carMod, /useState<CarPeriodOption>\("1 mês"\)/);
});
