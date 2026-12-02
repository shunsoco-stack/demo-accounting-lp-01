"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent, type ReactNode } from "react";
import {
  copy, formatRange, getServicePrice, services, systemPricing,
  type Currency, type Language, type ServiceId,
} from "@/lib/accounting";
import { usePageMotion } from "./use-page-motion";

const languageKey = "myrrh-choai-lang";
const currencyKey = "myrrh-choai-currency";
const defaultPreferences = "ja:JPY";
const noSubscription = () => () => {};

function readPreferences() {
  let language = navigator.language.toLowerCase().startsWith("ja") ? "ja" : "en";
  let currency: Currency | undefined;
  try {
    const storedLanguage = localStorage.getItem(languageKey);
    const storedCurrency = localStorage.getItem(currencyKey);
    if (storedLanguage === "ja" || storedLanguage === "en") language = storedLanguage;
    if (storedCurrency === "JPY" || storedCurrency === "USD") currency = storedCurrency;
  } catch {
    // The locale is still available when storage is blocked.
  }
  return `${language}:${currency ?? (language === "ja" ? "JPY" : "USD")}`;
}

function localToday() {
  const today = new Date();
  return [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
}

function watchDate(callback: () => void) {
  window.addEventListener("focus", callback);
  document.addEventListener("visibilitychange", callback);
  document.addEventListener("focusin", callback);
  return () => {
    window.removeEventListener("focus", callback);
    document.removeEventListener("visibilitychange", callback);
    document.removeEventListener("focusin", callback);
  };
}

const fields = ["name", "service", "business", "date", "time", "contact"] as const;
type Field = (typeof fields)[number];
type FieldErrors = Partial<Record<Field, "required" | "date">>;
type FormCopy = (typeof copy)[Language]["form"];

function fieldId(field: Field | "note") {
  return field === "contact" ? "contact-method" : field;
}

function Arrow({ direction = "right" }: { direction?: "right" | "down" | "up" }) {
  const paths = { right: "M3 8h10m-4-4 4 4-4 4", down: "M8 3v10m-4-4 4 4 4-4", up: "M8 13V3m-4 4 4-4 4 4" };
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d={paths[direction]} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function Seal() {
  return (
    <svg className="brand-seal" aria-hidden="true" width="37" height="37" viewBox="0 0 37 37" fill="none">
      <circle cx="18.5" cy="18.5" r="17.5" stroke="currentColor" strokeWidth="1.25" />
      <path d="M11 26V11h13a2 2 0 0 1 2 2v13H11Z M15 11v15m4-10h4m-4 4h4" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LedgerArt() {
  return (
    <div className="ledger-art" aria-hidden="true">
      <div className="ledger-sheet">
        <div className="ledger-heading"><span>MYRRH CHOAI</span><span>帳合</span></div>
        <div className="ledger-lines">
          <div><span>日付</span><span>記録</span><span>照合</span></div>
          <div><span>01</span><span></span><span>✓</span></div>
          <div><span>02</span><span></span><span>✓</span></div>
          <div><span>03</span><span></span><span>·</span></div>
          <div><span>04</span><span></span><span>·</span></div>
        </div>
        <div className="ledger-seal"><span>帳</span><span>合</span></div>
        <div className="ledger-index">BOOKKEEPING LEDGER</div>
      </div>
    </div>
  );
}

function Contours() {
  return (
    <svg className="hero-contours" aria-hidden="true" viewBox="0 0 620 570" preserveAspectRatio="xMidYMid slice" fill="none">
      <defs>
        <path id="myrrh-contour" d="M42 290C37 223 104 215 132 166C156 125 148 62 232 47C307 34 328 93 366 127C404 160 487 145 519 199C560 269 474 316 471 366C468 424 489 478 412 504C337 528 307 485 257 481C212 477 142 500 102 454C71 418 110 381 89 342C75 318 44 326 42 290Z" />
      </defs>
      <g stroke="currentColor" strokeWidth="0.8">
        {[0.45, 0.53, 0.61, 0.69, 0.77, 0.85, 0.93, 1.01, 1.09, 1.17, 1.25, 1.33].map((scale) => (
          <use key={scale} href="#myrrh-contour" transform={`translate(305 276) scale(${scale}) translate(-305 -276)`} />
        ))}
      </g>
    </svg>
  );
}

function FormField({ field, text, error, wide = false, children }: {
  field: Field | "note";
  text: FormCopy;
  error?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`form-field${wide ? " field-wide" : ""}`}>
      <label htmlFor={fieldId(field)}>{text[field]} <span className={field === "note" ? "optional" : "required"}>{field === "note" ? text.optional : text.required}</span></label>
      {children}
      {error && <p className="field-error" id={`${field}-error`}>{error}</p>}
    </div>
  );
}

export function LandingPage() {
  const frameRef = useRef<HTMLDivElement>(null);
  const contactHeading = useRef<HTMLHeadingElement>(null);
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const initial = useSyncExternalStore(noSubscription, readPreferences, () => defaultPreferences);
  const [preferenceOverride, setPreferenceOverride] = useState<string>();
  const [language, currency] = (preferenceOverride ?? initial).split(":") as [Language, Currency];
  const [selected, setSelected] = useState<ServiceId | "">("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const today = useSyncExternalStore(watchDate, localToday, () => "");
  const text = copy[language];
  const chosenService = services.find(({ id }) => id === selected);
  const otherCurrency = currency === "JPY" ? "USD" : "JPY";
  const [titleStart, titleEnd] = text.hero.title.split("\n");
  const headlineServices = [services[0], services[3], services[1]];

  usePageMotion(frameRef);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  function setPreferences(nextLanguage: Language, nextCurrency: Currency) {
    setPreferenceOverride(`${nextLanguage}:${nextCurrency}`);
    try {
      localStorage.setItem(languageKey, nextLanguage);
      localStorage.setItem(currencyKey, nextCurrency);
    } catch {
      // Controls still update the current page in private contexts.
    }
  }

  function clearError(field: Field) {
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setSubmitted(false);
  }

  function goToContact(event: MouseEvent<HTMLAnchorElement>, service?: ServiceId) {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (service) {
      setSelected(service);
      clearError("service");
    }
    if (location.hash !== "#contact") history.pushState(null, "", "#contact");
    contactHeading.current?.focus({ preventScroll: true });
    document.getElementById("contact")?.scrollIntoView({ block: "start" });
  }

  function submitInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const nextErrors: FieldErrors = {};
    for (const field of fields) {
      const control = form.querySelector<HTMLInputElement | HTMLSelectElement>(`#${fieldId(field)}`);
      const value = control?.value.trim();
      if (!value) nextErrors[field] = "required";
      else if (field === "date" && value < localToday()) nextErrors.date = "date";
    }
    const firstInvalid = fields.find((field) => nextErrors[field]);
    setErrors(nextErrors);
    setSubmitted(!firstInvalid);
    if (firstInvalid) form.querySelector<HTMLElement>(`#${fieldId(firstInvalid)}`)?.focus();
  }

  function controlAttributes(field: Field) {
    return {
      id: fieldId(field),
      required: true,
      "aria-invalid": errors[field] ? true : undefined,
      "aria-describedby": errors[field] ? `${field}-error` : undefined,
    };
  }

  function fieldError(field: Field) {
    const error = errors[field];
    return error ? text.form.errors[error] : undefined;
  }

  function optionList(options: Record<string, string>) {
    return Object.entries(options).map(([value, label]) => <option value={value} key={value}>{label}</option>);
  }

  return (
    <div className="site-frame" ref={frameRef}>
      <a className="skip-link" href="#main-content">{text.nav.skip}</a>
      <header className="site-header">
        <div className="shell header-inner">
          <a className="brand" href="#top" aria-label={`${text.brand} · ${text.nav.home}`}>
            <Seal />
            <span className="brand-name">{text.brand}</span>
          </a>
          <nav className="site-nav" aria-label={language === "ja" ? "ページ内ナビゲーション" : "Page navigation"}>
            <a href="#services">{text.nav.menu}</a>
            <a href="#access">{text.nav.access}</a>
          </nav>
          <div className="header-tools">
            <div className="preferences">
              <div className="toggle-group" role="group" aria-label={text.nav.language}>
                <button type="button" data-language="ja" aria-label="日本語" aria-pressed={language === "ja"} onClick={() => setPreferences("ja", currency)}>JP</button>
                <button type="button" data-language="en" aria-label="English" aria-pressed={language === "en"} onClick={() => setPreferences("en", currency)}>EN</button>
              </div>
              <div className="toggle-group" role="group" aria-label={text.nav.currency}>
                <button type="button" data-currency="JPY" aria-label={language === "ja" ? "日本円" : "Japanese yen"} aria-pressed={currency === "JPY"} onClick={() => setPreferences(language, "JPY")}>{text.nav.yen}</button>
                <button type="button" data-currency="USD" aria-label={language === "ja" ? "米ドル" : "US dollars"} aria-pressed={currency === "USD"} onClick={() => setPreferences(language, "USD")}>{text.nav.dollar}</button>
              </div>
            </div>
            <div className="header-cta"><a className="button" href="#contact" onClick={goToContact}>{text.nav.contact}<Arrow /></a></div>
          </div>
        </div>
      </header>

      <div className="page-curtain">
        <main id="main-content" tabIndex={-1}>
          <section className="hero" id="top" aria-labelledby="hero-title">
            <div className="hero-fluid" aria-hidden="true" />
            <div className="shell hero-layout">
              <div className="hero-copy">
                <p className="hero-office">{text.brand}</p>
                <p className="eyebrow">{text.hero.category}</p>
                <h1 id="hero-title">{titleStart}<br />{titleEnd}</h1>
                <p className="hero-summary">{text.hero.description}</p>
                <div className="hero-actions">
                  <a className="button" href="#contact" onClick={goToContact}>{text.nav.contact}<Arrow /></a>
                  <a className="text-link" href="#services">{text.hero.menuLink}<Arrow direction="down" /></a>
                </div>
              </div>
              <div className="hero-visual">
                <Contours />
                <LedgerArt />
                <dl className="hero-facts paper-glass">
                  {headlineServices.map((service, index) => (
                    <div key={service.id}>
                      <dt>{text.hero.stats[index]}</dt>
                      <dd>{getServicePrice(service, currency, language)}</dd>
                    </div>
                  ))}
                </dl>
                <small className="hero-estimate">{text.menu.tax}</small>
              </div>
            </div>
          </section>

          <div className="marquee" aria-hidden="true">
            <div className="marquee-track">
              {[0, 1].map((group) => (
                <div className="marquee-group" key={group}>
                  {services.slice(1).map(({ id }) => <span key={id}>{text.menu.items[id].title}</span>)}
                </div>
              ))}
            </div>
          </div>

          <section id="services" className="section services" aria-labelledby="services-title">
            <div className="shell">
              <div className="section-head">
                <h2 id="services-title">{text.menu.title}</h2>
                <p>{text.menu.description}</p>
              </div>
              <div className="services-grid">
                {services.map((service) => {
                  const item = text.menu.items[service.id];
                  return (
                    <article className="service-card paper-glass" key={service.id}>
                      <p className="service-detail">{item.detail}</p>
                      <h3>{item.title}</h3>
                      <p className="service-description">{item.description}</p>
                      <div className="service-bottom">
                        <div><p className="service-price">{getServicePrice(service, currency, language)}</p><small>{text.menu.tax}</small></div>
                        <a className="text-link" href="#contact" data-service-option={service.id} aria-label={`${item.title} · ${text.menu.cta}`} onClick={(event) => goToContact(event, service.id)}>{text.menu.cta}<Arrow /></a>
                      </div>
                    </article>
                  );
                })}
              </div>
              <p className="exchange-note">{text.menu.exchange}</p>
            </div>
          </section>

          <section id="process" className="section flow" aria-labelledby="process-title">
            <div className="shell flow-layout">
              <div className="section-head"><h2 id="process-title">{text.flow.title}</h2></div>
              <ol className="flow-list">
                {text.flow.steps.map((step, index) => (
                  <li key={index}>
                    <span className="step-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section className="section contact" id="contact" aria-labelledby="contact-title">
            <div className="shell contact-layout">
              <div className="section-head">
                <h2 id="contact-title" ref={contactHeading} tabIndex={-1}>{text.form.title}</h2>
                <p>{text.form.description}</p>
              </div>
              <form className="consultation-form paper-glass" noValidate onSubmit={submitInquiry}>
                {chosenService && (
                  <div className="selection-summary" aria-live="polite">
                    <p>{text.form.selected}</p>
                    <strong>{text.menu.items[chosenService.id].title}</strong>
                    <span>{getServicePrice(chosenService, currency, language)}</span>
                  </div>
                )}
                <div className="form-grid">
                  <FormField field="name" text={text.form} error={fieldError("name")}>
                    <input {...controlAttributes("name")} type="text" autoComplete="off" onChange={() => clearError("name")} />
                  </FormField>
                  <FormField field="service" text={text.form} error={fieldError("service")}>
                    <select {...controlAttributes("service")} value={selected} onChange={(event) => {
                      setSelected(event.target.value as ServiceId | "");
                      clearError("service");
                    }}>
                      <option value="">{text.form.choose}</option>
                      {services.map(({ id }) => <option key={id} value={id}>{text.menu.items[id].title}</option>)}
                    </select>
                  </FormField>
                  <FormField field="business" text={text.form} error={fieldError("business")}>
                    <select {...controlAttributes("business")} defaultValue="" onChange={() => clearError("business")}>
                      <option value="">{text.form.choose}</option>{optionList(text.form.businesses)}
                    </select>
                  </FormField>
                  <FormField field="date" text={text.form} error={fieldError("date")}>
                    <input {...controlAttributes("date")} type="date" min={today || undefined} onChange={() => clearError("date")} />
                  </FormField>
                  <FormField field="time" text={text.form} error={fieldError("time")}>
                    <select {...controlAttributes("time")} defaultValue="" onChange={() => clearError("time")}>
                      <option value="">{text.form.choose}</option>{optionList(text.form.times)}
                    </select>
                  </FormField>
                  <FormField field="contact" text={text.form} error={fieldError("contact")}>
                    <select {...controlAttributes("contact")} defaultValue="" onChange={() => clearError("contact")}>
                      <option value="">{text.form.choose}</option>{optionList(text.form.contacts)}
                    </select>
                  </FormField>
                  <FormField field="note" text={text.form} wide>
                    <textarea id="note" rows={3} onChange={() => setSubmitted(false)} />
                  </FormField>
                </div>
                <div className="form-actions">
                  <button className="button" type="submit" disabled={!hydrated}>{text.form.submit}<Arrow /></button>
                  <noscript><p>{text.form.noScript}</p></noscript>
                </div>
                <p className="form-status" role="status">{submitted ? text.form.confirmation : ""}</p>
              </form>
            </div>
          </section>

          <section className="section access" id="access" aria-labelledby="access-title">
            <div className="shell access-layout">
              <div className="section-head">
                <h2 id="access-title">{text.access.title}</h2>
                <p>{text.access.description}</p>
                <p className="fictional-note">{text.access.fictional}</p>
              </div>
              <dl className="access-details">
                <div><dt>{text.access.areaLabel}</dt><dd>{text.access.area}</dd></div>
                <div><dt>{text.access.hoursLabel}</dt><dd>{text.access.hours}</dd></div>
                <div><dt>{text.access.modeLabel}</dt><dd>{text.access.mode}</dd></div>
              </dl>
            </div>
          </section>
        </main>
      </div>

      <div className="footer-curtain">
        <section className="demo-about" id="about" aria-labelledby="about-title">
          <div className="shell demo-layout">
            <div className="section-head">
              <h2 id="about-title">{text.about.title}</h2>
              <p>{text.about.description}</p>
              <p>{text.about.features} {text.about.unimplemented}</p>
            </div>
            <div className="system-pricing">
              <dl>
                {(["initial", "monthly"] as const).map((period) => (
                  <div key={period}>
                    <dt>{text.about[period]}</dt>
                    <dd><strong>{formatRange(systemPricing[period][currency], currency)}</strong><small>{formatRange(systemPricing[period][otherCurrency], otherCurrency)}</small></dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>
        <footer className="site-footer">
          <div className="shell footer-inner">
            <div className="footer-brand"><Seal /><span>{text.brand}</span></div>
            <div className="footer-copy"><strong>{text.footer.fictional}</strong><p>{text.footer.notice}</p></div>
            <div className="footer-credit"><span>{text.footer.author}</span><a className="text-link" href="#top">{text.footer.backToTop}<Arrow direction="up" /></a></div>
          </div>
        </footer>
      </div>
    </div>
  );
}
