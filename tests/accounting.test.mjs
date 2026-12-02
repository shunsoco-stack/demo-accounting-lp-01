import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  copy,
  formatMoney,
  formatRange,
  getServicePrice,
  services,
  systemPricing,
  yenPerDollar,
  yenToDollars,
} from "../src/lib/accounting.ts";

const [page, layout, css, motion, content] = await Promise.all(
  [
    "../src/app/landing-page.tsx",
    "../src/app/layout.tsx",
    "../src/app/globals.css",
    "../src/app/use-page-motion.ts",
    "../src/lib/accounting.ts",
  ].map((file) => readFile(new URL(file, import.meta.url), "utf8")),
);

function translationKeys(object, parent = "") {
  return Object.entries(object).flatMap(([key, value]) => {
    const path = parent ? `${parent}.${key}` : key;
    return typeof value === "object" ? translationKeys(value, path) : [path];
  }).sort();
}

test("Japanese and English contain matching translations for each section and service", () => {
  const sections = ["nav", "hero", "menu", "flow", "form", "access", "about", "footer"];
  for (const language of ["ja", "en"]) {
    const translation = copy[language];
    for (const section of sections) assert.ok(translation[section]);
    assert.deepEqual(Object.keys(translation.menu.items), services.map(({ id }) => id));
    assert.equal(translation.flow.steps.length, 3);
    assert.match(translation.menu.exchange, /159/);
  }
  assert.deepEqual(translationKeys(copy.ja), translationKeys(copy.en));
});

test("Service fees use the reference rate and round to the nearest dollar", () => {
  assert.equal(yenPerDollar, 159);
  assert.equal(yenToDollars(159), 1);
  assert.deepEqual(services.map(({ yen }) => [yen, yenToDollars(yen)]), [
    [0, 0],
    [9900, 62],
    [5500, 35],
    [3300, 21],
    [22000, 138],
    [16500, 104],
  ]);
  assert.equal(formatMoney(9_900, "JPY"), "¥9,900");
  assert.equal(formatMoney(9_900, "USD"), "$62");
  assert.equal(getServicePrice(services[1], "USD", "ja"), "月額 $62");
  assert.equal(getServicePrice(services[1], "JPY", "en"), "¥9,900 / month");
  assert.match(copy.ja.menu.tax, /税込/);
  assert.match(copy.en.menu.tax, /tax included/);
});

test("The separate system estimate uses the requested ranges in both currencies", () => {
  assert.deepEqual(systemPricing, {
    initial: { JPY: [12000, 30000], USD: [75, 190] },
    monthly: { JPY: [500, 1500], USD: [3, 9] },
  });
  assert.equal(formatRange(systemPricing.initial.JPY, "JPY"), "¥12,000–¥30,000");
  assert.equal(formatRange(systemPricing.initial.USD, "USD"), "$75–$190");
  assert.equal(formatRange(systemPricing.monthly.JPY, "JPY"), "¥500–¥1,500");
  assert.equal(formatRange(systemPricing.monthly.USD, "USD"), "$3–$9");
  assert.match(copy.ja.about.features, /相談予約.*顧問先管理.*書類依頼/);
  assert.match(copy.en.about.features, /consultation booking.*client management.*document requests/);
});

test("Inquiry stays on the page and cannot submit before hydration", () => {
  const form = page.match(/<form\b[\s\S]*?<\/form>/)?.[0];
  assert.ok(form);
  assert.doesNotMatch(form, /\s(?:action|formAction|name)\s*=(?!>)/i);
  assert.doesNotMatch(page, /mailto:|\bfetch\s*\(|\b(?:sendBeacon|XMLHttpRequest)\b/);
  assert.match(form, /\bonSubmit\s*=\s*\{/);
  assert.match(page, /\.preventDefault\(\)/);
  assert.match(form, /\bmin\s*=\s*\{/);

  const button = form.match(/<button\b[\s\S]*?<\/button>/g)?.find((markup) => /type=["']submit["']/.test(markup));
  assert.ok(button);
  assert.match(button, /\bdisabled\s*=\s*\{\s*!/);
  assert.equal(copy.ja.form.confirmation, "これはデモです。問い合わせは送信されていません。初回相談は確定していません。");
  assert.match(copy.en.form.confirmation, /inquiry was not sent.*consultation has not been confirmed/);
});

test("Motion responds to the reduced-motion setting in both CSS and JavaScript", () => {
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(motion, /matchMedia\(["']\(prefers-reduced-motion: reduce\)["']\)/);
});

test("The demo avoids qualification and outcome claims and uses the requested footer credit", () => {
  assert.doesNotMatch([page, layout, css, motion, content].join("\n"), /税理士|公認会計士|節税|必ず|税務代理|申告代行|certified public accountant|tax savings|guaranteed/i);
  for (const { footer } of Object.values(copy)) {
    assert.equal(footer.author, "きんじょー");
    assert.doesNotMatch(Object.values(footer).join(" "), /@|mailto:/i);
  }
  assert.match(copy.ja.footer.fictional, /架空の事務所のデモ/);
  assert.match(copy.en.footer.fictional, /demo of a fictional office/);
});

test("The root layout mounts Web Analytics and tells crawlers not to index or follow", () => {
  assert.match(layout, /@vercel\/analytics\/next/);
  assert.match(layout, /<Analytics\s*\/>/);
  assert.match(layout, /robots:\s*\{[^}]*\bindex:\s*false[^}]*\bfollow:\s*false/);
});
