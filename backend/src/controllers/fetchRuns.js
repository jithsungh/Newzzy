const mongoose = require("mongoose");

// One document, NEWSFEED.fetchruns { _id: "news" }, records when the last
// fetch started and finished. It lives in MongoDB because this free Render
// instance loses its memory every time it sleeps, and because the API reads
// it too (server/src/utils/fetchTrigger.js) to decide when to call us
// without waking this service just to ask.
//
// Several things may trigger a fetch (the API every few hours, GitHub
// Actions as a backup). Any trigger within MIN_GAP of the last start is
// skipped, so extra triggers cost no newsdata.io credits.
const MIN_GAP_MS = 2.5 * 60 * 60 * 1000;

const runs = () => mongoose.connection.db.collection("fetchruns");

// Atomically claims the next fetch. Returns { claimed: true } or
// { claimed: false, lastStartedAt } when a fetch started too recently.
const claimFetch = async () => {
  const now = new Date();
  const cutoff = new Date(now.getTime() - MIN_GAP_MS);
  try {
    await runs().findOneAndUpdate(
      {
        _id: "news",
        $or: [
          { lastStartedAt: { $lt: cutoff } },
          { lastStartedAt: { $exists: false } },
        ],
      },
      { $set: { lastStartedAt: now } },
      { upsert: true }
    );
    return { claimed: true };
  } catch (err) {
    // The document exists but is too recent: the upsert tried to insert a
    // second "news" document and hit the unique _id.
    if (err.code === 11000) {
      const doc = await runs().findOne({ _id: "news" });
      return { claimed: false, lastStartedAt: doc && doc.lastStartedAt };
    }
    throw err;
  }
};

const markFetchFinished = () =>
  runs().updateOne({ _id: "news" }, { $set: { lastFinishedAt: new Date() } });

module.exports = { claimFetch, markFetchFinished, MIN_GAP_MS };
