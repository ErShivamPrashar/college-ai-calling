
const { google } = require("googleapis");

const encodedCredentials = process.env.GOOGLE_SERVICE_ACCOUNT_BASE64;

if (!encodedCredentials) {
  throw new Error(
    "GOOGLE_SERVICE_ACCOUNT_BASE64 missing. Check backend .env file."
  );
}

let credentials;

try {
  credentials = JSON.parse(
    Buffer.from(encodedCredentials, "base64").toString("utf8")
  );
} catch (error) {
  throw new Error(
    "Google Service Account credentials are invalid. Check Base64 value."
  );
}

if (!credentials.client_email || !credentials.private_key) {
  throw new Error(
    "Google Service Account credentials missing client_email or private_key."
  );
}

const auth = new google.auth.GoogleAuth({
  credentials,
  scopes: [
    "https://www.googleapis.com/auth/spreadsheets"
  ]
});

const sheets = google.sheets({
  version: "v4",
  auth
});

module.exports = sheets;
