"use client";

import { useState } from "react";
import { brDate, brl, brMonth, iosConfirm } from "@/lib/format";
import { getTodayIso } from "@/lib/gas-metrics";
import { db, type CondoBill, type CondoPartyHallUsage } from "@/lib/storage";
import { Chips, ControlIcon, CountUpValue, Empty } from "@/components/ui-primitives";

type PartyHallDraft = {
  date: string;
  fee: string;
};

const money = (value: string) => Number(value.replace(",", ".")) || 0;
const fmtMoneyInput = (value: number) => value.toFixed(2).replace(".", ",");
const getPartyHallUsages = (bill: CondoBill): CondoPartyHallUsage[] => {
  if (Array.isArray(bill.partyHallUsages) && bill.partyHallUsages.length > 0) {
    return bill.partyHallUsages
      .filter(
        (u) => typeof u?.fee === "number" && Number.isFinite(u.fee) && u.fee >= 0,
      )
      .map((u) => ({ date: u.date || "", fee: u.fee }));
  }
  const legacyFee =
    typeof bill.partyHallFee === "number" &&
    Number.isFinite(bill.partyHallFee) &&
    bill.partyHallFee > 0
      ? bill.partyHallFee
      : 0;
  if (legacyFee > 0 || bill.partyHallUsed) {
    return [{ date: bill.partyHallDate || "", fee: legacyFee }];
  }
  return [];
};
const getPartyHallTotal = (bill: CondoBill) =>
  getPartyHallUsages(bill).reduce((sum, u) => sum + u.fee, 0);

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
  const [partyHallRows, setPartyHallRows] = useState<PartyHallDraft[]>([
    { date: "", fee: "" },
  ]);
  const [sewageTax, setSewageTax] = useState("43,86");
  const [reserveFund, setReserveFund] = useState("10,00");
  const [paidDate, setPaidDate] = useState("");
  const [editingBill, setEditingBill] = useState<CondoBill | null>(null);
  const ordered = [...bills].sort((a, b) => b.month.localeCompare(a.month));
  const total = (bill: CondoBill) =>
    bill.condominiumFee +
    bill.extraFee +
    getPartyHallTotal(bill) +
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
    const usages = getPartyHallUsages(existing);
    if (usages.length > 0) {
      setPartyHallUsed(true);
      setPartyHallRows(
        usages.map((u) => ({
          date: u.date,
          fee: u.fee > 0 ? fmtMoneyInput(u.fee) : "",
        })),
      );
    } else {
      setPartyHallUsed(false);
      setPartyHallRows([{ date: "", fee: "" }]);
    }
    setSewageTax(fmtMoneyInput(existing.sewageTax));
    setReserveFund(fmtMoneyInput(existing.reserveFund));
    setPaidDate(existing.paidDate || "");
  };

  const addPartyHallRow = () => {
    setPartyHallRows((prev) => [
      ...prev,
      { date: "", fee: prev[prev.length - 1]?.fee || "" },
    ]);
  };

  const updatePartyHallRow = (
    idx: number,
    patch: Partial<PartyHallDraft>,
  ) => {
    setPartyHallRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    );
  };

  const removePartyHallRow = (idx: number) => {
    setPartyHallRows((prev) => {
      if (prev.length <= 1) return [{ date: "", fee: "" }];
      return prev.filter((_, i) => i !== idx);
    });
  };

  const saveBill = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!month || !dueDate || !Number.isFinite(money(condominiumFee)) || money(condominiumFee) < 0) {
      notify("Informe o mês de referência, vencimento e valores válidos.", true);
      return;
    }
    const parsedUsages: CondoPartyHallUsage[] = partyHallUsed
      ? partyHallRows.map((row) => ({
          date: row.date,
          fee: money(row.fee),
        }))
      : [];
    if (
      partyHallUsed &&
      (parsedUsages.length === 0 ||
        parsedUsages.some((u) => !u.date || !(u.fee > 0)))
    ) {
      notify("Informe a data de uso e o valor de cada reserva do Salão de Festas.", true);
      return;
    }
    const parsedPartyHallTotal = parsedUsages.reduce((s, u) => s + u.fee, 0);
    const values = [
      money(condominiumFee),
      money(extraFee),
      parsedPartyHallTotal,
      money(sewageTax),
      money(reserveFund),
    ];
    if (values.some((value) => value < 0)) {
      notify("Os valores não podem ser negativos.", true);
      return;
    }
    const current = bills.find((bill) => bill.month === month);
    const resolvedPaidDate = paidDate.trim() || undefined;
    await db.put("condoBills", {
      ...(current ? { id: current.id } : {}),
      month,
      dueDate,
      ...(resolvedPaidDate ? { paidDate: resolvedPaidDate } : {}),
      condominiumFee: values[0],
      extraFee: values[1],
      extraDescription: extraDescription.trim(),
      ...(partyHallUsed
        ? {
            partyHallUsed: true,
            partyHallDate: parsedUsages[0]?.date || "",
            partyHallFee: parsedPartyHallTotal,
            partyHallUsages: parsedUsages,
          }
        : {}),
      sewageTax: values[3],
      reserveFund: values[4],
    });
    setPartyHallUsed(false);
    setPartyHallRows([{ date: "", fee: "" }]);
    setPaidDate("");
    await refresh();
    notify(`Cobrança do condomínio de ${brMonth(month)} salva (${brl(values.reduce((a, b) => a + b, 0))}).`);
  };

  const togglePaid = async (bill: CondoBill) => {
    const { id, paidDate, ...rest } = bill;
    await db.put("condoBills", {
      id,
      ...rest,
      ...(paidDate ? {} : { paidDate: getTodayIso() }),
    });
    await refresh();
    notify(paidDate ? "Pagamento marcado como em aberto." : "Condomínio marcado como pago.");
  };

  if (tab === "add") {
    const partyHallPreviewTotal = partyHallUsed
      ? partyHallRows.reduce((sum, row) => sum + money(row.fee), 0)
      : 0;
    const previewTotal =
      money(condominiumFee) +
      money(extraFee) +
      partyHallPreviewTotal +
      money(sewageTax) +
      money(reserveFund);
    return (
      <section className="fixed-page form-page">
        <h1>Composição do condomínio</h1>
        <p>Registre a cobrança mensal com taxas, salão de festas, esgoto e fundo de reserva.</p>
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
            <div className="condo-party-hall-header">
              <label className="condo-check">
                <input
                  type="checkbox"
                  checked={partyHallUsed}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setPartyHallUsed(checked);
                    if (!checked) {
                      setPartyHallRows([{ date: "", fee: "" }]);
                    }
                  }}
                />
                <span>Usou o Salão de Festas</span>
              </label>
              {partyHallUsed && (
                <button
                  type="button"
                  className="condo-party-add-btn"
                  onClick={addPartyHallRow}
                  aria-label="Adicionar outro dia de salão de festas"
                >
                  + Outro dia
                </button>
              )}
            </div>
            {partyHallUsed && (
              <div className="condo-party-rows">
                {partyHallRows.map((row, idx) => (
                  <div
                    className={`condo-party-hall-fields${partyHallRows.length > 1 ? " has-remove" : ""}`}
                    key={`hall-row-${idx}`}
                  >
                    <label>
                      {partyHallRows.length > 1
                        ? `Data de uso (${idx + 1}º dia)`
                        : "Data de uso"}
                      <input
                        type="date"
                        value={row.date}
                        onChange={(event) =>
                          updatePartyHallRow(idx, { date: event.target.value })
                        }
                        required
                      />
                    </label>
                    <label>
                      Valor do Salão (R$)
                      <input
                        inputMode="decimal"
                        placeholder="Ex.: 93,75"
                        value={row.fee}
                        onChange={(event) =>
                          updatePartyHallRow(idx, {
                            fee: event.target.value.replace(/[^0-9,.]/g, ""),
                          })
                        }
                        required
                      />
                    </label>
                    {partyHallRows.length > 1 && (
                      <button
                        type="button"
                        className="condo-party-remove-btn"
                        aria-label={`Remover ${idx + 1}ª reserva`}
                        onClick={() => removePartyHallRow(idx)}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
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
          <div className="condo-paid-row">
            <label>
              Data do pagamento (opcional)
              <input
                type="date"
                value={paidDate}
                onChange={(event) => setPaidDate(event.target.value)}
              />
            </label>
            <div className="condo-paid-actions">
              {paidDate ? (
                <button
                  type="button"
                  className="condo-paid-quick-btn"
                  onClick={() => setPaidDate("")}
                >
                  Deixar em aberto
                </button>
              ) : (
                <button
                  type="button"
                  className="condo-paid-quick-btn"
                  onClick={() => setPaidDate(getTodayIso())}
                >
                  Pago hoje
                </button>
              )}
            </div>
            <small className="field-hint">
              {paidDate
                ? `Será salva como paga em ${brDate(paidDate)}.`
                : "Deixe em branco para salvar como em aberto."}
            </small>
          </div>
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
              <BillCard
                key={bill.id}
                bill={bill}
                total={total(bill)}
                onTogglePaid={togglePaid}
                onEdit={setEditingBill}
              />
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
        {editingBill && (
          <EditCondoBillModal
            bill={editingBill}
            close={() => setEditingBill(null)}
            notify={notify}
            done={async (msg) => {
              setEditingBill(null);
              await refresh();
              notify(msg);
            }}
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
  const partyHallEntries = ordered.flatMap((bill) =>
    getPartyHallUsages(bill).map((usage, idx) => ({
      key: `hall-${bill.id}-${idx}`,
      month: bill.month,
      date: usage.date,
      fee: usage.fee,
    })),
  );
  const partyHallTotal = partyHallEntries.reduce((sum, entry) => sum + entry.fee, 0);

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

      {partyHallEntries.length > 0 && (
        <article className="stats-card condo-party-card">
          <div className="stats-head condo-party-head">
            <div>
              <h2>Uso do Salão de Festas</h2>
              <span className="chart-period">
                {partyHallEntries.length}{" "}
                {partyHallEntries.length === 1 ? "uso registrado" : "usos registrados"}
              </span>
            </div>
            <strong>{brl(partyHallTotal)}</strong>
          </div>
          <div className="condo-party-list">
            {partyHallEntries.map((entry) => (
              <div className="condo-party-item" key={entry.key}>
                <div>
                  <strong>
                    {entry.date ? brDate(entry.date) : `Ref. ${brMonth(entry.month)}`}
                  </strong>
                  <span>Cobrança de {brMonth(entry.month)}</span>
                </div>
                <b>{brl(entry.fee)}</b>
              </div>
            ))}
          </div>
        </article>
      )}

      {ordered.length ? (
        <div className="list">
          {ordered.slice(0, 4).map((bill) => (
            <BillCard
              key={bill.id}
              bill={bill}
              total={total(bill)}
              onTogglePaid={togglePaid}
              onEdit={setEditingBill}
            />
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
      {editingBill && (
        <EditCondoBillModal
          bill={editingBill}
          close={() => setEditingBill(null)}
          notify={notify}
          done={async (msg) => {
            setEditingBill(null);
            await refresh();
            notify(msg);
          }}
        />
      )}
    </section>
  );
}

function BillCard({
  bill,
  total,
  onTogglePaid,
  onEdit,
}: {
  bill: CondoBill;
  total: number;
  onTogglePaid: (bill: CondoBill) => void;
  onEdit: (bill: CondoBill) => void;
}) {
  const hallUsages = getPartyHallUsages(bill);
  return (
    <article className="row condo-bill-row">
      <div className="row-main">
        <div className="row-title-line">
          <strong>{brMonth(bill.month)}</strong>
          <span className={`status-pill ${bill.paidDate ? "status-paid" : "status-open"}`}>
            {bill.paidDate ? "Paga" : "Em aberto"}
          </span>
          {hallUsages.length > 0 && (
            <span className="status-pill condo-party-pill">
              Salão de Festas{hallUsages.length > 1 ? ` (${hallUsages.length}×)` : ""}
            </span>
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
          {hallUsages.map((usage, idx) => (
            <span key={`usage-${idx}`}>
              Uso do Salão de Festas
              {usage.date ? ` (${brDate(usage.date)})` : ""}{" "}
              <b>{brl(usage.fee)}</b>
            </span>
          ))}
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
            className="fixed-archive"
            onClick={() => onEdit(bill)}
          >
            Editar
          </button>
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

function EditCondoBillModal({
  bill,
  close,
  notify,
  done,
}: {
  bill: CondoBill;
  close: () => void;
  notify: (message: string, error?: boolean) => void;
  done: (message: string) => Promise<void>;
}) {
  const initialUsages = getPartyHallUsages(bill);
  const [month, setMonth] = useState(bill.month);
  const [dueDate, setDueDate] = useState(bill.dueDate);
  const [condominiumFee, setCondominiumFee] = useState(fmtMoneyInput(bill.condominiumFee));
  const [extraFee, setExtraFee] = useState(
    bill.extraFee > 0 ? fmtMoneyInput(bill.extraFee) : "0,00",
  );
  const [extraDescription, setExtraDescription] = useState(bill.extraDescription || "");
  const [partyHallUsed, setPartyHallUsed] = useState(initialUsages.length > 0);
  const [partyHallRows, setPartyHallRows] = useState<PartyHallDraft[]>(
    initialUsages.length > 0
      ? initialUsages.map((u) => ({
          date: u.date,
          fee: u.fee > 0 ? fmtMoneyInput(u.fee) : "",
        }))
      : [{ date: "", fee: "" }],
  );
  const [sewageTax, setSewageTax] = useState(fmtMoneyInput(bill.sewageTax));
  const [reserveFund, setReserveFund] = useState(fmtMoneyInput(bill.reserveFund));
  const [paid, setPaid] = useState(Boolean(bill.paidDate));
  const [paidDate, setPaidDate] = useState(bill.paidDate || getTodayIso());

  const addRow = () => {
    setPartyHallRows((prev) => [
      ...prev,
      { date: "", fee: prev[prev.length - 1]?.fee || "" },
    ]);
  };
  const updateRow = (idx: number, patch: Partial<PartyHallDraft>) => {
    setPartyHallRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    );
  };
  const removeRow = (idx: number) => {
    setPartyHallRows((prev) =>
      prev.length <= 1 ? [{ date: "", fee: "" }] : prev.filter((_, i) => i !== idx),
    );
  };

  const partyHallPreviewTotal = partyHallUsed
    ? partyHallRows.reduce((sum, row) => sum + money(row.fee), 0)
    : 0;
  const previewTotal =
    money(condominiumFee) +
    money(extraFee) +
    partyHallPreviewTotal +
    money(sewageTax) +
    money(reserveFund);

  return (
    <div className="modal">
      <article>
        <h2>Editar cobrança · {brMonth(bill.month)}</h2>
        <div className="form-row-2">
          <label>
            Mês de referência
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </label>
          <label>
            Vencimento
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </label>
        </div>
        <div className="form-row-2">
          <label>
            Taxa de Condomínio (R$)
            <input
              inputMode="decimal"
              value={condominiumFee}
              onChange={(event) =>
                setCondominiumFee(event.target.value.replace(/[^0-9,.]/g, ""))
              }
            />
          </label>
          <label>
            Água / Esgoto (R$)
            <input
              inputMode="decimal"
              value={sewageTax}
              onChange={(event) =>
                setSewageTax(event.target.value.replace(/[^0-9,.]/g, ""))
              }
            />
          </label>
        </div>
        <div className="form-row-2">
          <label>
            Taxa Extra (R$)
            <input
              inputMode="decimal"
              value={extraFee}
              onChange={(event) =>
                setExtraFee(event.target.value.replace(/[^0-9,.]/g, ""))
              }
            />
          </label>
          <label>
            Fundo de Reserva (R$)
            <input
              inputMode="decimal"
              value={reserveFund}
              onChange={(event) =>
                setReserveFund(event.target.value.replace(/[^0-9,.]/g, ""))
              }
            />
          </label>
        </div>
        <label>
          Descrição da taxa extra
          <input
            value={extraDescription}
            onChange={(event) => setExtraDescription(event.target.value)}
            placeholder="Ex.: Taxa Extra A.G.E. · Parc. 1/4"
          />
        </label>
        <div className={`condo-party-hall-box${partyHallUsed ? " active" : ""}`}>
          <div className="condo-party-hall-header">
            <label className="condo-check">
              <input
                type="checkbox"
                checked={partyHallUsed}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setPartyHallUsed(checked);
                  if (!checked) {
                    setPartyHallRows([{ date: "", fee: "" }]);
                  }
                }}
              />
              <span>Usou o Salão de Festas</span>
            </label>
            {partyHallUsed && (
              <button
                type="button"
                className="condo-party-add-btn"
                onClick={addRow}
                aria-label="Adicionar outro dia de salão de festas"
              >
                + Outro dia
              </button>
            )}
          </div>
          {partyHallUsed && (
            <div className="condo-party-rows">
              {partyHallRows.map((row, idx) => (
                <div
                  className={`condo-party-hall-fields${partyHallRows.length > 1 ? " has-remove" : ""}`}
                  key={`edit-hall-row-${idx}`}
                >
                  <label>
                    {partyHallRows.length > 1
                      ? `Data de uso (${idx + 1}º dia)`
                      : "Data de uso"}
                    <input
                      type="date"
                      value={row.date}
                      onChange={(event) =>
                        updateRow(idx, { date: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    Valor do Salão (R$)
                    <input
                      inputMode="decimal"
                      placeholder="Ex.: 93,75"
                      value={row.fee}
                      onChange={(event) =>
                        updateRow(idx, {
                          fee: event.target.value.replace(/[^0-9,.]/g, ""),
                        })
                      }
                    />
                  </label>
                  {partyHallRows.length > 1 && (
                    <button
                      type="button"
                      className="condo-party-remove-btn"
                      aria-label={`Remover ${idx + 1}ª reserva`}
                      onClick={() => removeRow(idx)}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <fieldset>
          <legend>Status do pagamento</legend>
          <Chips
            variant="grid"
            values={["open", "paid"]}
            value={paid ? "paid" : "open"}
            onChange={(v) => setPaid(v === "paid")}
            labels={{ open: "Em aberto", paid: "Paga" }}
          />
        </fieldset>
        {paid && (
          <label>
            Data do pagamento
            <input
              type="date"
              value={paidDate}
              onChange={(event) => setPaidDate(event.target.value)}
            />
          </label>
        )}
        <div className="condo-total">
          <span>Total da cobrança</span>
          <strong>{brl(previewTotal)}</strong>
        </div>
        <div className="actions">
          <button
            type="button"
            className="danger"
            onClick={async () => {
              if (await iosConfirm(`Excluir a cobrança de ${brMonth(bill.month)}?`, true)) {
                await db.delete("condoBills", bill.id);
                await done("Cobrança do condomínio excluída.");
              }
            }}
          >
            Excluir
          </button>
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              if (!month || !dueDate) {
                return notify("Informe o mês de referência e o vencimento.", true);
              }
              const parsedUsages: CondoPartyHallUsage[] = partyHallUsed
                ? partyHallRows.map((row) => ({
                    date: row.date,
                    fee: money(row.fee),
                  }))
                : [];
              if (
                partyHallUsed &&
                (parsedUsages.length === 0 ||
                  parsedUsages.some((u) => !u.date || !(u.fee > 0)))
              ) {
                return notify(
                  "Informe a data de uso e o valor de cada reserva do Salão de Festas.",
                  true,
                );
              }
              const parsedHallTotal = parsedUsages.reduce((s, u) => s + u.fee, 0);
              const values = [
                money(condominiumFee),
                money(extraFee),
                parsedHallTotal,
                money(sewageTax),
                money(reserveFund),
              ];
              if (values.some((v) => !Number.isFinite(v) || v < 0)) {
                return notify("Os valores não podem ser negativos.", true);
              }
              const nextBill: CondoBill = {
                id: bill.id,
                month,
                dueDate,
                condominiumFee: values[0],
                extraFee: values[1],
                extraDescription: extraDescription.trim(),
                sewageTax: values[3],
                reserveFund: values[4],
                ...(partyHallUsed
                  ? {
                      partyHallUsed: true,
                      partyHallDate: parsedUsages[0]?.date || "",
                      partyHallFee: parsedHallTotal,
                      partyHallUsages: parsedUsages,
                    }
                  : {}),
                ...(paid ? { paidDate: paidDate || getTodayIso() } : {}),
              };
              await db.put("condoBills", nextBill);
              await done("Cobrança do condomínio atualizada.");
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}
