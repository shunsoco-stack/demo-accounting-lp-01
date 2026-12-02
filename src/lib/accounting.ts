export type Language = "ja" | "en";
export type Currency = "JPY" | "USD";

export const services = [
  { id: "first-consultation", yen: 0, period: "once" },
  { id: "bookkeeping", yen: 9_900, period: "monthly" },
  { id: "monthly-review", yen: 5_500, period: "monthly" },
  { id: "document-organization", yen: 3_300, period: "monthly" },
  { id: "software-setup", yen: 22_000, period: "once" },
  { id: "closing-preparation", yen: 16_500, period: "once" },
] as const;

type Service = (typeof services)[number];
export type ServiceId = Service["id"];

export const yenPerDollar = 159;

export function yenToDollars(yen: number, increment = 1) {
  return Math.round(yen / yenPerDollar / increment) * increment;
}

const initialSystemYen = [12_000, 30_000] as const;
const monthlySystemYen = [500, 1_500] as const;

export const systemPricing = {
  initial: {
    JPY: initialSystemYen,
    USD: initialSystemYen.map((yen) => yenToDollars(yen, 5)),
  },
  monthly: {
    JPY: monthlySystemYen,
    USD: monthlySystemYen.map((yen) => yenToDollars(yen)),
  },
};

const numberFormat = new Intl.NumberFormat("en-US");
const currencySymbols = { JPY: "¥", USD: "$" };

function formatAmount(amount: number, currency: Currency) {
  return `${currencySymbols[currency]}${numberFormat.format(amount)}`;
}

export function formatMoney(yen: number, currency: Currency) {
  return formatAmount(currency === "JPY" ? yen : yenToDollars(yen), currency);
}

export function formatRange(range: readonly number[], currency: Currency) {
  return range.map((amount) => formatAmount(amount, currency)).join("–");
}

export function getServicePrice(service: Service, currency: Currency, language: Language) {
  const amount = formatMoney(service.yen, currency);

  if (service.id === "first-consultation") return amount;
  if (language === "ja") return `${service.period === "monthly" ? "月額" : "1回"} ${amount}`;

  return `${amount} / ${service.period === "monthly" ? "month" : "session"}`;
}

export const copy = {
  ja: {
    brand: "ミルラ・帳合",
    nav: {
      skip: "本文へ移動",
      home: "トップへ",
      menu: "業務・料金",
      access: "アクセス",
      contact: "初回相談を問い合わせる",
      language: "言語",
      currency: "通貨",
      yen: "円",
      dollar: "ドル",
    },
    hero: {
      category: "個人事業主・小規模事業者の会計と簿記",
      title: "帳簿を、\nひとつずつ整える。",
      description: "記帳や書類の整理、会計ソフトの設定。いま気になることを、オンラインの初回相談でお聞かせください。",
      menuLink: "業務と料金を見る",
      stats: ["初回相談・オンライン30分", "書類整理サポート", "記帳代行"],
    },
    menu: {
      title: "対応業務と料金の目安",
      description: "日々の記帳から決算前の準備まで。必要なところからご相談いただけます。表示の料金はすべて税込です。",
      tax: "税込・目安",
      exchange: "ドル表示は1米ドル＝159円で換算した目安です（2026年11月25日の参考レート）。",
      cta: "この業務を相談する",
      items: {
        "first-consultation": {
          title: "初回相談",
          detail: "オンライン30分",
          description: "いまの記帳状況をお聞きし、どこから始めるか一緒に整理します。",
        },
        bookkeeping: {
          title: "記帳代行",
          detail: "月50仕訳まで",
          description: "お預かりした取引明細や領収書をもとに、日々の取引を帳簿に記録します。",
        },
        "monthly-review": {
          title: "月次チェック",
          detail: "帳簿の見直し・質問対応",
          description: "ご自身でつけた帳簿を月ごとに見直し、気になる仕訳や入力のご質問にお答えします。",
        },
        "document-organization": {
          title: "請求書・領収書の整理サポート",
          detail: "請求書・領収書の分類",
          description: "お手元の書類を確認し、あとから探しやすい分け方や保管方法を一緒に決めます。",
        },
        "software-setup": {
          title: "会計ソフトの初期設定",
          detail: "開業時の設定",
          description: "お使いになる会計ソフトで、事業に合わせた勘定科目や基本項目を設定します。",
        },
        "closing-preparation": {
          title: "決算準備の相談",
          detail: "帳簿・資料の準備",
          description: "帳簿や資料の状況を伺い、決算に向けて揃えておきたいものを整理します。",
        },
      },
    },
    flow: {
      title: "相談の流れ",
      steps: [
        { title: "問い合わせ", description: "相談したい業務とご希望の日時をフォームに入力します。" },
        { title: "折り返しで日程調整", description: "ご希望の連絡方法で、初回相談の日程をすり合わせます。" },
        { title: "オンライン相談", description: "約30分で、いまの状況と必要なサポートをお話しします。" },
      ],
    },
    form: {
      title: "初回相談のお問い合わせ",
      description: "日程は折り返しの連絡で調整する想定です。このフォームの入力内容は送信されません。",
      selected: "選択中の業務・料金の目安",
      required: "必須",
      optional: "任意",
      name: "お名前",
      service: "相談したい業務",
      business: "事業形態",
      date: "希望日",
      time: "希望時間帯",
      contact: "連絡方法の希望",
      note: "自由記入",
      choose: "選択してください",
      submit: "問い合わせる（デモ）",
      confirmation: "これはデモです。問い合わせは送信されていません。初回相談は確定していません。",
      noScript: "デモフォームを試すにはJavaScriptを有効にしてください。",
      errors: {
        required: "この項目を入力または選択してください。",
        date: "今日以降の日付を選んでください。",
      },
      businesses: { individual: "個人事業", company: "法人", starting: "これから開業" },
      times: { morning: "午前", afternoon: "午後", evening: "夕方" },
      contacts: { email: "メール", phone: "電話", either: "どちらでも" },
    },
    access: {
      title: "アクセス",
      description: "初回相談はオンラインを中心に行う想定です。",
      fictional: "架空の事務所（実在しません）",
      areaLabel: "想定エリア",
      area: "架空の市街地。駅から徒歩圏の想定です。",
      hoursLabel: "営業時間",
      hours: "平日 10:00–18:00（デモ）",
      modeLabel: "相談方法",
      mode: "オンライン（初回30分）",
    },
    about: {
      title: "このデモLPについて",
      description: "このページは無料のデモLPです。有料で予約や顧問先管理のシステムを追加する場合の目安を掲載しています。",
      initial: "初期費用の目安",
      monthly: "月額費用の目安",
      features: "想定する機能は、相談予約・顧問先管理・書類依頼です。",
      unimplemented: "これらの機能は、この無料デモには実装していません。",
    },
    footer: {
      fictional: "架空の事務所のデモです。",
      notice: "事務所は実在しません。問い合わせは送信されず、初回相談は確定しません。",
      author: "きんじょー",
      backToTop: "ページ先頭へ",
    },
  },
  en: {
    brand: "Myrrh Choai",
    nav: {
      skip: "Skip to content",
      home: "Back to top",
      menu: "Services & fees",
      access: "Location & hours",
      contact: "Request a first consultation",
      language: "Language",
      currency: "Currency",
      yen: "¥",
      dollar: "$",
    },
    hero: {
      category: "Bookkeeping & accounting for small businesses",
      title: "Make sense of\nyour books.",
      description: "From daily entries to setting up accounting software, find the support you need and tell us where you’d like to begin.",
      menuLink: "View services and fees",
      stats: ["30-min online consultation", "Document organization", "Bookkeeping"],
    },
    menu: {
      title: "Services and estimated fees",
      description: "Choose the support you need, from day-to-day bookkeeping to preparing for year-end. All fees include tax.",
      tax: "Estimate · tax included",
      exchange: "USD estimates use a reference rate of ¥159 per US dollar as of November 25, 2026.",
      cta: "Ask about this service",
      items: {
        "first-consultation": {
          title: "First consultation",
          detail: "30 minutes online",
          description: "Tell us how you keep your books today and we’ll help you work out where to start.",
        },
        bookkeeping: {
          title: "Bookkeeping",
          detail: "Up to 50 entries per month",
          description: "Share your statements and receipts, and we’ll record your day-to-day transactions.",
        },
        "monthly-review": {
          title: "Monthly review",
          detail: "Ledger review and questions",
          description: "Share the books you keep and we’ll review them each month and answer your questions about entries.",
        },
        "document-organization": {
          title: "Invoice and receipt organization",
          detail: "Sorting invoices and receipts",
          description: "Show us what paperwork you have and we’ll work out a filing system you can use.",
        },
        "software-setup": {
          title: "Accounting software setup",
          detail: "Initial setup for new businesses",
          description: "Tell us which software you’ll use and we’ll set up basic settings and account categories for your business.",
        },
        "closing-preparation": {
          title: "Year-end preparation consultation",
          detail: "Getting records ready for year-end",
          description: "Show us which records are ready and we’ll help you list what to gather before year-end.",
        },
      },
    },
    flow: {
      title: "How the consultation works",
      steps: [
        { title: "Send an inquiry", description: "Use the form to choose a service and share your preferred date and time." },
        { title: "Arrange a date", description: "We follow up through your preferred contact method to agree on a time." },
        { title: "Meet online", description: "Spend about 30 minutes discussing your books and the support you need." },
      ],
    },
    form: {
      title: "First consultation inquiry",
      description: "In a live service, we’d follow up to arrange your consultation. This demo form does not send your details.",
      selected: "Selected service and estimated fee",
      required: "Required",
      optional: "Optional",
      name: "Your name",
      service: "Service you’d like to discuss",
      business: "Business type",
      date: "Preferred date",
      time: "Preferred time of day",
      contact: "Preferred contact method",
      note: "Additional details",
      choose: "Choose an option",
      submit: "Submit inquiry (demo)",
      confirmation: "This is a demo. Your inquiry was not sent. Your first consultation has not been confirmed.",
      noScript: "Enable JavaScript to try the demo form.",
      errors: {
        required: "Please fill in this field or choose an option.",
        date: "Please choose today or a future date.",
      },
      businesses: { individual: "Sole proprietor", company: "Company", starting: "Planning to start a business" },
      times: { morning: "Morning", afternoon: "Afternoon", evening: "Evening" },
      contacts: { email: "Email", phone: "Phone", either: "Either" },
    },
    access: {
      title: "Location and hours",
      description: "First consultations are primarily online in this demo.",
      fictional: "Fictional office with no physical location",
      areaLabel: "Illustrative area",
      area: "An imaginary city center within walking distance of a station.",
      hoursLabel: "Office hours",
      hours: "Weekdays, 10:00–18:00 (demo)",
      modeLabel: "Consultation format",
      mode: "Online (30-minute first consultation)",
    },
    about: {
      title: "About this demo LP",
      description: "This is a free demo landing page. These estimates cover adding a paid system for bookings and client management.",
      initial: "Estimated setup cost",
      monthly: "Estimated monthly cost",
      features: "Possible features include consultation booking, client management, and document requests.",
      unimplemented: "These features are not included in this free demo.",
    },
    footer: {
      fictional: "This is a demo of a fictional office.",
      notice: "The office does not exist. Inquiries are not sent and first consultations are not confirmed.",
      author: "きんじょー",
      backToTop: "Back to top",
    },
  },
};
