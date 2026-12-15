"use client";

import { useState } from "react";
import { brDate, brl } from "@/lib/format";
import { getTodayIso } from "@/lib/gas-metrics";
import { db, type FixedItem, type FixedPayment } from "@/lib/storage";

function dueDate(day: number) {
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

export function FixedExpensesModule({ tab, items, payments, refresh, notify }: {
  tab: "dashboard" | "add" | "history" | "vendors" | "settings";
  items: FixedItem[]; payments: FixedPayment[]; refresh: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("10");
  const active = items.filter((item) => item.active && item.category === "subscription").sort((a, b) => a.dueDay - b.dueDay);
  const month = getTodayIso().slice(0, 7);
  const paidThisMonth = (id: number) => payments.some((p) => p.category === "subscription" && p.itemId === id && p.dueDate.slice(0, 7) === month);

  const addItem = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!name.trim() || !Number.isFinite(value) || value <= 0 || Number(day) < 1 || Number(day) > 31) {
      notify("Informe nome, valor válido e dia de vencimento.", true); return;
    }
    await db.put("fixedItems", { name: name.trim(), category: "subscription", amount: value, dueDay: Number(day), active: true });
    setName(""); setAmount("");
    await refresh(); notify("Conta fixa cadastrada.");
  };

  const markPaid = async (item: FixedItem) => {
    if (paidThisMonth(item.id)) return;
    await db.put("fixedPayments", { itemId: item.id, itemName: item.name, category: item.category, amount: item.amount, dueDate: dueDate(item.dueDay), paidDate: getTodayIso() });
    await refresh(); notify(`${item.name} marcado como pago.`);
  };

  const archive = async (item: FixedItem) => {
    await db.put("fixedItems", { ...item, active: false }); await refresh();
  };

  if (tab === "add") return <section className="fixed-page"><h1>Nova assinatura</h1><p>Cadastre serviços mensais e o vencimento de cada cobrança.</p>
    <form className="fixed-form" onSubmit={addItem}>
      <label>Serviço<input list="subscription-name-suggestions" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Netflix, Claro Internet" required /><datalist id="subscription-name-suggestions"><option value="Claro · Internet casa"/><option value="Claro · Celular"/><option value="Netflix"/><option value="Amazon Prime"/><option value="Gemini"/><option value="GranConcursos"/></datalist></label>
      <label>Valor mensal (R$)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9,.]/g, ""))} placeholder="0,00" required /></label>
      <label>Dia do vencimento<input type="number" min="1" max="31" value={day} onChange={(e) => setDay(e.target.value)} required /></label>
      <button type="submit">Salvar assinatura</button>
    </form>
  </section>;

  const subscriptionPayments = payments.filter((payment) => payment.category === "subscription");
  if (tab === "history") return <section className="fixed-page"><h1>Pagamentos de assinaturas</h1><p>{subscriptionPayments.length} pagamento{subscriptionPayments.length === 1 ? "" : "s"} registrado{subscriptionPayments.length === 1 ? "" : "s"}</p>
    {subscriptionPayments.length === 0 ? <p className="fixed-empty">Os pagamentos registrados aparecerão aqui.</p> : <div className="list">{[...subscriptionPayments].sort((a, b) => b.paidDate.localeCompare(a.paidDate)).map((p) => <article className="row" key={p.id}><div className="row-main"><strong>{p.itemName}</strong><span>pago em {brDate(p.paidDate)} · venc. {brDate(p.dueDate)}</span></div><b>{brl(p.amount)}</b></article>)}</div>}
  </section>;

  if (tab !== "dashboard") return <section className="fixed-page"><h1>Assinaturas</h1><p>Gerencie seus serviços pela aba Registrar.</p></section>;
  const total = active.reduce((sum, item) => sum + item.amount, 0);
  return <section className="fixed-page"><div className="title-row"><div><h1>Assinaturas</h1><p>{brl(total)} previstos por mês</p></div></div>
    {active.length === 0 ? <p className="fixed-empty">Nenhuma assinatura cadastrada. Use Registrar para incluir um serviço mensal.</p> : <div className="list">{active.map((item) => {
      const paid = paidThisMonth(item.id); const due = dueDate(item.dueDay); const overdue = !paid && due < getTodayIso();
      return <article className="row fixed-row" key={item.id}><div className="row-main"><strong>{item.name}</strong><span>Vence dia {item.dueDay}</span><small className={overdue ? "text-danger" : ""}>{paid ? "Pago neste mês" : overdue ? `Vencido em ${brDate(due)}` : `Próximo vencimento: ${brDate(due)}`}</small></div><b>{brl(item.amount)}</b><div className="fixed-actions">{!paid && <button type="button" onClick={() => void markPaid(item)}>Marcar pago</button>}<button type="button" className="fixed-archive" onClick={() => void archive(item)}>Arquivar</button></div></article>;
    })}</div>}
  </section>;
}
