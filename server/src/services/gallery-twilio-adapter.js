import twilio from "twilio";
import { AppError } from "../utils/errors.js";
export function galleryTwilioClient(config = process.env) {
  if (
    !/^AC[0-9a-f]{32}$/i.test(config.TWILIO_ACCOUNT_SID || "") ||
    !/^SK[0-9a-f]{32}$/i.test(config.TWILIO_API_KEY_SID || "") ||
    !config.TWILIO_API_KEY_SECRET
  )
    throw new AppError(
      "Configure the server-side Twilio account and API key.",
      409,
      "TWILIO_NOT_CONFIGURED",
    );
  return twilio(config.TWILIO_API_KEY_SID, config.TWILIO_API_KEY_SECRET, {
    accountSid: config.TWILIO_ACCOUNT_SID,
    autoRetry: false,
    maxRetries: 0,
    timeout: 15000,
  });
}
// Deliberately no live create() entry point in this staging release. Messaging Services
// cannot be exercised with Twilio test credentials; local simulation has no network transport.
export async function fetchGalleryMessage(sid) {
  if (!/^SM[0-9a-f]{32}$/i.test(sid))
    throw new AppError(
      "Invalid provider message.",
      422,
      "TWILIO_MESSAGE_INVALID",
    );
  return galleryTwilioClient().messages(sid).fetch();
}

// Implemented for a separately approved future production release. Staging always
// exits before constructing a client, even if live credentials/flags are present.
export async function submitApprovedGallerySms(
  { to, body },
  config = process.env,
  { clientFactory = galleryTwilioClient, marketing = false } = {},
) {
  if (config.APP_ENV !== "production") return { simulated: true };
  if (
    (marketing ? config.GALLERY_MARKETING_SMS_LIVE_ENABLED : config.GALLERY_SMS_LIVE_ENABLED) !== "true" ||
    config.TWILIO_SENDER_REGISTRATION_REVIEWED !== "true" ||
    !config.TWILIO_SENDER_REGISTRATION_EVIDENCE ||
    !/^MG[0-9a-f]{32}$/i.test(config.TWILIO_MESSAGING_SERVICE_SID || "")
  )
    throw new AppError(
      "Live Gallery SMS requires a separately approved release and verified sending-program configuration.",
      409,
      "GALLERY_SMS_LIVE_NOT_APPROVED",
    );
  if (
    !/^\+1[2-9]\d{2}[2-9]\d{6}$/.test(to) ||
    typeof body !== "string" ||
    body.length > 1600
  )
    throw new AppError(
      "Reviewed Gallery message is invalid.",
      422,
      "GALLERY_SMS_MESSAGE_INVALID",
    );
  const message = await clientFactory(config).messages.create({
    to,
    body,
    messagingServiceSid: config.TWILIO_MESSAGING_SERVICE_SID,
    statusCallback: "https://api.thelolabooth.com/api/gallery-twilio/status",
    shortenUrls: false,
  });
  return { simulated: false, sid: message.sid, status: message.status };
}

export async function inspectGalleryMarketingSender(config = process.env, clientFactory = galleryTwilioClient) {
  if (!/^MG[0-9a-f]{32}$/i.test(config.TWILIO_MESSAGING_SERVICE_SID || "")) {
    throw new AppError("Configure the Twilio Messaging Service.",409,"TWILIO_NOT_CONFIGURED");
  }
  try {
    const client = clientFactory(config);
    const service = client.messaging.v1.services(config.TWILIO_MESSAGING_SERVICE_SID);
    const checks = await Promise.allSettled([
      service.fetch(),
      service.usAppToPerson("QE2c6890da8086d771620e9b13fadeba0b").fetch(),
      service.phoneNumbers.list({limit:100}),
    ]);
    const labels = ["Messaging Service","A2P registration","sender pool"];
    const issues = checks.flatMap((check,index) => {
      if (check.status === "fulfilled") return [];
      const status = Number(check.reason?.status);
      const code = Number(check.reason?.code);
      const details = [];
      if (Number.isInteger(status) && status >= 400 && status <= 599) details.push(`HTTP ${status}`);
      if (Number.isInteger(code) && code >= 10000 && code <= 99999) details.push(`Twilio ${code}`);
      return [labels[index] + (details.length ? ` (${details.join(", ")})` : "")];
    });
    if (issues.length) {
      const comparisons = await Promise.allSettled([
        client.api.v2010.accounts(config.TWILIO_ACCOUNT_SID).messages.list({limit:1}),
        ...(config.TWILIO_AUTH_TOKEN ? [twilio(config.TWILIO_ACCOUNT_SID, config.TWILIO_AUTH_TOKEN, {
          autoRetry:false,maxRetries:0,timeout:8000,
        }).messaging.v1.services(config.TWILIO_MESSAGING_SERVICE_SID).fetch()] : []),
      ]);
      const labelProbe = (label, result) => {
        if (!result) return label + " unavailable";
        if (result.status === "fulfilled") return label + " succeeded";
        const status = Number(result.reason?.status);
        const code = Number(result.reason?.code);
        const detail = [];
        if (Number.isInteger(status) && status >= 400 && status <= 599) detail.push("HTTP " + status);
        if (Number.isInteger(code) && code >= 10000 && code <= 99999) detail.push("Twilio " + code);
        return label + " failed" + (detail.length ? " (" + detail.join(", ") + ")" : "");
      };
      const summary = [
        labelProbe("Core Messaging API key check",comparisons[0]),
        labelProbe("Messaging Service account-token check",comparisons[1]),
      ];
      const credentialFields = ["TWILIO_ACCOUNT_SID","TWILIO_API_KEY_SID","TWILIO_API_KEY_SECRET","TWILIO_MESSAGING_SERVICE_SID","TWILIO_AUTH_TOKEN"];
      const padded = credentialFields.filter(field => typeof config[field] === "string" && config[field] !== config[field].trim());
      if (padded.length) summary.push("Surrounding whitespace: " + padded.join(", "));
      throw new AppError(`Twilio verification failed for: ${issues.join("; ")}. ${summary.join("; ")}.`,409,"TWILIO_REGISTRATION_UNVERIFIED");
    }
    const [, {value:campaign}, {value:numbers}] = checks;
    return {
      registration: String(campaign.campaignStatus || "UNKNOWN"),
      useCase: campaign.usAppToPersonUsecase || null,
      embeddedLinks: campaign.hasEmbeddedLinks === true,
      usSmsSenders: numbers.filter(number => /^\+1[2-9]\d{2}[2-9]\d{6}$/.test(number.phoneNumber) &&
        Array.isArray(number.capabilities) && number.capabilities.some(value => value.toUpperCase() === "SMS")).length,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    const status = Number(error.status);
    const detail = Number.isInteger(status) && status >= 400 && status <= 599 ? ` (HTTP ${status})` : "";
    throw new AppError(`Unable to verify the configured Twilio Messaging Service${detail}.`,409,"TWILIO_REGISTRATION_UNVERIFIED");
  }
}
