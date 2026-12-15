// Keeps this Render free instance from spinning down during the day.
//
// Render puts a free web service to sleep after 15 minutes with no inbound
// request, and waking takes about a minute. A request to our own public URL
// goes through Render's edge, so it counts as inbound traffic. We ping only
// between AWAKE_FROM and AWAKE_UNTIL (IST) and let the service sleep at
// night: the workspace gets 750 free hours a month, shared by all services.
// A GitHub Actions workflow (.github/workflows/keep-api-awake.yml) wakes it
// again each morning; a sleeping instance cannot wake itself.

const PING_EVERY_MS = 10 * 60 * 1000; // under Render's 15-minute idle limit
const IST_OFFSET_MIN = 5 * 60 + 30;
const AWAKE_FROM = 7 * 60; // 07:00 IST, in minutes after midnight
const AWAKE_UNTIL = 1 * 60; // 01:00 IST (the next day)

const istMinutesNow = () => {
  const d = new Date();
  const utcMin = d.getUTCHours() * 60 + d.getUTCMinutes();
  return (utcMin + IST_OFFSET_MIN) % (24 * 60);
};

// The window crosses midnight: awake from 07:00 to 24:00 and 00:00 to 01:00.
const inAwakeWindow = (min = istMinutesNow()) =>
  min >= AWAKE_FROM || min < AWAKE_UNTIL;

const startKeepAwake = () => {
  // Render sets RENDER_EXTERNAL_URL on every web service; locally it is unset.
  const base = process.env.RENDER_EXTERNAL_URL;
  if (!base) {
    console.log("[KEEP_AWAKE] RENDER_EXTERNAL_URL unset; not pinging (local run)");
    return;
  }
  const url = `${base.replace(/\/$/, "")}/health`;

  const ping = async () => {
    if (!inAwakeWindow()) return; // let the instance sleep overnight
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) console.error(`[KEEP_AWAKE] ${url} answered ${res.status}`);
    } catch (err) {
      console.error(`[KEEP_AWAKE] ping failed: ${err.message}`);
    }
  };

  setInterval(ping, PING_EVERY_MS);
  console.log(
    `[KEEP_AWAKE] Pinging ${url} every 10 min between 07:00 and 01:00 IST`
  );
};

module.exports = { startKeepAwake, inAwakeWindow };
