import assert from "node:assert/strict";
import test from "node:test";
import {
  applyWaterJugRefill,
  applyWaterJugSwap,
  buildPrintableReportHtml,
  buildReminderIcs,
  buildReportCsv,
  buildWaterReminderIcs,
  computeAverageInterval,
  computeConsumptionStats,
  computeFinancialMetrics,
  computeGasForecast,
  computeSavingsComparison,
  computeVendorComparison,
  computeWaterConsumptionMetrics,
  createDefaultWaterJugs,
  evaluateReminder,
  evaluateWaterJugExpiry,
  evaluateWaterReminder,
  filterEntriesByCategory,
  filterEntriesByPeriod,
  filterWaterEntriesByPeriod,
  filterWaterSwapsByPeriod,
  findRecommendedWaterVendor,
  getEntryCategory,
  getEntryQuantity,
  getUnitPrice,
  isValidIsoDate,
  sanitizeAndSortEntries,
  summarizeWaterInventory,
} from "../lib/gas-metrics.ts";

test("validates calendar ISO dates and ignores invalid records safely", () => {
  assert.equal(isValidIsoDate("2026-07-15"), true);
  assert.equal(isValidIsoDate("2026-02-30"), false);
  assert.equal(isValidIsoDate("15/07/2026"), false);
  assert.equal(isValidIsoDate(""), false);

  const sanitized = sanitizeAndSortEntries([
    { id: 1, date: "2026-07-10", price: 110, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-02-30", price: 100, mode: "Pix", vendor: "Inválida" },
    { id: 3, date: "2026-07-12", price: 0, mode: "Pix", vendor: "Preço zero" },
    { id: 4, date: "2026-07-12", price: -50, mode: "Pix", vendor: "Negativo" },
    { id: 5, date: "2026-07-12", price: Number.NaN, mode: "Pix", vendor: "NaN" },
    { id: 6, date: "2026-06-01", price: 105, mode: "Pix", vendor: "B" },
  ]);

  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].date, "2026-06-01");
  assert.equal(sanitized[1].date, "2026-07-10");
});

test("handles empty history and single purchase without misleading estimates", () => {
  const emptyForecast = computeGasForecast([], "2026-08-01");
  assert.equal(emptyForecast.hasData, false);
  assert.equal(emptyForecast.estimatedLevel, null);
  assert.equal(emptyForecast.nextEstimatedDate, null);

  const singleForecast = computeGasForecast(
    [{ id: 1, date: "2026-07-20", price: 110, mode: "Pix", vendor: "Revenda" }],
    "2026-08-01",
  );
  assert.equal(singleForecast.hasData, true);
  assert.equal(singleForecast.elapsedDays, 12);
  assert.equal(singleForecast.estimatedLevel, null);
  assert.equal(singleForecast.remainingDays, null);
  assert.equal(singleForecast.nextEstimatedDate, null);
  assert.equal(singleForecast.interval.confidence, "insufficient");
  assert.equal(singleForecast.tone, "neutral");
});

test("deduplicates same-day purchases when calculating average interval", () => {
  const sameDayOnly = computeAverageInterval([
    { id: 1, date: "2026-07-01", price: 110, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-07-01", price: 112, mode: "Pix", vendor: "A" },
  ]);
  assert.equal(sameDayOnly.averageDays, null);
  assert.equal(sameDayOnly.intervalCount, 0);
  assert.equal(sameDayOnly.confidence, "insufficient");

  const withSameDayDuplicate = computeAverageInterval([
    { id: 1, date: "2026-01-01", price: 100, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-01-01", price: 100, mode: "Pix", vendor: "A" },
    { id: 3, date: "2026-02-10", price: 105, mode: "Pix", vendor: "A" },
  ]);
  assert.equal(withSameDayDuplicate.averageDays, 40);
  assert.equal(withSameDayDuplicate.intervalCount, 1);
  assert.equal(withSameDayDuplicate.confidence, "initial");
});

test("computes weighted interval, estimated level, remaining days, and overdue state", () => {
  // Intervalos: 30 dias (peso 1) e 60 dias (peso 2) => (30*1 + 60*2)/3 = 50 dias
  const entries = [
    { id: 1, date: "2026-01-01", price: 100, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-01-31", price: 105, mode: "Pix", vendor: "A" },
    { id: 3, date: "2026-04-01", price: 115, mode: "Pix", vendor: "B" },
  ];

  // 15 dias após 2026-04-01 => 35 dias restantes, nível estimado = 70%
  const active = computeGasForecast(entries, "2026-04-16");
  assert.equal(active.interval.averageDays, 50);
  assert.equal(active.interval.confidence, "reliable");
  assert.equal(active.elapsedDays, 15);
  assert.equal(active.remainingDays, 35);
  assert.equal(active.overdueDays, 0);
  assert.equal(active.estimatedLevel, 70);
  assert.equal(active.nextEstimatedDate, "2026-05-21");
  assert.equal(active.tone, "green");

  // 58 dias após 2026-04-01 => superado há 8 dias, nível clamped em 0%
  const overdue = computeGasForecast(entries, "2026-05-29");
  assert.equal(overdue.remainingDays, 0);
  assert.equal(overdue.overdueDays, 8);
  assert.equal(overdue.estimatedLevel, 0);
  assert.equal(overdue.tone, "red");
});

test("computes average price, total spent, and explicit price variation safely", () => {
  const emptyMetrics = computeFinancialMetrics([]);
  assert.equal(emptyMetrics.count, 0);
  assert.equal(emptyMetrics.averagePrice, null);
  assert.equal(emptyMetrics.priceVariation, null);

  const singleMetrics = computeFinancialMetrics([
    { id: 1, date: "2026-06-01", price: 120, mode: "Pix", vendor: "A" },
  ]);
  assert.equal(singleMetrics.count, 1);
  assert.equal(singleMetrics.totalSpent, 120);
  assert.equal(singleMetrics.averagePrice, 120);
  assert.equal(singleMetrics.priceVariation, null);

  const multiMetrics = computeFinancialMetrics([
    { id: 1, date: "2026-01-01", price: 100, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-03-01", price: 110, mode: "Pix", vendor: "B" },
    { id: 3, date: "2026-05-01", price: 120, mode: "Pix", vendor: "A" },
  ]);
  assert.equal(multiMetrics.count, 3);
  assert.equal(multiMetrics.totalSpent, 330);
  assert.equal(multiMetrics.averagePrice, 110);
  assert.ok(multiMetrics.priceVariation);
  assert.equal(multiMetrics.priceVariation.percent, 20);
  assert.equal(multiMetrics.priceVariation.absoluteDelta, 20);
  assert.equal(multiMetrics.priceVariation.baseDate, "2026-01-01");
  assert.equal(multiMetrics.priceVariation.basePrice, 100);
  assert.equal(multiMetrics.priceVariation.direction, "up");
});

test("filters periods accurately including empty period results", () => {
  const entries = [
    { id: 1, date: "2024-01-10", price: 95, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-01-15", price: 110, mode: "Pix", vendor: "A" },
    { id: 3, date: "2026-09-01", price: 115, mode: "Pix", vendor: "B" },
  ];

  const sixMonths = filterEntriesByPeriod(entries, "6 meses", "2026-10-01");
  assert.equal(sixMonths.length, 1);
  assert.equal(sixMonths[0].date, "2026-09-01");

  const oneYear = filterEntriesByPeriod(entries, "1 ano", "2026-10-01");
  assert.equal(oneYear.length, 2);

  const noneInPeriod = filterEntriesByPeriod(
    [{ id: 1, date: "2024-01-10", price: 95, mode: "Pix", vendor: "A" }],
    "6 meses",
    "2026-10-01",
  );
  assert.equal(noneInPeriod.length, 0);
});

test("computes savings comparison only when previous valid purchase exists", () => {
  assert.equal(computeSavingsComparison([]), null);
  assert.equal(
    computeSavingsComparison([
      { id: 1, date: "2026-07-01", price: 113, mode: "Pix", vendor: "A" },
    ]),
    null,
  );

  // Exemplo da especificação: R$ 113 -> R$ 95 => redução de R$ 18 (15,9%)
  const saved = computeSavingsComparison([
    { id: 1, date: "2026-05-01", price: 113, mode: "Pix", vendor: "Revenda A" },
    { id: 2, date: "2026-07-01", price: 95, mode: "", vendor: "Revenda B" },
  ]);
  assert.ok(saved);
  assert.equal(saved.status, "saved");
  assert.equal(saved.difference, 18);
  assert.equal(Number(saved.percent.toFixed(1)), 15.9);

  const increased = computeSavingsComparison([
    { id: 1, date: "2026-05-01", price: 100, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-07-01", price: 112, mode: "Pix", vendor: "A" },
  ]);
  assert.ok(increased);
  assert.equal(increased.status, "increased");
  assert.equal(increased.difference, -12);
  assert.equal(increased.percent, 12);

  const unchanged = computeSavingsComparison([
    { id: 1, date: "2026-05-01", price: 105, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-07-01", price: 105, mode: "Pix", vendor: "A" },
  ]);
  assert.ok(unchanged);
  assert.equal(unchanged.status, "unchanged");
  assert.equal(unchanged.difference, 0);
});

test("compares vendor prices per period and identifies lowest registered price", () => {
  const vendors = [
    { id: 1, name: "Gás Azul", phone: "11999990000", contactType: "whatsapp" },
    { id: 2, name: "Disk Gás", phone: "1133334444", contactType: "phone" },
    { id: 3, name: "Sem Compras", phone: "", contactType: "app" },
  ];
  const entries = [
    { id: 1, date: "2025-01-10", price: 89, mode: "Pix", vendor: "Disk Gás" },
    { id: 2, date: "2026-05-10", price: 112, mode: "Pix", vendor: "Gás Azul" },
    { id: 3, date: "2026-07-15", price: 104, mode: "", vendor: "gás azul", notes: "Promoção" },
    { id: 4, date: "2026-08-20", price: 108, mode: "Dinheiro", vendor: "Disk Gás" },
  ];

  const allSummary = computeVendorComparison(entries, vendors, "Tudo", "2026-09-01");
  assert.equal(allSummary.lowestPrice, 89);
  assert.deepEqual(allSummary.lowestVendorNames, ["Disk Gás"]);
  assert.equal(allSummary.items[0].name, "Disk Gás");
  assert.equal(allSummary.items[0].isLowestRegistered, true);

  // Nos últimos 6 meses (a partir de 2026-03-01), a compra de R$ 89 em 2025 não entra
  const sixMonthsSummary = computeVendorComparison(
    entries,
    vendors,
    "6 meses",
    "2026-09-01",
  );
  assert.equal(sixMonthsSummary.lowestPrice, 104);
  assert.deepEqual(sixMonthsSummary.lowestVendorNames, ["Gás Azul"]);
  assert.equal(sixMonthsSummary.items[0].name, "Gás Azul");
  assert.equal(sixMonthsSummary.items[0].purchaseCount, 2);
  assert.equal(sixMonthsSummary.items[0].averagePrice, 108);
  assert.equal(sixMonthsSummary.items[0].history[0].notes, "Promoção");
});

test("computes consumption statistics separating realized spend from monthly estimate", () => {
  const entries = [
    { id: 1, date: "2025-02-01", price: 90, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-04-01", price: 100, mode: "Pix", vendor: "A" },
    { id: 3, date: "2026-06-01", price: 120, mode: "Pix", vendor: "B" },
  ];

  // Nos últimos 6 meses (a partir de 2026-03-01): 2 compras, média R$ 110, intervalo 61 dias
  // Estimativa mensal: (110 / 61) * 30 ≈ 54.10
  const stats = computeConsumptionStats(entries, "6 meses", "2026-09-01");
  assert.equal(stats.purchaseCount, 2);
  assert.equal(stats.totalSpentRealized, 220);
  assert.equal(stats.averagePrice, 110);
  assert.equal(stats.interval.averageDays, 61);
  assert.equal(stats.minIntervalDays, 61);
  assert.equal(stats.maxIntervalDays, 61);
  assert.ok(stats.estimatedMonthlySpend !== null);
  assert.equal(Number(stats.estimatedMonthlySpend.toFixed(2)), 54.1);
  assert.deepEqual(stats.countsByPeriod, { sixMonths: 2, oneYear: 2, all: 3 });

  const singleStats = computeConsumptionStats([entries[2]], "Tudo", "2026-09-01");
  assert.equal(singleStats.estimatedMonthlySpend, null);
});

test("evaluates reminders accurately and generates valid ICS calendar event", () => {
  const entries = [
    { id: 1, date: "2026-01-01", price: 100, mode: "Pix", vendor: "A" },
    { id: 2, date: "2026-03-02", price: 110, mode: "Pix", vendor: "A" },
  ]; // intervalo: 60 dias -> próxima estimada: 2026-05-01

  const farForecast = computeGasForecast(entries, "2026-04-10");
  assert.equal(
    evaluateReminder(farForecast, { enabled: true, leadDays: 7 }).active,
    false,
  );

  const soonForecast = computeGasForecast(entries, "2026-04-26");
  const soonEval = evaluateReminder(soonForecast, { enabled: true, leadDays: 7 });
  assert.equal(soonEval.active, true);
  assert.equal(soonEval.level, "soon");
  assert.equal(soonEval.reminderDate, "2026-04-24");

  assert.equal(
    evaluateReminder(soonForecast, { enabled: false, leadDays: 7 }).active,
    false,
  );

  const overdueForecast = computeGasForecast(entries, "2026-05-05");
  const overdueEval = evaluateReminder(overdueForecast, { enabled: true, leadDays: 7 });
  assert.equal(overdueEval.active, true);
  assert.equal(overdueEval.level, "overdue");

  const ics = buildReminderIcs(soonForecast, 7);
  assert.ok(ics);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;VALUE=DATE:20260424/);
  assert.match(ics, /END:VCALENDAR/);
});

test("builds filtered CSV and printable PDF HTML reports safely", () => {
  const vendors = [
    { id: 1, name: "Revenda Central", phone: "11999990000", contactType: "whatsapp" },
  ];
  const entries = [
    { id: 1, date: "2025-01-01", price: 90, mode: "Pix", vendor: "Antiga" },
    { id: 2, date: "2026-06-01", price: 110, mode: "Pix", vendor: "Revenda Central", notes: "Entrega rápida" },
    { id: 3, date: "2026-08-01", price: 105, mode: "", vendor: "Revenda Central" },
  ];

  const csv = buildReportCsv(entries, vendors, "6 meses", "2026-09-01");
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /Período;6 meses/);
  assert.match(csv, /Revenda Central/);
  assert.doesNotMatch(csv, /Antiga/);

  const html = buildPrintableReportHtml(entries, vendors, "6 meses", "2026-09-01");
  assert.match(html, /Relatório — Meus Controles — Gás/);
  assert.match(html, /<svg viewBox=/);
  assert.match(html, /Revenda Central/);
  assert.doesNotMatch(html, /Antiga/);
});

test("separates gas and water 20L categories and normalizes multi-jug quantities", () => {
  const mixedEntries = [
    { id: 1, date: "2026-06-01", price: 110, mode: "Pix", vendor: "Disk Gás" },
    { id: 2, date: "2026-07-01", price: 30, mode: "Pix", vendor: "Água Boa", category: "water", quantity: 2 },
    { id: 3, date: "2026-07-15", price: 16, mode: "Pix", vendor: "Água Boa", category: "water", quantity: 1 },
    { id: 4, date: "2026-07-22", price: 28, mode: "Pix", vendor: "Disk Gás", category: "water", quantity: 2 },
  ];

  assert.equal(getEntryCategory(mixedEntries[0]), "gas");
  assert.equal(getEntryCategory(mixedEntries[1]), "water");
  assert.equal(getEntryQuantity(mixedEntries[0]), 1);
  assert.equal(getEntryQuantity(mixedEntries[1]), 2);
  assert.equal(getUnitPrice(mixedEntries[1]), 15);

  const gasOnly = filterEntriesByCategory(mixedEntries, "gas");
  const waterOnly = filterEntriesByCategory(mixedEntries, "water");
  assert.equal(gasOnly.length, 1);
  assert.equal(waterOnly.length, 3);

  // Intervalo por garrafão: 14/2 = 7 dias e 7/1 = 7 dias => média = 7 dias/garrafão.
  // Última compra (2026-07-22) teve 2 garrafões => ciclo esperado de 14 dias (até 2026-08-05).
  const waterForecast = computeGasForecast(waterOnly, "2026-07-29");
  assert.equal(waterForecast.interval.averageDays, 7);
  assert.equal(waterForecast.lastPurchaseUnits, 2);
  assert.equal(waterForecast.cycleDays, 14);
  assert.equal(waterForecast.remainingDays, 7);
  assert.equal(waterForecast.estimatedLevel, 50);
  assert.equal(waterForecast.nextEstimatedDate, "2026-08-05");

  // Financeiro por unidade: total R$ 74 em 5 garrafões => R$ 14,80/un.
  const waterMetrics = computeFinancialMetrics(waterOnly);
  assert.equal(waterMetrics.count, 3);
  assert.equal(waterMetrics.totalUnits, 5);
  assert.equal(waterMetrics.totalSpent, 74);
  assert.equal(Number(waterMetrics.averagePrice.toFixed(2)), 14.8);

  // Economia unitária: R$ 16 -> R$ 14/un. => redução de R$ 2 (12,5%)
  const waterSavings = computeSavingsComparison(waterOnly);
  assert.ok(waterSavings);
  assert.equal(waterSavings.status, "saved");
  assert.equal(waterSavings.previousUnitPrice, 16);
  assert.equal(waterSavings.currentUnitPrice, 14);
  assert.equal(waterSavings.difference, 2);
  assert.equal(waterSavings.percent, 12.5);

  // Fornecedores por categoria (Água 20L usa preço unitário e respeita supplies)
  const vendors = [
    { id: 1, name: "Disk Gás", phone: "", contactType: "whatsapp", supplies: "both" },
    { id: 2, name: "Só Gás", phone: "", contactType: "phone", supplies: "gas" },
    { id: 3, name: "Água Boa", phone: "", contactType: "whatsapp", supplies: "water" },
  ];
  const waterVendors = computeVendorComparison(
    mixedEntries,
    vendors,
    "Tudo",
    "2026-08-01",
    "water",
  );
  assert.equal(waterVendors.lowestPrice, 14);
  assert.deepEqual(waterVendors.lowestVendorNames, ["Disk Gás"]);
  assert.equal(
    waterVendors.items.some((v) => v.name === "Só Gás"),
    false,
  );

  // Relatórios e ICS específicos de Água 20L
  const waterIcs = buildReminderIcs(waterForecast, 2, "water");
  assert.ok(waterIcs);
  assert.match(waterIcs, /garrafão de água 20L/i);
  assert.match(waterIcs, /DTSTART;VALUE=DATE:20260803/);

  const waterCsv = buildReportCsv(mixedEntries, vendors, "Tudo", "2026-08-01", "water");
  assert.match(waterCsv, /Relatório Meus Controles — Água 20L/);
  assert.match(waterCsv, /Garrafões 20L comprados;5/);
  assert.match(waterCsv, /Qtd \(20L\)/);

  const waterHtml = buildPrintableReportHtml(
    mixedEntries,
    vendors,
    "Tudo",
    "2026-08-01",
    "water",
  );
  assert.match(waterHtml, /Relatório — Meus Controles — Água 20L/);
  assert.match(waterHtml, /2× 20L/);
});

test("manages 3 water 20L jugs (1 in use, 2 reserves, 1 exclusive Indaiá), swaps, refills, and alerts", () => {
  const initialJugs = createDefaultWaterJugs();
  const initialSummary = summarizeWaterInventory(initialJugs);

  assert.equal(initialSummary.total, 3);
  assert.equal(initialSummary.inUse.length, 1);
  assert.equal(initialSummary.fullReserves.length, 2);
  assert.equal(initialSummary.emptyReserves.length, 0);
  assert.equal(initialSummary.exclusiveJugs.length, 1);
  assert.equal(initialSummary.exclusiveJugs[0].exclusiveBrand, "Indaiá");

  // Troca feita hoje: entra Garrafão 2, sai Garrafão 1 (vira reserva vazio)
  const swap1 = applyWaterJugSwap(initialJugs, [], {
    swapDate: "2026-12-12",
    incomingJugId: "jug-2",
    eventId: "swap-1",
  });
  assert.ok(swap1);
  const afterSwap1 = summarizeWaterInventory(swap1.jugs);
  assert.equal(afterSwap1.inUse.length, 1);
  assert.equal(afterSwap1.inUse[0].id, "jug-2");
  assert.equal(afterSwap1.inUse[0].inUseSince, "2026-12-12");
  assert.equal(afterSwap1.fullReserves.length, 1);
  assert.equal(afterSwap1.fullReserves[0].id, "jug-indaia");
  assert.equal(afterSwap1.emptyReserves.length, 1);
  assert.equal(afterSwap1.emptyReserves[0].id, "jug-1");

  // Próxima troca 5 dias depois: entra Garrafão Indaiá, sai Garrafão 2 -> 0 reservas cheios, 2 vazios
  const swap2 = applyWaterJugSwap(swap1.jugs, swap1.swaps, {
    swapDate: "2026-12-17",
    incomingJugId: "jug-indaia",
    eventId: "swap-2",
  });
  assert.ok(swap2);
  assert.equal(swap2.event.durationDays, 5);
  const afterSwap2 = summarizeWaterInventory(swap2.jugs);
  assert.equal(afterSwap2.inUse[0].id, "jug-indaia");
  assert.equal(afterSwap2.fullReserves.length, 0);
  assert.equal(afterSwap2.emptyReserves.length, 2);

  // Métricas baseadas nas trocas: 5 dias/garrafão => 4,0 L/dia e próxima troca em 2026-12-22
  const waterEntries = [
    { id: 1, date: "2026-12-01", price: 30, mode: "Pix", vendor: "Depósito", category: "water", quantity: 2 },
  ];
  const metrics = computeWaterConsumptionMetrics(
    swap2.jugs,
    swap2.swaps,
    waterEntries,
    "2026-12-19",
  );
  assert.equal(metrics.averageJugDays, 5);
  assert.equal(metrics.averageJugSource, "swaps");
  assert.equal(metrics.estimatedLitersPerDay, 4);
  assert.equal(metrics.activeElapsedDays, 2);
  assert.equal(metrics.nextSwapEstimatedDate, "2026-12-22");
  assert.equal(metrics.unitPriceAverage, 15);
  assert.equal(metrics.estimatedMonthlySpend, 90);

  // Alerta de estoque zerado de reservas cheios
  const lowReserveAlert = evaluateWaterReminder(afterSwap2, metrics, {
    enabled: true,
    leadDays: 2,
  });
  assert.equal(lowReserveAlert.active, true);
  assert.match(lowReserveAlert.title, /Sem garrafão reserva cheio/);

  // Reabastecimento dos 2 garrafões vazios -> voltam a ficar cheios
  const refilledJugs = applyWaterJugRefill(swap2.jugs, ["jug-1", "jug-2"]);
  const afterRefill = summarizeWaterInventory(refilledJugs);
  assert.equal(afterRefill.fullReserves.length, 2);
  assert.equal(afterRefill.emptyReserves.length, 0);

  // Calendário .ics para próxima troca estimada (2026-12-22 menos 2 dias => 2026-12-20)
  const ics = buildWaterReminderIcs(metrics, 2);
  assert.ok(ics);
  assert.match(ics, /DTSTART;VALUE=DATE:20261220/);
  assert.match(ics, /Meus Controles PWA/);

  // Autonomia do estoque: 3 dias restantes do ativo + 2 reservas cheios * 5 dias = 13 dias (até 2027-01-01)
  const metricsWithReserves = computeWaterConsumptionMetrics(
    refilledJugs,
    swap2.swaps,
    waterEntries,
    "2026-12-19",
  );
  assert.equal(metrics.stockAutonomyDays, 3);
  assert.equal(metrics.stockAutonomyUntilDate, "2026-12-22");
  assert.equal(metricsWithReserves.stockAutonomyDays, 13);
  assert.equal(metricsWithReserves.stockAutonomyUntilDate, "2027-01-01");
});

test("evaluates water jug INMETRO expiry and recommends best compatible water vendor", () => {
  // Validade do casco (referência: 2026-12-30)
  const expired = evaluateWaterJugExpiry("2026-11", "2026-12-30");
  assert.ok(expired);
  assert.equal(expired.status, "expired");
  assert.equal(expired.expiryDate, "2026-11-30");

  const expiring = evaluateWaterJugExpiry("2027-01", "2026-12-30");
  assert.ok(expiring);
  assert.equal(expiring.status, "expiring");
  assert.equal(expiring.expiryDate, "2027-01-31");

  const validFar = evaluateWaterJugExpiry("2027-06", "2026-12-30");
  assert.ok(validFar);
  assert.equal(validFar.status, "ok");

  assert.equal(evaluateWaterJugExpiry("", "2026-12-30"), null);
  assert.equal(evaluateWaterJugExpiry("2026-13", "2026-12-30"), null);

  // Recomendação de fornecedor: mais barato geral vs. compatível com Indaiá
  const vendors = [
    { id: 1, name: "Só Gás", phone: "83999990001", contactType: "whatsapp", supplies: "gas" },
    { id: 2, name: "Água Econômica", phone: "83999990002", contactType: "whatsapp", supplies: "water", sellsIndaia: false },
    { id: 3, name: "Depósito Indaiá", phone: "(83) 98888-7777", contactType: "whatsapp", supplies: "both", sellsIndaia: true },
  ];
  const entries = [
    { id: 1, date: "2026-12-01", price: 12, mode: "Pix", vendor: "Água Econômica", category: "water", quantity: 1 },
    { id: 2, date: "2026-12-10", price: 15, mode: "Pix", vendor: "Depósito Indaiá", category: "water", quantity: 1 },
  ];

  const generalRec = findRecommendedWaterVendor(vendors, entries, {
    requireIndaia: false,
    emptyCount: 2,
  });
  assert.ok(generalRec);
  assert.equal(generalRec.vendor.name, "Água Econômica");
  assert.equal(generalRec.minPrice, 12);
  assert.match(generalRec.contactUrl, /^https:\/\/wa\.me\/5583999990002\?text=/);

  const indaiaRec = findRecommendedWaterVendor(vendors, entries, {
    requireIndaia: true,
    emptyCount: 2,
    exclusiveBrands: ["Indaiá"],
  });
  assert.ok(indaiaRec);
  assert.equal(indaiaRec.vendor.name, "Depósito Indaiá");
  assert.equal(indaiaRec.matchesExclusive, true);
  assert.match(indaiaRec.contactUrl, /^https:\/\/wa\.me\/5583988887777\?text=/);
  assert.match(decodeURIComponent(indaiaRec.contactUrl), /Indaiá/);
});

test("filters water entries and swaps across 1 mês, 6 meses, 1 ano, and Tudo", () => {
  const ref = "2026-12-30";
  const entries = [
    { id: 1, date: "2025-10-05", price: 12, mode: "Pix", vendor: "A", category: "water", quantity: 1 },
    { id: 2, date: "2026-03-10", price: 13, mode: "Pix", vendor: "A", category: "water", quantity: 1 },
    { id: 3, date: "2026-08-15", price: 14, mode: "Pix", vendor: "A", category: "water", quantity: 1 },
    { id: 4, date: "2026-12-20", price: 15, mode: "Pix", vendor: "A", category: "water", quantity: 2 },
  ];
  const swaps = [
    { id: "s1", date: "2025-11-01", inJugId: "jug-1", inJugLabel: "Garrafão 1" },
    { id: "s2", date: "2026-07-05", inJugId: "jug-2", inJugLabel: "Garrafão 2" },
    { id: "s3", date: "2026-12-15", inJugId: "jug-indaia", inJugLabel: "Garrafão Indaiá" },
  ];

  assert.equal(filterWaterEntriesByPeriod(entries, "1 mês", ref).length, 1);
  assert.equal(filterWaterEntriesByPeriod(entries, "6 meses", ref).length, 2);
  assert.equal(filterWaterEntriesByPeriod(entries, "1 ano", ref).length, 3);
  assert.equal(filterWaterEntriesByPeriod(entries, "Tudo", ref).length, 4);

  assert.equal(filterWaterSwapsByPeriod(swaps, "1 mês", ref).length, 1);
  assert.equal(filterWaterSwapsByPeriod(swaps, "6 meses", ref).length, 2);
  assert.equal(filterWaterSwapsByPeriod(swaps, "1 ano", ref).length, 2);
  assert.equal(filterWaterSwapsByPeriod(swaps, "Tudo", ref).length, 3);
});
