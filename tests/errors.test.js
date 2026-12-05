// The 404 and 500 pages, and errors Express raises for bad requests
const request = require("supertest");
const app = require("../server");
const { getDb } = require("../db/db");
const { useSeededDatabase, get, post } = require("./helpers");

useSeededDatabase();

test.each(["/no-such-page", "/recipes/99999", "/recipes/abc/edit", "/css/missing.css"])(
  "GET %s shows the 404 page in the shared layout",
  async (path) => {
    const { status, html } = await get(path);
    expect(status).toBe(404);
    expect(html).toContain("<title>Page not found | Shelf-To-Stove</title>");
    expect(html).toContain("We couldn't find that page.");
    expect(html).toContain('<nav class="navbar');
    expect(html).toContain('href="/">Back to Home</a>');
  }
);

test("posting to a page that only takes GET shows the 404 page", async () => {
  expect((await post("/about", {})).status).toBe(404);
});

test("a form too large to accept shows a 413 page instead of a server error", async () => {
  const { status, html } = await post("/shopping-list", { name: "x".repeat(200 * 1024) });
  expect(status).toBe(413);
  expect(html).toContain("That was too much to send at once.");
  expect(html).toContain('<nav class="navbar');
});

test("a form in an unsupported character set shows a 415 page instead of a server error", async () => {
  const res = await request(app).post("/pantry").set("Content-Type", "application/x-www-form-urlencoded; charset=koi8-z").send("a=b");
  expect(res.status).toBe(415);
  expect(res.text).toContain("We couldn't process that request.");
  expect(res.text).toContain('<nav class="navbar');
});

// Runs last: closes this file's database so every query fails, as if the database were broken
test("a server error shows the 500 page without leaking details", async () => {
  const logged = jest.spyOn(console, "error").mockImplementation(() => {});
  getDb().close();
  const { status, html } = await get("/");
  expect(status).toBe(500);
  expect(html).toContain("<title>Something went wrong | Shelf-To-Stove</title>");
  expect(html).toContain("Something went wrong on our end. Please try again.");
  expect(html).toContain('<nav class="navbar');
  expect(html).not.toMatch(/not open|TypeError|Error:|\n\s+at /); // no error text or stack trace on the page
  expect(logged).toHaveBeenCalled(); // but the details are logged for the server's journal
  logged.mockRestore();
});
