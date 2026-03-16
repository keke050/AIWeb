const pageConfig = {
  lang: document.body.dataset.lang || "cn",
  section: document.body.dataset.section || "",
  mode: document.body.dataset.mode || "",
  query: document.body.dataset.query || "",
};

const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get("q")) {
  pageConfig.query = urlParams.get("q");
}
const pageTitle = document.body.dataset.title || urlParams.get("title") || "";
const pageSubtitle =
  document.body.dataset.subhead || urlParams.get("subhead") || "";

const state = {
  items: [],
  currentFilter: "all",
  page: 1,
};

const PAGE_SIZE = 36;

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const timeAgo = (dateString) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return "刚刚";
  }
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) {
    return "刚刚";
  }
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) {
    return `${minutes} 分钟前`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} 小时前`;
  }
  const days = Math.floor(hours / 24);
  return `${days} 天前`;
};

const isHot = (dateString) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  const diffHours = (Date.now() - date.getTime()) / 3600000;
  return diffHours <= 6;
};

const uniqueBy = (items, keyFn) => {
  const map = new Map();
  items.forEach((item) => {
    const key = keyFn(item);
    if (!map.has(key)) {
      map.set(key, item);
    }
  });
  return Array.from(map.values());
};

const getSourceKey = (item) =>
  item.sourceLabel || item.source || "Unknown Source";

const mixBySource = (items, options = {}) => {
  const maxConsecutive =
    Number.isFinite(options.maxConsecutive) ? options.maxConsecutive : 1;
  const limit = Number.isFinite(options.limit) ? options.limit : items.length;
  const buckets = new Map();
  items.forEach((item) => {
    const key = getSourceKey(item);
    if (!buckets.has(key)) {
      buckets.set(key, []);
    }
    buckets.get(key).push(item);
  });

  const mixed = [];
  let lastSource = "";
  let streak = 0;

  while (mixed.length < Math.min(limit, items.length)) {
    let candidateSource = "";
    let candidateScore = -Infinity;

    for (const [source, list] of buckets.entries()) {
      if (!list.length) {
        continue;
      }
      if (source === lastSource && streak >= maxConsecutive) {
        continue;
      }
      const score = Date.parse(list[0].publishedAt) || 0;
      if (score > candidateScore) {
        candidateScore = score;
        candidateSource = source;
      }
    }

    if (!candidateSource) {
      for (const [source, list] of buckets.entries()) {
        if (list.length) {
          candidateSource = source;
          break;
        }
      }
    }

    if (!candidateSource) {
      break;
    }

    const next = buckets.get(candidateSource).shift();
    mixed.push(next);
    if (candidateSource === lastSource) {
      streak += 1;
    } else {
      lastSource = candidateSource;
      streak = 1;
    }
  }

  return mixed;
};

const buildTags = (item) => {
  const tags = new Set(item.tags || []);
  if (isHot(item.publishedAt)) {
    tags.add("热门");
  }
  if (item.section === "blog") {
    tags.add("技术");
  }
  if (item.section === "industry") {
    tags.add("应用");
  }
  if (item.section === "tools") {
    tags.add("工具");
  }
  return Array.from(tags).slice(0, 3);
};

const getImageUrl = (item) => item.imageProxy || item.image || "";

const buildNewsCard = (item) => {
  const card = document.createElement("article");
  card.className = "news-card glass";
  card.dataset.category = item.category || "general";
  const imageUrl = getImageUrl(item);
  const tags = buildTags(item);
  const tagsHtml = tags
    .map(
      (tag) =>
        `<span class="tag${tag === "热门" ? " hot" : ""}">#${escapeHtml(
          tag
        )}</span>`
    )
    .join("");

  card.innerHTML = `
    ${
      imageUrl
        ? `<div class="card-image"><img src="${escapeHtml(
            imageUrl
          )}" alt="${escapeHtml(item.title)}" loading="lazy" /></div>`
        : ""
    }
    <div class="card-meta">
      <span class="source">${escapeHtml(item.sourceLabel || item.source)}</span>
      <span class="time">${timeAgo(item.publishedAt)}</span>
    </div>
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.summary || "暂无摘要")}</p>
    <div class="card-tags">${tagsHtml}</div>
    <div class="card-actions">
      <a class="card-link" href="/article.html?u=${encodeURIComponent(
        item.link
      )}">阅读速览</a>
      <a class="card-link secondary" href="${escapeHtml(
        item.link
      )}" target="_blank" rel="noopener noreferrer">阅读原文</a>
    </div>
  `;
  const img = card.querySelector("img");
  if (img) {
    img.addEventListener("error", () => {
      if (item.image && img.src !== item.image) {
        img.src = item.image;
        return;
      }
      const wrapper = img.closest(".card-image");
      if (wrapper) {
        wrapper.remove();
      }
    });
  }
  return card;
};

const applyMode = (items) => {
  if (pageConfig.mode !== "hot") {
    return items;
  }
  const sorted = [...items].sort((a, b) => {
    const aDate = Date.parse(a.publishedAt) || 0;
    const bDate = Date.parse(b.publishedAt) || 0;
    return bDate - aDate;
  });
  return sorted.slice(0, 200);
};

const renderList = () => {
  const grid = document.querySelector(".news-grid");
  const emptyState = document.querySelector(".empty-state");
  const loadMoreBtn = document.querySelector(".load-more");
  if (!grid) {
    return;
  }
  grid.innerHTML = "";

  const filtered =
    state.currentFilter === "all"
      ? state.items
      : state.items.filter((item) => item.category === state.currentFilter);
  const visibleCount = PAGE_SIZE * state.page;
  const visible = filtered.slice(0, visibleCount);
  visible.forEach((item) => grid.appendChild(buildNewsCard(item)));

  if (emptyState) {
    emptyState.style.display = visible.length === 0 ? "block" : "none";
  }
  if (loadMoreBtn) {
    loadMoreBtn.style.display =
      visible.length < filtered.length ? "inline-flex" : "none";
  }

  const countEl = document.querySelector(".list-count");
  if (countEl) {
    countEl.textContent = `已加载 ${visible.length} / ${filtered.length} 条`;
  }
};

const updateFilterCounts = () => {
  const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
  filterButtons.forEach((btn) => {
    const label = btn.dataset.label || btn.textContent.trim();
    const filter = btn.dataset.filter;
    const count =
      filter === "all"
        ? state.items.length
        : state.items.filter((item) => item.category === filter).length;
    btn.textContent = `${label} (${count})`;
  });
};

const updateMeta = (updatedAt, sources) => {
  const updateEl = document.querySelector(".update-time");
  if (updateEl && updatedAt) {
    const time = new Date(updatedAt).toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
    });
    updateEl.textContent = `更新时间：${time}`;
  }
  const sourceEl = document.querySelector(".source-count");
  if (sourceEl && Array.isArray(sources)) {
    sourceEl.textContent = `信源：${sources.length}`;
  }
};

const applyHeroCopy = () => {
  if (!pageTitle && !pageSubtitle) {
    return;
  }
  const titleEl = document.querySelector(".list-hero h1");
  if (titleEl && pageTitle) {
    titleEl.textContent = pageTitle;
  }
  const subheadEl = document.querySelector(".list-hero .subhead");
  if (subheadEl && pageSubtitle) {
    subheadEl.textContent = pageSubtitle;
  }
};

const loadNews = async (forceRefresh) => {
  const params = new URLSearchParams();
  params.set("lang", pageConfig.lang);
  params.set("limit", "420");
  if (pageConfig.section && pageConfig.section !== "latest") {
    params.set("section", pageConfig.section);
  }
  if (forceRefresh) {
    params.set("refresh", "1");
  }
  if (pageConfig.query) {
    params.set("q", pageConfig.query);
  }
  params.set("_", Date.now().toString());

  const url = `/api/news?${params.toString()}`;
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Feed request failed");
  }
  return response.json();
};

const refreshList = async (forceRefresh) => {
  const refreshBtn = document.querySelector(".refresh-btn");
  if (refreshBtn) {
    refreshBtn.classList.add("loading");
    refreshBtn.textContent = "正在刷新...";
  }
  try {
    const data = await loadNews(forceRefresh);
    const items = Array.isArray(data.items) ? data.items : [];
    const unique = uniqueBy(
      items,
      (item) => `${item.title || ""}|${item.sourceLabel || item.source || ""}`
    );
    const mixed = mixBySource(unique, { maxConsecutive: 1 });
    state.items = applyMode(mixed);
    state.page = 1;
    renderList();
    updateFilterCounts();
    updateMeta(data.updatedAt, data.sources || []);
  } catch (error) {
    console.warn("Failed to load list data.");
  } finally {
    if (refreshBtn) {
      refreshBtn.classList.remove("loading");
      refreshBtn.textContent = "刷新";
    }
  }
};

const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const filter = btn.dataset.filter;
    filterButtons.forEach((item) => item.classList.remove("active"));
    btn.classList.add("active");
    state.currentFilter = filter;
    state.page = 1;
    renderList();
  });
});

const loadMoreBtn = document.querySelector(".load-more");
if (loadMoreBtn) {
  loadMoreBtn.addEventListener("click", () => {
    state.page += 1;
    renderList();
  });
}

const refreshBtn = document.querySelector(".refresh-btn");
if (refreshBtn) {
  refreshBtn.addEventListener("click", () => refreshList(true));
}

refreshList(false);
setInterval(() => refreshList(false), 180000);

applyHeroCopy();
