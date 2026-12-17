"use client";

import { useState } from "react";
import { brDate, brl, brMonth } from "@/lib/format";
import { getTodayIso } from "@/lib/gas-metrics";
import { db, type CondoBill } from "@/lib/storage";
import { ControlIcon, CountUpValue, Empty } from "@/components/ui-primitives";

const money = (value: string) => Number(value.replace(",", ".")) || 0;
const fmtMoneyInput = (value: number) => value.toFixed(2).replace(".", ",");
const getPartyHallFee = (bill: CondoBill) =>
  typeof bill.partyHallFee === "number" &&
  Number.isFinite(bill.partyHallFee) &&
  bill.partyHallFee > 0
    ? bill.partyHallFee
    : 0;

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
  const [partyHallUsed, setPartyHallUsed] = useState(false);
  const [partyHallDate, setPartyHallDate] = useState("");
  const [partyHallFee, setPartyHallFee] = useState("");
  const [sewageTax, setSewageTax] = useState("43,86");
  const [reserveFund, setReserveFund] = useState("10,00");
  const ordered = [...bills].sort((a, b) => b.month.localeCompare(a.month));
  const total = (bill: CondoBill) =>
    bill.condominiumFee +
    bill.extraFee +
    getPartyHallFee(bill) +
    bill.sewageTax +
    bill.reserveFund;

  const handleMonthChange = (nextMonth: string) => {
    setMonth(nextMonth);
    const existing = bills.find((bill) => bill.month === nextMonth);
    if (!existing) return;
    setDueDate(existing.dueDate || "");
    setCondominiumFee(fmtMoneyInput(existing.condominiumFee));
    setExtraFee(existing.extraFee > 0 ? fmtMoneyInput(existing.extraFee) : "0,00");
    setExtraDescription(existing.extraDescription || "");
    const existingHallFee = getPartyHallFee(existing);
    const usedHall = Boolean(existing.partyHallUsed || existingHallFee > 0);
    setPartyHallUsed(usedHall);
    setPartyHallDate(existing.partyHallDate || "");
    setPartyHallFee(existingHallFee > 0 ? fmtMoneyInput(existingHallFee) : "");
    setSewageTax(fmtMoneyInput(existing.sewageTax));
    setReserveFund(fmtMoneyInput(existing.reserveFund));
  };

  const saveBill = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!month || !dueDate || !Number.isFinite(money(condominiumFee)) || money(condominiumFee) < 0) {
      notify("Informe o mês de referência, vencimento e valores válidos.", true);
      return;
    }
    const parsedPartyHallFee = partyHallUsed ? money(partyHallFee) : 0;
    if (partyHallUsed && (!partyHallDate || !(parsedPartyHallFee > 0))) {
      notify("Informe a data de uso e o valor do Salão de Festas.", true);
      return;
    }
    const values = [
      money(condominiumFee),
      money(extraFee),
      parsedPartyHallFee,
      money(sewageTax),
      money(reserveFund),
    ];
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
      ...(partyHallUsed
        ? {
            partyHallUsed: true,
            partyHallDate,
            partyHallFee: values[2],
          }
        : {}),
      sewageTax: values[3],
      reserveFund: values[4],
    });
    setPartyHallUsed(false);
    setPartyHallDate("");
    setPartyHallFee("");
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
      money(condominiumFee) +
      money(extraFee) +
      (partyHallUsed ? money(partyHallFee) : 0) +
      money(sewageTax) +
      money(reserveFund);
    return (
      <section className="fixed-page form-page">
        <h1>Composição do condomínio</h1>
        <p>Registre cada cobrança mensal. A taxa extra e o uso do salão de festas podem variar por mês; o esgoto já compõe o total.</p>
        <form className="fixed-form condo-form" onSubmit={saveBill}>
          <label>
            Mês de referência
            <input type="month" value={month} onChange={(event) => handleMonthChange(event.target.value)} required />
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
          <div className={`condo-party-hall-box${partyHallUsed ? " active" : ""}`}>
            <label className="condo-check">
              <input
                type="checkbox"
                checked={partyHallUsed}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setPartyHallUsed(checked);
                  if (!checked) {
                    setPartyHallDate("");
                    setPartyHallFee("");
                  }
                }}
              />
              <span>Usou o Salão de Festas</span>
            </label>
            {partyHallUsed && (
              <div className="condo-party-hall-fields">
                <label>
                  Data de uso
                  <input
                    type="date"
                    value={partyHallDate}
                    onChange={(event) => setPartyHallDate(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Valor do Salão (R$)
                  <input
                    inputMode="decimal"
                    placeholder="Ex.: 93,75"
                    value={partyHallFee}
                    onChange={(event) =>
                      setPartyHallFee(event.target.value.replace(/[^0-9,.]/g, ""))
                    }
                    required
                  />
                </label>
              </div>
            )}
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
  const partyHallBills = ordered.filter(
    (bill) => getPartyHallFee(bill) > 0 || bill.partyHallUsed,
  );
  const partyHallTotal = partyHallBills.reduce(
    (sum, bill) => sum + getPartyHallFee(bill),
    0,
  );

  return (
    <section className="fixed-page dashboard">
      <div className="title-row">
        <div>
          <h1>Condomínio</h1>
          <p>Taxa mensal, taxa extra, salão de festas, esgoto e fundo de reserva</p>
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

      {partyHallBills.length > 0 && (
        <article className="stats-card condo-party-card">
          <div className="stats-head condo-party-head">
            <div>
              <h2>Uso do Salão de Festas</h2>
              <span className="chart-period">
                {partyHallBills.length}{" "}
                {partyHallBills.length === 1 ? "uso registrado" : "usos registrados"}
              </span>
            </div>
            <strong>{brl(partyHallTotal)}</strong>
          </div>
          <div className="condo-party-list">
            {partyHallBills.map((bill) => (
              <div className="condo-party-item" key={`hall-${bill.id}`}>
                <div>
                  <strong>
                    {bill.partyHallDate
                      ? brDate(bill.partyHallDate)
                      : `Ref. ${brMonth(bill.month)}`}
                  </strong>
                  <span>Cobrança de {brMonth(bill.month)}</span>
                </div>
                <b>{brl(getPartyHallFee(bill))}</b>
              </div>
            ))}
          </div>
        </article>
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
          text="Registre a composição mensal do condomínio para acompanhar taxas, salão de festas, esgoto e fundo de reserva."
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
  const hallFee = getPartyHallFee(bill);
  return (
    <article className="row condo-bill-row">
      <div className="row-main">
        <div className="row-title-line">
          <strong>{brMonth(bill.month)}</strong>
          <span className={`status-pill ${bill.paidDate ? "status-paid" : "status-open"}`}>
            {bill.paidDate ? "Paga" : "Em aberto"}
          </span>
          {(hallFee > 0 || bill.partyHallUsed) && (
            <span className="status-pill condo-party-pill">Salão de Festas</span>
          )}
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
          {(hallFee > 0 || bill.partyHallUsed) && (
            <span>
              Uso do Salão de Festas
              {bill.partyHallDate ? ` (${brDate(bill.partyHallDate)})` : ""}{" "}
              <b>{brl(hallFee)}</b>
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
