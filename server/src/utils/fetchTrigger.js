const mongoose = require("mongoose");

// Starts a news fetch on the fetcher service (backend/, newzzy-server-1)
// whenever the last one began more than STALE_AFTER ago. GitHub Actions'
// schedule alone was not reliable (on 2026-12-16 it ran 1 of 5 fetches),
// and this API is awake from 07:00 to 01:00 IST anyway.
//
// The fetcher records each run in NEWSFEED.fetchruns, the same database we
// use, so we read the time from there instead of asking the fetcher: a
// request would wake that sleeping free instance and spend its hours. The
// fetcher also skips any trigger within 2.5 hours of its last start.
//
// Needs FETCH_SECRET (the fetcher's) in this service's environment.

const CHECK_EVERY_MS = 10 * 60 * 1000;
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 30 * 60 * 1000;
const FETCHER_URL =
  process.env.FETCHER_URL || "https://newzzy-server-1.onrender.com";

const lastFetchStartedAt = async () => {
  const doc = await mongoose.connection.db
    .collection("fetchruns")
    .findOne({ _id: "news" });
  return doc && doc.lastStartedAt ? new Date(doc.lastStartedAt) : null;
};

// Returns the periodic check. Separate from startFetchTrigger so it can be
// exercised without timers.
const createFetchCheck = (secret, url) => {
  let busy = false;
  let stopped = false;
  let notBefore = 0;

  const check = async () => {
    if (busy || stopped || Date.now() < notBefore) return;
    busy = true;
    try {
      const last = await lastFetchStartedAt();
      if (last && Date.now() - last.getTime() < STALE_AFTER_MS) return;

      // A cold start takes about a minute; the fetcher answers as soon as
      // it is up, before the fetch itself runs.
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(150 * 1000),
      });
      const body = (await res.text()).slice(0, 200);
      if (res.status === 401) {
        // Retrying would wake the fetcher every 10 minutes for nothing.
        stopped = true;
        console.error(
          "[FETCH_TRIGGER] The fetcher rejected FETCH_SECRET; stopped until the next restart"
        );
        return;
      }
      if (!res.ok) {
        notBefore = Date.now() + RETRY_AFTER_FAILURE_MS;
        console.error(`[FETCH_TRIGGER] Fetcher answered ${res.status}: ${body}`);
        return;
      }
      console.log(`[FETCH_TRIGGER] Fetcher answered ${res.status}: ${body}`);
    } catch (err) {
      notBefore = Date.now() + RETRY_AFTER_FAILURE_MS;
      console.error(`[FETCH_TRIGGER] ${err.message}`);
    } finally {
      busy = false;
    }
  };
  return check;
};

const startFetchTrigger = () => {
  const secret = process.env.FETCH_SECRET;
  if (!secret) {
    console.warn("[FETCH_TRIGGER] FETCH_SECRET unset; not triggering news fetches");
    return;
  }
  const url = `${FETCHER_URL.replace(/\/$/, "")}/run-news-fetcher`;
  const check = createFetchCheck(secret, url);

  setTimeout(check, 60 * 1000); // first look a minute after startup
  setInterval(check, CHECK_EVERY_MS);
  console.log(
    `[FETCH_TRIGGER] Starting a fetch at ${url} whenever the last is over 3 h old`
  );
};

module.exports = { startFetchTrigger, createFetchCheck, lastFetchStartedAt };
