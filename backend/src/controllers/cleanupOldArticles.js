const mongoose = require("mongoose");
const NewsArticle = require("../models/newsArticles.js");

// The free Atlas tier caps data + indexes at 512 MB, and nothing else ever
// removes articles, so keep a rolling window of recent ones.
const RETENTION_DAYS = 30;

// Deletes articles stored more than RETENTION_DAYS ago, except any article a
// user has interacted with (liked, saved, shared or disliked): the profile and
// saved-article pages populate those, so deleting them would leave holes.
// Recommendations pointing at deleted articles are removed with them.
const cleanupOldArticles = async () => {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const db = mongoose.connection.db;

  const keep = await db.collection("userinteractions").distinct("article_id");

  const filter = { createdAt: { $lt: cutoff }, _id: { $nin: keep } };
  const doomed = await NewsArticle.find(filter).select("_id").lean();
  if (doomed.length === 0) {
    console.log(`🧹 Cleanup: nothing older than ${RETENTION_DAYS} days`);
    return { articles: 0, recommendations: 0 };
  }

  const ids = doomed.map((a) => a._id);
  let articles = 0;
  let recommendations = 0;
  // Batches keep each delete small on the shared free-tier cluster.
  for (let i = 0; i < ids.length; i += 5000) {
    const batch = ids.slice(i, i + 5000);
    const recs = await db
      .collection("recommendations")
      .deleteMany({ article_id: { $in: batch } });
    const arts = await NewsArticle.deleteMany({ _id: { $in: batch } });
    recommendations += recs.deletedCount;
    articles += arts.deletedCount;
  }

  console.log(
    `🧹 Cleanup: deleted ${articles} articles older than ${RETENTION_DAYS} days ` +
      `and ${recommendations} recommendations; kept ${keep.length} with interactions`
  );
  return { articles, recommendations };
};

module.exports = { cleanupOldArticles, RETENTION_DAYS };
