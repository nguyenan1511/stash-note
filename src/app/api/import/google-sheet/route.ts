import { handler, HttpError, json, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { safeFetch } from "@/lib/server/safe-fetch";
import { parseSheetUrl } from "@/lib/task-import";

const MAX_BYTES = 5_000_000;

/**
 * Download one tab of a Google Sheet as CSV. Only works for sheets shared as "Anyone with the link can view";
 * the URL we fetch is always built from the parsed id, never taken from the user as-is.
 */
export const GET = handler(async (req: Request) => {
  const u = await requireUser();
  if (!rateLimit(`sheet:${u.id}`, 20, 60_000)) throw new HttpError(429, "Too many sheet downloads, try again in a minute");
  const link = new URL(req.url).searchParams.get("url") ?? "";
  const sheet = parseSheetUrl(link);
  if (!sheet) throw new HttpError(400, "That isn't a Google Sheets link (docs.google.com/spreadsheets/d/…)");

  const exportUrl = `https://docs.google.com/spreadsheets/d/${sheet.id}/export?format=csv${sheet.gid ? `&gid=${sheet.gid}` : ""}`;
  let res;
  try {
    res = await safeFetch(exportUrl, { maxBytes: MAX_BYTES + 1, accept: "text/csv", timeoutMs: 15_000 });
  } catch {
    throw new HttpError(502, "Couldn't reach Google Sheets — try again, or upload the file instead");
  }
  if (res.status === 404) throw new HttpError(404, "Sheet not found — check the link");
  if (res.status === 400 && sheet.gid) throw new HttpError(400, "That tab doesn't exist in the sheet — open the tab you want and copy the link again");
  if (res.status !== 200 || !/text\/csv/i.test(res.contentType)) {
    // private sheets redirect to the Google sign-in page
    throw new HttpError(403, "This sheet isn't public. In Google Sheets choose Share → “Anyone with the link” → Viewer, or download it as .xlsx and upload the file.");
  }
  if (res.body.length > MAX_BYTES) throw new HttpError(413, "That sheet is too big to import (max 5 MB)");
  return json({ csv: res.body.toString("utf8"), id: sheet.id, gid: sheet.gid });
});
