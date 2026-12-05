# Shelf-To-Stove

[![Tests](https://github.com/Oliver-Hill00/CS408-ShelfToStove/actions/workflows/test.yml/badge.svg)](https://github.com/Oliver-Hill00/CS408-ShelfToStove/actions/workflows/test.yml)

**What can I cook with the food I already have?** Shelf-To-Stove is a recipe manager built around that
question. Store your recipes, keep a live inventory of your pantry, and rank recipes by how much of each
ingredient you have on hand. Whatever a recipe still needs goes on your shopping list with one click,
and only the amount you're short.

It's made for college students cooking on a budget, roommates sharing a kitchen, and anyone trying to use
food before it expires. One household shares one recipe book and one pantry; there are no accounts.

CS 408 Full Stack Web Development final project, by Oliver Hill.

## Pages

| Page | Address | What it does |
|---|---|---|
| Home | `/` | Recipe, pantry, and shopping list counts, and pantry items expiring within 7 days |
| Browse Recipes | `/recipes` | All recipes as cards, 12 per page |
| Recipe Detail | `/recipes/:id` | Times, servings, steps, and each ingredient marked Have, Low, or Missing from your pantry; Edit, Delete, and Add Missing to Shopping List |
| Add Recipe | `/recipes/new` | Form with ingredient rows you can add and remove, unit choices matched to each ingredient, and a photo upload (JPG/PNG, 2 MB) |
| Edit Recipe | `/recipes/:id/edit` | The same form, filled in |
| Recipe Search | `/search` | Filter by title keyword, category, and maximum total minutes; 20 results per page |
| What Can I Cook? | `/cook` | Recipes ranked by pantry match, filtered by a minimum match slider, with what's missing or low for each |
| My Pantry | `/pantry` | Add, edit, and delete pantry items, sorted by expiration date, with Soon and Expired badges |
| Shopping List | `/shopping-list` | Add items, check them off, delete them, or clear everything checked |
| About | `/about` | Purpose, tech stack, and credits |

Unknown addresses show a 404 page and server errors show a 500 page, both in the site's normal layout.

## How pantry matching works

Every amount is stored twice: as entered (2 cups) and in a base unit (480 mL), so cups and tablespoons,
or pounds and ounces, can be compared. Each ingredient has one measure type (volume, weight, or count),
and the unit lists only offer units of that type.

- Each ingredient scores **on hand ÷ needed**, capped at 1. A staple (salt, oil) always scores 1.
- A recipe's **match** is the average of its ingredients' scores, as a percent. It only shows 100% when
  nothing is short, so 99.8% can't round up to 100%.
- **Add Missing** puts only the shortfall on the shopping list (needs 3 cups, have 1, so 2 cups go on the
  list), in the recipe's unit. Clicking it again updates those items instead of adding duplicates.
- The conversion factors are rounded (1 lb = 453.59 g, 16 oz = 453.6 g), so amounts within 0.01% of
  what's needed count as enough.

Example: Chicken Fried Rice needs 8 ingredients. The pantry has half the frozen peas (0.5), no green onion
(0), and enough of the other six (1 each), so its match is 6.5 ÷ 8 = **81%**. The rules are in
`lib/matching.js`.

## Tech stack

| Part | Choice |
|---|---|
| Server | Node.js 24 (20 or newer works locally), Express 5 |
| Database | SQLite through better-sqlite3, 7 tables with foreign keys |
| Pages | Pug templates sharing one layout, Bootstrap 5.3, Bootstrap Icons |
| Forms | express-validator for validation, Multer for photo uploads |
| Tests | Jest, Supertest, and axe-core (accessibility), run by GitHub Actions on every push |
| Hosting | AWS EC2 (Ubuntu 24.04), Nginx in front, systemd keeping it running |

## Run it locally

Requirements: Node.js 20 or newer (it includes npm) from <https://nodejs.org>, and a bash shell
(Linux, macOS, or Git Bash on Windows).

```bash
git clone https://github.com/Oliver-Hill00/CS408-ShelfToStove.git
cd CS408-ShelfToStove
./start.sh
```

Then open <http://localhost:3000>. `start.sh` checks your Node version, installs dependencies, creates the
SQLite database in `data/`, loads the sample data the first time, and starts the app. It's safe to run
again; your data is kept. Use another port with `PORT=4000 ./start.sh`.

| Command | What it does |
|---|---|
| `npm start` | Starts the app (after `start.sh` has set things up once) |
| `npm test` | Runs the test suite against an in-memory database |
| `npm run db:init` | Creates any missing tables from `db/schema.sql`, keeping data |
| `npm run db:seed` | Loads 15 recipes, 60 ingredients, a starter pantry, and a shopping list; skipped if recipes exist |
| `npm run db:seed -- --force` | Deletes all data, then loads the sample data again |
| `npm run db:reset` | Drops and recreates every table, then loads the sample data |

## Deploy to a new EC2 instance

The two scripts in `scripts/` set up a brand-new Ubuntu instance. After both run, the app is served on
port 80 and starts again on its own whenever the instance boots.

1. **Launch an instance** in the AWS console: Ubuntu Server 24.04 LTS, t3.micro, 8 GB of storage, and a
   new or existing key pair.
2. **Security group:** allow SSH (port 22) from your IP only and HTTP (port 80) from anywhere
   (`0.0.0.0/0`). Don't open port 3000; the app is only reached through Nginx.
3. **Connect:**
   ```bash
   ssh -i ~/keys/Login.pem ubuntu@<public-ip>
   ```
4. **Install** system packages, Node.js 24, and the app code (in `/opt/shelftostove`). This takes a few
   minutes:
   ```bash
   curl -O https://raw.githubusercontent.com/Oliver-Hill00/CS408-ShelfToStove/main/scripts/install.sh
   chmod +x install.sh && ./install.sh
   ```
5. **Configure** the `.env` file, the database and sample data, the systemd service, and Nginx:
   ```bash
   cd /opt/shelftostove && ./scripts/configure.sh
   ```
   It ends with `Configure complete: http://<public-ip>/`.
6. **Open** `http://<public-ip>/` in a browser. Use `http://`, not `https://`.
7. **Check that it starts on boot:** run `sudo reboot`, wait about a minute, and reload the page.
8. **Check the data:**
   ```bash
   sqlite3 /opt/shelftostove/data/shelftostove.db "SELECT COUNT(*) FROM recipes;"
   ```
   A new instance prints `15`.

Both scripts are safe to run again: `install.sh` pulls the latest code instead of cloning, and
`configure.sh` keeps an existing `.env` and database. If you stop and start the instance, its public IP
changes, so use the one shown in the EC2 console.

### Deploy updates

From your laptop, after `git push`:

```bash
./deploy/deploy.sh -h <public-ip> -i ~/keys/Login.pem
```

It runs the tests, then on the server pulls the code, installs dependencies, adds any new tables, restarts
the app, and checks that it responds. To do the same by hand on the server:

```bash
cd /opt/shelftostove && git pull && npm ci --omit=dev && npm run db:init && sudo systemctl restart shelftostove
```

### Troubleshooting

| Problem | Try |
|---|---|
| The page doesn't load at all | Check the security group allows HTTP on port 80, and that the address starts with `http://` |
| `502 Bad Gateway` | The app isn't running: `sudo systemctl status shelftostove`, then `journalctl -u shelftostove -n 50` |
| A page shows "Something went wrong" | The cause is in the server log: `journalctl -u shelftostove -n 50` |
| `ssh` says the key's permissions are too open | `chmod 400 ~/keys/Login.pem` |
| You want the sample data back | On the server: `cd /opt/shelftostove && npm run db:seed -- --force` (this deletes your data) |

## Tests

```bash
npm test
```

There are about 150 tests in `tests/`, and each file gets its own in-memory database, so tests never
touch real data. They cover every page and route, form validation, unit conversion, the search filters
(every combination checked against an independent calculation), match percentages for every minimum from
0 to 100, the shortfall math, the 404 and 500 pages, and an axe-core accessibility scan of every page.
GitHub Actions runs them on Node 22 and 24 on every push (`.github/workflows/test.yml`); the badge at the
top shows the latest result. Run one file with `npm test -- pantry`.

## Accessibility and mobile

- Every form field has a label, and each error message is linked to its field (`aria-describedby`), so
  screen readers read it with the field.
- Photos have alt text, and decorative icons are hidden from screen readers.
- Buttons repeated on a page name their item, for example "Delete milk".
- A "Skip to main content" link is the first thing the Tab key reaches.
- Text meets the WCAG AA contrast minimum of 4.5:1. Bootstrap's default link, grey, and red colors fall
  just short on the cream background, so `public/css/styles.css` darkens them.
- `tests/accessibility.test.js` runs axe-core against WCAG 2.1 A/AA and best-practice rules on every page
  and on forms showing errors.
- Every page was checked at phone (375px) and tablet (768px) widths in Chrome with nothing wider than the
  screen. On phones the navigation collapses into a menu and the pantry table folds its Unit and Staple
  columns into the others, so Edit and Delete stay on screen.

## Database

`db/schema.sql` defines 7 tables. `ingredients` holds each ingredient once, so recipes, the pantry, and the
shopping list all point to the same row, which is what makes matching possible.

| Table | Holds |
|---|---|
| `units` | Each unit, its measure type, and its factor to the base unit (tsp = 5 mL, lb = 453.59 g) |
| `categories` | Breakfast, Lunch, Dinner, Side, Snack, Dessert |
| `recipes` | Title, description, steps, times, servings, category, photo |
| `ingredients` | Every ingredient name and its measure type |
| `recipe_ingredients` | Which ingredients each recipe needs, and how much |
| `pantry_items` | What's on hand, when it expires, and whether it's a staple |
| `shopping_list_items` | What to buy, whether it's checked off, and the recipe it came from |

Deleting a recipe deletes its ingredient rows, and shopping list items that came from it stay on the list.
Triggers stop a unit of the wrong measure type from being saved.

## Project files

| Path | Purpose |
|---|---|
| `server.js` | Express app: middleware, routers, 404 and 500 pages |
| `routes/` | One router per area: `pages`, `recipes`, `search` (Search and What Can I Cook?), `pantry`, `shopping` |
| `views/` | Pug pages, all extending `layout.pug`; shared pieces in `views/partials/` |
| `lib/` | Shared rules: `matching.js` (pantry matching), `ingredients.js` (units and ingredient names), `format.js`, `view-helpers.js` |
| `db/` | `schema.sql`, `db.js` (connection), `init.js` and `seed.js` |
| `public/` | CSS, the page scripts in `js/`, and uploaded photos in `uploads/` (not in git) |
| `tests/` | Jest + Supertest tests |
| `scripts/install.sh`, `scripts/configure.sh` | New EC2 instance setup |
| `deploy/deploy.sh` | Deploy updates from your laptop |
| `start.sh` | Local setup and run |
| `.github/workflows/test.yml` | Runs the tests on every push |

## Known limitations

- There are no user accounts: anyone who can reach the site can change its data. Accounts are a stretch
  goal.
- Expired pantry items still count toward matches, because the spec doesn't say otherwise.
- "Today" for the Soon and Expired badges is the server's date, and EC2 instances use UTC, so items can
  show as expired a few hours early in US evenings.
- Each ingredient uses one measure type, because converting between weight and volume would need each
  ingredient's density.
- `npm install` reports moderate advisories in `glob`, which Jest uses to find test files. They affect the
  test tools only (`npm audit --omit=dev` finds 0), and no Jest release includes the fixed `glob` yet.

## Credits

- [Bootstrap](https://getbootstrap.com) and [Bootstrap Icons](https://icons.getbootstrap.com), MIT License
- Sample recipes written by Oliver Hill
- Volume conversions use the NIST kitchen equivalents (1 tsp = 5 mL, 1 tbsp = 15 mL, 1 cup = 240 mL)
