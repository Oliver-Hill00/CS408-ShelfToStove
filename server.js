const express = require("express");
const path = require("path");
const pagesRouter = require("./routes/pages");
const recipesRouter = require("./routes/recipes");
const pantryRouter = require("./routes/pantry");
const shoppingRouter = require("./routes/shopping");
const searchRouter = require("./routes/search");
const viewHelpers = require("./lib/view-helpers");

const app = express();
const PORT = process.env.PORT || 3000;

app.set("view engine", "pug");
app.set("views", path.join(__dirname, "views"));
Object.assign(app.locals, viewHelpers);

// Values every view needs for the shared header and footer. This runs first so that even an error
// page for a request rejected below (such as a form too large to read) can draw the header.
app.use((req, res, next) => {
  res.locals.currentPath = req.path;
  res.locals.year = new Date().getFullYear();
  next();
});

// CSS, images, and uploaded photos
app.use(express.static(path.join(__dirname, "public")));

// Plain form posts (pantry, shopping list). Recipe forms are multipart and use Multer instead.
app.use(express.urlencoded({ extended: false }));

// Health check used by deploy/deploy.sh (must return 200)
app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/", pagesRouter);
app.use("/", searchRouter);
app.use("/recipes", recipesRouter);
app.use("/pantry", pantryRouter);
app.use("/shopping-list", shoppingRouter);

app.use((req, res) => {
  res.status(404).render("error", {
    title: "Page not found",
    status: 404,
    message: "We couldn't find that page.",
  });
});

// Express treats a four-argument function as the error handler. A 4xx from Express itself, such as a
// form too large (413) or malformed (400), keeps its status; anything else is a 500. Details only go to
// the server log (journalctl -u shelftostove), never to the page.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).render("error", {
    title: status === 500 ? "Something went wrong" : "Request not accepted",
    status,
    message:
      status === 413
        ? "That was too much to send at once. Please try a smaller entry."
        : status === 500
          ? "Something went wrong on our end. Please try again."
          : "We couldn't process that request. Please go back and try again.",
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`App running at http://localhost:${PORT}`);
  });
}

module.exports = app;
