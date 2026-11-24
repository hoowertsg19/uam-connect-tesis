"use strict";
const fs = require("node:fs");
const path = require("node:path");
const ASSETS = path.join(__dirname, "../assets");
const COLORS = {
  primary: "#0099A8",
  dark: "#006B76",
  ink: "#203642",
  muted: "#647985",
  background: "#F3F8FA",
  pale: "#E8F7F8",
  border: "#DDE9ED",
  white: "#FFFFFF",
};
const FONT_FAMILY = "'Poppins', Arial, sans-serif";
const LOGO_CID = "uam-connect-brand";
const logo = () => fs.readFileSync(path.join(ASSETS, "uam-connect.png"));
const brandAttachments = () => [
  {
    filename: "uam-connect.png",
    content: logo(),
    contentType: "image/png",
    cid: LOGO_CID,
    contentDisposition: "inline",
  },
];
function localDate(value, { dateOnly = false } = {}) {
  if (!value) return "Sin fecha";
  const date = new Date(value);
  if (Number.isNaN(+date)) return String(value);
  return new Intl.DateTimeFormat("es-NI", {
    timeZone: "America/Managua",
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(!dateOnly ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(date);
}
module.exports = {
  ASSETS,
  COLORS,
  FONT_FAMILY,
  LOGO_CID,
  logo,
  brandAttachments,
  localDate,
};
