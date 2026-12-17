"use client";

import { useState } from "react";
import { BUDGET_CATEGORIES, type MonthlyBudgets } from "@/lib/monthly-budget";
import {
  CONSOLIDATED_CATEGORY_LABELS,
  type ConsolidatedCategory,
  type MonthConsolidatedMetrics,
} from "@/lib/overview-metrics";
import { brl } from "@/lib/format";

export function MonthlyBudgetCard({
  metrics,
  budgets,
  onSave,
}: {
  metrics: MonthConsolidatedMetrics;
  budgets: MonthlyBudgets;
  onSave: (budgets: MonthlyBudgets) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<MonthlyBudgets>(budgets);
  const [saving, setSaving] = useState(false);
  const activeCategories = BUDGET_CATEGORIES.filter((category) =>
    Boolean(budgets[category]) || metrics.byCategory[category].total > 0,
  );

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await onSave(draft);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const setAmount = (category: ConsolidatedCategory, raw: string) => {
    setDraft((current) => {
      const next = { ...current };
      const amount = Number(raw);
      if (raw === "" || !Number.isFinite(amount) || amount <= 0) delete next[category];
      else next[category] = amount;
      return next;
    });
  };

  return (
    <article className="monthly-budget-card panel">
      <div className="monthly-budget-heading">
        <div>
          <span className="eyebrow">PLANEJAMENTO MENSAL</span>
          <h2>Limites por categoria</h2>
          <p>{metrics.label} · os limites valem para cada mês.</p>
        </div>
        {!editing && (
          <button type="button" onClick={() => { setDraft(budgets); setEditing(true); }}>
            {Object.keys(budgets).length ? "Editar limites" : "Definir limites"}
          </button>
        )}
      </div>

      {editing ? (
        <form className="monthly-budget-form" onSubmit={save}>
          {BUDGET_CATEGORIES.map((category) => (
            <label key={category}>
              <span>{CONSOLIDATED_CATEGORY_LABELS[category]}</span>
              <span className="monthly-budget-input-wrap">
                <span>R$</span>
                <input
                  type="number"
                  min="0"
                  step="10"
                  inputMode="decimal"
                  aria-label={`Limite mensal: ${CONSOLIDATED_CATEGORY_LABELS[category]}`}
                  value={draft[category] ?? ""}
                  onChange={(event) => setAmount(category, event.target.value)}
                  placeholder="Sem limite"
                />
              </span>
            </label>
          ))}
          <div className="monthly-budget-actions">
            <button type="button" onClick={() => setEditing(false)}>Cancelar</button>
            <button type="submit" disabled={saving}>{saving ? "Salvando…" : "Salvar limites"}</button>
          </div>
        </form>
      ) : activeCategories.length ? (
        <div className="monthly-budget-list">
          {activeCategories.map((category) => {
            const spent = metrics.byCategory[category].total;
            const limit = budgets[category];
            const ratio = limit ? spent / limit : 0;
            return (
              <div key={category} className={`monthly-budget-row${limit && ratio > 1 ? " exceeded" : ""}`}>
                <div className="monthly-budget-row-head">
                  <strong>{CONSOLIDATED_CATEGORY_LABELS[category]}</strong>
                  <span>{brl(spent)}{limit ? ` / ${brl(limit)}` : " · sem limite"}</span>
                </div>
                {limit && (
                  <>
                    <div className="monthly-budget-track"><span style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }} /></div>
                    <small>{ratio > 1 ? `Acima do limite em ${brl(spent - limit)}` : `Restam ${brl(limit - spent)}`}</small>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="monthly-budget-empty">Defina um limite para acompanhar o gasto mensal por categoria.</p>
      )}
    </article>
  );
}
