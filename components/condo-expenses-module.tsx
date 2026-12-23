"use client";

import { useMemo, useState } from "react";
import {
  brDate,
  brl,
  brMonth,
  download,
  fmtDecimal,
  formatPaymentDetail,
  formatPaymentLabel,
  iosConfirm,
  normalizeInstallments,
  printHtmlReport,
  shortMonthLabel,
} from "@/lib/format";
import { getTodayIso, type PeriodOption } from "@/lib/gas-metrics";
import { expandMonthlyInstallments, shiftPaymentMonthKey } from "@/lib/payment";
import { db, type CondoBill, type CondoPartyHallUsage } from "@/lib/storage";
import {
  Chips,
  ControlIcon,
  CountUpValue,
  Empty,
  PaymentMethodField,
  TrendLineChart,
} from "@/components/ui-primitives";

type PartyHallDraft = {
  date: string;
  fee: string;
};

const money = (value: string) => Number(value.replace(",", ".")) || 0;
const fmtMoneyInput = (value: number) => value.toFixed(2).replace(".", ",");

function escapeCsvCell(value: string): string {
  const clean = value.replace(/\r?\n/g, " ");
  const safe = /^[=+\-@]/.test(clean) ? `'${clean}` : clean;
  return /[;"]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function filterCondoByPeriod(
  bills: CondoBill[],
  period: PeriodOption,
  referenceDate: string = getTodayIso(),
): CondoBill[] {
  if (period === "Tudo") return bills;
  const months = period === "6 meses" ? 6 : 12;
  const [y, m, d] = referenceDate.split("-").map(Number);
  const cutoff = new Date(y, m - 1, d);
  cutoff.setMonth(cutoff.getMonth() - months + 1);
  const cutoffYm = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}`;
  return bills.filter((bill) => bill.month >= cutoffYm);
}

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

const getBillTotal = (bill: CondoBill) =>
  bill.condominiumFee +
  bill.extraFee +
  getPartyHallTotal(bill) +
  bill.sewageTax +
  bill.reserveFund;

function buildCondoBreakdown(bills: CondoBill[]) {
  const condoFee = bills.reduce((s, b) => s + b.condominiumFee, 0);
  const sewage = bills.reduce((s, b) => s + b.sewageTax, 0);
  const extra = bills.reduce((s, b) => s + b.extraFee, 0);
  const partyHall = bills.reduce((s, b) => s + getPartyHallTotal(b), 0);
  const reserve = bills.reduce((s, b) => s + b.reserveFund, 0);
  const totalAmount = condoFee + sewage + extra + partyHall + reserve;

  const items = [
    { key: "condoFee", label: "Taxa de Condomínio", amount: condoFee, color: "var(--cat-condo)" },
    { key: "sewage", label: "Água (Taxa de Esgoto)", amount: sewage, color: "var(--cat-water)" },
    { key: "extra", label: "Taxa Extra", amount: extra, color: "var(--cat-energy)" },
    { key: "partyHall", label: "Salão de Festas", amount: partyHall, color: "var(--cat-subscription)" },
    { key: "reserve", label: "Fundo de Reserva", amount: reserve, color: "var(--cat-gas)" },
  ]
    .filter((item) => item.amount > 0)
    .map((item) => ({
      ...item,
      percent: totalAmount > 0 ? (item.amount / totalAmount) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return { items, totalAmount, billCount: bills.length };
}

function buildCondoReportCsv(bills: CondoBill[], period: PeriodOption): string {
  const today = getTodayIso();
  const totalSpent = bills.reduce((s, b) => s + getBillTotal(b), 0);
  const lines: string[] = [
    "Relatório de Condomínio — Meus Controles",
    `Período;${escapeCsvCell(period)}`,
    `Gerado em;${brDate(today)}`,
    `Total no período (R$);${totalSpent.toFixed(2).replace(".", ",")}`,
    "",
    "Referência;Vencimento;Status;Pago em;Pagamento;Taxa Condomínio (R$);Taxa Extra (R$);Descrição Extra;Salão de Festas (R$);Água/Esgoto (R$);Fundo Reserva (R$);Total (R$)",
  ];
  for (const b of bills) {
    const hall = getPartyHallTotal(b);
    const total = getBillTotal(b);
    lines.push(
      [
        brMonth(b.month),
        brDate(b.dueDate),
        b.paidDate ? "Paga" : "Em aberto",
        b.paidDate ? brDate(b.paidDate) : "-",
        escapeCsvCell(formatPaymentLabel(b.mode, b.installments)),
        b.condominiumFee.toFixed(2).replace(".", ","),
        b.extraFee.toFixed(2).replace(".", ","),
        escapeCsvCell(b.extraDescription || ""),
        hall.toFixed(2).replace(".", ","),
        b.sewageTax.toFixed(2).replace(".", ","),
        b.reserveFund.toFixed(2).replace(".", ","),
        total.toFixed(2).replace(".", ","),
      ].join(";"),
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

function buildCondoReportHtml(bills: CondoBill[], period: PeriodOption): string {
  const totalSpent = bills.reduce((s, b) => s + getBillTotal(b), 0);
  const avg = bills.length > 0 ? totalSpent / bills.length : 0;
  const rows = bills
    .map((b) => {
      const hall = getPartyHallTotal(b);
      const total = getBillTotal(b);
      return `<tr>
        <td>${escapeHtml(brMonth(b.month))}</td>
        <td>${escapeHtml(brDate(b.dueDate))}</td>
        <td>${b.paidDate ? `Paga (${escapeHtml(brDate(b.paidDate))})` : "Em aberto"}</td>
        <td>${escapeHtml(formatPaymentLabel(b.mode, b.installments) || "—")}</td>
        <td>${escapeHtml(brl(b.condominiumFee))}</td>
        <td>${escapeHtml(brl(b.extraFee))}</td>
        <td>${escapeHtml(brl(hall))}</td>
        <td>${escapeHtml(brl(b.sewageTax))}</td>
        <td>${escapeHtml(brl(b.reserveFund))}</td>
        <td><strong>${escapeHtml(brl(total))}</strong></td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório de Condomínio — ${escapeHtml(period)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18181b; margin: 28px; line-height: 1.45; }
    h1 { margin: 0 0 4px; font-size: 22px; color: #007d79; }
    .meta { color: #52525b; font-size: 13px; margin-bottom: 18px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 18px; }
    .card { border: 1px solid #e4e4e7; border-radius: 10px; padding: 10px 12px; }
    .card span { display: block; font-size: 11px; color: #71717a; text-transform: uppercase; }
    .card strong { font-size: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 6px; text-align: left; }
    th { background: #e6f6f5; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Relatório de Condomínio</h1>
  <div class="meta">Meus Controles · Período: ${escapeHtml(period)} · Gerado em ${escapeHtml(brDate(getTodayIso()))}</div>
  <div class="grid">
    <div class="card"><span>Cobranças</span><strong>${bills.length}</strong></div>
    <div class="card"><span>Total no período</span><strong>${escapeHtml(brl(totalSpent))}</strong></div>
    <div class="card"><span>Média mensal</span><strong>${escapeHtml(brl(avg))}</strong></div>
  </div>
  <table>
    <thead><tr><th>Ref.</th><th>Venc.</th><th>Status</th><th>Pagamento</th><th>Condomínio</th><th>Extra</th><th>Salão</th><th>Esgoto</th><th>Fundo</th><th>Total</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="10">Nenhuma cobrança neste período.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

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
  const [payMode, setPayMode] = useState("");
  const [installments, setInstallments] = useState<number | undefined>(
    undefined,
  );
  const [editingBill, setEditingBill] = useState<CondoBill | null>(null);

  const [dashboardPeriod, setDashboardPeriod] = useState<PeriodOption>("1 ano");
  const [breakdownScope, setBreakdownScope] = useState<"period" | "last">("period");
  const [historyPeriod, setHistoryPeriod] = useState<PeriodOption>("1 ano");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "paid">("all");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const orderedDesc = useMemo(
    () => [...bills].sort((a, b) => b.month.localeCompare(a.month)),
    [bills],
  );

  const dashboardBillsDesc = useMemo(
    () => filterCondoByPeriod(orderedDesc, dashboardPeriod),
    [orderedDesc, dashboardPeriod],
  );
  const dashboardBillsAsc = useMemo(
    () => [...dashboardBillsDesc].reverse(),
    [dashboardBillsDesc],
  );

  const historyBills = useMemo(() => {
    const byPeriod = filterCondoByPeriod(orderedDesc, historyPeriod);
    return byPeriod.filter((bill) =>
      statusFilter === "all"
        ? true
        : statusFilter === "paid"
          ? Boolean(bill.paidDate)
          : !bill.paidDate,
    );
  }, [orderedDesc, historyPeriod, statusFilter]);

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
    setPayMode(existing.mode || "");
    setInstallments(normalizeInstallments(existing.mode, existing.installments));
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
    const safeMode = payMode.trim();
    const safeInstallments = normalizeInstallments(safeMode, installments);
    await db.put("condoBills", {
      ...(current ? { id: current.id } : {}),
      month,
      dueDate,
      ...(resolvedPaidDate ? { paidDate: resolvedPaidDate } : {}),
      ...(safeMode ? { mode: safeMode } : {}),
      ...(safeInstallments !== undefined ? { installments: safeInstallments } : {}),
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
    setPayMode("");
    setInstallments(undefined);
    await refresh();
    notify(`Cobrança do condomínio de ${brMonth(month)} salva (${brl(values.reduce((a, b) => a + b, 0))}).`);
  };

  const togglePaid = async (bill: CondoBill) => {
    const { id, paidDate: existingPaid, ...rest } = bill;
    await db.put("condoBills", {
      id,
      ...rest,
      ...(existingPaid ? {} : { paidDate: getTodayIso() }),
    });
    await refresh();
    notify(existingPaid ? "Pagamento marcado como em aberto." : "Condomínio marcado como pago.");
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
          <PaymentMethodField
            mode={payMode}
            installments={installments}
            onChangeMode={setPayMode}
            onChangeInstallments={setInstallments}
            amount={previewTotal}
            optional
          />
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
    const periodFilteredForReport = filterCondoByPeriod(orderedDesc, historyPeriod);
    return (
      <section className="history-page">
        <div className="title-row">
          <div>
            <h1>Histórico do Condomínio</h1>
            <p>
              {historyBills.length}{" "}
              {historyBills.length === 1 ? "cobrança exibida" : "cobranças exibidas"}
            </p>
          </div>
          <div className="period-control">
            <Chips
              values={["6 meses", "1 ano", "Tudo"]}
              value={historyPeriod}
              onChange={(v) => setHistoryPeriod(v as PeriodOption)}
            />
          </div>
        </div>

        <div className="filter-strip">
          <Chips
            values={["all", "open", "paid"]}
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as "all" | "open" | "paid")}
            labels={{ all: "Todas", open: "Em aberto", paid: "Pagas" }}
          />
        </div>

        {bills.length > 0 && (
          <div className="report-bar">
            <span>Relatório ({historyPeriod})</span>
            <div className="report-bar-actions">
              <button
                type="button"
                onClick={() => {
                  printHtmlReport(
                    buildCondoReportHtml(periodFilteredForReport, historyPeriod),
                  );
                  notify("Relatório de condomínio pronto para imprimir/salvar PDF.");
                }}
              >
                Exportar PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  download(
                    `condominio_${getTodayIso()}.csv`,
                    buildCondoReportCsv(periodFilteredForReport, historyPeriod),
                    "text/csv;charset=utf-8",
                  );
                  notify("Planilha Excel (.csv) exportada.");
                }}
              >
                Excel (.csv)
              </button>
            </div>
          </div>
        )}

        {historyBills.length === 0 ? (
          <Empty
            icon={<ControlIcon name="condo" size={34} />}
            title="Nenhuma cobrança encontrada."
            text={
              bills.length === 0
                ? "As cobranças mensais do condomínio aparecerão aqui."
                : "Ajuste os filtros de período ou status para visualizar outras cobranças."
            }
            actionLabel={bills.length === 0 && onNavigate ? "Registrar cobrança" : undefined}
            onAction={bills.length === 0 && onNavigate ? () => onNavigate("add") : undefined}
          />
        ) : (
          <div className="list">
            {historyBills.map((bill) => {
              const rowKey = String(bill.id ?? bill.month);
              return (
                <CondoBillRow
                  key={rowKey}
                  bill={bill}
                  isExpanded={expandedKey === rowKey}
                  onToggleExpand={() =>
                    setExpandedKey(expandedKey === rowKey ? null : rowKey)
                  }
                  onTogglePaid={togglePaid}
                  onEdit={setEditingBill}
                />
              );
            })}
          </div>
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
  const current =
    orderedDesc.find((bill) => bill.month === currentMonth) ?? orderedDesc[0];
  const allCondoSlices = expandMonthlyInstallments(orderedDesc, (bill) => ({
    month: bill.month,
    amount: getBillTotal(bill),
    mode: bill.mode,
    installments: bill.installments,
  }));
  const condoStartMonth =
    dashboardPeriod === "Tudo"
      ? ""
      : shiftPaymentMonthKey(
          currentMonth,
          -(dashboardPeriod === "6 meses" ? 5 : 11),
        );
  const periodCondoSlices = allCondoSlices.filter((s) =>
    dashboardPeriod === "Tudo"
      ? true
      : s.month >= condoStartMonth && s.month <= currentMonth,
  );
  const condoMonthMap = new Map<string, number>();
  for (const slice of periodCondoSlices) {
    condoMonthMap.set(
      slice.month,
      (condoMonthMap.get(slice.month) ?? 0) + slice.amount,
    );
  }
  const periodTotal = periodCondoSlices.reduce((sum, s) => sum + s.amount, 0);
  const avgTotal =
    condoMonthMap.size > 0 ? periodTotal / condoMonthMap.size : 0;
  const openCount = dashboardBillsDesc.filter((bill) => !bill.paidDate).length;

  const hasInstallmentCondo = orderedDesc.some(
    (b) => typeof b.installments === "number" && b.installments > 1,
  );
  const chartPoints = hasInstallmentCondo
    ? Array.from(condoMonthMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([ym, total]) => ({
          key: ym,
          label: shortMonthLabel(ym),
          value: total,
          sublabel: brMonth(ym),
        }))
    : dashboardBillsAsc.map((bill) => {
        const hall = getPartyHallTotal(bill);
        const parts = [
          `Taxa ${brl(bill.condominiumFee)}`,
          bill.extraFee > 0 ? `Extra ${brl(bill.extraFee)}` : null,
          hall > 0 ? `Salão ${brl(hall)}` : null,
        ].filter(Boolean);
        return {
          key: String(bill.id ?? bill.month),
          label: shortMonthLabel(bill.month),
          value: getBillTotal(bill),
          sublabel: parts.join(" · "),
        };
      });

  const periodBreakdown = buildCondoBreakdown(dashboardBillsDesc);
  const lastBreakdown = current ? buildCondoBreakdown([current]) : null;
  const activeBreakdown =
    breakdownScope === "last" && lastBreakdown ? lastBreakdown : periodBreakdown;

  const partyHallEntries = dashboardBillsDesc.flatMap((bill) =>
    getPartyHallUsages(bill).map((usage, idx) => ({
      key: `hall-${bill.id}-${idx}`,
      month: bill.month,
      date: usage.date,
      fee: usage.fee,
    })),
  );
  const partyHallTotal = partyHallEntries.reduce(
    (sum, entry) => sum + entry.fee,
    0,
  );

  return (
    <section className="dashboard fixed-page">
      <div className="title-row">
        <div>
          <h1>Condomínio</h1>
          <p>Taxa mensal, taxa extra, salão de festas, esgoto e fundo de reserva</p>
        </div>
        <div className="period-control">
          <Chips
            values={["6 meses", "1 ano", "Tudo"]}
            value={dashboardPeriod}
            onChange={(v) => setDashboardPeriod(v as PeriodOption)}
          />
        </div>
      </div>

      {orderedDesc.length === 0 ? (
        <Empty
          icon={<ControlIcon name="condo" size={34} />}
          title="Nenhuma cobrança cadastrada."
          text="Registre a composição mensal do condomínio para acompanhar taxas, salão de festas, esgoto e fundo de reserva."
          actionLabel={onNavigate ? "Registrar cobrança" : undefined}
          onAction={onNavigate ? () => onNavigate("add") : undefined}
        />
      ) : (
        <>
          <div className="carbon-kpi-strip">
            <article className="carbon-kpi-tile carbon-kpi-primary">
              <span className="eyebrow">
                {current?.month === currentMonth
                  ? `MÊS ATUAL · ${brMonth(current.month)}`
                  : `ÚLTIMA COBRANÇA · ${brMonth(current.month)}`}
              </span>
              <strong>
                <CountUpValue value={getBillTotal(current)} format={brl} />
              </strong>
              <small>
                {current.paidDate
                  ? `Pago em ${brDate(current.paidDate)}`
                  : `Vence em ${brDate(current.dueDate)}`}
              </small>
            </article>

            <article className="carbon-kpi-tile">
              <span className="eyebrow">MÉDIA MENSAL · {dashboardPeriod}</span>
              <strong>
                {dashboardBillsDesc.length > 0 ? (
                  <CountUpValue value={avgTotal} format={brl} />
                ) : (
                  "—"
                )}
              </strong>
              <small>
                {dashboardBillsDesc.length}{" "}
                {dashboardBillsDesc.length === 1
                  ? "mês no período"
                  : "meses no período"}
              </small>
            </article>

            <article className="carbon-kpi-tile">
              <span className="eyebrow">EM ABERTO</span>
              <strong className={openCount > 0 ? "text-warn" : "text-good"}>
                {openCount}
              </strong>
              <small>
                {openCount === 0
                  ? "Todas quitadas no período"
                  : `${openCount} ${openCount === 1 ? "cobrança pendente" : "cobranças pendentes"}`}
              </small>
            </article>
          </div>

          <TrendLineChart
            title="Evolução mensal do condomínio"
            subtitle={`${dashboardPeriod} · toque em um mês para ver o resumo`}
            points={chartPoints}
            formatValue={brl}
            gradientId="condoTrendGrad"
            emptyText="Nenhuma cobrança neste período. Selecione 1 ano ou Tudo."
          />

          {activeBreakdown.items.length > 0 && (
            <article className="stats-card energy-breakdown-card">
              <div className="stats-head">
                <div>
                  <h2>Composição das cobranças</h2>
                  <p className="energy-breakdown-sub">
                    {breakdownScope === "last" && current
                      ? `Ref. ${brMonth(current.month)} · ${brl(activeBreakdown.totalAmount)}`
                      : `${activeBreakdown.billCount} ${activeBreakdown.billCount === 1 ? "cobrança" : "cobranças"} (${dashboardPeriod}) · ${brl(activeBreakdown.totalAmount)}`}
                  </p>
                </div>
                {lastBreakdown && dashboardBillsDesc.length > 1 && (
                  <Chips
                    values={["period", "last"]}
                    value={breakdownScope}
                    onChange={(v) => setBreakdownScope(v as "period" | "last")}
                    labels={{ period: dashboardPeriod, last: "Última" }}
                  />
                )}
              </div>

              <div className="breakdown-list">
                {activeBreakdown.items.map((item) => (
                  <div className="breakdown-row" key={item.key}>
                    <div className="breakdown-row-head">
                      <span>{item.label}</span>
                      <b>
                        {brl(item.amount)}{" "}
                        <small>({fmtDecimal(item.percent, 1)}%)</small>
                      </b>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, Math.max(2, item.percent))}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </article>
          )}

          {partyHallEntries.length > 0 && (
            <article className="stats-card condo-party-card">
              <div className="stats-head condo-party-head">
                <div>
                  <h2>Uso do Salão de Festas</h2>
                  <span className="chart-period">
                    {partyHallEntries.length}{" "}
                    {partyHallEntries.length === 1
                      ? "uso registrado"
                      : "usos registrados"}{" "}
                    ({dashboardPeriod})
                  </span>
                </div>
                <strong>{brl(partyHallTotal)}</strong>
              </div>
              <div className="condo-party-list">
                {partyHallEntries.map((entry) => (
                  <div className="condo-party-item" key={entry.key}>
                    <div>
                      <strong>
                        {entry.date
                          ? brDate(entry.date)
                          : `Ref. ${brMonth(entry.month)}`}
                      </strong>
                      <span>Cobrança de {brMonth(entry.month)}</span>
                    </div>
                    <b>{brl(entry.fee)}</b>
                  </div>
                ))}
              </div>
            </article>
          )}

          <div className="list condo-recent-list">
            {orderedDesc.slice(0, 4).map((bill) => {
              const rowKey = `dash-${bill.id ?? bill.month}`;
              return (
                <CondoBillRow
                  key={rowKey}
                  bill={bill}
                  isExpanded={expandedKey === rowKey}
                  onToggleExpand={() =>
                    setExpandedKey(expandedKey === rowKey ? null : rowKey)
                  }
                  onTogglePaid={togglePaid}
                  onEdit={setEditingBill}
                />
              );
            })}
          </div>
        </>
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

function CondoBillRow({
  bill,
  isExpanded,
  onToggleExpand,
  onTogglePaid,
  onEdit,
}: {
  bill: CondoBill;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onTogglePaid: (bill: CondoBill) => void;
  onEdit: (bill: CondoBill) => void;
}) {
  const hallUsages = getPartyHallUsages(bill);
  const total = getBillTotal(bill);
  const pct = (value: number) =>
    total > 0 ? fmtDecimal((value / total) * 100, 1) : "0,0";

  return (
    <article
      className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}
    >
      <div className="energy-row-header">
        <div className="row-main">
          <div className="row-title-line">
            <strong>Ref. {brMonth(bill.month)}</strong>
            <span
              className={`status-pill ${bill.paidDate ? "status-paid" : "status-open"}`}
            >
              {bill.paidDate ? "Paga" : "Aberta"}
            </span>
            {hallUsages.length > 0 && (
              <span className="status-pill condo-party-pill">
                Salão{hallUsages.length > 1 ? ` (${hallUsages.length}×)` : ""}
              </span>
            )}
          </div>
          <span>
            Venc. {brDate(bill.dueDate)}
            {bill.paidDate ? ` · Pago em ${brDate(bill.paidDate)}` : ""}
            {bill.mode
              ? ` · ${formatPaymentLabel(bill.mode, bill.installments)}`
              : ""}
            {bill.extraFee > 0 ? ` · ${bill.extraDescription || "Taxa extra"}` : ""}
          </span>
        </div>
        <div className="row-right">
          <b>{brl(total)}</b>
          <div className="row-actions">
            <button
              type="button"
              className="mini-btn"
              onClick={onToggleExpand}
              title={isExpanded ? "Ocultar detalhes" : "Ver composição"}
              aria-expanded={isExpanded}
              aria-label={`Detalhes da cobrança ${brMonth(bill.month)}`}
            >
              {isExpanded ? "▴" : "▾"}
            </button>
            <button
              type="button"
              className="mini-btn"
              onClick={() => onTogglePaid(bill)}
              title={
                bill.paidDate ? "Reabrir (marcar em aberto)" : "Marcar como paga"
              }
              aria-label={
                bill.paidDate
                  ? `Reabrir cobrança ${brMonth(bill.month)}`
                  : `Marcar cobrança ${brMonth(bill.month)} como paga`
              }
            >
              {bill.paidDate ? "↺" : "✓"}
            </button>
            <button
              type="button"
              className="mini-btn"
              onClick={() => onEdit(bill)}
              title="Editar cobrança"
              aria-label={`Editar cobrança ${brMonth(bill.month)}`}
            >
              ✎
            </button>
          </div>
        </div>
      </div>

      {isExpanded && (
        <div className="energy-row-detail">
          <div className="energy-detail-meta">
            <span>
              Vencimento: <b>{brDate(bill.dueDate)}</b>
            </span>
            <span>
              Situação:{" "}
              <b>
                {bill.paidDate ? `Paga em ${brDate(bill.paidDate)}` : "Em aberto"}
              </b>
            </span>
            {bill.mode && (
              <span>
                Pagamento:{" "}
                <b>
                  {formatPaymentDetail(bill.mode, bill.installments, total)}
                </b>
              </span>
            )}
            {hallUsages.length > 0 && (
              <span>
                Salão de Festas:{" "}
                <b>
                  {hallUsages.length}{" "}
                  {hallUsages.length === 1 ? "reserva" : "reservas"}
                </b>
              </span>
            )}
          </div>

          <div className="energy-detail-breakdown">
            <div className="energy-detail-line">
              <span>Taxa de Condomínio</span>
              <b>
                {brl(bill.condominiumFee)} <small>({pct(bill.condominiumFee)}%)</small>
              </b>
            </div>
            {bill.extraFee > 0 && (
              <div className="energy-detail-line">
                <span>{bill.extraDescription || "Taxa Extra"}</span>
                <b>
                  {brl(bill.extraFee)} <small>({pct(bill.extraFee)}%)</small>
                </b>
              </div>
            )}
            {hallUsages.map((usage, idx) => (
              <div className="energy-detail-line" key={`usage-${idx}`}>
                <span>
                  Uso do Salão de Festas
                  {usage.date ? ` (${brDate(usage.date)})` : ""}
                </span>
                <b>
                  {brl(usage.fee)} <small>({pct(usage.fee)}%)</small>
                </b>
              </div>
            ))}
            <div className="energy-detail-line">
              <span>Água (Taxa de Esgoto)</span>
              <b>
                {brl(bill.sewageTax)} <small>({pct(bill.sewageTax)}%)</small>
              </b>
            </div>
            <div className="energy-detail-line">
              <span>Fundo de Reserva</span>
              <b>
                {brl(bill.reserveFund)} <small>({pct(bill.reserveFund)}%)</small>
              </b>
            </div>
          </div>
        </div>
      )}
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
  const [payMode, setPayMode] = useState(bill.mode || "");
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(bill.mode, bill.installments),
  );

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
        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={previewTotal}
          optional
        />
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
              const safeMode = payMode.trim();
              const safeInstallments = normalizeInstallments(
                safeMode,
                installments,
              );
              const nextBill: CondoBill = {
                id: bill.id,
                month,
                dueDate,
                condominiumFee: values[0],
                extraFee: values[1],
                extraDescription: extraDescription.trim(),
                sewageTax: values[3],
                reserveFund: values[4],
                ...(safeMode ? { mode: safeMode } : {}),
                ...(safeInstallments !== undefined
                  ? { installments: safeInstallments }
                  : {}),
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
