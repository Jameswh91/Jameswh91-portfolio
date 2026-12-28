import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const CASE_STUDIES = [
  { path: "/work/property-explorer/", h1: /Property Explorer/, section: "Product Lab" },
  { path: "/work/euro-2024-data-stories/", h1: /Euro 2024 Data Stories/, section: "Product Lab" },
  { path: "/work/year-4-maths/", h1: /Year 4 Maths/, section: "Product Lab" },
  { path: "/work/footy-finder/", h1: /Footy Finder/, section: "Product Lab" },
  { path: "/work/darts-tracker/", h1: /Darts Tracker/, section: "Product Lab" },
  { path: "/work/home-recipe/", h1: /Home Recipe/, section: "Product Lab" },
];
const PAGES = [
  { path: "/", h1: /complex data and operational problems/, section: null },
  { path: "/work/", h1: /^Product Lab$/, section: "Product Lab" },
  { path: "/how-i-build/", h1: /software lifecycle for working with AI/, section: "How I build" },
  { path: "/about/", h1: /Complex data, busy users/, section: "About" },
  { path: "/contact/", h1: /Let's talk/, section: "Contact" },
  ...CASE_STUDIES,
];

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  return errors;
}

for (const p of PAGES) {
  test(`${p.path} loads cleanly with one h1 and no sideways scroll`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(p.path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.h1);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "page scrolls sideways").toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  // Both colour schemes are checked: the dark theme has its own palette. Reduced motion keeps the entrance fade from skewing contrast readings.
  for (const scheme of ["light", "dark"] as const) {
    test(`${p.path} has no serious accessibility violations (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.goto(p.path);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const bad = results.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
      expect(bad).toEqual([]);
    });
  }

  test(`${p.path} has a title, description and a skip link`, async ({ page }) => {
    await page.goto(p.path);
    await expect(page).toHaveTitle(/James Whittle-Hall/);
    expect(await page.locator('meta[name="description"]').getAttribute("content")).toBeTruthy();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  });
}

test("every internal link resolves", async ({ page, request }) => {
  const seen = new Set<string>();
  for (const p of PAGES) {
    await page.goto(p.path);
    const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
    for (const h of hrefs) {
      if (!h.startsWith("/")) continue;
      const url = h.split("#")[0] || "/";
      if (seen.has(url)) continue;
      seen.add(url);
      const res = await request.get(url);
      expect(res.status(), `${url} (linked from ${p.path})`).toBe(200);
    }
  }
});

test("in-page anchors point at real ids", async ({ page }) => {
  await page.goto("/");
  const targets = await page.$$eval('a[href^="#"], a[href^="/#"]', (as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!.replace(/^\/?#/, "")));
  for (const id of targets) expect(await page.locator(`[id="${id}"]`).count(), `#${id}`).toBe(1);
});

test("external links open safely", async ({ page }) => {
  for (const p of PAGES) {
    await page.goto(p.path);
    const bad = await page.$$eval('a[href^="http"]', (as) => as.filter((a) => !/noopener/.test(a.getAttribute("rel") ?? "")).map((a) => a.getAttribute("href")));
    expect(bad, p.path).toEqual([]);
  }
});

test("each case study states how AI was used", async ({ page }) => {
  for (const p of CASE_STUDIES) {
    await page.goto(p.path);
    await expect(page.getByRole("heading", { name: "How AI was used" })).toBeVisible();
  }
});

test("every image has alt text, dimensions and actually loads", async ({ page }) => {
  for (const p of PAGES) {
    await page.goto(p.path);
    const imgs = page.locator("img");
    const n = await imgs.count();
    for (let i = 0; i < n; i++) {
      const img = imgs.nth(i);
      await img.scrollIntoViewIfNeeded();
      expect((await img.getAttribute("alt"))?.length ?? 0, `${p.path} image ${i} alt`).toBeGreaterThan(20);
      expect(await img.getAttribute("width"), `${p.path} image ${i} width`).toBeTruthy();
      expect(await img.getAttribute("height"), `${p.path} image ${i} height`).toBeTruthy();
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { message: `${p.path} image ${i} loaded` }).toBe(true);
    }
  }
});

test("case studies open with a question or problem and an approach or decision, and keep QA detail in a collapsed appendix", async ({ page }) => {
  for (const p of CASE_STUDIES) {
    await page.goto(p.path);
    const brief = page.locator(".brief-grid");
    await expect(brief.getByRole("heading")).toHaveCount(3);
    await expect(brief.getByRole("heading", { name: /^(Problem|Question)$/ })).toBeVisible();
    await expect(brief.getByRole("heading", { name: /^(Decision|Approach)$/ })).toBeVisible();
    const appendix = page.locator("details.appendix");
    await expect(appendix).toHaveCount(1);
    await expect(appendix).not.toHaveAttribute("open", "");
    await expect(appendix.locator("li").first()).toBeHidden();
    await appendix.locator("summary").click();
    await expect(appendix.locator("li").first()).toBeVisible();
  }
});

test("the home page leads with the proposition and the four strengths", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("list", { name: "Strengths" }).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "Featured work" })).toBeVisible();
});

test("Euro 2024 leads with verified findings and the data pipeline", async ({ page }) => {
  await page.goto("/work/euro-2024-data-stories/");
  await expect(page.getByRole("heading", { name: "What the data showed" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "From raw data to insight" })).toBeVisible();
});

test("Year 4 Maths tells the feedback loop honestly", async ({ page }) => {
  await page.goto("/work/year-4-maths/");
  await expect(page.getByRole("heading", { name: "The feedback loop" })).toBeVisible();
  await expect(page.locator(".status", { hasText: "Not yet shown" })).toBeVisible();
});

test("the same sticky navigation is on every page and marks where you are", async ({ page }) => {
  for (const p of PAGES) {
    await page.goto(p.path);
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav.getByRole("link")).toHaveText(["Product Lab", "How I build", "About", "Contact"]);
    const current = nav.locator('[aria-current="page"]');
    if (p.section) await expect(current).toHaveText(p.section);
    else await expect(current).toHaveCount(0);
  }
});

test("the header stays in view while scrolling and never covers the page content", async ({ page }) => {
  await page.goto("/work/year-4-maths/");
  const header = page.locator("header.site");
  await expect(header).toHaveCSS("position", "sticky");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
  const box = await header.boundingBox();
  expect(box!.y).toBeLessThanOrEqual(1);
  // tabbing to a link well down the page must not leave it hidden behind the header
  await page.evaluate(() => window.scrollTo(0, 0));
  const link = page.getByRole("link", { name: "Code" }).first();
  await link.focus();
  const [lb, hb] = [await link.boundingBox(), await header.boundingBox()];
  expect(lb!.y).toBeGreaterThanOrEqual(hb!.y + hb!.height - 1);
});

test("Product Lab, About and Contact are their own pages, not sections of the home page", async ({ page }) => {
  await page.goto("/");
  for (const id of ["about", "contact", "work"]) expect(await page.locator(`[id="${id}"]`).count()).toBe(0);
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/about\/$/);
});

test("each case study sets out a roadmap and a commercial path, labelled as hypotheses", async ({ page }) => {
  for (const p of CASE_STUDIES) {
    await page.goto(p.path);
    await expect(page.getByRole("heading", { level: 2, name: "Where it goes" }), p.path).toBeVisible();
    await expect(page.locator(".horizons > div"), p.path).toHaveCount(3);
    await expect(page.getByRole("heading", { level: 3, name: "Commercial path" }), p.path).toBeVisible();
    for (const term of ["Who pays", "Model", "Price", "Riskiest assumption", "Usefulness test", "Payment test", "Success measure"]) {
      await expect(page.locator("dl.facts--wide dt", { hasText: term }).first(), `${p.path} ${term}`).toBeVisible();
    }
    await expect(page.getByText("These are hypotheses, not findings.")).toBeVisible();
  }
});

test("the Product Lab compares every project's route to market in one table", async ({ page }) => {
  await page.goto("/work/");
  await expect(page.getByRole("heading", { level: 2, name: "Taking them to market" })).toBeVisible();
  await expect(page.locator("table tbody tr")).toHaveCount(6);
});

test("About sets out work experience as a timeline of roles", async ({ page }) => {
  await page.goto("/about/");
  await expect(page.getByRole("heading", { level: 2, name: "Experience" })).toBeVisible();
  await expect(page.locator(".role h3")).toHaveText([
    "Senior Product Manager",
    "Engineering Delivery Lead and Product Owner",
    "Data Analyst and QA Tester",
    "Operations Officer",
    "Earlier career",
  ]);
});

test("every page has a share preview image that exists", async ({ page, request }) => {
  for (const p of PAGES) {
    await page.goto(p.path);
    const img = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(img, p.path).toMatch(/^https:\/\/.+\/images\/og\.png$/);
    expect(await page.locator('meta[name="twitter:card"]').getAttribute("content"), p.path).toBe("summary_large_image");
    expect((await request.get(new URL(img!).pathname)).status(), `${p.path} og:image file`).toBe(200);
  }
});

test("the home page puts professional highlights above the featured work", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("list", { name: "Professional highlights" }).getByRole("listitem")).toHaveCount(3);
  const beyond = await page.locator("#beyond-h").boundingBox();
  const featured = await page.locator("#featured-h").boundingBox();
  expect(beyond!.y).toBeLessThan(featured!.y);
});

test("the home page offers three routes in, directly under the hero buttons", async ({ page }) => {
  await page.goto("/");
  const start = page.getByRole("list", { name: "Start here" });
  await expect(start.getByRole("listitem")).toHaveCount(3);
  await expect(start.getByRole("link")).toHaveCount(3);
  const hrefs = await start.getByRole("link").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(hrefs).toEqual(["/about/#exp-h", "/work/euro-2024-data-stories/", "/how-i-build/"]);
  const actions = await page.locator(".actions").boundingBox();
  const strip = await page.locator("#start-h").boundingBox();
  const strengths = await page.getByRole("list", { name: "Strengths" }).boundingBox();
  expect(actions!.y).toBeLessThan(strip!.y);
  expect(strip!.y).toBeLessThan(strengths!.y);
  await expect(page.locator("#featured-h ~ .cards .card")).toHaveCount(3);
  await expect(page.locator("#featured-h ~ .cards").getByRole("link", { name: "Euro 2024 Data Stories" }).first()).toBeVisible();
});

test("the market table stacks into cards on a phone so no column is hidden", async ({ page, isMobile }) => {
  await page.goto("/work/");
  const wrap = page.locator(".table-wrap").first();
  const hidden = await wrap.evaluate((el) => el.scrollWidth - el.clientWidth);
  if (isMobile) expect(hidden, "table scrolls sideways on a phone").toBeLessThanOrEqual(1);
  await expect(page.locator("table.stack td[data-label]")).toHaveCount(24);
});

test("How I build sets out the lifecycle, the controls, the evidence and what is unproven", async ({ page }) => {
  await page.goto("/how-i-build/");
  for (const name of ["In short", "The lifecycle", "The controls", "Same pattern, two projects", "Evidence so far", "Where the teams connect", "What I would bring to a team", "What is still unproven", "How AI was used"]) {
    await expect(page.getByRole("heading", { level: 2, name }), name).toBeVisible();
  }
  await expect(page.locator("ol.stages > li")).toHaveCount(8);
  await expect(page.locator("#teams-h ~ .table-wrap table.stack tbody tr").first()).toBeVisible();
  await expect(page.locator("#teams-h ~ .table-wrap table.stack tbody tr")).toHaveCount(3);
});
