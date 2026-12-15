import assert from "node:assert/strict";
import test from "node:test";
import {
  buildEnergyPrintableReportHtml,
  buildEnergyReminderIcs,
  buildEnergyReportCsv,
  computeEnergyMetrics,
  DEFAULT_ENERGY_PROFILE,
  evaluateEnergyReminder,
  getCostPerKwh,
  sanitizeAndSortEnergyBills,
} from "../lib/energy-metrics.ts";
import {
  buildCarPrintableReportHtml,
  buildCarReminderIcs,
  buildCarReportCsv,
  computeCarFuelMetrics,
  computeCarMaintenanceMetrics,
  computeCurrentOdometer,
  computeFuelConsumptionSegments,
  DEFAULT_CAR_PROFILE,
  evaluateCarMaintenanceReminders,
} from "../lib/car-metrics.ts";
import {
  buildConsolidatedExpenses,
  buildConsolidatedPrintableReportHtml,
  buildConsolidatedReportCsv,
  computeConsolidatedMetrics,
} from "../lib/overview-metrics.ts";

test("energy: computes kWh rate, MoM, YoY, unpaid alerts, ICS and reports", () => {
  const bills = [
    {
      id: 1,
      month: "2025-11",
      dueDate: "2025-12-10",
      paid: true,
      kwh: 200,
      amount: 200,
      tariffFlag: "verde",
      provider: "Enel",
    },
    {
      id: 2,
      month: "2026-10",
      dueDate: "2026-11-10",
      paid: true,
      kwh: 220,
      amount: 220,
      tariffFlag: "amarela",
      provider: "Enel",
    },
    {
      id: 3,
      month: "2026-11",
      dueDate: "2026-12-18",
      paid: false,
      kwh: 250,
      amount: 275,
      tariffFlag: "vermelha1",
      provider: "Enel",
    },
  ];

  const sorted = sanitizeAndSortEnergyBills(bills);
  assert.equal(sorted.length, 3);
  assert.equal(getCostPerKwh(sorted[2]), 1.1);

  const metrics = computeEnergyMetrics(bills, "6 meses", "2026-12-15");
  assert.equal(metrics.count, 2);
  assert.equal(metrics.totalSpent, 495);
  assert.equal(metrics.totalKwh, 470);
  assert.equal(metrics.unpaidBills.length, 1);
  assert.equal(metrics.unpaidTotal, 275);
  assert.equal(metrics.momAmountDelta, 55);
  assert.equal(metrics.momAmountPercent, 25);
  assert.ok(metrics.yoyComparison);
  assert.equal(metrics.yoyComparison.amountDelta, 75);
  assert.equal(metrics.yoyComparison.kwhDelta, 50);

  const reminderSoon = evaluateEnergyReminder(
    bills,
    DEFAULT_ENERGY_PROFILE,
    { enabled: true, leadDays: 5 },
    "2026-12-15",
  );
  assert.equal(reminderSoon.active, true);
  assert.equal(reminderSoon.level, "soon");
  assert.equal(reminderSoon.targetDueDate, "2026-12-18");

  const reminderOverdue = evaluateEnergyReminder(
    bills,
    DEFAULT_ENERGY_PROFILE,
    { enabled: true, leadDays: 5 },
    "2026-12-20",
  );
  assert.equal(reminderOverdue.active, true);
  assert.equal(reminderOverdue.level, "overdue");

  const ics = buildEnergyReminderIcs(
    bills,
    { ...DEFAULT_ENERGY_PROFILE, providerName: "Enel" },
    5,
    "2026-12-15",
  );
  assert.ok(ics);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261213/);

  const csv = buildEnergyReportCsv(bills, "Tudo", "2026-12-15");
  assert.match(csv, /Relatório Energia Elétrica/);
  assert.match(csv, /Vermelha P1/);

  const html = buildEnergyPrintableReportHtml(bills, "Tudo", "2026-12-15");
  assert.match(html, /Relatório de Energia Elétrica/);
  assert.match(html, /250 kWh/);
});

test("car: computes full-tank + partial km/L segments, ethanol vs gasoline, stations and reports", () => {
  const fuels = [
    {
      id: 1,
      date: "2026-09-01",
      odometer: 50000,
      fuelType: "gasolina",
      liters: 40,
      pricePerLiter: 6.0,
      totalPrice: 240,
      fullTank: true,
      station: "Posto A",
      mode: "Pix",
    },
    {
      // Abastecimento parcial intermediário deve somar no próximo tanque cheio
      id: 2,
      date: "2026-09-10",
      odometer: 50200,
      fuelType: "gasolina",
      liters: 10,
      pricePerLiter: 5.8,
      totalPrice: 58,
      fullTank: false,
      station: "Posto B",
      mode: "Pix",
    },
    {
      // 500 km / (10 + 30 = 40L) = 12.5 km/L; custo trecho = 58 + 180 = 238 => 0.476/km
      id: 3,
      date: "2026-09-20",
      odometer: 50500,
      fuelType: "gasolina",
      liters: 30,
      pricePerLiter: 6.0,
      totalPrice: 180,
      fullTank: true,
      station: "Posto A",
      mode: "Pix",
    },
    {
      // 350 km / 35L = 10.0 km/L em etanol
      id: 4,
      date: "2026-10-05",
      odometer: 50850,
      fuelType: "etanol",
      liters: 35,
      pricePerLiter: 4.0,
      totalPrice: 140,
      fullTank: true,
      station: "Posto B",
      mode: "Pix",
    },
  ];

  const segments = computeFuelConsumptionSegments(fuels);
  assert.equal(segments.length, 2);
  assert.equal(segments[0].kmDriven, 500);
  assert.equal(segments[0].liters, 40);
  assert.equal(segments[0].kmPerLiter, 12.5);
  assert.equal(segments[1].kmPerLiter, 10);

  const fMetrics = computeCarFuelMetrics(fuels, "Tudo", "2026-12-15");
  assert.equal(fMetrics.count, 4);
  assert.equal(fMetrics.totalSpent, 618);
  assert.equal(fMetrics.bestKmPerLiter, 12.5);
  assert.equal(fMetrics.stations.length, 2);
  assert.equal(fMetrics.stations[0].name, "Posto B");
  assert.equal(fMetrics.stations[0].isLowest, true);

  // Razão de preço = 4.0 / 6.0 = 0.6667 < razão real 10 / 12.5 = 0.80 => etanol compensa!
  assert.ok(fMetrics.ethanolVsGasoline);
  assert.equal(fMetrics.ethanolVsGasoline.basedOnRealEfficiency, true);
  assert.equal(fMetrics.ethanolVsGasoline.recommended, "etanol");

  const maintenances = [
    {
      id: 1,
      date: "2026-06-01",
      category: "oleo",
      title: "Troca de óleo 5W30",
      cost: 320,
      odometer: 45000,
      provider: "Oficina Central",
      mode: "Cartão de crédito",
      nextDueDate: "2026-12-20",
      nextDueKm: 51000,
    },
    {
      id: 2,
      date: "2026-08-01",
      category: "ipva",
      title: "IPVA 2026",
      cost: 1200,
      odometer: null,
      provider: "SEFAZ",
      mode: "Pix",
      nextDueDate: "2027-02-15",
      nextDueKm: null,
    },
  ];

  const currentOdo = computeCurrentOdometer(fuels, maintenances);
  assert.equal(currentOdo, 50850);

  const mMetrics = computeCarMaintenanceMetrics(
    maintenances,
    "Tudo",
    "2026-12-15",
  );
  assert.equal(mMetrics.count, 2);
  assert.equal(mMetrics.totalSpent, 1520);
  assert.equal(mMetrics.byCategory[0].category, "ipva");

  // 50850 km -> faltam 150 km para 51000 (<= 500) E faltam 5 dias para 2026-12-20 (<= 15)
  const carAlerts = evaluateCarMaintenanceReminders(
    maintenances,
    currentOdo,
    { enabled: true, leadDays: 15, leadKm: 500 },
    "2026-12-15",
  );
  assert.equal(carAlerts.active, true);
  assert.equal(carAlerts.alerts.length, 1);
  assert.equal(carAlerts.alerts[0].reason, "both");

  const ics = buildCarReminderIcs(maintenances, 15, "2026-12-15");
  assert.ok(ics);
  assert.match(ics, /Troca de óleo 5W30/);

  const csv = buildCarReportCsv(
    fuels,
    maintenances,
    "Tudo",
    DEFAULT_CAR_PROFILE,
    "2026-12-15",
  );
  assert.match(csv, /ABASTECIMENTOS NO PERÍODO/);
  assert.match(csv, /MANUTENÇÕES E DESPESAS NO PERÍODO/);

  const html = buildCarPrintableReportHtml(
    fuels,
    maintenances,
    "Tudo",
    DEFAULT_CAR_PROFILE,
    "2026-12-15",
  );
  assert.match(html, /Relatório do Automóvel/);
});

test("overview: consolidates Casa (gas, water, energy) and Carro (fuel, maintenance)", () => {
  const expenses = buildConsolidatedExpenses({
    gasEntries: [
      { id: 1, date: "2026-11-10", price: 110, mode: "Pix", vendor: "Revenda" },
    ],
    waterEntries: [
      {
        id: 2,
        date: "2026-12-05",
        price: 30,
        quantity: 3,
        mode: "Pix",
        vendor: "Indaiá",
        category: "water",
      },
    ],
    energyBills: [
      {
        id: 1,
        month: "2026-12",
        dueDate: "2026-12-10",
        paid: true,
        kwh: 200,
        amount: 210,
        tariffFlag: "verde",
      },
    ],
    carFuels: [
      {
        id: 1,
        date: "2026-12-08",
        odometer: 51000,
        fuelType: "gasolina",
        liters: 40,
        pricePerLiter: 6,
        totalPrice: 240,
        fullTank: true,
        station: "Posto A",
        mode: "Pix",
      },
    ],
    carMaintenances: [
      {
        id: 1,
        date: "2026-11-20",
        category: "oleo",
        title: "Troca de óleo",
        cost: 410,
        provider: "Oficina",
        mode: "Pix",
      },
    ],
  });

  assert.equal(expenses.length, 5);
  const metrics = computeConsolidatedMetrics(expenses, "Tudo", "2026-12-15");
  assert.equal(metrics.totalSpent, 1000);
  assert.equal(metrics.casaTotal, 350);
  assert.equal(metrics.carroTotal, 650);
  assert.equal(metrics.casaPercent, 35);
  assert.equal(metrics.carroPercent, 65);
  assert.equal(metrics.currentMonthTotal, 480); // 30 + 210 + 240
  assert.equal(metrics.previousMonthTotal, 520); // 110 + 410
  assert.equal(metrics.momDelta, -40);
  assert.equal(metrics.monthlySeries.length, 2);

  const csv = buildConsolidatedReportCsv(expenses, "Tudo", "2026-12-15");
  assert.match(csv, /Relatório Consolidado Casa \+ Carro/);
  assert.match(csv, /EXTRATO UNIFICADO/);

  const html = buildConsolidatedPrintableReportHtml(
    expenses,
    "Tudo",
    "2026-12-15",
  );
  assert.match(html, /Relatório Consolidado — Casa \+ Carro/);
});
