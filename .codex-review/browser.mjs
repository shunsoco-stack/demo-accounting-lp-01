import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { freemem, homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const reviewDirectory = join(root, ".codex-review");
const shotsDirectory = join(reviewDirectory, "shots");
const require = createRequire(import.meta.url);
const playwrightModule = process.env.PLAYWRIGHT_MODULE
  ?? join(homedir(), ".agents", "skills", "imessage-video-ad", "node_modules", "playwright");
const analyticsPath = "/_vercel/insights/script.js";
const mobileViewport = { width: 390, height: 844 };
const desktopViewport = { width: 1280, height: 900 };
const sections = {
  hero: "#top",
  marquee: ".marquee",
  menu: "#services",
  flow: "#process",
  inquiry: "#contact",
  access: "#access",
  demo: "#about",
  footer: "footer.site-footer",
};
const results = {
  status: "failed",
  checks: {},
  errorCounts: {},
  screenshots: [],
  formSubmissionRequests: [],
  viewportGeometry: [],
  backgroundMotion: [],
  glassSurfaces: [],
  analytics: {
    localScriptStub: analyticsPath,
    interceptedLoads: 0,
  },
  consoleErrors: [],
  pageErrors: [],
  failedResources: [],
  blockedExternalRequests: [],
  cleanupFallbacks: [],
  lowestFreeMemoryBytes: null,
};
let origin;
let server;
let serverExit;
let serverLog = "";

class MemoryPressureError extends Error {}

function checkMemory() {
  const available = freemem();
  results.lowestFreeMemoryBytes = Math.min(results.lowestFreeMemoryBytes ?? available, available);
  if (available < 600_000_000) {
    throw new MemoryPressureError(`Free memory fell below 0.6 GB (${available} bytes).`);
  }
}

async function check(name, run) {
  try {
    checkMemory();
    await run();
    results.checks[name] = { status: "passed" };
  } catch (error) {
    results.checks[name] = { status: "failed", error: error.message };
    if (error instanceof MemoryPressureError) throw error;
  }
  process.stderr.write(`${name}: ${results.checks[name].status}\n`);
}

async function startServer() {
  const listener = createServer();
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close((error) => {
    if (error) reject(error);
    else resolve();
  }));
  assert.ok(![8080, 9099, 5001, 5173, 5188].includes(port), `Reserved port: ${port}`);
  origin = `http://127.0.0.1:${port}`;
  results.port = port;
  server = spawn(process.execPath, [
    join(root, "node_modules", "next", "dist", "bin", "next"),
    "start",
    "--hostname", "127.0.0.1",
    "--port", String(port),
  ], { cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  serverExit = new Promise((resolve) => {
    server.once("exit", resolve);
    server.once("error", (error) => {
      serverLog += error.message;
      resolve();
    });
  });
  server.stdout.on("data", (chunk) => { serverLog += chunk; });
  server.stderr.on("data", (chunk) => { serverLog += chunk; });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    checkMemory();
    const response = await fetch(origin, { signal: AbortSignal.timeout(1_000) }).catch(() => null);
    await response?.body?.cancel();
    if (response?.ok) return;
    if (server.exitCode !== null) break;
    await delay(350);
  }
  throw new Error(`The local Next.js server did not become ready.\n${serverLog}`);
}

function observe(context, name) {
  context.on("page", (page) => {
    page.on("console", (message) => {
      if (message.type() === "error") {
        results.consoleErrors.push({ context: name, message: message.text() });
      }
    });
    page.on("pageerror", (error) => {
      results.pageErrors.push({ context: name, message: error.message });
    });
    page.on("response", (response) => {
      if (response.status() >= 400) {
        results.failedResources.push({
          context: name,
          path: new URL(response.url()).pathname,
          status: response.status(),
        });
      }
    });
  });
}

async function closeWithin(close) {
  return Promise.race([
    close().then(() => true, () => false),
    delay(5_000, false, { ref: false }),
  ]);
}

async function withPage(browser, name, options, run) {
  const context = await browser.newContext({
    viewport: mobileViewport,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    ...options,
  });
  observe(context, name);
  try {
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) {
        results.blockedExternalRequests.push({ context: name, method: request.method(), url: url.origin + url.pathname });
        await route.abort();
      } else if (url.pathname === analyticsPath && request.method() === "GET") {
        results.analytics.interceptedLoads += 1;
        await route.fulfill({
          contentType: "application/javascript",
          body: "/* Vercel serves the Analytics script on supported deployments. */",
        });
      } else {
        await route.continue();
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6_000);
    await page.goto(origin, { waitUntil: "load" });
    if (options.javaScriptEnabled !== false) {
      await page.locator(`${sections.inquiry} button[type=submit]:enabled`).waitFor({ timeout: 15_000 });
    }
    await run(page);
  } finally {
    if (!(await closeWithin(() => context.close()))) {
      results.cleanupFallbacks.push(`${name} context did not close within five seconds.`);
    }
  }
}

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function capture(page, filename, selector, animations = "disabled") {
  checkMemory();
  const path = join(shotsDirectory, filename);
  if (selector) {
    const section = page.locator(selector);
    await section.waitFor({ state: "visible" });
    await section.evaluate((element) => {
      const headerHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
      const top = window.scrollY + element.getBoundingClientRect().top - headerHeight - 12;
      window.scrollTo({ top, behavior: "instant" });
    });
    await settle(page);
    const clip = await section.evaluate((element, width) => {
      const rect = element.getBoundingClientRect();
      const y = Math.max(0, Math.floor(rect.top + window.scrollY));
      return { x: 0, y, width, height: Math.max(1, Math.ceil(rect.bottom + window.scrollY) - y) };
    }, page.viewportSize().width);
    await page.screenshot({ path, fullPage: true, clip, animations });
  } else {
    await settle(page);
    await page.screenshot({ path, animations });
  }
  results.screenshots.push(filename);
}

async function goToEdge(page, edge) {
  await page.evaluate((location) => {
    const top = location === "start" ? 0 : document.documentElement.scrollHeight;
    window.scrollTo({ top, behavior: "instant" });
  }, edge);
  await settle(page);
}

async function checkPageStructure(page, lang) {
  await page.locator(`html[lang="${lang}"]`).waitFor();
  const geometry = await page.evaluate(() => ({
    language: document.documentElement.lang,
    currency: document.querySelector('[data-currency][aria-pressed="true"]')?.getAttribute("data-currency"),
    content: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  results.viewportGeometry.push(geometry);
  assert.ok(geometry.content <= geometry.viewport, `Horizontal overflow: ${JSON.stringify(geometry)}`);
  const brokenAnchors = await page.evaluate(() => Array.from(document.querySelectorAll("a[href^='#']"))
    .map((anchor) => anchor.hash)
    .filter((hash) => !hash || !document.getElementById(decodeURIComponent(hash.slice(1)))));
  assert.deepEqual(brokenAnchors, []);
  const brokenImages = await page.evaluate(() => Array.from(document.images)
    .filter((image) => image.complete && image.naturalWidth === 0).map((image) => image.currentSrc));
  assert.deepEqual(brokenImages, []);
  const robots = await page.locator('meta[name="robots"]').getAttribute("content");
  assert.match(robots, /\bnoindex\b/);
  assert.match(robots, /\bnofollow\b/);
}

async function checkFluidBackground(page, context, motion) {
  const fluid = page.locator(".hero-fluid");
  assert.equal(await fluid.getAttribute("aria-hidden"), "true");
  await page.waitForFunction((expected) => {
    const element = document.querySelector(".hero-fluid");
    if (!element) return false;
    const style = getComputedStyle(element);
    return expected === "static"
      ? style.animationName === "none" && element.getAnimations().length === 0
      : style.animationName !== "none" && style.animationPlayState === expected;
  }, motion);
  const style = await fluid.evaluate((element) => {
    const computed = getComputedStyle(element);
    return {
      backgroundImage: computed.backgroundImage,
      opacity: Number(computed.opacity),
      pointerEvents: computed.pointerEvents,
      transform: computed.transform,
    };
  });
  assert.match(style.backgroundImage, /gradient\(/);
  assert.ok(style.opacity > 0);
  assert.equal(style.pointerEvents, "none");
  if (motion === "running") {
    await page.waitForFunction((previous) => (
      getComputedStyle(document.querySelector(".hero-fluid")).transform !== previous
    ), style.transform);
  }
  results.backgroundMotion.push({ context, width: page.viewportSize().width, motion });
}

async function checkGlassSurfaces(page, context) {
  for (const selector of [".hero-facts", ".service-card", ".consultation-form"]) {
    const surfaces = await page.locator(selector).evaluateAll((elements) => elements.map((element) => {
      const style = getComputedStyle(element);
      const filter = style.getPropertyValue("backdrop-filter") || style.getPropertyValue("-webkit-backdrop-filter");
      return {
        glass: element.classList.contains("paper-glass"),
        surface: style.backgroundImage !== "none" || style.backgroundColor !== "rgba(0, 0, 0, 0)",
        blur: filter.includes("blur("),
      };
    }));
    assert.ok(surfaces.length > 0 && surfaces.every(({ glass, surface }) => glass && surface), selector);
    const blur = surfaces.every((surface) => surface.blur);
    if (page.viewportSize().width === desktopViewport.width) assert.ok(blur, `${selector} desktop glass blur`);
    results.glassSurfaces.push({ context, selector, count: surfaces.length, blur });
  }
}

async function captureAnimatedHero(page, filename) {
  await capture(page, filename, undefined, "allow");
}

function currencyButton(page, currency) {
  return page.locator(`[data-currency="${currency}"]`);
}

async function checkCurrency(page, currency) {
  await page.locator(`[data-currency="${currency}"][aria-pressed="true"]`).waitFor();
  const bookkeeping = page.locator("[data-service-option=bookkeeping]");
  const item = bookkeeping.locator("xpath=ancestor::*[self::article or self::li][1]");
  assert.match(await item.innerText(), currency === "JPY" ? /(?:[¥￥]\s*9,900|9,900\s*円)/ : /\$\s*62\b/);
}

async function selectBookkeeping(page, currency) {
  await page.locator("[data-service-option=bookkeeping]").click();
  await page.locator("#contact :focus").waitFor();
  assert.equal(await page.locator("#service").inputValue(), "bookkeeping");
  const summary = page.locator("#contact .selection-summary");
  assert.match(await summary.innerText(), currency === "JPY" ? /(?:[¥￥]\s*9,900|9,900\s*円)/ : /\$\s*62\b/);
}

async function checkInquiry(page, lang, currency, prefix) {
  const form = page.locator(`${sections.inquiry} form`);
  const submit = form.locator('button[type="submit"]');
  const date = form.locator('input[type="date"]');
  const today = await page.evaluate(() => {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map((part) => String(part).padStart(2, "0")).join("-");
  });
  assert.equal(await date.getAttribute("min"), today);
  assert.equal(await form.getAttribute("action"), null);
  assert.equal(await form.locator("input[name], select[name], textarea[name], button[name]").count(), 0);

  await selectBookkeeping(page, currency);
  if (prefix) await capture(page, `${prefix}-inquiry.png`, sections.inquiry);
  await submit.click();
  assert.ok(await form.evaluate((element) => !element.checkValidity()), "Empty required fields passed validation");
  const name = form.locator('input[type="text"], input:not([type])').first();
  await name.fill("Demo Guest");
  for (const select of await form.locator("select").all()) {
    if (await select.inputValue()) continue;
    const option = select.locator('option[value]:not([value=""])').first();
    await select.selectOption(await option.getAttribute("value"));
  }
  await date.fill("2000-01-01");
  if (await date.inputValue() !== "2000-01-01") {
    await date.evaluate((element) => { element.value = "2000-01-01"; });
  }
  await submit.click();
  await form.locator('input[type="date"][aria-invalid="true"]').waitFor();
  await form.locator("#date-error").waitFor();
  assert.equal(await form.getByRole("status", { includeHidden: true }).textContent(), "");
  await date.fill(today);
  if (await date.inputValue() !== today) {
    await date.evaluate((element, value) => { element.value = value; }, today);
  }
  assert.equal(await date.inputValue(), today);
  assert.ok(await form.evaluate((element) => element.checkValidity()), "Complete inquiry did not pass validation");

  const requests = [];
  const recordRequest = (request) => {
    const url = new URL(request.url());
    requests.push(`${request.method()} ${url.origin}${url.pathname}`);
  };
  page.on("request", recordRequest);
  try {
    await submit.click();
    const notice = lang === "ja"
      ? /問い合わせは送信されていません。初回相談は確定していません。/
      : /Your inquiry was not sent\. Your first consultation has not been confirmed\./i;
    await page.locator(sections.inquiry).getByRole("status").filter({ hasText: notice })
      .waitFor({ state: "visible" });
    await delay(200);
  } finally {
    page.off("request", recordRequest);
    results.formSubmissionRequests.push({ context: prefix, requests });
  }
  assert.deepEqual(requests, []);
  if (prefix) await capture(page, `${prefix}-submitted.png`, sections.inquiry);
}

async function checkSwitches(page) {
  const en = page.locator('[data-language="en"]');
  const ja = page.locator('[data-language="ja"]');
  await en.click();
  await checkPageStructure(page, "en");
  await checkCurrency(page, "JPY");
  await capture(page, "390-en-jpy-language-switch.png");

  await selectBookkeeping(page, "JPY");
  await goToEdge(page, "start");
  await currencyButton(page, "USD").click();
  await checkCurrency(page, "USD");
  assert.match(await page.locator("#contact .selection-summary").innerText(), /\$\s*62\b/);
  await ja.click();
  await checkPageStructure(page, "ja");
  await checkCurrency(page, "USD");
  await capture(page, "390-ja-usd-currency-switch.png");

  await en.click();
  await checkPageStructure(page, "en");
  const preferences = () => page.evaluate(() => [
    localStorage.getItem("myrrh-choai-lang"),
    localStorage.getItem("myrrh-choai-currency"),
  ]);
  assert.deepEqual(await preferences(), ["en", "USD"]);
  await page.reload({ waitUntil: "load" });
  await checkPageStructure(page, "en");
  await checkCurrency(page, "USD");
  assert.deepEqual(await preferences(), ["en", "USD"]);
}

async function checkCurtain(page, enabled) {
  await page.waitForFunction((value) => (
    (document.querySelector(".site-frame")?.getAttribute("data-curtain") === "on") === value
  ), enabled);
}

async function checkCurtainEnd(page) {
  await goToEdge(page, "end");
  const geometry = await page.evaluate((selectors) => {
    const about = document.querySelector(selectors.demo).getBoundingClientRect();
    const footer = document.querySelector(selectors.footer).getBoundingClientRect();
    return { top: about.top, bottom: footer.bottom, viewport: window.innerHeight };
  }, sections);
  assert.ok(geometry.top >= -2 && geometry.bottom <= geometry.viewport + 2, JSON.stringify(geometry));
  const backToTop = page.locator(`${sections.footer} a[href="#top"]`).first();
  assert.ok(await backToTop.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return element.contains(hit);
  }), "Revealed footer anchor is covered");
  await capture(page, "1280-ja-curtain-footer.png");

  await page.locator(`${sections.inquiry} button[type=submit]`).focus();
  let inFooter = false;
  for (let attempt = 0; attempt < 20 && !inFooter; attempt += 1) {
    await page.keyboard.press("Tab");
    inFooter = await backToTop.evaluate((element) => document.activeElement === element);
  }
  assert.ok(inFooter, "Tab could not reach the footer anchor");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => location.hash === "#top");
}

async function checkReducedMotion(page, context) {
  assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), true);
  await checkCurtain(page, false);
  await page.waitForFunction(() => (
    document.querySelector(".marquee")?.getAttribute("data-motion") !== "on"
    && document.getAnimations().every(({ playState }) => playState !== "running")
  ));
  await checkFluidBackground(page, context, "static");
}

async function testChromium(browser) {
  await check("Chromium 390 Japanese JPY, inquiry, and independent preferences", () => withPage(browser, "chromium-390-ja", {}, async (page) => {
    await checkPageStructure(page, "ja");
    await checkCurrency(page, "JPY");
    await checkCurtain(page, false);
    await checkFluidBackground(page, "chromium-390-ja", "running");
    await checkGlassSurfaces(page, "chromium-390-ja");
    await captureAnimatedHero(page, "390-ja-jpy-hero.png");
    for (const name of ["marquee", "menu", "flow", "access", "demo", "footer"]) {
      await capture(page, `390-ja-jpy-${name}.png`, sections[name]);
    }
    await checkInquiry(page, "ja", "JPY", "390-ja-jpy");
    await goToEdge(page, "start");
    await checkSwitches(page);
  }));
  await check("Chromium 390 English USD and inquiry", () => withPage(browser, "chromium-390-en", { locale: "en-US" }, async (page) => {
    await checkPageStructure(page, "en");
    await checkCurrency(page, "USD");
    await captureAnimatedHero(page, "390-en-usd-hero.png");
    await capture(page, "390-en-usd-menu.png", sections.menu);
    await checkInquiry(page, "en", "USD", "390-en-usd");
  }));
  await check("Chromium 1280 Japanese JPY and curtain keyboard access", () => withPage(browser, "chromium-1280-ja", {
    viewport: desktopViewport,
  }, async (page) => {
    await checkPageStructure(page, "ja");
    await checkCurrency(page, "JPY");
    await checkCurtain(page, true);
    assert.ok(await page.locator('header a[href="#contact"]').first().isVisible());
    await checkFluidBackground(page, "chromium-1280-ja", "running");
    await checkGlassSurfaces(page, "chromium-1280-ja");
    await captureAnimatedHero(page, "1280-ja-jpy-hero.png");
    await capture(page, "1280-ja-jpy-menu.png", sections.menu);
    await selectBookkeeping(page, "JPY");
    await capture(page, "1280-ja-jpy-inquiry.png", sections.inquiry);
    await checkCurtainEnd(page);
  }));
  await check("Chromium 1280 English USD and short viewport fallback", () => withPage(browser, "chromium-1280-en", {
    viewport: desktopViewport,
    locale: "en-US",
  }, async (page) => {
    await checkPageStructure(page, "en");
    await checkCurrency(page, "USD");
    await captureAnimatedHero(page, "1280-en-usd-hero.png");
    await capture(page, "1280-en-usd-menu.png", sections.menu);
    await page.setViewportSize({ width: 1280, height: 639 });
    await checkCurtain(page, false);
  }));
  for (const viewport of [mobileViewport, desktopViewport]) {
    await check(`Chromium ${viewport.width} reduced motion`, () => withPage(browser, `chromium-${viewport.width}-reduced`, {
      viewport,
      reducedMotion: "reduce",
    }, async (page) => {
      await checkPageStructure(page, "ja");
      await checkReducedMotion(page, `chromium-${viewport.width}-reduced`);
      await capture(page, `${viewport.width}-ja-hero-reduced-motion.png`);
      await capture(page, `${viewport.width}-ja-marquee-reduced-motion.png`, sections.marquee);
      await capture(page, `${viewport.width}-ja-footer-reduced-motion.png`, sections.footer);
    }));
  }
  await check("Chromium runtime reduced motion and marquee visibility", () => withPage(browser, "chromium-motion-preference", {
    viewport: desktopViewport,
  }, async (page) => {
    const marquee = page.locator(sections.marquee);
    assert.equal(await marquee.getAttribute("aria-hidden"), "true");
    await page.waitForFunction(() => (
      document.querySelector(".hero-contours")?.getAnimations().some(({ playState }) => playState === "running")
    ));
    await marquee.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForFunction(() => (
      document.querySelector(".marquee-track")?.getAnimations().some(({ playState }) => playState === "running")
    ));
    await page.evaluate(() => window.scrollBy({ top: 72, behavior: "instant" }));
    await page.waitForFunction(() => {
      const angle = parseFloat(document.querySelector(".marquee")?.style.getPropertyValue("--marquee-skew") ?? "");
      return Math.abs(angle) > 0.025 && Math.abs(angle) <= 6;
    });
    await page.waitForFunction(() => !document.querySelector(".marquee")?.style.getPropertyValue("--marquee-skew"));
    await goToEdge(page, "end");
    await page.waitForFunction(() => (
      document.querySelector(".marquee")?.getAttribute("data-motion") !== "on"
      && document.querySelector(".hero")?.getAttribute("data-motion") !== "on"
    ));
    await checkFluidBackground(page, "chromium-offscreen", "paused");
    await goToEdge(page, "start");
    await checkFluidBackground(page, "chromium-before-runtime-reduce", "running");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await checkReducedMotion(page, "chromium-runtime-reduced");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await checkCurtain(page, true);
    await checkFluidBackground(page, "chromium-runtime-resumed", "running");
  }));
  await check("Chromium JavaScript disabled and desktop footer fallback", () => withPage(browser, "chromium-js-disabled", {
    javaScriptEnabled: false,
    locale: "en-US",
    viewport: desktopViewport,
  }, async (page) => {
    await checkPageStructure(page, "ja");
    assert.equal(await page.locator(`${sections.inquiry} button[type=submit]`).isDisabled(), true);
    await checkCurtain(page, false);
    await checkFluidBackground(page, "chromium-js-disabled", "static");
    for (const selector of Object.values(sections)) {
      const section = page.locator(selector);
      assert.ok(await section.isVisible(), selector);
      assert.ok(await section.evaluate((element) => [element, ...element.querySelectorAll("h1, h2, h3, p")]
        .every((node) => Number(getComputedStyle(node).opacity) > 0)), `${selector} has hidden content`);
    }
  }));
}

async function testWebkit(browser) {
  await check("WebKit 390 Japanese JPY and inquiry", () => withPage(browser, "webkit-390-ja", {
    isMobile: true,
    hasTouch: true,
  }, async (page) => {
    await checkPageStructure(page, "ja");
    await checkCurrency(page, "JPY");
    await checkFluidBackground(page, "webkit-390-ja", "running");
    await checkGlassSurfaces(page, "webkit-390-ja");
    await captureAnimatedHero(page, "webkit-390-ja-jpy-hero.png");
    await capture(page, "webkit-390-ja-jpy-menu.png", sections.menu);
    await checkInquiry(page, "ja", "JPY", "webkit-390-ja-jpy");
  }));
  await check("WebKit 1280 English USD", () => withPage(browser, "webkit-1280-en", {
    viewport: desktopViewport,
    locale: "en-US",
  }, async (page) => {
    await checkPageStructure(page, "en");
    await checkCurrency(page, "USD");
    await checkCurtain(page, true);
    await checkFluidBackground(page, "webkit-1280-en", "running");
    await checkGlassSurfaces(page, "webkit-1280-en");
    await captureAnimatedHero(page, "webkit-1280-en-usd-hero.png");
    await capture(page, "webkit-1280-en-usd-menu.png", sections.menu);
  }));
  for (const viewport of [mobileViewport, desktopViewport]) {
    const context = `webkit-${viewport.width}-reduced`;
    await check(`WebKit ${viewport.width} reduced motion`, () => withPage(browser, context, {
      viewport,
      isMobile: viewport === mobileViewport,
      hasTouch: viewport === mobileViewport,
      reducedMotion: "reduce",
    }, async (page) => {
      await checkPageStructure(page, "ja");
      await checkReducedMotion(page, context);
      await capture(page, `webkit-${viewport.width}-ja-hero-reduced-motion.png`);
    }));
  }
}

async function chromiumExecutable(type) {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  if (process.platform !== "win32" || existsSync(type.executablePath())) return;
  const cache = join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "ms-playwright");
  const folders = await readdir(cache).catch(() => []);
  const headlessShells = folders.filter((folder) => /^chromium_headless_shell-\d+$/.test(folder))
    .sort((a, b) => Number(b.split("-").at(-1)) - Number(a.split("-").at(-1)));
  for (const folder of headlessShells) {
    const candidates = [
      join(cache, folder, "chrome-headless-shell-win64", "chrome-headless-shell.exe"),
      join(cache, folder, "chrome-win", "headless_shell.exe"),
    ];
    const executable = candidates.find(existsSync);
    if (executable) return executable;
  }
}

async function runBrowser(name, type, test, executablePath) {
  checkMemory();
  let browserServer;
  try {
    browserServer = await type.launchServer({ headless: true, executablePath, timeout: 20_000, host: "127.0.0.1" });
    const browser = await type.connect(browserServer.wsEndpoint(), { timeout: 20_000 });
    results.checks[`${name} launch`] = { status: "passed", version: browser.version() };
    await test(browser);
  } catch (error) {
    if (error instanceof MemoryPressureError) throw error;
    results.checks[`${name} launch or test`] = { status: "failed", error: error.message };
  } finally {
    if (browserServer && !(await closeWithin(() => browserServer.close()))) {
      results.cleanupFallbacks.push(`${name} was stopped using its Playwright process handle.`);
      await browserServer.kill();
    }
  }
}

async function writeResults() {
  results.errorCounts = {
    checkFailures: Object.values(results.checks).filter(({ status }) => status === "failed").length,
    console: results.consoleErrors.length,
    page: results.pageErrors.length,
    resources: results.failedResources.length,
    externalRequests: results.blockedExternalRequests.length,
    formSubmissionRequests: results.formSubmissionRequests.flatMap(({ requests }) => requests).length,
    horizontalOverflow: results.viewportGeometry.filter(({ content, viewport }) => content > viewport).length,
  };
  if (Object.values(results.errorCounts).every((count) => count === 0)) results.status = "passed";
  const summary = JSON.stringify(results, null, 2);
  await writeFile(join(reviewDirectory, "verify.json"), `${summary}\n`);
  process.stdout.write(`${summary}\n`);
  process.exitCode = results.status === "passed" ? 0 : 1;
}

await mkdir(shotsDirectory, { recursive: true });
try {
  await check("Analytics root layout", async () => {
    const layout = await readFile(join(root, "src", "app", "layout.tsx"), "utf8");
    assert.match(layout, /@vercel\/analytics\/next/);
    assert.match(layout, /<Analytics(?:\s|\/)/);
  });
  await startServer();
  const playwright = existsSync(playwrightModule) ? require(playwrightModule) : require("playwright");
  await runBrowser("Chromium", playwright.chromium, testChromium, await chromiumExecutable(playwright.chromium));
  if (process.env.PLAYWRIGHT_BROWSER === "chromium") {
    results.checks["WebKit launch"] = { status: "skipped", reason: "PLAYWRIGHT_BROWSER=chromium" };
  } else {
    await runBrowser("WebKit", playwright.webkit, testWebkit);
  }
} catch (error) {
  results.checks.setup = { status: "failed", error: error.message };
} finally {
  if (server?.exitCode === null && server.signalCode === null) {
    server.kill();
    await Promise.race([serverExit, delay(3_000)]);
  }
  await writeResults();
}
