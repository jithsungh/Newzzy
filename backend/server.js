require("dotenv").config();
const express = require("express");
const cors = require("cors");

const connectDB = require("./src/config/mongo.js");
const apiKeyRoutes = require("./src/routes/apiKeys.js");
const { fetchAndStoreNews } = require("./src/controllers/newsfetcher.js");
const { cleanupOldArticles } = require("./src/controllers/cleanupOldArticles.js");
const { requireFetchSecret } = require("./src/middleware/requireFetchSecret.js");
const { claimFetch, markFetchFinished } = require("./src/controllers/fetchRuns.js");
// const authRoutes = require("./src/routes/auth");
// const newsRoutes = require("./src/routes/api/news");

const port = process.env.PORT || 8080;

const app = express();

// const cookieParser = require("cookie-parser");
// app.use(cookieParser());
connectDB()
  .then(() => {
    app.listen(port, () => {
      console.log(`Server is running on port ${port}`);
      console.log(`http://localhost:${port}/`);
    });
  })
  .catch((error) => console.log(error));

// Middleware


app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use("/api/keys", requireFetchSecret, apiKeyRoutes);
// app.use("/api", newsRoutes);
// app.use("/auth", authRoutes);

app.get("/", (req, res) => {
  res.send(`server running on port....${process.env.PORT}`);
});

// Started by the API (server/src/utils/fetchTrigger.js) when the news is
// over 3 hours old, and by .github/workflows/fetch-news.yml as a backup.
// Answers at once (a fetch takes minutes): 202 when it starts one, 200 when
// it skips because a fetch started within the last 2.5 hours.
app.get("/run-news-fetcher", requireFetchSecret, async (req, res) => {
  let slot;
  try {
    slot = await claimFetch();
  } catch (error) {
    console.error("❌ Could not check the last fetch:", error.message);
    return res.status(500).send("Could not check the last fetch");
  }
  if (!slot.claimed) {
    const at = slot.lastStartedAt ? slot.lastStartedAt.toISOString() : "unknown";
    console.log(`⏭️ Fetch skipped: the last one started at ${at}`);
    return res.status(200).send(`Skipped: the last fetch started at ${at}`);
  }
  res.status(202).send("News fetch started");
  try {
    console.log("🔄 Running news fetch...");
    await fetchAndStoreNews();
    console.log("✅ News fetch completed successfully");
    await cleanupOldArticles();
    await markFetchFinished();
  } catch (error) {
    console.error("❌ News fetch or cleanup failed:", error.message);
  }
});

// app.use("/*", (req, res) => {
//   res.status(404).json({
//     message: "Route not found",
//   });
// })

// const { processAllArticles } = require("./src/controllers/processAllArticles.js")
// processAllArticles()
//   .then(() => {
//     console.log("All articles processed successfully.");
//   })
//   .catch((error) => {
//     console.error("Error processing articles:", error);
//   });
