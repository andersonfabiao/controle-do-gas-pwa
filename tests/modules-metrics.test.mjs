import assert from "node:assert/strict";
import test from "node:test";
import {
  buildEnergyBreakdownSummary,
  buildEnergyPrintableReportHtml,
  buildEnergyReminderIcs,
  buildEnergyReportCsv,
  computeEnergyMetrics,
  DEFAULT_ENERGY_PROFILE,
  evaluateEnergyReminder,
  getCostPerKwh,
  getDailyCost,
  getDailyKwh,
  parseEnergisaBillText,
  sanitizeAndSortEnergyBills,
} from "../lib/energy-metrics.ts";
import {
  buildCarPrintableReportHtml,
  buildCarReminderIcs,
  buildCarReportCsv,
  computeCarFuelMetrics,
  computeCarInsuranceSummary,
  computeCarMaintenanceMetrics,
  computeCarMileageMetrics,
  computeCarPeriodComparison,
  computeCurrentOdometer,
  computeFuelConsumptionSegments,
  computeFuelPricing,
  computeLastCarUpdateDate,
  DEFAULT_CAR_PROFILE,
  evaluateCarMaintenanceReminders,
  getCarMaintenanceSlicesForPeriod,
  normalizeCarProfile,
} from "../lib/car-metrics.ts";
import {
  buildConsolidatedExpenses,
  buildConsolidatedPrintableReportHtml,
  buildConsolidatedReportCsv,
  computeConsolidatedMetrics,
  computeMonthConsolidatedMetrics,
  computeMonthlyPaymentSeries,
  computePaymentMethodBreakdown,
  getAvailableOverviewMonths,
  shiftMonthKey,
  splitAmountIntoInstallments,
} from "../lib/overview-metrics.ts";
import {
  expandMonthlyInstallments,
  formatPaymentDetail,
  formatPaymentLabel,
  isCreditCardMode,
  normalizeInstallments,
  PAYMENT_MODES,
  resolvePaymentMethodKey,
} from "../lib/payment.ts";
import {
  computeHolderTotals,
  getAnnualSubscriptionAmount,
  getDueDateForMonth,
  getMonthlySubscriptionAmount,
  getPaymentCompetenceMonth,
  groupSubscriptionViews,
  inferSubscriptionGroup,
  inferSubscriptionHolder,
  resolveSubscriptionMonthView,
} from "../lib/subscription-metrics.ts";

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

test("energy: computes daily metrics, breakdown summary (full & mixed) and parses Energisa text", () => {
  const sampleFull = `
Entenda seu consumo

R$297.06

307Kwh

Serviço de distribuição de energia

R$72.43
Compra de energia (307 kWh)

R$103.85
Serviço de transmissão

R$13.97
Encargos setoriais

R$27.65
Impostos diretos e encargos

R$65.03
Iluminação pública

R$14.14
Outros serviços

R$0
Bandeira
Verde
12/11/2026 a 30/11/2026

Bandeira
Verde
01/12/2026 a 14/12/2026

Faturado por:

Consumo
Período

32 dias
Data da leitura anterior

12/11/2026
Leitura Anterior

13787 kWh
Data da leitura atual

14/12/2026
Leitura atual

14094 kWh
`;

  const parsedFull = parseEnergisaBillText(sampleFull);
  assert.ok(parsedFull);
  assert.equal(parsedFull.month, "2026-12");
  assert.equal(parsedFull.amount, 297.06);
  assert.equal(parsedFull.kwh, 307);
  assert.equal(parsedFull.billingDays, 32);
  assert.equal(parsedFull.previousReading, 13787);
  assert.equal(parsedFull.meterReading, 14094);
  assert.equal(parsedFull.previousReadingDate, "2026-11-12");
  assert.equal(parsedFull.readingDate, "2026-12-14");
  assert.equal(parsedFull.tariffFlag, "verde");
  assert.equal(parsedFull.tariffFlagPeriods.length, 2);
  assert.equal(parsedFull.breakdown.energyPurchase, 103.85);
  assert.equal(parsedFull.breakdown.taxes, 65.03);
  assert.equal(parsedFull.breakdown.publicLighting, 14.14);

  const samplePartialCredit = `
Entenda seu consumo
R$219.06
314Kwh
Serviço de distribuição de energia
R$
Compra de energia (314 kWh)
R$
Impostos diretos e encargos
R$61.11
Iluminação pública
R$12.29
Outros serviços
R$-39.07
Bandeira
Amarela
20/12/2024 a 31/12/2024
Bandeira
Verde
01/01/2025 a 21/01/2025
Período
32 dias
Leitura Anterior
7443 kWh
Data da leitura atual
21/01/2025
Leitura atual
7757 kWh
`;

  const parsedPartial = parseEnergisaBillText(samplePartialCredit);
  assert.ok(parsedPartial);
  assert.equal(parsedPartial.month, "2025-01");
  assert.equal(parsedPartial.tariffFlag, "amarela");
  assert.equal(parsedPartial.previousReadingDate, "2024-12-20");
  assert.equal(parsedPartial.breakdown.otherServices, -39.07);
  assert.equal(parsedPartial.breakdown.energyPurchase, undefined);

  const bills = [
    {
      id: 1,
      month: parsedPartial.month,
      dueDate: "2025-02-11",
      paid: true,
      kwh: parsedPartial.kwh,
      amount: parsedPartial.amount,
      tariffFlag: parsedPartial.tariffFlag,
      billingDays: parsedPartial.billingDays,
      previousReading: parsedPartial.previousReading,
      meterReading: parsedPartial.meterReading,
      breakdown: parsedPartial.breakdown,
      provider: "Energisa",
    },
    {
      id: 2,
      month: parsedFull.month,
      dueDate: "2027-01-11",
      paid: true,
      kwh: parsedFull.kwh,
      amount: parsedFull.amount,
      tariffFlag: parsedFull.tariffFlag,
      billingDays: parsedFull.billingDays,
      previousReading: parsedFull.previousReading,
      meterReading: parsedFull.meterReading,
      breakdown: parsedFull.breakdown,
      provider: "Energisa",
    },
  ];

  assert.equal(getDailyKwh(bills[1]), 307 / 32);
  assert.equal(getDailyCost(bills[1]), 297.06 / 32);

  const fullSummary = buildEnergyBreakdownSummary([bills[1]]);
  assert.ok(fullSummary);
  assert.equal(fullSummary.isFullBreakdown, true);
  assert.equal(fullSummary.taxesTotal, 65.03);
  assert.equal(fullSummary.items[0].key, "energyPurchase");

  const mixedMetrics = computeEnergyMetrics(bills, "Tudo", "2026-12-15");
  assert.ok(mixedMetrics.averageDailyKwh !== null);
  assert.ok(Math.abs(mixedMetrics.averageDailyKwh - (314 + 307) / 64) < 0.001);
  assert.ok(mixedMetrics.breakdownSummary);
  assert.equal(mixedMetrics.breakdownSummary.isFullBreakdown, false);
  assert.equal(mixedMetrics.breakdownSummary.otherServicesTotal, -39.07);
  const creditItem = mixedMetrics.breakdownSummary.items.find(
    (i) => i.key === "otherServices",
  );
  assert.ok(creditItem);
  assert.equal(creditItem.isCredit, true);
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

  // Zero-cost warranty maintenance is preserved in car history and odometer tracking
  const withWarranty = [
    ...maintenances,
    {
      id: 3,
      date: "2026-10-10",
      category: "revisao",
      title: "2ª Revisão (Garantia)",
      cost: 0,
      odometer: 52000,
      provider: "Concessionária",
      mode: "Garantia",
    },
  ];
  assert.equal(computeCurrentOdometer(fuels, withWarranty), 52000);
  const warrantyMetrics = computeCarMaintenanceMetrics(
    withWarranty,
    "Tudo",
    "2026-12-15",
  );
  assert.equal(warrantyMetrics.count, 3);
  assert.equal(warrantyMetrics.totalSpent, 1520);
});

test("car: computes fuel pricing with app discount, paid total, liters and effective R$/L", () => {
  // Shell Box example: R$ 150 at R$ 6.47/L with R$ 6.96 discount => R$ 143.04 paid, ~23.184L, ~R$ 6.17/L
  const byDiscount = computeFuelPricing({
    grossTotal: 150,
    pumpPricePerLiter: 6.47,
    liters: null,
    discount: 6.96,
    paidTotal: null,
  });
  assert.equal(byDiscount.valid, true);
  assert.equal(Number(byDiscount.paidTotal.toFixed(2)), 143.04);
  assert.equal(Number(byDiscount.liters.toFixed(2)), 23.18);
  assert.equal(Number(byDiscount.effectivePricePerLiter.toFixed(2)), 6.17);
  assert.equal(Number(byDiscount.savingsPerLiter.toFixed(2)), 0.3);

  // Same scenario entering Total Pago (143.04) instead of typing the discount value
  const byPaidTotal = computeFuelPricing({
    grossTotal: 150,
    pumpPricePerLiter: 6.47,
    liters: null,
    discount: null,
    paidTotal: 143.04,
  });
  assert.equal(byPaidTotal.valid, true);
  assert.equal(Number(byPaidTotal.discount.toFixed(2)), 6.96);
  assert.equal(Number(byPaidTotal.effectivePricePerLiter.toFixed(2)), 6.17);

  // Derives gross total and pump price from paidTotal + discount + liters
  const fromPaidAndDiscount = computeFuelPricing({
    grossTotal: null,
    pumpPricePerLiter: null,
    liters: 23.184,
    discount: 6.96,
    paidTotal: 143.04,
  });
  assert.equal(fromPaidAndDiscount.valid, true);
  assert.equal(Number(fromPaidAndDiscount.grossTotal.toFixed(2)), 150);
  assert.equal(Number(fromPaidAndDiscount.pumpPricePerLiter.toFixed(2)), 6.47);

  // Rejects discount >= grossTotal
  const invalid = computeFuelPricing({
    grossTotal: 150,
    pumpPricePerLiter: 6.47,
    liters: null,
    discount: 150,
    paidTotal: null,
  });
  assert.equal(invalid.valid, false);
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

test("overview: computes month-scoped metrics, available months and month shifting", () => {
  assert.equal(shiftMonthKey("2026-01", -1), "2025-12");
  assert.equal(shiftMonthKey("2026-12", 1), "2027-01");
  assert.equal(shiftMonthKey("2026-06", -2), "2026-04");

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

  // Always includes reference month even if it has no expenses
  const monthsWithJan = getAvailableOverviewMonths(expenses, "2027-01-02");
  assert.deepEqual(monthsWithJan, ["2027-01", "2026-12", "2026-11"]);

  // Current month (2026-12): water 30 + energy 210 + fuel 240 = 480; prev (2026-11) = 520
  const dec = computeMonthConsolidatedMetrics(expenses, "2026-12");
  assert.equal(dec.monthKey, "2026-12");
  assert.equal(dec.previousMonthKey, "2026-11");
  assert.equal(dec.count, 3);
  assert.equal(dec.totalSpent, 480);
  assert.equal(dec.casaTotal, 240);
  assert.equal(dec.carroTotal, 240);
  assert.equal(dec.previousMonthTotal, 520);
  assert.equal(dec.momDelta, -40);
  assert.ok(dec.momPercent !== null && Math.abs(dec.momPercent - (-40 / 520) * 100) < 0.001);
  assert.equal(dec.activeControlCount, 3);
  assert.equal(dec.topControl?.category, "car_fuel");
  assert.equal(dec.byCategory.gas.total, 0);
  assert.equal(dec.byCategory.car_fuel.percent, 50);

  // Month with no expenses (2027-01) still compares against previous month (2026-12)
  const jan = computeMonthConsolidatedMetrics(expenses, "2027-01");
  assert.equal(jan.count, 0);
  assert.equal(jan.totalSpent, 0);
  assert.equal(jan.previousMonthTotal, 480);
  assert.equal(jan.activeControlCount, 0);
  assert.equal(jan.topControl, null);

  // Condo bill with party hall usage includes partyHallFee and partyHallDate
  const condoConsolidated = buildConsolidatedExpenses({
    gasEntries: [],
    waterEntries: [],
    energyBills: [],
    carFuels: [],
    carMaintenances: [],
    condoBills: [
      {
        id: 1,
        month: "2026-06",
        dueDate: "2026-06-10",
        condominiumFee: 231.1,
        extraFee: 0,
        extraDescription: "",
        partyHallUsed: true,
        partyHallDate: "2026-06-06",
        partyHallFee: 93.75,
        sewageTax: 43.86,
        reserveFund: 10,
      },
    ],
  });
  assert.equal(condoConsolidated.length, 1);
  assert.equal(Number(condoConsolidated[0].amount.toFixed(2)), 378.71);
  assert.match(condoConsolidated[0].subtitle, /Salão de Festas \(06\/06\/2026\)/);

  // Multiple party hall bookings in the same month sum all fees
  const multiHall = buildConsolidatedExpenses({
    gasEntries: [],
    waterEntries: [],
    energyBills: [],
    carFuels: [],
    carMaintenances: [],
    condoBills: [
      {
        id: 2,
        month: "2026-01",
        dueDate: "2026-01-10",
        paidDate: "2026-01-09",
        condominiumFee: 231.1,
        extraFee: 0,
        extraDescription: "",
        partyHallUsed: true,
        partyHallDate: "2026-01-10",
        partyHallFee: 187.5,
        partyHallUsages: [
          { date: "2026-01-10", fee: 93.75 },
          { date: "2026-01-24", fee: 93.75 },
        ],
        sewageTax: 43.86,
        reserveFund: 10,
      },
    ],
  });
  assert.equal(multiHall.length, 1);
  assert.equal(Number(multiHall[0].amount.toFixed(2)), 472.46);
  assert.match(multiHall[0].subtitle, /Salão de Festas \(2×\)/);
  assert.equal(multiHall[0].date, "2026-01-09");
});

test("payment: normalizes payment methods, credit card installments, and overview breakdown", () => {
  assert.ok(PAYMENT_MODES.includes("Pix"));
  assert.ok(PAYMENT_MODES.includes("Cartão de crédito"));
  assert.ok(PAYMENT_MODES.includes("Boleto"));
  assert.ok(PAYMENT_MODES.includes("Débito em conta"));
  assert.ok(PAYMENT_MODES.includes("Pagamento em conta"));

  assert.equal(resolvePaymentMethodKey("Pix"), "pix");
  assert.equal(resolvePaymentMethodKey("Cartão de crédito"), "credit_card");
  assert.equal(resolvePaymentMethodKey("Cartão de débito"), "debit_card");
  assert.equal(resolvePaymentMethodKey("Boleto"), "boleto");
  assert.equal(resolvePaymentMethodKey("Débito em conta"), "auto_debit");
  assert.equal(resolvePaymentMethodKey("Pagamento em conta"), "account_payment");
  assert.equal(resolvePaymentMethodKey("Dinheiro"), "cash");
  assert.equal(resolvePaymentMethodKey(""), "unspecified");

  assert.equal(isCreditCardMode("Cartão de crédito"), true);
  assert.equal(isCreditCardMode("Pix"), false);

  assert.equal(normalizeInstallments("Cartão de crédito", 6), 6);
  assert.equal(normalizeInstallments("Cartão de crédito", 1), 1);
  assert.equal(normalizeInstallments("Pix", 6), undefined);

  assert.equal(formatPaymentLabel("Cartão de crédito", 3), "Cartão de crédito (3×)");
  assert.equal(formatPaymentLabel("Pix", 3), "Pix");
  assert.match(
    formatPaymentDetail("Cartão de crédito", 3, 600),
    /Cartão de crédito · 3× de R\$\s*200,00/,
  );

  const expenses = buildConsolidatedExpenses({
    gasEntries: [
      { id: 1, date: "2026-12-01", price: 100, mode: "Pix", vendor: "Revenda" },
    ],
    waterEntries: [
      {
        id: 2,
        date: "2026-12-02",
        price: 50,
        quantity: 2,
        mode: "Dinheiro",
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
        amount: 250,
        tariffFlag: "verde",
        mode: "Débito em conta",
      },
    ],
    carFuels: [
      {
        id: 1,
        date: "2026-12-05",
        odometer: 51000,
        fuelType: "gasolina",
        liters: 40,
        pricePerLiter: 5,
        totalPrice: 200,
        fullTank: true,
        station: "Posto A",
        mode: "Cartão de crédito",
        installments: 1,
      },
    ],
    carMaintenances: [
      {
        id: 1,
        date: "2026-12-08",
        category: "pneus",
        title: "Jogo de pneus",
        cost: 1200,
        provider: "Auto Center",
        mode: "Cartão de crédito",
        installments: 6,
      },
    ],
    fixedPayments: [
      {
        id: 1,
        itemId: 1,
        itemName: "Netflix",
        category: "subscription",
        amount: 60,
        dueDate: "2026-12-10",
        paidDate: "2026-12-10",
        mode: "Cartão de crédito",
        installments: 1,
      },
    ],
    condoBills: [
      {
        id: 1,
        month: "2026-12",
        dueDate: "2026-12-10",
        paidDate: "2026-12-09",
        condominiumFee: 300,
        extraFee: 0,
        extraDescription: "",
        sewageTax: 30,
        reserveFund: 10,
        mode: "Boleto",
      },
    ],
  });

  // 6 non-installment items + 6 monthly slices of the 6x tire maintenance = 12 entries
  assert.equal(expenses.length, 12);
  const summary = computePaymentMethodBreakdown(expenses);
  assert.equal(summary.totalSpent, 2200);
  assert.equal(summary.unspecifiedSpent, 0);
  assert.equal(summary.items[0].key, "credit_card");
  assert.equal(summary.items[0].total, 1460); // 200 + 6×200 + 60
  assert.equal(summary.items[0].count, 8);
  assert.equal(summary.items[0].installmentCount, 1);
  assert.equal(summary.items[0].installmentTotal, 1200);
  assert.equal(summary.items[0].maxInstallments, 6);
  assert.equal(summary.creditCardInstallmentTotal, 1200);
  assert.equal(summary.creditCardInstallmentMonthlySum, 200);
  assert.equal(summary.creditCardBuckets.length, 2);
  assert.equal(summary.creditCardBuckets[0].installments, 1);
  assert.equal(summary.creditCardBuckets[0].total, 260);
  assert.equal(summary.creditCardBuckets[1].installments, 6);
  assert.equal(summary.creditCardBuckets[1].count, 1);
  assert.equal(summary.creditCardBuckets[1].total, 1200);
  assert.equal(summary.creditCardBuckets[1].monthlyInstallmentSum, 200);
  assert.equal(summary.creditCardBuckets[1].originalPurchaseTotal, 1200);

  // Single-month view (Dec/26) must count only the 1/6 installment (R$ 200), not full R$ 1.200
  const decSummary = computePaymentMethodBreakdown(
    expenses.filter((e) => e.month === "2026-12"),
  );
  assert.equal(decSummary.totalSpent, 1200); // 100 + 50 + 250 + 200 + 200 + 60 + 340
  assert.equal(decSummary.creditCardInstallmentTotal, 200);
  assert.equal(decSummary.creditCardInstallmentMonthlySum, 200);
  const dec6x = decSummary.creditCardBuckets.find((b) => b.installments === 6);
  assert.equal(dec6x?.total, 200);
  assert.equal(dec6x?.originalPurchaseTotal, 1200);

  const boletoItem = summary.items.find((i) => i.key === "boleto");
  assert.equal(boletoItem?.total, 340);
  const autoDebitItem = summary.items.find((i) => i.key === "auto_debit");
  assert.equal(autoDebitItem?.total, 250);

  const monthlySeries = computeMonthlyPaymentSeries(expenses, "6 meses", "2026-12-15");
  assert.equal(monthlySeries.length, 6); // 2026-12 through 2027-05
  assert.equal(monthlySeries[0].month, "2026-12");
  assert.equal(monthlySeries[0].byMethod.credit_card, 460); // 200 + 200 (1/6) + 60
  assert.equal(monthlySeries[0].byMethod.boleto, 340);
  assert.equal(monthlySeries[0].byMethod.auto_debit, 250);
  assert.equal(monthlySeries[1].month, "2027-01");
  assert.equal(monthlySeries[1].byMethod.credit_card, 200); // 2/6
  assert.equal(monthlySeries[5].month, "2027-05");
  assert.equal(monthlySeries[5].byMethod.credit_card, 200); // 6/6

  const csv = buildConsolidatedReportCsv(expenses, "Tudo", "2026-12-15");
  assert.match(csv, /RESUMO POR FORMA DE PAGAMENTO/);
  assert.match(csv, /Cartão de crédito \(6×\)/);
  assert.match(csv, /Débito em conta/);
  assert.match(csv, /Boleto/);

  const html = buildConsolidatedPrintableReportHtml(expenses, "Tudo", "2026-12-15");
  assert.match(html, /Por forma de pagamento/);
  assert.match(html, /Cartão de crédito \(6×\)/);
});

test("overview: consolidates health bills (Unimed JP) into Casa and Saúde metrics", () => {
  const expenses = buildConsolidatedExpenses({
    gasEntries: [],
    waterEntries: [],
    energyBills: [],
    carFuels: [],
    carMaintenances: [],
    healthBills: [
      {
        id: 1,
        title: "Plano de Saúde do Benjamin",
        provider: "Unimed JP",
        amount: 282.9,
        dueDate: "2026-12-25",
        month: "2026-12",
      },
    ],
  });

  assert.equal(expenses.length, 1);
  assert.equal(expenses[0].category, "health");
  assert.equal(expenses[0].group, "casa");
  assert.equal(expenses[0].title, "Plano de Saúde do Benjamin");
  assert.match(expenses[0].subtitle, /Unimed JP/);
  assert.match(expenses[0].subtitle, /25\/12\/2026/);

  const metrics = computeConsolidatedMetrics(expenses, "Tudo", "2026-12-21");
  assert.equal(metrics.totalSpent, 282.9);
  assert.equal(metrics.casaTotal, 282.9);
  assert.equal(metrics.byCategory.health.total, 282.9);
  assert.equal(metrics.byCategory.health.label, "Saúde");
  assert.equal(metrics.monthlySeries[0].health, 282.9);

  const csv = buildConsolidatedReportCsv(expenses, "Tudo", "2026-12-21");
  assert.match(csv, /Saúde/);
  assert.match(csv, /Plano de Saúde do Benjamin/);
});

test("subscriptions: infers groups/holders, resolves mensalidades, groups by category/holder, and feeds overview monthly accurately", () => {
  // Auto-grouping for all household subscriptions
  assert.equal(inferSubscriptionGroup("Claro Residencial"), "connectivity");
  assert.equal(inferSubscriptionGroup("Claro Telefone Anderson"), "connectivity");
  assert.equal(inferSubscriptionGroup("Claro Telefone Juliana"), "connectivity");
  assert.equal(inferSubscriptionGroup("Google One"), "cloud");
  assert.equal(inferSubscriptionGroup("ICloud"), "cloud");
  assert.equal(inferSubscriptionGroup("Chat GPT"), "ai");
  assert.equal(inferSubscriptionGroup("NetFlix"), "streaming");
  assert.equal(inferSubscriptionGroup("Amazon Prime"), "streaming");
  assert.equal(inferSubscriptionGroup("F1 TV"), "streaming");

  assert.equal(inferSubscriptionHolder("Claro Telefone Anderson"), "Anderson");
  assert.equal(inferSubscriptionHolder("Claro Telefone Juliana"), "Juliana");
  assert.equal(inferSubscriptionHolder("Netflix"), undefined);

  // Due date clamping in shorter months
  assert.equal(getDueDateForMonth("2026-02", 31), "2026-02-28");
  assert.equal(getDueDateForMonth("2026-12", 10), "2026-12-10");

  // Annual vs monthly equivalent
  assert.equal(
    getMonthlySubscriptionAmount({ amount: 120, billingCycle: "monthly" }),
    120,
  );
  assert.equal(
    getMonthlySubscriptionAmount({ amount: 166.8, billingCycle: "annual" }),
    13.9,
  );
  assert.equal(
    getAnnualSubscriptionAmount({ amount: 166.8, billingCycle: "annual" }),
    166.8,
  );

  const items = [
    {
      id: 1,
      name: "Claro Residencial",
      category: "subscription",
      amount: 120,
      dueDay: 10,
      active: true,
      group: "connectivity",
      holder: "Anderson",
      billingCycle: "monthly",
      mode: "Débito em conta",
    },
    {
      id: 2,
      name: "Claro Telefone Juliana",
      category: "subscription",
      amount: 60,
      dueDay: 15,
      active: true,
      group: "connectivity",
      holder: "Juliana",
      billingCycle: "monthly",
    },
    {
      id: 3,
      name: "Amazon Prime",
      category: "subscription",
      amount: 166.8,
      dueDay: 20,
      active: true,
      group: "streaming",
      holder: "Anderson",
      billingCycle: "annual",
      mode: "Cartão de crédito",
    },
    {
      id: 4,
      name: "iCloud",
      category: "subscription",
      amount: 14.9,
      dueDay: 25,
      active: true,
      group: "cloud",
      holder: "Juliana",
      billingCycle: "monthly",
    },
  ];

  // Claro Residencial paid late (in Jan 2027) for Dec 2026 competence -> must still belong to 2026-12!
  const payments = [
    {
      id: 10,
      itemId: 1,
      itemName: "Claro Residencial",
      category: "subscription",
      amount: 125, // adjusted bill for Dec
      dueDate: "2026-12-10",
      month: "2026-12",
      paidDate: "2027-01-02",
      holder: "Anderson",
      group: "connectivity",
      mode: "Débito em conta",
    },
    {
      id: 11,
      itemId: 4,
      itemName: "iCloud",
      category: "subscription",
      amount: 14.9,
      dueDate: "2026-11-25",
      month: "2026-11",
      paidDate: "2026-11-25",
      holder: "Juliana",
      group: "cloud",
    },
  ];

  assert.equal(getPaymentCompetenceMonth(payments[0]), "2026-12");

  const decViews = items.map((item) =>
    resolveSubscriptionMonthView(item, payments, "2026-12", "2026-12-22"),
  );
  assert.equal(decViews[0].paid, true);
  assert.equal(decViews[0].amount, 125);
  assert.equal(decViews[1].paid, false);
  assert.equal(decViews[1].overdue, true); // due 15 < 22
  assert.equal(decViews[2].amount, 13.9); // annual monthly equivalent
  assert.equal(decViews[3].overdue, false); // due 25 > 22

  const byGroup = groupSubscriptionViews(decViews, "group");
  assert.equal(byGroup.length, 3);
  assert.equal(byGroup[0].key, "connectivity");
  assert.equal(byGroup[0].items.length, 2);
  assert.equal(byGroup[0].totalMonthly, 185); // 125 + 60

  const byHolder = groupSubscriptionViews(decViews, "holder");
  assert.equal(byHolder.length, 2);
  const holderTotals = computeHolderTotals(decViews);
  assert.equal(Number(holderTotals.anderson.total.toFixed(2)), 138.9); // 125 + 13.9
  assert.equal(Number(holderTotals.juliana.total.toFixed(2)), 74.9); // 60 + 14.9

  // Overview calculation: Dec 2026 should have 125 (paid payment, no duplicate) + 60 + 13.9 + 14.9 = 213.80
  // Nov 2026 should have 14.90 (recorded payment)
  // Jan 2027 should have 0 (late Dec payment does NOT leak into Jan!)
  const consolidated = buildConsolidatedExpenses({
    gasEntries: [],
    waterEntries: [],
    energyBills: [],
    carFuels: [],
    carMaintenances: [],
    fixedItems: items,
    fixedPayments: payments,
    referenceDate: "2026-12-22",
  });

  const decMetrics = computeMonthConsolidatedMetrics(consolidated, "2026-12");
  assert.equal(decMetrics.byCategory.subscription.count, 4);
  assert.equal(Number(decMetrics.byCategory.subscription.total.toFixed(2)), 213.8);

  const novMetrics = computeMonthConsolidatedMetrics(consolidated, "2026-11");
  assert.equal(novMetrics.byCategory.subscription.count, 1);
  assert.equal(Number(novMetrics.byCategory.subscription.total.toFixed(2)), 14.9);

  const janMetrics = computeMonthConsolidatedMetrics(consolidated, "2027-01");
  assert.equal(janMetrics.byCategory.subscription.count, 0);
  assert.equal(janMetrics.byCategory.subscription.total, 0);

  const claroItem = consolidated.find((e) => e.id === "fixed-10");
  assert.ok(claroItem);
  assert.equal(claroItem.month, "2026-12");
  assert.match(claroItem.subtitle, /Titular: Anderson/);
  assert.match(claroItem.subtitle, /Paga/);
});

test("overview: splits credit card installments across months (e.g. R$ 1.700 in 5x = R$ 340/month)", () => {
  // Exact cent-accurate splitting
  assert.deepEqual(splitAmountIntoInstallments(1700, 5), [340, 340, 340, 340, 340]);
  assert.deepEqual(splitAmountIntoInstallments(100, 3), [33.34, 33.33, 33.33]);

  const expenses = buildConsolidatedExpenses({
    gasEntries: [],
    waterEntries: [],
    energyBills: [],
    carFuels: [],
    carMaintenances: [
      {
        id: 7,
        date: "2026-12-18",
        category: "revisao",
        title: "Revisão completa",
        cost: 1700,
        provider: "Oficina",
        mode: "Cartão de crédito",
        installments: 5,
      },
    ],
  });

  assert.equal(expenses.length, 5);
  assert.deepEqual(
    expenses.map((e) => ({
      month: e.month,
      date: e.date,
      amount: e.amount,
      idx: e.installmentIndex,
      original: e.originalAmount,
    })),
    [
      { month: "2026-12", date: "2026-12-18", amount: 340, idx: 1, original: 1700 },
      { month: "2027-01", date: "2027-01-18", amount: 340, idx: 2, original: 1700 },
      { month: "2027-02", date: "2027-02-18", amount: 340, idx: 3, original: 1700 },
      { month: "2027-03", date: "2027-03-18", amount: 340, idx: 4, original: 1700 },
      { month: "2027-04", date: "2027-04-18", amount: 340, idx: 5, original: 1700 },
    ],
  );

  // December 2026 shows only the installment (R$ 340), not the full R$ 1.700
  const dec = computeMonthConsolidatedMetrics(expenses, "2026-12");
  assert.equal(dec.totalSpent, 340);
  assert.equal(dec.byCategory.car_maintenance.total, 340);

  // January 2027 automatically carries installment 2/5 (R$ 340)
  const jan = computeMonthConsolidatedMetrics(expenses, "2027-01");
  assert.equal(jan.totalSpent, 340);
  assert.equal(jan.byCategory.car_maintenance.total, 340);

  // All-time total still equals the full R$ 1.700
  const allTime = computeConsolidatedMetrics(expenses, "Tudo", "2026-12-22");
  assert.equal(allTime.totalSpent, 1700);
  assert.equal(allTime.currentMonthTotal, 340);
});

test("car: computes insurance policy summary, renewal status, monthly equivalent and preserves policy/deductible", () => {
  const empty = computeCarInsuranceSummary([], "2026-12-22");
  assert.equal(empty.status, "none");
  assert.equal(empty.latest, null);

  const entries = [
    {
      id: 1,
      date: "2025-01-10",
      category: "seguro",
      title: "Seguro anual 2025",
      cost: 2160,
      provider: "Azul Seguros",
      mode: "Cartão de crédito",
      installments: 10,
      nextDueDate: "2026-01-10",
      policyNumber: "0531.2025.0001",
      deductible: 1600,
    },
    {
      id: 2,
      date: "2026-01-10",
      category: "seguro",
      title: "Seguro anual 2026",
      cost: 2400,
      provider: "Porto Seguro",
      mode: "Cartão de crédito",
      installments: 10,
      nextDueDate: "2027-01-10",
      policyNumber: "0531.2026.9876",
      deductible: 1800,
    },
  ];

  // 19 days before renewal -> soon, with progressPercent and 1 previous policy in history
  const soon = computeCarInsuranceSummary(entries, "2026-12-22");
  assert.equal(soon.count, 2);
  assert.equal(soon.status, "soon");
  assert.equal(soon.daysRemaining, 19);
  assert.equal(soon.monthlyEquivalent, 200);
  assert.equal(soon.latest?.provider, "Porto Seguro");
  assert.equal(soon.latest?.policyNumber, "0531.2026.9876");
  assert.equal(soon.latest?.deductible, 1800);
  assert.equal(soon.history.length, 1);
  assert.equal(soon.history[0].provider, "Azul Seguros");
  assert.ok(soon.progressPercent !== null && soon.progressPercent >= 90 && soon.progressPercent <= 99);

  // Farther out -> active
  const active = computeCarInsuranceSummary(entries, "2026-06-01");
  assert.equal(active.status, "active");

  // Past renewal -> expired (progress clamped at 100%)
  const expired = computeCarInsuranceSummary(entries, "2027-01-15");
  assert.equal(expired.status, "expired");
  assert.equal(expired.daysRemaining, -5);
  assert.equal(expired.progressPercent, 100);

  // Last update date & period comparison
  assert.equal(
    computeLastCarUpdateDate([], entries, "2026-12-23"),
    "2026-12-23",
  );
  const comp = computeCarPeriodComparison(
    [],
    entries,
    "1 ano",
    2400,
    "2026-12-23",
  );
  assert.ok(comp);
  assert.equal(comp.previousTotal, 2160);
  assert.equal(comp.delta, 240);
  assert.equal(comp.previousByCategory.seguro, 2160);
});

test("car: normalizes onboard computer km/L and computes daily & period mileage across 1 mês, 6 meses, 1 ano", () => {
  const profile = normalizeCarProfile({
    name: "Onix",
    boardKmPerLiter: 11.5,
    boardUpdatedAt: "2026-12-23",
  });
  assert.equal(profile.boardKmPerLiter, 11.5);
  assert.equal(profile.boardUpdatedAt, "2026-12-23");

  const invalidProfile = normalizeCarProfile({ boardKmPerLiter: -5 });
  assert.equal(invalidProfile.boardKmPerLiter, null);

  const fuels = [
    {
      id: 1,
      date: "2026-01-23",
      odometer: 60000,
      fuelType: "gasolina",
      liters: 40,
      pricePerLiter: 6.1,
      totalPrice: 244,
      fullTank: true,
      station: "Posto A",
      mode: "Pix",
    },
    {
      id: 2,
      date: "2026-11-23",
      odometer: 68000,
      fuelType: "gasolina",
      liters: 35,
      pricePerLiter: 6.17,
      totalPrice: 215.95,
      fullTank: false,
      station: "Posto A",
      mode: "Pix",
    },
    {
      id: 3,
      date: "2026-12-23",
      odometer: 68900,
      fuelType: "gasolina",
      liters: 30,
      pricePerLiter: 6.17,
      totalPrice: 185.1,
      fullTank: true,
      station: "Posto A",
      mode: "Pix",
    },
  ];

  // 1 mês (2026-11-23 to 2026-12-23 = 30 days, 900 km => 30 km/day)
  const monthMileage = computeCarMileageMetrics(fuels, [], "1 mês", "2026-12-23");
  assert.equal(monthMileage.kmInPeriod, 900);
  assert.equal(monthMileage.daysTracked, 30);
  assert.equal(monthMileage.kmPerDay, 30);
  assert.equal(monthMileage.isEstimatedPeriodKm, false);

  // 1 ano (2026-01-23 to 2026-12-23 = 334 days, 8900 km)
  const yearMileage = computeCarMileageMetrics(fuels, [], "1 ano", "2026-12-23");
  assert.equal(yearMileage.kmInPeriod, 8900);
  assert.equal(yearMileage.daysTracked, 334);
  assert.ok(yearMileage.kmPerDay !== null && Math.abs(yearMileage.kmPerDay - 8900 / 334) < 0.01);

  // Single reading overall returns null safely
  const single = computeCarMileageMetrics([fuels[2]], [], "1 ano", "2026-12-23");
  assert.equal(single.kmPerDay, null);
  assert.equal(single.kmInPeriod, null);
});

test("car & modules: splits 12x insurance and 5x maintenance credit card installments across months", () => {
  const maintenances = [
    {
      id: 1,
      date: "2026-09-09",
      category: "seguro",
      title: "Seguro anual",
      cost: 2557,
      provider: "Porto Seguro",
      mode: "Cartão de crédito",
      installments: 12,
      nextDueDate: "2027-09-09",
    },
    {
      id: 2,
      date: "2026-12-18",
      category: "outros",
      title: "Troca do Condensador",
      cost: 1700,
      provider: "Oficina",
      mode: "Cartão de crédito",
      installments: 5,
    },
  ];

  // Em "1 mês" (Dez/26): 1 parcela do seguro (4/12 = 213.09) + 1 parcela da manutenção (1/5 = 340.00) = 553.09
  const monthMetrics = computeCarMaintenanceMetrics(
    maintenances,
    "1 mês",
    "2026-12-23",
  );
  assert.equal(monthMetrics.count, 2);
  assert.equal(Number(monthMetrics.totalSpent.toFixed(2)), 553.09);

  const monthSlices = getCarMaintenanceSlicesForPeriod(
    maintenances,
    "1 mês",
    "2026-12-23",
  );
  assert.equal(monthSlices.length, 2);
  const segSlice = monthSlices.find((s) => s.category === "seguro");
  assert.equal(segSlice?.installmentIndex, 4);
  assert.equal(segSlice?.installmentCount, 12);
  assert.equal(segSlice?.cost, 213.09);

  // Em "1 ano" (Jan..Dez 2026): 4 parcelas do seguro (Set..Dez = 4 × 213.09 = 852.36) + 1 parcela manut (340) = 1192.36
  const yearMetrics = computeCarMaintenanceMetrics(
    maintenances,
    "1 ano",
    "2026-12-23",
  );
  assert.equal(Number(yearMetrics.totalSpent.toFixed(2)), 1192.36);

  // Em "Tudo": soma todas as parcelas = 2557 + 1700 = 4257
  const allMetrics = computeCarMaintenanceMetrics(
    maintenances,
    "Tudo",
    "2026-12-23",
  );
  assert.equal(Number(allMetrics.totalSpent.toFixed(2)), 4257);

  // Shared helper expandMonthlyInstallments (used by Saúde / Condomínio)
  const healthExpanded = expandMonthlyInstallments(
    [{ month: "2026-10", amount: 600, mode: "Cartão de crédito", installments: 6 }],
    (x) => x,
  );
  assert.equal(healthExpanded.length, 6);
  assert.equal(healthExpanded[0].month, "2026-10");
  assert.equal(healthExpanded[0].amount, 100);
  assert.equal(healthExpanded[5].month, "2027-03");
});

test("car: fuel and mileage indicators strictly follow temporal filter (1 mês, 6 meses, 1 ano, Tudo)", () => {
  const fuels = [
    {
      id: 1,
      date: "2026-02-10",
      odometer: 50000,
      fuelType: "gasolina",
      liters: 40,
      pricePerLiter: 5.5,
      totalPrice: 220,
      fullTank: true,
      station: "Posto A",
      mode: "Pix",
    },
    {
      id: 2,
      date: "2026-11-28",
      odometer: 50480,
      fuelType: "gasolina",
      liters: 40,
      pricePerLiter: 6.0,
      totalPrice: 240,
      fullTank: true,
      station: "Posto B",
      mode: "Pix",
    },
  ];

  // Em "1 mês" (Dez/2026) na data 2026-12-23, abastecimento de 28/11 NÃO deve vazar para litros/preço/último
  const monthFuel = computeCarFuelMetrics(fuels, "1 mês", "2026-12-23");
  assert.equal(monthFuel.count, 0);
  assert.equal(monthFuel.totalSpent, 0);
  assert.equal(monthFuel.totalLiters, 0);
  assert.equal(monthFuel.averagePricePerLiter, null);
  assert.equal(monthFuel.lastFuel, null);
  assert.equal(monthFuel.averageKmPerLiter, null);
  assert.equal(monthFuel.averageCostPerKm, null);

  // Em "6 meses" (Jul..Dez/2026), inclui apenas o abastecimento de Novembro e seu trecho de consumo
  const sixMonthFuel = computeCarFuelMetrics(fuels, "6 meses", "2026-12-23");
  assert.equal(sixMonthFuel.count, 1);
  assert.equal(sixMonthFuel.totalSpent, 240);
  assert.equal(sixMonthFuel.totalLiters, 40);
  assert.equal(sixMonthFuel.averagePricePerLiter, 6);
  assert.equal(sixMonthFuel.lastFuel?.date, "2026-11-28");
  assert.equal(sixMonthFuel.averageKmPerLiter, 12);

  // Em "1 ano" (Jan..Dez/2026), inclui ambos os abastecimentos
  const yearFuel = computeCarFuelMetrics(fuels, "1 ano", "2026-12-23");
  assert.equal(yearFuel.count, 2);
  assert.equal(yearFuel.totalSpent, 460);
  assert.equal(yearFuel.totalLiters, 80);
  assert.equal(yearFuel.averagePricePerLiter, 5.75);

  // Km rodados / dia não deve vazar média histórica quando não há leituras no período
  const emptyMonthMileage = computeCarMileageMetrics(
    [
      { ...fuels[0], date: "2026-01-10", odometer: 40000 },
      { ...fuels[1], date: "2026-05-10", odometer: 45000 },
    ],
    [],
    "1 mês",
    "2026-12-23",
  );
  assert.equal(emptyMonthMileage.kmPerDay, null);
  assert.equal(emptyMonthMileage.kmInPeriod, 0);
});
