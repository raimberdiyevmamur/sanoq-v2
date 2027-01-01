const httpntlm = require("httpntlm");
const crypto = require("crypto");
const hash = (s) => crypto.createHash("sha256").update(String(s)).digest();
// XML faqat ASCII bo'lsin: httpntlm uzunlikni belgilar soni bo'yicha hisoblaydi
const xml = (s) => String(s).replace(/[<>&"']|[^\x00-\x7f]/gu, (c) => `&#${c.codePointAt(0)};`);
const reply = (statusCode, body) => ({ statusCode, body });

exports.handler = async (event) => {
  const { APP_PIN } = process.env;
  if (event.httpMethod !== "POST") return reply(405, "POST kerak");
  let pin = "";
  try { pin = decodeURIComponent(event.headers["x-pin"] || ""); } catch (e) {}
  if (!APP_PIN || !crypto.timingSafeEqual(hash(pin), hash(APP_PIN))) {
    await new Promise((r) => setTimeout(r, 2000));
    return reply(403, "PIN xato");
  }
  const store = String(event.headers["x-store"] || "");
  if (!/^\d{3}$/.test(store)) return reply(400, "Do'kon tanlanmagan");
  const MAIL_USER = "h." + store, MAIL_DOMAIN = "havasfood";
  const MAIL_TO = MAIL_USER + "@havasfood.uz"; // faqat o'z pochtasiga
  const MAIL_PASS = decodeURIComponent(event.headers["x-pass"] || "");
  if (!MAIL_PASS) return reply(400, "Parol yo'q");
  const name = xml(((event.queryStringParameters || {}).name || "sanoq").slice(0, 80) + ".xlsx");
  const file = Buffer.from(event.body || "", event.isBase64Encoded ? "base64" : "binary").toString("base64");
  const body = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" xmlns:t="http://schemas.microsoft.com/exchange/services/2006/types" xmlns:m="http://schemas.microsoft.com/exchange/services/2006/messages">
<s:Header><t:RequestServerVersion Version="Exchange2010_SP2"/></s:Header>
<s:Body><m:CreateItem MessageDisposition="SendAndSaveCopy"><m:Items><t:Message>
<t:Subject>${name}</t:Subject><t:Body BodyType="Text">Sanoq fayli ilovada.</t:Body>
<t:Attachments><t:FileAttachment><t:Name>${name}</t:Name><t:Content>${file}</t:Content></t:FileAttachment></t:Attachments>
<t:ToRecipients><t:Mailbox><t:EmailAddress>${xml(MAIL_TO)}</t:EmailAddress></t:Mailbox></t:ToRecipients>
</t:Message></m:Items></m:CreateItem></s:Body></s:Envelope>`;

  return new Promise((done) => {
    httpntlm.post({
      url: "https://mail.havasfood.uz/EWS/Exchange.asmx",
      username: MAIL_USER, password: MAIL_PASS, domain: MAIL_DOMAIN, workstation: "",
      headers: { "Content-Type": "text/xml; charset=utf-8" }, body, timeout: 8000,
    }, (err, res) => {
      if (!err && res.statusCode === 200 && res.body.includes('ResponseClass="Success"')) return done(reply(200, "OK"));
      console.log("EWS xato:", err ? err.message : res.statusCode);
      done(!err && res.statusCode === 401 ? reply(401, "Parol xato") : reply(502, "Yuborilmadi"));
    });
  });
};
