import { PAYMENT_MODES } from "@/lib/payment";

export const MODES: string[] = [...PAYMENT_MODES];

export {
  CREDIT_CARD_MODE,
  CREDIT_INSTALLMENT_PRESETS,
  formatPaymentDetail,
  formatPaymentLabel,
  isCreditCardMode,
  MAX_INSTALLMENTS,
  normalizeInstallments,
  normalizePaymentMode,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_ORDER,
  PAYMENT_MODES,
  resolvePaymentMethodKey,
  type PaymentMethodKey,
} from "@/lib/payment";

export const BASE_PATH = "/controle-do-gas-pwa";

export const brl = (n: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(n);

export const fmtDecimal = (n: number, digits = 2) =>
  n.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const fmtInt = (n: number) =>
  Math.round(n).toLocaleString("pt-BR");

export const brDate = (iso: string) =>
  iso ? iso.split("-").reverse().join("/") : "";

export const shortBrDate = (iso: string) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
};

export const brMonth = (ym: string) => {
  if (!ym || !ym.includes("-")) return "";
  const [y, m] = ym.split("-");
  return `${m}/${y}`;
};

export const shortMonthLabel = (ym: string) => {
  if (!ym || !ym.includes("-")) return "";
  const months = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ];
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  return `${months[idx] ?? m}/${y.slice(2)}`;
};

export const fullMonthLabel = (ym: string) => {
  if (!ym || !ym.includes("-")) return "";
  const months = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  return `${months[idx] ?? m} ${y}`;
};

export const download = (name: string, text: string, type: string) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
};

export const printHtmlReport = (html: string) => {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.srcdoc = html;
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1500);
    }
  };
  document.body.appendChild(iframe);
};

export const iosConfirm = (message: string, destructive = false) =>
  new Promise<boolean>((resolve) => {
    const sheet = document.createElement("div");
    sheet.className = "modal confirm-sheet";

    const card = document.createElement("article");
    const title = document.createElement("h2");
    const actions = document.createElement("div");

    title.textContent = message;
    actions.className = "actions";

    const cancel = document.createElement("button");
    const confirmButton = document.createElement("button");
    cancel.textContent = "Cancelar";
    confirmButton.textContent = "Confirmar";
    if (destructive) confirmButton.className = "danger";

    const finish = (result: boolean) => {
      sheet.remove();
      resolve(result);
    };

    cancel.onclick = () => finish(false);
    confirmButton.onclick = () => finish(true);
    sheet.onclick = (e) => {
      if (e.target === sheet) finish(false);
    };

    actions.append(cancel, confirmButton);
    card.append(title, actions);
    sheet.append(card);
    document.body.append(sheet);
    confirmButton.focus();
  });
