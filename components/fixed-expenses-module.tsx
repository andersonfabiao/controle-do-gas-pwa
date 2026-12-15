"use client";

import { useState } from "react";
import { brDate, brl } from "@/lib/format";
import { getTodayIso } from "@/lib/gas-metrics";
import { db, type FixedItem, type FixedPayment } from "@/lib/storage";
import { ControlIcon, CountUpValue, Empty } from "@/components/ui-primitives";

function dueDate(day: number) {
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

export function FixedExpensesModule({
  tab,
  items,
  payments,
  refresh,
  notify,
  onNavigate,
}: {
  tab: "dashboard" | "add" | "history" | "vendors" | "settings";
  items: FixedItem[];
  payments: FixedPayment[];
  refresh: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  onNavigate?: (tab: "dashboard" | "add" | "history" | "vendors" | "settings") => void;
}) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("10");
  const active = items
    .filter((item) => item.active && item.category === "subscription")
    .sort((a, b) => a.dueDay - b.dueDay);
  const month = getTodayIso().slice(0, 7);
  const paidThisMonth = (id: number) =>
    payments.some(
      (p) => p.category === "subscription" && p.itemId === id && p.dueDate.slice(0, 7) === month,
    );

  const addItem = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!name.trim() || !Number.isFinite(value) || value <= 0 || Number(day) < 1 || Number(day) > 31) {
      notify("Informe nome, valor válido e dia de vencimento.", true);
      return;
    }
    await db.put("fixedItems", {
      name: name.trim(),
      category: "subscription",
      amount: value,
      dueDay: Number(day),
      active: true,
    });
    setName("");
    setAmount("");
    await refresh();
    notify("Assinatura cadastrada.");
  };

  const markPaid = async (item: FixedItem) => {
    if (paidThisMonth(item.id)) return;
    await db.put("fixedPayments", {
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      amount: item.amount,
      dueDate: dueDate(item.dueDay),
      paidDate: getTodayIso(),
    });
    await refresh();
    notify(`${item.name} marcado como pago.`);
  };

  const archive = async (item: FixedItem) => {
    await db.put("fixedItems", { ...item, active: false });
    await refresh();
    notify(`${item.name} arquivada.`);
  };

  if (tab === "add") {
    return (
      <section className="fixed-page form-page">
        <h1>Nova assinatura</h1>
        <p>Cadastre serviços mensais e o vencimento de cada cobrança.</p>
        <form className="fixed-form" onSubmit={addItem}>
          <label>
            Serviço
            <input
              list="subscription-name-suggestions"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Netflix, Claro Internet"
              required
            />
            <datalist id="subscription-name-suggestions">
              <option value="Claro · Internet casa" />
              <option value="Claro · Celular" />
              <option value="Netflix" />
              <option value="Amazon Prime" />
              <option value="Gemini" />
              <option value="GranConcursos" />
            </datalist>
          </label>
          <label>
            Valor mensal (R$)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9,.]/g, ""))}
              placeholder="0,00"
              required
            />
          </label>
          <label>
            Dia do vencimento
            <input
              type="number"
              min="1"
              max="31"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              required
            />
          </label>
          <button type="submit">Salvar assinatura</button>
        </form>
      </section>
    );
  }

  const subscriptionPayments = payments.filter((payment) => payment.category === "subscription");
  if (tab === "history") {
    return (
      <section className="fixed-page history-page">
        <h1>Pagamentos de assinaturas</h1>
        <p>
          {subscriptionPayments.length} pagamento{subscriptionPayments.length === 1 ? "" : "s"} registrado
          {subscriptionPayments.length === 1 ? "" : "s"}
        </p>
        {subscriptionPayments.length === 0 ? (
          <Empty
            icon={<ControlIcon name="subscription" size={34} />}
            title="Nenhum pagamento registrado."
            text="Marque suas assinaturas como pagas no painel para acompanhar o histórico aqui."
            actionLabel={onNavigate ? "Ir para assinaturas" : undefined}
            onAction={onNavigate ? () => onNavigate("dashboard") : undefined}
          />
        ) : (
          <div className="list">
            {[...subscriptionPayments]
              .sort((a, b) => b.paidDate.localeCompare(a.paidDate))
              .map((p) => (
                <article className="row" key={p.id}>
                  <div className="row-main">
                    <div className="row-title-line">
                      <strong>{p.itemName}</strong>
                      <span className="status-pill status-paid">Pago</span>
                    </div>
                    <span>
                      Pago em {brDate(p.paidDate)} · venc. {brDate(p.dueDate)}
                    </span>
                  </div>
                  <div className="row-right">
                    <b>{brl(p.amount)}</b>
                  </div>
                </article>
              ))}
          </div>
        )}
      </section>
    );
  }

  if (tab !== "dashboard") {
    return (
      <section className="fixed-page">
        <h1>Assinaturas</h1>
        <p>Gerencie seus serviços pela aba Registrar.</p>
      </section>
    );
  }

  const total = active.reduce((sum, item) => sum + item.amount, 0);
  const paidItems = active.filter((item) => paidThisMonth(item.id));
  const paidTotal = paidItems.reduce((sum, item) => sum + item.amount, 0);
  const openTotal = Math.max(0, total - paidTotal);

  return (
    <section className="fixed-page dashboard">
      <div className="title-row">
        <div>
          <h1>Assinaturas</h1>
          <p>{brl(total)} previstos por mês</p>
        </div>
      </div>

      {active.length > 0 && (
        <div className="carbon-kpi-strip">
          <article className="carbon-kpi-tile carbon-kpi-primary">
            <span className="eyebrow">PREVISTO POR MÊS</span>
            <strong>
              <CountUpValue value={total} format={brl} />
            </strong>
            <small>
              {active.length} {active.length === 1 ? "assinatura ativa" : "assinaturas ativas"}
            </small>
          </article>

          <article className="carbon-kpi-tile">
            <span className="eyebrow">PAGO NESTE MÊS</span>
            <strong className="text-good">
              <CountUpValue value={paidTotal} format={brl} />
            </strong>
            <small>
              {paidItems.length} de {active.length} quitadas
            </small>
          </article>

          <article className="carbon-kpi-tile">
            <span className="eyebrow">RESTANTE NO MÊS</span>
            <strong className={openTotal > 0 ? "text-warn" : "text-good"}>
              <CountUpValue value={openTotal} format={brl} />
            </strong>
            <small>
              {openTotal === 0 ? "Tudo em dia neste mês" : `${active.length - paidItems.length} pendente(s)`}
            </small>
          </article>
        </div>
      )}

      {active.length === 0 ? (
        <Empty
          icon={<ControlIcon name="subscription" size={34} />}
          title="Nenhuma assinatura cadastrada."
          text="Cadastre seus serviços mensais como internet, streaming e planos recorrentes."
          actionLabel={onNavigate ? "Nova assinatura" : undefined}
          onAction={onNavigate ? () => onNavigate("add") : undefined}
        />
      ) : (
        <div className="list">
          {active.map((item) => {
            const paid = paidThisMonth(item.id);
            const due = dueDate(item.dueDay);
            const overdue = !paid && due < getTodayIso();
            return (
              <article className="row fixed-row" key={item.id}>
                <div className="row-main">
                  <div className="row-title-line">
                    <strong>{item.name}</strong>
                    <span
                      className={`status-pill ${paid ? "status-paid" : overdue ? "flag-vermelha1" : "status-open"}`}
                    >
                      {paid ? "Paga" : overdue ? "Vencida" : "Em aberto"}
                    </span>
                  </div>
                  <span>Vence dia {item.dueDay}</span>
                  <small className={overdue ? "text-danger" : "row-notes"}>
                    {paid
                      ? "Pago neste mês"
                      : overdue
                        ? `Vencido em ${brDate(due)}`
                        : `Próximo vencimento: ${brDate(due)}`}
                  </small>
                </div>
                <div className="row-right">
                  <b>{brl(item.amount)}</b>
                  <div className="fixed-actions">
                    {!paid && (
                      <button type="button" onClick={() => void markPaid(item)}>
                        Marcar pago
                      </button>
                    )}
                    <button
                      type="button"
                      className="fixed-archive"
                      onClick={() => void archive(item)}
                    >
                      Arquivar
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
