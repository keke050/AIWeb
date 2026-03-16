const path = require("path");
const fs = require("fs/promises");
const express = require("express");
const Parser = require("rss-parser");
const cheerio = require("cheerio");

const app = express();
const PORT = process.env.PORT || 5173;
const FEEDS_PATH = path.join(__dirname, "feeds.json");
const FEEDS_EXTRA_PATH = path.join(__dirname, "feeds.extra.json");
const FEEDS_COMMUNITY_PATH = path.join(__dirname, "feeds.community.json");
const CACHE_TTL = 5 * 60 * 1000;
const BUFFER_TTL = 2 * 60 * 1000;
const BUFFER_REFRESH_INTERVAL = 2 * 60 * 1000;
const MAX_ITEMS = 600;
const ITEMS_PER_FEED = 60;
const IMAGE_TIMEOUT_MS = 12000;

const TRANSLATE_ENDPOINT =
  process.env.TRANSLATE_ENDPOINT || "https://libretranslate.de/translate";
const TRANSLATE_API_KEY = process.env.TRANSLATE_API_KEY || "";
const TRANSLATE_ENABLED = process.env.TRANSLATE_ENABLED === "true";
const REQUIRE_IMAGES = process.env.REQUIRE_IMAGES === "true";

const SOURCE_LABELS = {
  "雷锋网": "雷锋网",
  "36氪": "36氪",
  "IT之家": "IT之家",
  "少数派": "少数派",
  "极客公园": "极客公园",
  "虎嗅": "虎嗅",
  "量子位": "量子位",
  "机器之心": "机器之心",
  "新智元": "新智元",
  arXiv: "arXiv",
  OpenAI: "OpenAI",
  DeepMind: "DeepMind",
  TechCrunch: "TechCrunch",
  "Hugging Face": "Hugging Face",
  Microsoft: "Microsoft AI",
  NVIDIA: "NVIDIA",
  "MIT Tech Review": "MIT Technology Review",
  Wired: "Wired",
  "The Verge": "The Verge",
  Engadget: "Engadget",
  "Ars Technica": "Ars Technica",
  "Google Research": "Google Research",
  AWS: "AWS Machine Learning",
  "澎湃新闻": "澎湃新闻",
  "央视新闻": "央视新闻",
};

const CATEGORY_KEYWORDS = {
  ml: [
    "machine learning",
    "deep learning",
    "neural",
    "training",
    "model",
    "机器学习",
    "深度学习",
    "神经网络",
    "模型训练",
    "算法",
    "强化学习",
    "自监督",
    "监督学习",
  ],
  cv: [
    "computer vision",
    "vision",
    "image",
    "detection",
    "segmentation",
    "3d",
    "计算机视觉",
    "视觉",
    "图像",
    "目标检测",
    "分割",
    "OCR",
    "三维",
    "视觉模型",
  ],
  nlp: [
    "nlp",
    "language model",
    "llm",
    "text",
    "dialog",
    "自然语言",
    "语言模型",
    "大模型",
    "对话",
    "问答",
    "语义",
    "文本",
    "语音识别",
  ],
  aigc: [
    "aigc",
    "generative",
    "diffusion",
    "agent",
    "multimodal",
    "生成式",
    "扩散",
    "文生图",
    "图生图",
    "视频生成",
    "文本生成",
    "多模态",
    "智能体",
  ],
  robotics: [
    "robot",
    "robotics",
    "autonomous",
    "drone",
    "manipulator",
    "机器人",
    "无人机",
    "自动驾驶",
    "具身智能",
    "机械臂",
  ],
};

const GLOBAL_AI_PATTERNS = [
  /\bai\b/i,
  /\bartificial intelligence\b/i,
  /\baigc\b/i,
  /\bllm\b/i,
  /\bllms\b/i,
  /\bgpt-?\d*\b/i,
  /\btransformer\b/i,
  /\bmultimodal\b/i,
  /\bgenai\b/i,
  /\brag\b/i,
  /\bembedding\b/i,
  /\bvector\b/i,
  /\bagent\b/i,
  /\bagents\b/i,
  /\bfoundation model\b/i,
  /\bmachine learning\b/i,
  /\bdeep learning\b/i,
  /\bcomputer vision\b/i,
  /\bnlp\b/i,
  /人工智能/,
  /大模型/,
  /生成式/,
  /机器学习/,
  /深度学习/,
  /多模态/,
  /智能体/,
  /算力/,
  /提示词/,
  /检索增强/,
  /向量/,
  /嵌入/,
  /推理加速/,
  /芯片/,
  /计算机视觉/,
  /语音识别/,
  /语音合成/,
  /自动驾驶/,
  /机器人/,
  /大语言模型/,
  /强化学习/,
  /知识蒸馏/,
  /推理加速/,
];

const STRONG_AI_PATTERNS = [
  /\bgpt-?\d*\b/i,
  /\bllm\b/i,
  /\bllms\b/i,
  /\btransformer\b/i,
  /\bdiffusion\b/i,
  /\bmultimodal\b/i,
  /\bagent\b/i,
  /人工智能/,
  /大模型/,
  /生成式/,
  /机器学习/,
  /深度学习/,
  /多模态/,
  /智能体/,
  /计算机视觉/,
  /自然语言/,
  /强化学习/,
];

const countPatternHits = (patterns, text) => {
  if (!text) {
    return 0;
  }
  return patterns.reduce(
    (sum, pattern) => (pattern.test(text) ? sum + 1 : sum),
    0
  );
};

const scoreAiRelevance = (title, summary, contentText) => {
  const titleHits = countPatternHits(GLOBAL_AI_PATTERNS, title);
  const summaryHits = countPatternHits(GLOBAL_AI_PATTERNS, summary);
  const contentHits = Math.min(
    countPatternHits(GLOBAL_AI_PATTERNS, contentText),
    3
  );
  const strongHits = countPatternHits(
    STRONG_AI_PATTERNS,
    `${title || ""} ${summary || ""}`
  );
  const score = titleHits * 3 + summaryHits * 2 + contentHits;
  return { score, strongHits, titleHits, summaryHits };
};

const TRUSTED_AI_SOURCES = new Set([
  "OpenAI",
  "DeepMind",
  "Google Research",
  "Hugging Face",
  "Microsoft",
  "NVIDIA",
  "AWS",
  "Anthropic",
  "Mistral",
  "Cohere",
  "Stability AI",
  "Runway",
  "Meta AI",
  "Google AI",
  "Apple ML",
  "Amazon Science",
  "IBM Research",
  "Adobe Research",
  "Salesforce AI",
  "AI2",
  "AllenAI",
  "OpenMMLab",
  "ByteDance AI",
  "Tencent AI",
  "Baidu Research",
  "Huawei Noah",
  "arXiv",
  "量子位",
  "机器之心",
  "新智元",
]);

const SECTION_KEYWORDS = {
  blog: [
    "blog",
    "research",
    "paper",
    "benchmark",
    "experiment",
    "研究",
    "论文",
    "实验",
    "技术博客",
    "报告",
    "学术",
  ],
  industry: [
    "industry",
    "application",
    "enterprise",
    "business",
    "funding",
    "行业",
    "应用",
    "企业",
    "商业",
    "融资",
    "落地",
    "案例",
    "产业",
  ],
  tools: [
    "tool",
    "platform",
    "product",
    "model",
    "api",
    "sdk",
    "plugin",
    "工具",
    "平台",
    "产品",
    "模型",
    "API",
    "SDK",
    "插件",
  ],
};

const detectCategory = (text, fallback) => {
  const content = (text || "").toLowerCase();
  let best = { key: fallback || "general", score: 0 };
  Object.entries(CATEGORY_KEYWORDS).forEach(([key, keywords]) => {
    const score = keywords.reduce((sum, keyword) => {
      return content.includes(String(keyword).toLowerCase()) ? sum + 1 : sum;
    }, 0);
    if (score > best.score) {
      best = { key, score };
    }
  });
  return best.key || fallback || "general";
};

const detectSection = (text) => {
  const content = (text || "").toLowerCase();
  let best = { key: "latest", score: 0 };
  Object.entries(SECTION_KEYWORDS).forEach(([key, keywords]) => {
    const score = keywords.reduce((sum, keyword) => {
      return content.includes(String(keyword).toLowerCase()) ? sum + 1 : sum;
    }, 0);
    if (score > best.score) {
      best = { key, score };
    }
  });
  return best.key || "latest";
};

const parser = new Parser({
  headers: {
    "User-Agent": "AIweb-News/1.0",
    Accept: "application/rss+xml, application/xml;q=0.9, */*;q=0.8",
  },
  timeout: 15000,
});

let cache = {
  updatedAt: 0,
  items: [],
  sources: [],
};
let buffer = {
  updatedAt: 0,
  items: [],
  sources: [],
};
let bufferPromise = null;

const cleanText = (value) => {
  if (!value) {
    return "";
  }
  return String(value)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const splitIntoChunks = (text, maxLen) => {
  const chunks = [];
  let remaining = String(text || "").trim();
  const limit = maxLen || 900;
  const breakChars = [".", "!", "?", ";", ","];
  while (remaining.length > limit) {
    const slice = remaining.slice(0, limit);
    let cut = -1;
    for (const char of breakChars) {
      const idx = slice.lastIndexOf(char);
      if (idx > cut) {
        cut = idx;
      }
    }
    if (cut < 200) {
      cut = limit;
    } else {
      cut += 1;
    }
    const part = remaining.slice(0, cut).trim();
    if (part) {
      chunks.push(part);
    }
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) {
    chunks.push(remaining);
  }
  return chunks;
};

const normalizeDate = (item) =>
  item.isoDate || item.pubDate || item.published || item.updated || "";

const isChineseText = (value) => /[\u4e00-\u9fff]/.test(value || "");

const translateViaGoogle = async (text) => {
  const content = cleanText(text);
  if (!content) {
    return "";
  }
  const chunks = splitIntoChunks(content, 900);
  const translatedChunks = [];
  for (const chunk of chunks) {
    const url = new URL("https://translate.googleapis.com/translate_a/single");
    url.searchParams.set("client", "gtx");
    url.searchParams.set("sl", "auto");
    url.searchParams.set("tl", "zh-CN");
    url.searchParams.set("dt", "t");
    url.searchParams.set("q", chunk);
    const response = await fetch(url.toString(), {
      headers: { "User-Agent": "AIweb-News/1.0" },
    });
    if (!response.ok) {
      throw new Error("google translate failed");
    }
    const data = await response.json();
    const translated = Array.isArray(data?.[0])
      ? data[0].map((item) => item[0]).join("")
      : "";
    translatedChunks.push(translated);
  }
  return cleanText(translatedChunks.join(""));
};

const translateText = async (text) => {
  const content = cleanText(text);
  if (!content) {
    return "";
  }
  if (!TRANSLATE_ENABLED || isChineseText(content)) {
    return content;
  }
  try {
    const response = await fetch(TRANSLATE_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(TRANSLATE_API_KEY ? { "X-API-Key": TRANSLATE_API_KEY } : {}),
      },
      body: JSON.stringify({
        q: content,
        source: "auto",
        target: "zh",
        format: "text",
        api_key: TRANSLATE_API_KEY || undefined,
      }),
    });
    if (!response.ok) {
      throw new Error("translate failed");
    }
    const data = await response.json();
    const translated = cleanText(
      data.translatedText || data.translation || data.data || ""
    );
    if (translated) {
      return translated;
    }
    throw new Error("empty translation");
  } catch (error) {
    try {
      return await translateViaGoogle(content);
    } catch (fallbackError) {
      return content;
    }
  }
};

const pickFromSrcset = (srcset) => {
  if (!srcset) {
    return "";
  }
  const first = String(srcset).split(",")[0];
  if (!first) {
    return "";
  }
  return first.trim().split(" ")[0] || "";
};

const extractImageFromHtml = (html, baseUrl) => {
  if (!html) {
    return "";
  }
  const $ = cheerio.load(html);
  const candidates = [
    $("meta[property='og:image']").attr("content"),
    $("meta[name='og:image']").attr("content"),
    $("meta[property='og:image:secure_url']").attr("content"),
    $("meta[property='og:image:url']").attr("content"),
    $("meta[name='twitter:image']").attr("content"),
    $("meta[property='twitter:image']").attr("content"),
    $("meta[name='image']").attr("content"),
    $("meta[itemprop='image']").attr("content"),
  ].filter(Boolean);

  const rawUrl = candidates[0];
  if (!rawUrl) {
    return "";
  }
  try {
    return new URL(rawUrl, baseUrl).toString();
  } catch (error) {
    return "";
  }
};

const extractFirstContentImage = (html, baseUrl) => {
  if (!html) {
    return "";
  }
  const $ = cheerio.load(html);
  let img = "";
  $(
    "article img, main img, .article img, .post img, .entry-content img, img"
  ).each((_, el) => {
    if (img) {
      return;
    }
    const candidates = [
      $(el).attr("src"),
      $(el).attr("data-src"),
      $(el).attr("data-original"),
      $(el).attr("data-actualsrc"),
      $(el).attr("data-actual-src"),
      $(el).attr("data-lazy"),
      $(el).attr("data-lazy-src"),
      $(el).attr("data-ori"),
      $(el).attr("data-echo"),
      $(el).attr("data-file"),
      pickFromSrcset($(el).attr("srcset")),
      pickFromSrcset($(el).attr("data-srcset")),
    ].filter(Boolean);
    if (!candidates.length) {
      return;
    }
    img = candidates[0];
  });
  if (!img) {
    return "";
  }
  try {
    return new URL(img, baseUrl).toString();
  } catch (error) {
    return "";
  }
};

const extractMediaUrl = (media) => {
  if (!media) {
    return "";
  }
  if (Array.isArray(media)) {
    return media[0]?.url || media[0]?.$?.url || "";
  }
  return media.url || media.$?.url || "";
};

const extractImageFromItem = (item, baseUrl) => {
  const direct =
    item.enclosure?.url ||
    item.enclosure?.link ||
    extractMediaUrl(item["media:content"]) ||
    extractMediaUrl(item["media:thumbnail"]) ||
    item.image?.url ||
    item.image ||
    "";
  if (direct) {
    return direct;
  }
  const html = item["content:encoded"] || item.content || "";
  return extractFirstContentImage(html, baseUrl || item.link || "");
};

const fetchOpenGraphImage = async (url) => {
  if (!url) {
    return "";
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch (error) {
    return "";
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    return "";
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), IMAGE_TIMEOUT_MS);
  try {
    const response = await fetch(parsed.toString(), {
      headers: { "User-Agent": "AIweb-News/1.0" },
      signal: controller.signal,
    });
    if (!response.ok) {
      return "";
    }
    const html = await response.text();
    return extractImageFromHtml(html, parsed.toString());
  } catch (error) {
    return "";
  } finally {
    clearTimeout(timeoutId);
  }
};

const fetchContentImage = async (url) => {
  if (!url) {
    return "";
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch (error) {
    return "";
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    return "";
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), IMAGE_TIMEOUT_MS);
  try {
    const response = await fetch(parsed.toString(), {
      headers: { "User-Agent": "AIweb-News/1.0" },
      signal: controller.signal,
    });
    if (!response.ok) {
      return "";
    }
    const html = await response.text();
    return extractFirstContentImage(html, parsed.toString());
  } catch (error) {
    return "";
  } finally {
    clearTimeout(timeoutId);
  }
};

const ensureImageAvailable = async (url) => {
  if (!url) {
    return "";
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch (error) {
    return "";
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    return "";
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), IMAGE_TIMEOUT_MS);
  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      headers: {
        "User-Agent": "AIweb-News/1.0",
        Range: "bytes=0-2048",
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      return "";
    }
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) {
      return "";
    }
    return parsed.toString();
  } catch (error) {
    return "";
  } finally {
    clearTimeout(timeoutId);
  }
};

const loadFeeds = async () => {
  const sources = [FEEDS_PATH, FEEDS_EXTRA_PATH, FEEDS_COMMUNITY_PATH];
  const entries = [];
  for (const filePath of sources) {
    try {
      const raw = await fs.readFile(filePath, "utf-8");
      const feeds = JSON.parse(raw);
      if (Array.isArray(feeds)) {
        entries.push(...feeds);
      }
    } catch (error) {
      // ignore missing or malformed optional feed files
    }
  }
  const deduped = new Map();
  entries.forEach((feed) => {
    const key = feed.id || feed.url || `${feed.name}-${feed.source}`;
    if (!deduped.has(key)) {
      deduped.set(key, feed);
    }
  });
  return Array.from(deduped.values());
};

const matchesAIKeywords = (text) => {
  const content = text || "";
  return GLOBAL_AI_PATTERNS.some((pattern) => pattern.test(content));
};

const matchesKeywords = (feed, title, summary, contentText) => {
  const haystack = `${title || ""} ${summary || ""} ${contentText || ""}`;
  if (Array.isArray(feed.keywords) && feed.keywords.length > 0) {
    const keywordMatched = feed.keywords.some((keyword) =>
      haystack.toLowerCase().includes(String(keyword).toLowerCase())
    );
    if (keywordMatched) {
      return true;
    }
  }

  const { score, strongHits, titleHits, summaryHits } = scoreAiRelevance(
    title,
    summary,
    contentText
  );
  const topicalHits = titleHits + summaryHits;
  const isTrusted = TRUSTED_AI_SOURCES.has(feed.source);
  const minScore = feed.strict === false || isTrusted ? 1 : 2;

  if (!topicalHits && !isTrusted) {
    return false;
  }

  if (strongHits > 0) {
    return true;
  }

  return score >= minScore || matchesAIKeywords(haystack);
};

const matchesQuery = (item, query) => {
  if (!query || !query.length) {
    return true;
  }
  const haystack = `${item.title || ""} ${item.summary || ""} ${
    item.contentText || ""
  }`.toLowerCase();
  return query.some((keyword) =>
    haystack.includes(String(keyword).toLowerCase())
  );
};

const fetchFeeds = async () => {
  const feeds = await loadFeeds();
  const results = await Promise.allSettled(
    feeds.map(async (feed) => {
      const data = await parser.parseURL(feed.url);
      return {
        feed,
        data,
      };
    })
  );

  const items = [];
  const sources = [];

  results.forEach((result) => {
    if (result.status !== "fulfilled") {
      return;
    }
    const { feed, data } = result.value;
    sources.push({
      id: feed.id,
      name: feed.name,
      url: feed.url,
      lang: feed.lang || "cn",
      section: feed.section || "latest",
      status: "ok",
    });

    data.items.slice(0, ITEMS_PER_FEED).forEach((item) => {
      const publishedAt = normalizeDate(item);
      const title = cleanText(item.title || "Untitled");
      const summary = cleanText(
        item.contentSnippet || item.content || item.summary || ""
      );
      const contentText = cleanText(
        item["content:encoded"] || item.content || item.summary || ""
      );
      if (!matchesKeywords(feed, title, summary, contentText)) {
        return;
      }
      const category =
        feed.category && feed.category !== "general"
          ? feed.category
          : detectCategory(`${title} ${summary}`, "general");
      const section =
        feed.section && feed.section !== "latest"
          ? feed.section
          : detectSection(`${title} ${summary}`);
      const baseUrl = item.link || feed.url;
      items.push({
        title,
        link: item.link || feed.url,
        publishedAt,
        source: feed.source || data.title || feed.name,
        category,
        section,
        tags: feed.tags || [],
        summary: summary.slice(0, 240),
        contentText: contentText.slice(0, 3000),
        image: extractImageFromItem(item, baseUrl),
        lang: feed.lang || "cn",
      });
    });
  });

  const deduped = new Map();
  items.forEach((item) => {
    const key = item.link || `${item.title}|${item.source}`;
    if (!deduped.has(key)) {
      deduped.set(key, item);
    }
  });

  const sorted = Array.from(deduped.values()).sort((a, b) => {
    const aDate = Date.parse(a.publishedAt) || 0;
    const bDate = Date.parse(b.publishedAt) || 0;
    return bDate - aDate;
  });

  const selected = sorted.slice(0, MAX_ITEMS);
  const enriched = await Promise.all(
    selected.map(async (item) => {
      let candidate = item.image;
      if (!candidate) {
        candidate = await fetchOpenGraphImage(item.link);
      }
      if (!candidate) {
        candidate = await fetchContentImage(item.link);
      }
      const image = candidate ? await ensureImageAvailable(candidate) : "";
      if (REQUIRE_IMAGES && !image) {
        return null;
      }

      let titleFinal = item.title;
      let summaryFinal = item.summary;
      if (TRANSLATE_ENABLED) {
        const [titleZh, summaryZh] = await Promise.all([
          translateText(item.title),
          translateText(item.summary),
        ]);
        titleFinal = isChineseText(titleZh) ? titleZh : titleZh || item.title;
        summaryFinal = isChineseText(summaryZh)
          ? summaryZh
          : summaryZh || item.summary;
      }

      const sourceLabel = SOURCE_LABELS[item.source] || item.source;
      return {
        ...item,
        title: titleFinal,
        summary: summaryFinal,
        sourceLabel,
        image: image || "",
        imageProxy: image ? `/api/image?u=${encodeURIComponent(image)}` : "",
      };
    })
  );

  return {
    items: enriched.filter(Boolean),
    sources,
  };
};

const refreshBuffer = async (force) => {
  if (bufferPromise) {
    return bufferPromise;
  }
  const shouldRefresh =
    force ||
    !buffer.items.length ||
    Date.now() - buffer.updatedAt > BUFFER_TTL;
  if (!shouldRefresh) {
    return buffer;
  }

  bufferPromise = (async () => {
    const data = await fetchFeeds();
    buffer = {
      updatedAt: Date.now(),
      items: data.items,
      sources: data.sources,
    };
    return buffer;
  })();

  try {
    return await bufferPromise;
  } catch (error) {
    return buffer;
  } finally {
    bufferPromise = null;
  }
};

const getNews = async (forceRefresh) => {
  const now = Date.now();
  if (forceRefresh) {
    const data = await fetchFeeds();
    cache = {
      updatedAt: Date.now(),
      items: data.items,
      sources: data.sources,
    };
    buffer = cache;
    return cache;
  }

  if (!cache.items.length) {
    if (buffer.items.length) {
      cache = buffer;
    } else {
      await refreshBuffer(true);
      if (buffer.items.length) {
        cache = buffer;
      }
    }
  }

  if (
    now - cache.updatedAt > CACHE_TTL &&
    buffer.items.length &&
    buffer.updatedAt > cache.updatedAt
  ) {
    cache = buffer;
  }

  if (now - buffer.updatedAt > BUFFER_TTL) {
    refreshBuffer(false);
  }

  return cache;
};

const filterItems = (items, lang, section, category) => {
  let list = items;
  if (lang && lang !== "all") {
    list = list.filter((item) => item.lang === lang);
  }
  if (section && section !== "latest") {
    list = list.filter((item) => item.section === section);
  }
  if (category && category !== "all") {
    list = list.filter((item) => item.category === category);
  }
  return list;
};

app.get("/api/news", async (req, res) => {
  try {
    const refresh = req.query.refresh === "1";
    const lang = (req.query.lang || "cn").toLowerCase();
    const section = req.query.section || "";
    const category = req.query.category || "";
    const query = String(req.query.q || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const limit = Math.min(
      Number.parseInt(req.query.limit || "0", 10) || MAX_ITEMS,
      MAX_ITEMS
    );

    const data = await getNews(refresh);
    const items = filterItems(data.items, lang, section, category).filter(
      (item) => matchesQuery(item, query)
    );
    const sources = (data.sources || []).filter((source) => {
      if (lang === "all") {
        return true;
      }
      return source.lang === lang;
    });

    res.set("Cache-Control", "no-store");
    res.json({
      updatedAt: new Date(data.updatedAt).toISOString(),
      total: items.length,
      items: items.slice(0, limit),
      sources,
    });
  } catch (error) {
    res.status(500).json({ error: "Feed fetch failed" });
  }
});

app.get("/api/image", async (req, res) => {
  try {
    const target = req.query.u;
    if (!target) {
      res.status(400).send("Missing image url");
      return;
    }
    const data = await getNews(false);
    const allowed = new Set(
      data.items.map((item) => item.image).filter(Boolean)
    );
    if (!allowed.has(target)) {
      res.status(403).send("Image not allowed");
      return;
    }
    const parsed = new URL(target);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      res.status(400).send("Invalid url");
      return;
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), IMAGE_TIMEOUT_MS);
    const response = await fetch(parsed.toString(), {
      headers: { "User-Agent": "AIweb-News/1.0" },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!response.ok) {
      res.status(502).send("Image fetch failed");
      return;
    }
    const contentType = response.headers.get("content-type") || "image/jpeg";
    const buffer = Buffer.from(await response.arrayBuffer());
    res.set("Content-Type", contentType);
    res.set("Cache-Control", "public, max-age=86400");
    res.send(buffer);
  } catch (error) {
    res.status(500).send("Image error");
  }
});

const collectParagraphs = ($, root, minLength) => {
  const texts = [];
  root.find("p").each((_, el) => {
    const text = cleanText($(el).text());
    if (text.length >= minLength) {
      texts.push(text);
    }
  });
  return texts;
};

const pickBestContainer = ($) => {
  let best = { el: $("body"), score: 0 };
  $("article, main, section, div").each((_, el) => {
    const paragraphs = collectParagraphs($, $(el), 40);
    const score = paragraphs.reduce((sum, text) => sum + text.length, 0);
    if (score > best.score) {
      best = { el: $(el), score };
    }
  });
  return best.el;
};

const splitParagraphs = (text) => {
  const cleaned = cleanText(text);
  if (!cleaned) {
    return [];
  }
  const parts = cleaned
    .split(/(?<=[。！？.!?])\s*/u)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts : [cleaned];
};

const extractArticleContent = (html, baseUrl, limit) => {
  const $ = cheerio.load(html);
  const title =
    $("meta[property='og:title']").attr("content") ||
    $("meta[name='title']").attr("content") ||
    $("title").text();
  const description =
    $("meta[property='og:description']").attr("content") ||
    $("meta[name='description']").attr("content") ||
    $("p").first().text();

  const image = extractImageFromHtml(html, baseUrl);
  const container = pickBestContainer($);
  const paragraphs = collectParagraphs($, container, 30);
  const unique = Array.from(new Set(paragraphs));
  return {
    title: cleanText(title),
    description: cleanText(description),
    image,
    paragraphs: unique.slice(0, limit),
    total: unique.length,
  };
};

const translateParagraphs = async (texts) => {
  if (!TRANSLATE_ENABLED) {
    return texts;
  }
  const translated = [];
  for (const text of texts) {
    const result = await translateText(text);
    if (isChineseText(result)) {
      translated.push(result);
    } else if (isChineseText(text)) {
      translated.push(text);
    } else {
      translated.push(result || text);
    }
  }
  return translated;
};

app.get("/api/article", async (req, res) => {
  try {
    const target = req.query.u;
    if (!target) {
      res.status(400).json({ error: "Missing article url" });
      return;
    }
    const full = req.query.full === "1";
    const limit = Math.min(
      Number.parseInt(req.query.limit || "0", 10) || (full ? 160 : 16),
      240
    );
    const data = await getNews(false);
    const allowed = new Set(data.items.map((item) => item.link).filter(Boolean));
    if (!allowed.has(target)) {
      res.status(403).json({ error: "Article not allowed" });
      return;
    }
    const matched = data.items.find((item) => item.link === target);

    let extracted = {
      title: matched?.title || "",
      description: matched?.summary || "",
      image: matched?.image || "",
      paragraphs: [],
      total: 0,
    };

    try {
      const response = await fetch(target, {
        headers: { "User-Agent": "AIweb-News/1.0" },
      });
      if (response.ok) {
        const html = await response.text();
        extracted = extractArticleContent(html, target, limit);
      }
    } catch (error) {
      // ignore and fallback to matched content
    }

    let paragraphs = extracted.paragraphs;
    if (!paragraphs.length) {
      const fallbackText = matched?.contentText || matched?.summary || "";
      paragraphs = splitParagraphs(fallbackText).slice(0, limit);
      extracted.total = paragraphs.length;
    }

    const [titleZh, summaryZh, contentZh] = await Promise.all([
      translateText(extracted.title || matched?.title || ""),
      translateText(extracted.description || matched?.summary || ""),
      translateParagraphs(paragraphs),
    ]);
    const fallbackTitle = isChineseText(titleZh)
      ? titleZh
      : isChineseText(extracted.title)
      ? extracted.title
      : titleZh || extracted.title || matched?.title || "Untitled";
    const fallbackSummary = isChineseText(summaryZh)
      ? summaryZh
      : isChineseText(extracted.description)
      ? extracted.description
      : summaryZh || extracted.description || matched?.summary || "";
    const image = matched?.image || extracted.image || "";
    res.json({
      title: fallbackTitle,
      summary: fallbackSummary,
      content: contentZh,
      link: target,
      sourceLabel: matched?.sourceLabel || matched?.source || "AI News",
      publishedAt: matched?.publishedAt || "",
      image,
      imageProxy:
        matched?.imageProxy ||
        (image ? `/api/image?u=${encodeURIComponent(image)}` : ""),
      hasMore: extracted.total > limit,
    });
  } catch (error) {
    res.status(500).json({ error: "Article parse failed" });
  }
});

app.use(express.static(__dirname));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

const scheduleBufferRefresh = () => {
  refreshBuffer(true);
  setInterval(() => {
    refreshBuffer(false);
  }, BUFFER_REFRESH_INTERVAL);
};

scheduleBufferRefresh();

app.listen(PORT, () => {
  console.log(`AIweb server running at http://localhost:${PORT}`);
});
