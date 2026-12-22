import assert from "node:assert/strict";
import test from "node:test";
import { parseBackupDocument, parseBackupText } from "../lib/backup-validation.ts";

test("accepts current and legacy backups while normalizing optional data", () => {
  const legacy = parseBackupDocument({
    format: "gastracker-backup",
    version: 1,
    entries: [{ id: 1, date: "2025-10-01", price: 110 }],
    vendors: [{ id: 1, name: "Revenda" }],
  });
  assert.equal(legacy.version, 1);
  assert.deepEqual(legacy.settings, {});
  assert.equal(legacy.entries[0].mode, "");
  assert.equal(legacy.entries[0].vendor, "");
  assert.equal(legacy.vendors[0].phone, "");

  const current = parseBackupDocument({
    format: "meus-controles-backup",
    version: 6,
    entries: [{ id: 1, date: "2026-01-01", price: 1, mode: "pix", vendor: "Teste" }],
    vendors: [],
    energyBills: [{ id: 1, month: "2026-01", kwh: 200, amount: 210 }],
    carFuels: [{ id: 1, date: "2026-01-02", odometer: null, liters: 40, totalPrice: 240 }],
    carMaintenances: [{ id: 1, date: "2026-01-03", title: "Óleo", cost: 300 }],
    condoBills: [{ id: 1, month: "2026-01", dueDate: "2026-01-10", condominiumFee: 231.1 }],
    fixedItems: [
      {
        id: 1,
        name: "Claro Telefone Anderson",
        category: "subscription",
        amount: 59.9,
        dueDay: 10,
        active: true,
        group: "connectivity",
        holder: "Anderson",
        billingCycle: "monthly",
      },
    ],
    fixedPayments: [
      {
        id: 1,
        itemId: 1,
        itemName: "Claro Telefone Anderson",
        category: "subscription",
        amount: 59.9,
        dueDate: "2026-12-10",
        holder: "Anderson",
        group: "connectivity",
      },
    ],
    healthBills: [
      {
        id: 1,
        title: "Plano de Saúde do Benjamin",
        provider: "Unimed JP",
        amount: 282.9,
        dueDate: "2026-12-25",
      },
    ],
  });
  assert.equal(current.entries.length, 1);
  assert.equal(current.energyBills?.[0].paid, false);
  assert.equal(current.carFuels?.[0].odometer, 0);
  assert.equal(current.carFuels?.[0].station, "");
  assert.equal(current.carMaintenances?.[0].provider, "");
  assert.equal(current.condoBills?.[0].extraFee, 0);
  assert.equal(current.fixedItems?.[0].holder, "Anderson");
  assert.equal(current.fixedPayments?.[0].month, "2026-12");
  assert.equal(current.fixedPayments?.[0].paidDate, undefined);
  assert.equal(current.healthBills?.[0].month, "2026-12");

  const withBom = parseBackupText(
    `\uFEFF${JSON.stringify({
      format: "meus-controles-backup",
      version: 5,
      entries: [],
      vendors: [],
    })}`,
  );
  assert.equal(withBom.version, 5);
});

test("rejects malformed sections before restore can modify local data", () => {
  assert.throws(() => parseBackupDocument(null));
  assert.throws(() => parseBackupDocument({ format: "unknown", version: 1 }));
  assert.throws(() => parseBackupDocument({
    format: "meus-controles-backup", version: 6, entries: [], vendors: [], carFuels: {},
  }));
  assert.throws(() => parseBackupDocument({
    format: "meus-controles-backup", version: 6, entries: [null], vendors: [],
  }));
  assert.throws(() => parseBackupDocument({
    format: "meus-controles-backup", version: 6, entries: [], vendors: [], healthBills: [{}],
  }));
  assert.throws(() => parseBackupText(""));
  assert.throws(() => parseBackupText("{invalid"));
});
