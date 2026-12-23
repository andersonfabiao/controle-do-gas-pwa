"use client";

import { useMemo, useState, type ComponentType, type RefObject } from "react";
import { Chips } from "@/components/ui-primitives";
import {
  computeGasForecast, createDefaultWaterJugs, evaluateReminder, filterEntriesByCategory, getTodayIso,
  type GasEntry, type PeriodOption, type ReminderEvaluation, type ReminderSettings,
  type SupplyCategory, type WaterConsumptionMetrics,
} from "@/lib/gas-metrics";
import {
  DEFAULT_ENERGY_PROFILE, DEFAULT_ENERGY_REMINDER, estimateNextEnergyDueDate,
  evaluateEnergyReminder, type EnergyBill, type EnergyProfile, type EnergyReminderSettings,
} from "@/lib/energy-metrics";
import {
  DEFAULT_CAR_PROFILE, DEFAULT_CAR_REMINDER, sanitizeAndSortCarFuels,
  type CarFuelEntry, type CarMaintenanceEntry, type CarProfile,
} from "@/lib/car-metrics";
import { db, type AppCategory, type Theme } from "@/lib/storage";
import { brDate, brl, fmtDecimal, iosConfirm } from "@/lib/format";

type Entry = GasEntry;
const today = () => getTodayIso();
const REMINDER_LEAD_OPTIONS = ["3", "5", "7", "10", "15"];
const WATER_REMINDER_LEAD_OPTIONS = ["1", "2", "3", "5", "7"];
const ENERGY_REMINDER_LEAD_OPTIONS = ["1", "3", "5", "7", "10"];

export function Settings({
  category,
  allEntries,
  entries,
  energyBills,
  energyProfile,
  energyReminder,
  carFuels,
  carMaintenances,
  carProfile,
  setCarProfile,
  condoCount,
  subscriptionCount,
  healthCount,
  waterMetrics,
  waterReminderEval,
  theme,
  setTheme,
  reminder,
  setReminder,
  onDownloadCalendar,
  onExportCsv,
  onExportPdf,
  exportJson,
  importRef,
  onResetAllState,
  notify,
  refresh,
  ThemeSlider,
  BrandIcon,
}: {
  category: AppCategory;
  allEntries: Entry[];
  entries: Entry[];
  energyBills: EnergyBill[];
  energyProfile: EnergyProfile;
  energyReminder: EnergyReminderSettings;
  carFuels: CarFuelEntry[];
  carMaintenances: CarMaintenanceEntry[];
  carProfile: CarProfile;
  setCarProfile: (p: CarProfile) => Promise<void>;
  condoCount: number;
  subscriptionCount: number;
  healthCount: number;
  waterMetrics: WaterConsumptionMetrics;
  waterReminderEval: ReminderEvaluation;
  theme: Theme;
  setTheme: (t: Theme) => void;
  reminder: ReminderSettings;
  setReminder: (r: ReminderSettings) => Promise<void>;
  onDownloadCalendar: () => void;
  onExportCsv: (period: PeriodOption) => void;
  onExportPdf: (period: PeriodOption) => void;
  exportJson: () => void;
  importRef: RefObject<HTMLInputElement | null>;
  onResetAllState: () => void;
  notify: (s: string, e?: boolean) => void;
  refresh: () => Promise<void>;
  ThemeSlider: ComponentType<{ value: Theme; onChange: (theme: Theme) => void }>;
  BrandIcon: ComponentType<{ size?: number }>; 
}) {
  const isWater = category === "water";
  const isEnergy = category === "energy";
  const isCar = category === "car";
  const isOverview = category === "overview";
  const isRecurringModule = category === "condo" || category === "subscriptions" || category === "health";
  const supplyCategory: SupplyCategory = isWater ? "water" : "gas";
  const [reportPeriod, setReportPeriod] = useState<PeriodOption>("1 ano");
  const [boardKmInput, setBoardKmInput] = useState<string>(
    carProfile.boardKmPerLiter
      ? fmtDecimal(carProfile.boardKmPerLiter, 1)
      : "",
  );
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported",
  );

  const forecast = useMemo(() => computeGasForecast(entries, today()), [entries]);
  const gasReminderEval = useMemo(
    () => evaluateReminder(forecast, reminder, supplyCategory),
    [forecast, reminder, supplyCategory],
  );
  const energyNextDue = useMemo(
    () => estimateNextEnergyDueDate(energyBills, energyProfile, today()),
    [energyBills, energyProfile],
  );
  const energyEval = useMemo(
    () =>
      evaluateEnergyReminder(energyBills, energyProfile, energyReminder, today()),
    [energyBills, energyProfile, energyReminder],
  );
  const lastFuelPrice = useMemo(() => {
    const sorted = sanitizeAndSortCarFuels(carFuels);
    return sorted.length > 0 ? sorted[sorted.length - 1].pricePerLiter : null;
  }, [carFuels]);

  const parsedBoardKm = Number(boardKmInput.replace(",", "."));
  const previewBoardCostPerKm =
    Number.isFinite(parsedBoardKm) &&
    parsedBoardKm > 0 &&
    lastFuelPrice !== null &&
    lastFuelPrice > 0
      ? lastFuelPrice / parsedBoardKm
      : null;

  const saveBoardComputer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = boardKmInput.trim();
    if (!cleaned) {
      await setCarProfile({
        ...carProfile,
        boardKmPerLiter: null,
        boardUpdatedAt: null,
      });
      notify("Consumo do computador de bordo removido.");
      return;
    }
    const val = Number(cleaned.replace(",", "."));
    if (!Number.isFinite(val) || val <= 0 || val > 100) {
      notify("Informe um consumo válido em km/L (ex.: 11,5).", true);
      return;
    }
    const rounded = Number(val.toFixed(2));
    await setCarProfile({
      ...carProfile,
      boardKmPerLiter: rounded,
      boardUpdatedAt: today(),
    });
    setBoardKmInput(fmtDecimal(rounded, 1));
    notify(`Computador de bordo atualizado (${fmtDecimal(rounded, 1)} km/L).`);
  };

  const nextEstimatedDate = isEnergy
    ? energyNextDue
    : isWater
      ? (waterMetrics.nextSwapEstimatedDate ?? forecast.nextEstimatedDate)
      : forecast.nextEstimatedDate;
  const activeReminderDate = isEnergy
    ? energyEval.reminderDate
    : isWater
      ? (waterReminderEval.reminderDate ?? gasReminderEval.reminderDate)
      : gasReminderEval.reminderDate;

  const gasCount = useMemo(
    () => filterEntriesByCategory(allEntries, "gas").length,
    [allEntries],
  );
  const waterCount = useMemo(
    () => filterEntriesByCategory(allEntries, "water").length,
    [allEntries],
  );

  const leadOptions = isEnergy
    ? ENERGY_REMINDER_LEAD_OPTIONS
    : isWater
      ? WATER_REMINDER_LEAD_OPTIONS
      : REMINDER_LEAD_OPTIONS;
  const leadLabels: Record<string, string> = isEnergy
    ? { "1": "1d", "3": "3d", "5": "5d", "7": "7d", "10": "10d" }
    : isWater
      ? { "1": "1d", "2": "2d", "3": "3d", "5": "5d", "7": "7d" }
      : { "3": "3d", "5": "5d", "7": "7d", "10": "10d", "15": "15d" };

  const reportCategoryLabel: Record<AppCategory, string> = {
    overview: "CONSOLIDADO CASA + CARRO",
    gas: "GÁS",
    water: "ÁGUA 20L",
    energy: "ENERGIA",
    car: "AUTOMÓVEL",
    condo: "CONDOMÍNIO",
    subscriptions: "ASSINATURAS",
    health: "SAÚDE",
  };

  const requestNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return notify(
        "Este navegador não suporta notificações. Use o lembrete de calendário (.ics).",
        true,
      );
    }
    const result = await Notification.requestPermission();
    setNotifPerm(result);
    if (result === "granted") {
      notify("Notificações ativadas para quando o aplicativo for aberto.");
    } else {
      notify("Permissão de notificação não concedida.", true);
    }
  };

  const clear = async () => {
    const confirmed = await iosConfirm(
      "Apagar permanentemente todas as compras, trocas de água, contas de energia, abastecimentos, manutenções e fornecedores deste aparelho?",
      true,
    );
    if (!confirmed) return;

    await db.replace(
      [],
      [],
      {
        waterJugs: createDefaultWaterJugs(),
        waterSwaps: [],
        energyProfile: { ...DEFAULT_ENERGY_PROFILE },
        carProfile: { ...DEFAULT_CAR_PROFILE },
        energyReminder: { ...DEFAULT_ENERGY_REMINDER },
        carReminder: { ...DEFAULT_CAR_REMINDER },
      },
      { energyBills: [], carFuels: [], carMaintenances: [], fixedItems: [], fixedPayments: [], condoBills: [], healthBills: [] },
    );
    onResetAllState();
    await refresh();
    notify("Todos os dados foram removidos.");
  };

  return (
    <section>
      <h1>Ajustes</h1>
      <p>Preferências, lembretes, relatórios e seus dados</p>

      <h2 className="section-title">APARÊNCIA</h2>
      <article className="panel setting">
        <div>
          <strong>Tema</strong>
          <span>Aparência do aplicativo</span>
        </div>
        <ThemeSlider value={theme} onChange={setTheme} />
      </article>

      {isRecurringModule ? null : isCar ? (
        <>
          <h2 className="section-title">COMPUTADOR DE BORDO (AUTOMÓVEL)</h2>
          <form
            className="panel reminder-settings car-board-settings"
            onSubmit={saveBoardComputer}
          >
            <div className="setting car-board-row">
              <div>
                <strong>Consumo médio no painel (km/L)</strong>
                <span>
                  Usado no painel do veículo para exibir consumo médio e custo
                  estimado por km
                </span>
              </div>
              <div className="car-board-input-group">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Consumo médio do computador de bordo em km/L"
                  placeholder="Ex.: 11,5"
                  value={boardKmInput}
                  onChange={(e) =>
                    setBoardKmInput(e.target.value.replace(/[^0-9,.]/g, ""))
                  }
                />
                <span className="car-board-unit">km/L</span>
              </div>
            </div>

            <div className="car-board-footer">
              <div className="car-board-meta">
                {previewBoardCostPerKm !== null ? (
                  <small>
                    Custo estimado por km:{" "}
                    <b>{brl(previewBoardCostPerKm)}/km</b> (com último
                    abastecimento de {brl(lastFuelPrice!)}/L)
                  </small>
                ) : (
                  <small>
                    Informe o consumo exibido no painel do carro (ex.: 11,5
                    km/L). Quando houver 2 tanques cheios, o app também mostra o
                    consumo medido na bomba.
                  </small>
                )}
                {carProfile.boardUpdatedAt && (
                  <small>
                    Última atualização em {brDate(carProfile.boardUpdatedAt)}.
                  </small>
                )}
              </div>
              <div className="car-board-actions">
                {carProfile.boardKmPerLiter ? (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={async () => {
                      setBoardKmInput("");
                      await setCarProfile({
                        ...carProfile,
                        boardKmPerLiter: null,
                        boardUpdatedAt: null,
                      });
                      notify("Consumo do computador de bordo removido.");
                    }}
                  >
                    Limpar
                  </button>
                ) : null}
                <button type="submit" className="primary car-board-save-btn">
                  Salvar
                </button>
              </div>
            </div>
          </form>
        </>
      ) : (
        <>
          <h2 className="section-title">
            {isEnergy
              ? "LEMBRETES DE VENCIMENTO (ENERGIA)"
              : isOverview
                ? "LEMBRETES DE REPOSIÇÃO (GÁS)"
                : `LEMBRETES DE REPOSIÇÃO (${isWater ? "ÁGUA 20L" : "GÁS"})`}
          </h2>
          <article className="panel reminder-settings">
            <div className="setting">
              <div>
                <strong>
                  {isEnergy
                    ? "Lembrete de vencimento da fatura"
                    : "Lembrete antes da previsão"}
                </strong>
                <span>
                  {isEnergy
                    ? "Avisa quando a conta de energia estiver próxima do vencimento"
                    : isWater
                      ? "Avisa no aplicativo quando a água 20L estiver perto do fim"
                      : "Avisa no aplicativo quando o botijão estiver perto do fim"}
                </span>
              </div>
              <Chips
                values={["on", "off"]}
                value={reminder.enabled ? "on" : "off"}
                onChange={(v) =>
                  setReminder({ ...reminder, enabled: v === "on" })
                }
                labels={{ on: "Ativado", off: "Desativado" }}
              />
            </div>

            {reminder.enabled && (
              <>
                <div className="setting">
                  <div>
                    <strong>Antecedência do aviso</strong>
                    <span>
                      {isEnergy
                        ? "Quantos dias antes do vencimento"
                        : "Quantos dias antes da data estimada"}
                    </span>
                  </div>
                  <Chips
                    values={leadOptions}
                    value={String(reminder.leadDays)}
                    onChange={(v) =>
                      setReminder({ ...reminder, leadDays: Number(v) })
                    }
                    labels={leadLabels}
                  />
                </div>

                <div className="reminder-platform-box">
                  <div className="reminder-platform-actions">
                    <button
                      type="button"
                      className="secondary-btn"
                      disabled={!nextEstimatedDate}
                      onClick={onDownloadCalendar}
                    >
                      Adicionar ao calendário (.ics)
                    </button>
                    {notifPerm !== "unsupported" && notifPerm !== "granted" && (
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={requestNotifications}
                      >
                        Autorizar notificação do navegador
                      </button>
                    )}
                  </div>
                  <small>
                    {nextEstimatedDate && activeReminderDate
                      ? `Próximo lembrete previsto: ${brDate(activeReminderDate)} (previsão em ${brDate(nextEstimatedDate)}). `
                      : isEnergy
                        ? "Registre faturas ou configure o dia de vencimento na aba Concessionária. "
                        : isWater
                          ? "Registre trocas ou compras em pelo menos 2 datas para calcular o próximo lembrete. "
                          : "Registre compras em pelo menos 2 datas para calcular o próximo lembrete. "}
                    Em PWAs locais sem servidor, alertas com o app fechado funcionam adicionando o evento (.ics) ao calendário do celular.
                    {notifPerm === "granted" &&
                      " Notificações do navegador estão autorizadas ao abrir o app."}
                  </small>
                </div>
              </>
            )}
          </article>
        </>
      )}

      <h2 className="section-title">
        RELATÓRIOS ({isRecurringModule ? "CONSOLIDADO CASA + CARRO" : reportCategoryLabel[category]})
      </h2>
      <article className="panel report-settings">
        <div className="setting">
          <div>
            <strong>Período do relatório</strong>
            <span>Filtra lançamentos e estatísticas do módulo ativo</span>
          </div>
          <Chips
            values={["6 meses", "1 ano", "Tudo"]}
            value={reportPeriod}
            onChange={(v) => setReportPeriod(v as PeriodOption)}
          />
        </div>
        <div className="settings-grid">
          <button
            type="button"
            className="setting-button"
            onClick={() => onExportPdf(reportPeriod)}
          >
            <b>
              <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                <path d="M14 2v6h6M8 13h8M8 17h5" />
              </svg>
            </b>
            <div>
              <strong>Exportar relatório PDF</strong>
              <span>Pronto para imprimir ou salvar em PDF</span>
            </div>
          </button>

          <button
            type="button"
            className="setting-button"
            onClick={() => onExportCsv(reportPeriod)}
          >
            <b>
              <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M3 10h18M9 4v16" />
              </svg>
            </b>
            <div>
              <strong>Exportar planilha Excel (.csv)</strong>
              <span>Compatível com Excel e planilhas</span>
            </div>
          </button>
        </div>
      </article>

      <h2 className="section-title">BACKUP COMPLETO</h2>
      <div className="settings-grid">
        <button type="button" className="setting-button" onClick={exportJson}>
          <b>↓</b>
          <div>
            <strong>Salvar backup JSON</strong>
            <span>
              {`${gasCount} gás · ${waterCount} água · ${energyBills.length} energia · ${carFuels.length} abast. · ${carMaintenances.length} manut. · ${condoCount} cond. · ${subscriptionCount} assin. · ${healthCount} saúde`}
            </span>
          </div>
        </button>

        <label
          htmlFor="backup-restore-input"
          className="setting-button"
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              importRef.current?.click();
            }
          }}
        >
          <b>↑</b>
          <div>
            <strong>Restaurar backup JSON</strong>
            <span>Substitui os dados deste aparelho</span>
          </div>
        </label>
      </div>

      <h2 className="section-title">SOBRE</h2>
      <article className="panel about">
        <span className="flame">
          <BrandIcon size={18} />
        </span>
        <div>
          <strong>Meus Controles</strong>
          <span>
            Casa & Carro · Gás, Água 20L, Energia, Automóvel, Condomínio, Assinaturas e Saúde · Versão 2.2.0
          </span>
        </div>
      </article>

      <button type="button" className="clear" onClick={clear}>
        Limpar todos os dados
      </button>
    </section>
  );
}

