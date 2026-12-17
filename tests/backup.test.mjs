import assert from "node:assert/strict";
import test from "node:test";
import { parseBackupDocument } from "../lib/backup-validation.ts";
import { normalizeMonthlyBudgets } from "../lib/monthly-budget.ts";

test("accepts current and legacy backups while normalizing optional data", () => {
  const legacy = parseBackupDocument({
    format: "gastracker-backup",
    version: 1,
    entries: [],
    vendors: [],
  });
  assert.equal(legacy.version, 1);
  assert.deepEqual(legacy.settings, {});

  const current = parseBackupDocument({
    format: "meus-controles-backup",
    version: 6,
    entries: [{ id: 1, date: "2026-01-01", price: 1, mode: "pix", vendor: "Teste" }],
    vendors: [],
    energyBills: [],
  });
  assert.equal(current.entries.length, 1);
  assert.deepEqual(current.energyBills, []);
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
});

test("keeps only finite nonnegative monthly limits", () => {
  assert.deepEqual(normalizeMonthlyBudgets({ gas: 300, condo: 0, water: -1, bogus: 99 }), {
    gas: 300,
  });
  assert.deepEqual(normalizeMonthlyBudgets(null), {});
});
