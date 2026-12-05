// Helpers every view can use (server.js puts them on app.locals).
// They link a form field to its error message, so a screen reader reads the message with the field
// and announces the field as invalid. Without this the red text is only visual.

// "ingredients[0].quantity" -> "error-ingredients-0-quantity", a valid HTML id
const errorId = (key) => `error-${String(key).replace(/[^a-z0-9]+/gi, "-")}`;

// Attribute values for a field: undefined (left out) when there is no error
const ariaInvalid = (message) => (message ? "true" : undefined);
const describedBy = (message, key) => (message ? errorId(key) : undefined);

module.exports = { errorId, ariaInvalid, describedBy };
