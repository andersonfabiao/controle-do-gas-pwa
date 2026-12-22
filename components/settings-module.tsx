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
  computeCurrentOdometer, DEFAULT_CAR_PROFILE, DEFAULT_CAR_REMINDER,
  evaluateCarMaintenanceReminders, type CarFuelEntry, type CarMaintenanceEntry,
  type CarReminderSettings,
} from "@/lib/car-metrics";
import { db, type AppCategory, type Theme } from "@/lib/storage";
import { brDate, iosConfirm } from "@/lib/format";

type Entry = GasEntry;
const today = () => getTodayIso();
const REMINDER_LEAD_OPTIONS = ["3", "5", "7", "10", "15"];
const WATER_REMINDER_LEAD_OPTIONS = ["1", "2", "3", "5", "7"];
const ENERGY_REMINDER_LEAD_OPTIONS = ["1", "3", "5", "7", "10"];
const CAR_REMINDER_DAY_OPTIONS = ["7", "15", "30", "60"];
const CAR_REMINDER_KM_OPTIONS = ["300", "500", "1000", "2000"];

export function Settings({
  category,
  allEntries,
  entries,
  energyBills,
  energyProfile,
  energyReminder,
  carFuels,
  carMaintenances,
  carReminder,
  setCarReminder,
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
  carReminder: CarReminderSettings;
  setCarReminder: (r: CarReminderSettings) => Promise<void>;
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
  const carOdo = useMemo(
    () => computeCurrentOdometer(carFuels, carMaintenances),
    [carFuels, carMaintenances],
  );
  const carEval = useMemo(
    () =>
      evaluateCarMaintenanceReminders(
        carMaintenances,
        carOdo,
        carReminder,
        today(),
      ),
    [carMaintenances, carOdo, carReminder],
  );

  const nextEstimatedDate = isEnergy
    ? energyNextDue
    : isCar
      ? carEval.nextAlertDate
      : isWater
        ? (waterMetrics.nextSwapEstimatedDate ?? forecast.nextEstimatedDate)
        : forecast.nextEstimatedDate;
  const activeReminderDate = isEnergy
    ? energyEval.reminderDate
    : isCar
      ? carEval.nextAlertDate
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
          <h2 className="section-title">LEMBRETES DE MANUTENÇÃO (AUTOMÓVEL)</h2>
          <article className="panel reminder-settings">
            <div className="setting">
              <div>
                <strong>Alertas de revisão e vencimentos</strong>
                <span>Avisa por data ou quilometragem antes da próxima manutenção</span>
              </div>
              <Chips
                values={["on", "off"]}
                value={carReminder.enabled ? "on" : "off"}
                onChange={(v) =>
                  setCarReminder({ ...carReminder, enabled: v === "on" })
                }
                labels={{ on: "Ativado", off: "Desativado" }}
              />
            </div>

            {carReminder.enabled && (
              <>
                <div className="setting">
                  <div>
                    <strong>Antecedência por data</strong>
                    <span>Dias antes da próxima data cadastrada</span>
                  </div>
                  <Chips
                    values={CAR_REMINDER_DAY_OPTIONS}
                    value={String(carReminder.leadDays)}
                    onChange={(v) =>
                      setCarReminder({ ...carReminder, leadDays: Number(v) })
                    }
                    labels={{ "7": "7d", "15": "15d", "30": "30d", "60": "60d" }}
                  />
                </div>

                <div className="setting">
                  <div>
                    <strong>Antecedência por quilometragem</strong>
                    <span>Quilômetros antes da meta de revisão</span>
                  </div>
                  <Chips
                    variant="grid"
                    values={CAR_REMINDER_KM_OPTIONS}
                    value={String(carReminder.leadKm)}
                    onChange={(v) =>
                      setCarReminder({ ...carReminder, leadKm: Number(v) })
                    }
                    labels={{
                      "300": "300 km",
                      "500": "500 km",
                      "1000": "1.000 km",
                      "2000": "2.000 km",
                    }}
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
                    {nextEstimatedDate
                      ? `Próxima data agendada de manutenção: ${brDate(nextEstimatedDate)}. `
                      : "Informe a próxima data ou km ao cadastrar uma manutenção para ativar alertas automáticos. "}
                    Adicione ao calendário (.ics) para receber alertas mesmo com o app fechado.
                  </small>
                </div>
              </>
            )}
          </article>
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

