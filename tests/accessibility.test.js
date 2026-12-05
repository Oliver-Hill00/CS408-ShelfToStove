// Accessibility: axe-core (the checker browser extensions use) runs on every page and error state.
// jsdom has no layout, so color contrast and reflow are checked by hand instead (see README).
const fs = require("fs");
const request = require("supertest");
const { JSDOM, VirtualConsole } = require("jsdom");
const app = require("../server");
const { useSeededDatabase, get, post } = require("./helpers");

useSeededDatabase();

const AXE_SOURCE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

// Every rule for WCAG 2.1 A and AA, plus axe's best practices
async function axeViolations(html) {
  const virtualConsole = new VirtualConsole(); // keeps jsdom's "canvas not implemented" notes out of the output
  const dom = new JSDOM(html, { runScripts: "outside-only", virtualConsole });
  dom.window.eval(AXE_SOURCE);
  const { violations } = await dom.window.axe.run(dom.window.document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
    rules: { "color-contrast": { enabled: false } },
  });
  dom.window.close();
  return violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(", ")})`);
}

test.each([
  "/", "/recipes", "/recipes?deleted=1", "/recipes/new", "/recipes/1?saved=1", "/recipes/1/edit",
  "/search", "/search?q=zzz", "/search?max=-1", "/cook", "/cook?min=100",
  "/pantry?notice=added", "/shopping-list?notice=added", "/about", "/no-such-page",
])("GET %s has no accessibility violations", async (path) => {
  expect(await axeViolations((await get(path)).html)).toEqual([]);
});

test.each([
  ["/pantry", { name: "", quantity: "-1" }],
  ["/pantry/1/edit", { quantity: "0", unit: "lb" }],
  ["/shopping-list", { name: "", quantity: "2" }],
])("POST %s with errors has no accessibility violations", async (path, fields) => {
  const { status, html } = await post(path, fields);
  expect(status).toBe(400);
  expect(await axeViolations(html)).toEqual([]);
});

test("the recipe form with errors has no accessibility violations", async () => {
  const res = await request(app).post("/recipes").field("title", "");
  expect(res.status).toBe(400);
  expect(await axeViolations(res.text)).toEqual([]);
});

test("the checker does catch problems", async () => {
  const broken = '<!doctype html><html lang="en"><title>x</title><main><h1>x</h1><img src="a.png"><input name="q"><button></button></main></html>';
  expect((await axeViolations(broken)).map((v) => v.split(":")[0]).sort()).toEqual(["button-name", "image-alt", "label"]);
});

test("each error message is linked to its field, so screen readers read it with the field", async () => {
  const { html } = await post("/shopping-list", { name: "", quantity: "-3" });
  expect(html).toMatch(/id="item-name"[^>]*aria-invalid="true" aria-describedby="error-item-name"/);
  expect(html).toContain('<div class="invalid-feedback d-block" id="error-item-name">Enter an item.</div>');
  expect(html).toMatch(/id="item-quantity"[^>]*aria-describedby="error-item-quantity"/);
  // fields without an error get neither attribute
  expect((await get("/shopping-list")).html).not.toContain("aria-invalid");
});

test("recipe form errors are linked to their fields, including ingredient rows", async () => {
  const res = await request(app)
    .post("/recipes")
    .field("title", "")
    .field("ingredients[0][name]", "eggs")
    .field("ingredients[0][quantity]", "0")
    .field("ingredients[0][unit]", "each");
  expect(res.text).toMatch(/id="title"[^>]*aria-describedby="error-title"/);
  expect(res.text).toContain('id="error-title">Enter a title.');
  expect(res.text).toMatch(/id="ingredient-0-quantity"[^>]*aria-describedby="error-ingredients-0-quantity"/);
  expect(res.text).toContain('id="error-ingredients-0-quantity">Enter a quantity greater than 0.');
});

test("every page starts with a Skip to main content link", async () => {
  const { html } = await get("/pantry");
  expect(html.indexOf("Skip to main content")).toBeLessThan(html.indexOf("<nav"));
  expect(html).toContain('href="#main"');
  expect(html).toMatch(/<main[^>]*id="main"/);
});

test("buttons repeated on a page say which item they act on", async () => {
  const pantry = (await get("/pantry")).html;
  expect(pantry).toContain('aria-label="Edit milk"');
  expect(pantry).toContain('aria-label="Delete milk"');
  expect((await get("/recipes")).html).toContain('aria-label="View Recipe: Chicken Fried Rice"');
});

test("recipe photos have alt text and placeholder icons are hidden from screen readers", async () => {
  const { getDb } = require("../db/db");
  getDb().prepare("UPDATE recipes SET image_path = '/uploads/x.jpg' WHERE title = 'Greek Salad'").run();
  const html = (await get("/recipes")).html;
  expect(html).toContain('alt="Photo of Greek Salad"');
  expect(html).toMatch(/<i class="bi bi-basket2" aria-hidden="true">/);
  getDb().prepare("UPDATE recipes SET image_path = NULL WHERE title = 'Greek Salad'").run();
});
