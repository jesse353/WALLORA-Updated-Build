const CALENDAR_ID = "cal-J8WZ4jDbwzD9TWi";
const CALENDAR_URL = "https://luma.com/calendar/" + CALENDAR_ID;
const FEED_URL = "https://api.lu.ma/ics/get?entity=calendar&id=" + CALENDAR_ID;

function response(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=600, stale-while-revalidate=1800",
      "access-control-allow-origin": "*"
    }
  });
}
function unescapeIcs(value) {
  return String(value || "").replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
}
function parseIcsDate(value, timezone) {
  if (!value) return null;
  const raw = String(value).trim();
  const match = raw.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!match) {
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  const [, y, mo, d, h = "00", mi = "00", s = "00", utc] = match;
  const parts = [Number(y), Number(mo), Number(d), Number(h), Number(mi), Number(s)];
  if (utc) return new Date(Date.UTC(...parts)).toISOString();
  if (timezone) {
    try {
      const target = Date.UTC(...parts);
      let guess = target;
      const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
      });
      for (let i = 0; i < 4; i++) {
        const p = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(x => [x.type, x.value]));
        const represented = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day),
          Number(p.hour), Number(p.minute), Number(p.second));
        const delta = target - represented;
        guess += delta;
        if (!delta) break;
      }
      return new Date(guess).toISOString();
    } catch (_) { return null; }
  }
  return new Date(Date.UTC(...parts)).toISOString();
}
function cleanPlace(value) {
  return unescapeIcs(value)
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\b(?:community|event)\s*[-·|]?\s*luma\b/gi, "")
    .replace(/\s*[·|,;]+\s*/g, " · ")
    .replace(/(?:^\s*·\s*|\s*·\s*$)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
function parseEvents(ics) {
  const unfolded = String(ics || "").replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split(/BEGIN:VEVENT\s*/i).slice(1).map(part => part.split(/END:VEVENT/i)[0]);
  const events = [];
  for (const block of blocks) {
    const fields = {}, timezones = {};
    for (const line of block.split(/\r?\n/)) {
      const index = line.indexOf(":");
      if (index < 1) continue;
      const property = line.slice(0, index);
      const key = property.split(";")[0].toUpperCase();
      const timezone = property.match(/(?:^|;)TZID="?([^";]+)"?/i);
      if (timezone) timezones[key] = timezone[1];
      if (!fields[key]) fields[key] = unescapeIcs(line.slice(index + 1));
    }
    const title = String(fields.SUMMARY || "").trim();
    if (!title) continue;
    const startAt = parseIcsDate(fields.DTSTART, timezones.DTSTART);
    const place = cleanPlace(fields.LOCATION || "");
    const endAt = parseIcsDate(fields.DTEND, timezones.DTEND || timezones.DTSTART);
    events.push({
      id: fields.UID || null,
      title,
      category: /hackathon|hacker house|buildathon/i.test(title) ? "Hackathon" :
        /governance|validator|network upgrade|mainnet|testnet|release/i.test(title) ? "Network" :
        /conference|summit|breakpoint|accelerate/i.test(title) ? "Conference" :
        /workshop|bootcamp|demo day/i.test(title) ? "Workshop" : "Community",
      startAt, endAt,
      place: place && !/^community$/i.test(place) ? place : "",
      url: /^https:\/\/(?:lu\.ma|luma\.com)\//i.test(fields.URL || "") ? fields.URL : CALENDAR_URL,
      source: "Solana Foundation · Luma",
      sourceUrl: CALENDAR_URL
    });
  }
  const now = Date.now();
  return events.filter(event => !event.startAt || new Date(event.startAt).getTime() >= now - 86400000)
    .sort((a, b) => (a.startAt ? new Date(a.startAt).getTime() : Number.MAX_SAFE_INTEGER) -
      (b.startAt ? new Date(b.startAt).getTime() : Number.MAX_SAFE_INTEGER));
}
export async function handleSolanaEvents(request) {
  if (request.method !== "GET") return response(405, { success: false, error: "Method not allowed." });
  try {
    const upstream = await fetch(FEED_URL, {
      headers: { accept: "text/calendar, text/plain;q=0.9, */*;q=0.8", "user-agent": "WALLORA-Solana-Pulse/1.0" },
      signal: AbortSignal.timeout(12000)
    });
    if (!upstream.ok) throw new Error("The public Solana event calendar returned HTTP " + upstream.status + ".");
    const ics = await upstream.text();
    if (!/BEGIN:VCALENDAR/i.test(ics)) throw new Error("The public calendar returned an invalid iCalendar feed.");
    const events = parseEvents(ics);
    return response(200, {
      success: true, source: CALENDAR_URL, checkedAt: new Date().toISOString(),
      count: events.length, events
    });
  } catch (error) {
    return response(502, {
      success: false,
      error: error.message || "Unable to load the Solana Foundation event calendar.",
      source: CALENDAR_URL
    });
  }
}
