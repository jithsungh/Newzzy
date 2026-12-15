const mongoose = require("mongoose");

const newsArticleSchema = new mongoose.Schema(
  {
    article_id: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    link: {
      type: String,
      required: true,
    },
    preprocessedContent: String,
    keywords: [String],
    creator: [String],
    description: {
      type: String,
    },
    // content: {
    //     type: String
    // },
    pubDate: {
      type: Date,
      required: true,
    },
    image_url: {
      type: String,
    },
    likes: {
      type: Number,
      default: 0,
    },
    source_id: String,
    source_name: String,
    source_url: String,
    source_icon: String,
    language: String,
    country: [String],
    category: [String],
  },
  {
    timestamps: true,
  }
);

// Indexes. Mongoose builds these on every start, so list only what a query
// uses: anything else here comes back after it is dropped in Atlas.
// The free cluster's 512 MB counts index size too. The same list is in
// server/ and backend/; keep the two in step.

// Fetcher dedup (findOne $or on article_id, title, image_url) and lookups
newsArticleSchema.index({ article_id: 1 }, { unique: true });
newsArticleSchema.index({ title: 1, source_id: 1 });
newsArticleSchema.index({ image_url: 1 }, { sparse: true });
newsArticleSchema.index({ link: 1 }, { unique: true, sparse: true });

// Trending: .sort({ pubDate: -1, likes: -1 }).hint(...)
newsArticleSchema.index({ pubDate: -1, likes: -1 });

// Latest articles for recommendations and the TF-IDF corpus: .hint({ pubDate: -1 })
newsArticleSchema.index({ pubDate: -1 });

// Keyword and category pages: .find({ keywords }).hint({ keywords: 1, pubDate: -1 })
newsArticleSchema.index({ keywords: 1, pubDate: -1 });

// 30-day cleanup: createdAt < cutoff (exists in Atlas as "articles_latest")
newsArticleSchema.index({ createdAt: -1 });

module.exports = mongoose.model("NewsArticle", newsArticleSchema);
