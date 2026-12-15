"use client";

import { useState } from "react";
import { brDate, brl, brMonth } from "@/lib/format";
import { getTodayIso } from "@/lib/gas-metrics";
import { db, type CondoBill } from "@/lib/storage";
import { ControlIcon, CountUpValue, Empty } from "@/components/ui-primitives";

const money = (value: string) => Number(value.replace(",", ".")) || 0;

export function CondoExpensesModule({
  tab,
  bills,
  refresh,
  notify,
  onNavigate,
}: {
  tab: "dashboard" | "add" | "history" | "vendors" | "settings";
  bills: CondoBill[];
  refresh: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  onNavigate?: (tab: "dashboard" | "add" | "history" | "vendors" | "settings") => void;
}) {
  const [month, setMonth] = useState(getTodayIso().slice(0, 7));
  const [dueDate, setDueDate] = useState("");
  const [condominiumFee, setCondominiumFee] = useState("231,10");
  const [extraDescription, setExtraDescription] = useState("Taxa Extra A.G.E. - Parc. 4/4");
  const [extraFee, setExtraFee] = useState("52,15");
  const [sewageTax, setSewageTax] = useState("43,86");
  const [reserveFund, setReserveFund] = useState("10,00");
  const ordered = [...bills].sort((a, b) => b.month.localeCompare(a.month));
  const total = (bill: CondoBill) =>
    bill.condominiumFee + bill.extraFee + bill.sewageTax + bill.reserveFund;

  const saveBill = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!month || !dueDate || !Number.isFinite(money(condominiumFee)) || money(condominiumFee) < 0) {
      notify("Informe o mês de referência, vencimento e valores válidos.", true);
      return;
    }
    const values = [money(condominiumFee), money(extraFee), money(sewageTax), money(reserveFund)];
    if (values.some((value) => value < 0)) {
      notify("Os valores não podem ser negativos.", true);
      return;
    }
    const current = bills.find((bill) => bill.month === month);
    await db.put("condoBills", {
      ...(current ? { id: current.id, paidDate: current.paidDate } : {}),
      month,
      dueDate,
      condominiumFee: values[0],
      extraFee: values[1],
      extraDescription: extraDescription.trim(),
      sewageTax: values[2],
      reserveFund: values[3],
    });
    await refresh();
    notify(`Cobrança do condomínio de ${brMonth(month)} salva (${brl(values.reduce((a, b) => a + b, 0))}).`);
  };

  const togglePaid = async (bill: CondoBill) => {
    const { id, ...rest } = bill;
    await db.put("condoBills", {
      id,
      ...rest,
      ...(bill.paidDate ? {} : { paidDate: getTodayIso() }),
    });
    await refresh();
    notify(bill.paidDate ? "Pagamento marcado como em aberto." : "Condomínio marcado como pago.");
  };

  if (tab === "add") {
    const previewTotal =
      money(condominiumFee) + money(extraFee) + money(sewageTax) + money(reserveFund);
    return (
      <section className="fixed-page form-page">
        <h1>Composição do condomínio</h1>
        <p>Registre cada cobrança mensal. A taxa extra pode variar ou voltar em outro mês; o esgoto já compõe o total.</p>
        <form className="fixed-form condo-form" onSubmit={saveBill}>
          <label>
            Mês de referência
            <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} required />
          </label>
          <label>
            Vencimento
            <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} required />
          </label>
          <label>
            Taxa de Condomínio (R$)
            <input
              inputMode="decimal"
              value={condominiumFee}
              onChange={(event) => setCondominiumFee(event.target.value.replace(/[^0-9,.]/g, ""))}
            />
          </label>
          <div className="condo-extra-fields">
            <label>
              Taxa Extra (R$)
              <input
                inputMode="decimal"
                value={extraFee}
                onChange={(event) => setExtraFee(event.target.value.replace(/[^0-9,.]/g, ""))}
              />
            </label>
            <label>
              Descrição / parcela
              <input
                value={extraDescription}
                onChange={(event) => setExtraDescription(event.target.value)}
                placeholder="Ex.: Taxa Extra A.G.E. · Parc. 1/4"
              />
            </label>
          </div>
          <label>
            Água (Taxa de Esgoto) (R$)
            <input
              inputMode="decimal"
              value={sewageTax}
              onChange={(event) => setSewageTax(event.target.value.replace(/[^0-9,.]/g, ""))}
            />
          </label>
          <label>
            Fundo de Reserva (R$)
            <input
              inputMode="decimal"
              value={reserveFund}
              onChange={(event) => setReserveFund(event.target.value.replace(/[^0-9,.]/g, ""))}
            />
          </label>
          <div className="condo-total">
            <span>Total da cobrança</span>
            <strong>{brl(previewTotal)}</strong>
          </div>
          <button type="submit">Salvar cobrança</button>
        </form>
      </section>
    );
  }

  if (tab === "history") {
    return (
      <section className="fixed-page history-page">
        <h1>Histórico do condomínio</h1>
        <p>
          {bills.length} cobrança{bills.length === 1 ? "" : "s"} registrada{bills.length === 1 ? "" : "s"}
        </p>
        {ordered.length ? (
          <div className="list">
            {ordered.map((bill) => (
              <BillCard key={bill.id} bill={bill} total={total(bill)} onTogglePaid={togglePaid} />
            ))}
          </div>
        ) : (
          <Empty
            icon={<ControlIcon name="condo" size={34} />}
            title="Nenhuma cobrança registrada."
            text="As cobranças mensais do condomínio aparecerão aqui."
            actionLabel={onNavigate ? "Registrar cobrança" : undefined}
            onAction={onNavigate ? () => onNavigate("add") : undefined}
          />
        )}
      </section>
    );
  }

  if (tab !== "dashboard") {
    return (
      <section className="fixed-page">
        <h1>Condomínio</h1>
        <p>Cadastre e acompanhe a composição mensal pela aba Registrar.</p>
      </section>
    );
  }

  const currentMonth = getTodayIso().slice(0, 7);
  const current = bills.find((bill) => bill.month === currentMonth) ?? ordered[0];
  const avgTotal =
    ordered.length > 0
      ? ordered.reduce((sum, bill) => sum + total(bill), 0) / ordered.length
      : 0;
  const openCount = ordered.filter((bill) => !bill.paidDate).length;

  return (
    <section className="fixed-page dashboard">
      <div className="title-row">
        <div>
          <h1>Condomínio</h1>
          <p>Taxa mensal, taxa extra, esgoto e fundo de reserva</p>
        </div>
      </div>

      {ordered.length > 0 && (
        <div className="carbon-kpi-strip">
          <article className="carbon-kpi-tile carbon-kpi-primary">
            <span className="eyebrow">
              {current?.month === currentMonth ? `MÊS ATUAL · ${brMonth(current.month)}` : `ÚLTIMA COBRANÇA · ${brMonth(current.month)}`}
            </span>
            <strong>
              <CountUpValue value={total(current)} format={brl} />
            </strong>
            <small>
              {current.paidDate ? `Pago em ${brDate(current.paidDate)}` : `Vence em ${brDate(current.dueDate)}`}
            </small>
          </article>

          <article className="carbon-kpi-tile">
            <span className="eyebrow">MÉDIA MENSAL</span>
            <strong>
              <CountUpValue value={avgTotal} format={brl} />
            </strong>
            <small>
              {ordered.length} {ordered.length === 1 ? "mês registrado" : "meses registrados"}
            </small>
          </article>

          <article className="carbon-kpi-tile">
            <span className="eyebrow">EM ABERTO</span>
            <strong className={openCount > 0 ? "text-warn" : "text-good"}>
              {openCount}
            </strong>
            <small>
              {openCount === 0
                ? "Todas as cobranças quitadas"
                : `${openCount} ${openCount === 1 ? "cobrança pendente" : "cobranças pendentes"}`}
            </small>
          </article>
        </div>
      )}

      {ordered.length ? (
        <div className="list">
          {ordered.slice(0, 4).map((bill) => (
            <BillCard key={bill.id} bill={bill} total={total(bill)} onTogglePaid={togglePaid} />
          ))}
        </div>
      ) : (
        <Empty
          icon={<ControlIcon name="condo" size={34} />}
          title="Nenhuma cobrança cadastrada."
          text="Registre a composição mensal do condomínio para acompanhar taxas, esgoto e fundo de reserva."
          actionLabel={onNavigate ? "Registrar cobrança" : undefined}
          onAction={onNavigate ? () => onNavigate("add") : undefined}
        />
      )}
    </section>
  );
}

function BillCard({
  bill,
  total,
  onTogglePaid,
}: {
  bill: CondoBill;
  total: number;
  onTogglePaid: (bill: CondoBill) => void;
}) {
  return (
    <article className="row condo-bill-row">
      <div className="row-main">
        <div className="row-title-line">
          <strong>{brMonth(bill.month)}</strong>
          <span className={`status-pill ${bill.paidDate ? "status-paid" : "status-open"}`}>
            {bill.paidDate ? "Paga" : "Em aberto"}
          </span>
        </div>
        <span>Vencimento {brDate(bill.dueDate)}</span>
        <div className="condo-breakdown">
          <span>
            Taxa de Condomínio <b>{brl(bill.condominiumFee)}</b>
          </span>
          {bill.extraFee > 0 && (
            <span>
              {bill.extraDescription || "Taxa Extra"} <b>{brl(bill.extraFee)}</b>
            </span>
          )}
          <span>
            Água (Taxa de Esgoto) <b>{brl(bill.sewageTax)}</b>
          </span>
          <span>
            Fundo de Reserva <b>{brl(bill.reserveFund)}</b>
          </span>
        </div>
        {bill.paidDate && <small className="row-notes">Pago em {brDate(bill.paidDate)}</small>}
      </div>
      <div className="row-right">
        <b>{brl(total)}</b>
        <div className="fixed-actions">
          <button
            type="button"
            className={bill.paidDate ? "fixed-archive" : undefined}
            onClick={() => onTogglePaid(bill)}
          >
            {bill.paidDate ? "Reabrir" : "Marcar pago"}
          </button>
        </div>
      </div>
    </article>
  );
}
