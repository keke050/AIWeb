const carousel = {
  track: document.querySelector(".carousel-track"),
  prevBtn: document.querySelector(".carousel-btn.prev"),
  nextBtn: document.querySelector(".carousel-btn.next"),
  dotsWrap: document.querySelector(".carousel-dots"),
  slides: [],
  dots: [],
  currentIndex: 0,
  autoPlayId: null,
  bound: false,
};

const newsState = {
  items: [],
  currentFilter: "all",
  page: 1,
  refreshSeed: 0,
};

const HOME_LIMIT = 200;
const HOME_PAGE_SIZE = 6;
const HOT_LIMIT = 10;
const TICKER_LIMIT = 24;

const CATEGORY_LABELS = {
  ml: "机器学习",
  cv: "计算机视觉",
  nlp: "NLP",
  aigc: "AIGC",
  robotics: "机器人",
  general: "AI",
};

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

const rotateItems = (items, seed) => {
  if (!seed || !items.length) {
    return items;
  }
  const offset = seed % items.length;
  if (!offset) {
    return items;
  }
  return items.slice(offset).concat(items.slice(0, offset));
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

const pickItemsWithImages = (items, count) => {
  const withImages = items.filter((item) => getImageUrl(item));
  if (withImages.length >= count) {
    return withImages.slice(0, count);
  }
  const rest = items.filter((item) => !withImages.includes(item));
  return withImages.concat(rest).slice(0, count);
};

const updateCarousel = (index) => {
  if (!carousel.slides.length) {
    return;
  }
  const normalized = (index + carousel.slides.length) % carousel.slides.length;
  carousel.currentIndex = normalized;
  carousel.track.style.transform = `translateX(-${normalized * 100}%)`;
  carousel.dots.forEach((dot, idx) => {
    dot.classList.toggle("active", idx === normalized);
  });
};

const startAutoPlay = () => {
  if (carousel.autoPlayId) {
    return;
  }
  carousel.autoPlayId = setInterval(() => {
    updateCarousel(carousel.currentIndex + 1);
  }, 5500);
};

const stopAutoPlay = () => {
  if (carousel.autoPlayId) {
    clearInterval(carousel.autoPlayId);
    carousel.autoPlayId = null;
  }
};

const syncCarousel = () => {
  carousel.slides = Array.from(
    carousel.track.querySelectorAll(".carousel-slide")
  );
  carousel.dots = Array.from(carousel.dotsWrap.querySelectorAll(".dot"));
  carousel.currentIndex = 0;
  updateCarousel(0);
  stopAutoPlay();
  startAutoPlay();

  if (carousel.bound) {
    return;
  }
  carousel.bound = true;
  carousel.prevBtn.addEventListener("click", () =>
    updateCarousel(carousel.currentIndex - 1)
  );
  carousel.nextBtn.addEventListener("click", () =>
    updateCarousel(carousel.currentIndex + 1)
  );
  carousel.dotsWrap.addEventListener("click", (event) => {
    const target = event.target;
    if (!target.classList.contains("dot")) {
      return;
    }
    const dots = Array.from(carousel.dotsWrap.querySelectorAll(".dot"));
    const index = dots.indexOf(target);
    if (index >= 0) {
      updateCarousel(index);
    }
  });
  carousel.track.addEventListener("mouseenter", stopAutoPlay);
  carousel.track.addEventListener("mouseleave", startAutoPlay);
};

const buildHeadlineSlide = (item, index) => {
  const slide = document.createElement("article");
  slide.className = `carousel-slide slide-${(index % 4) + 1}`;
  const imageUrl = getImageUrl(item);
  if (imageUrl) {
    slide.classList.add("has-image");
    slide.style.backgroundImage = `url("${imageUrl}")`;
    if (item.image && imageUrl !== item.image) {
      const tester = new Image();
      tester.onload = () => {};
      tester.onerror = () => {
        slide.style.backgroundImage = `url("${item.image}")`;
      };
      tester.src = imageUrl;
    }
  }
  const tag = buildTags(item)[0] || "重磅";
  slide.innerHTML = `
    <div class="slide-content">
      <span class="slide-tag">#${escapeHtml(tag)}</span>
      <h2>${escapeHtml(item.title)}</h2>
      <p>${escapeHtml(item.summary || "暂无摘要")}</p>
      <div class="slide-meta">
        <span class="source">${escapeHtml(item.sourceLabel || item.source)}</span>
        <span class="time">${timeAgo(item.publishedAt)}</span>
      </div>
      <div class="slide-actions">
        <a class="primary-link" href="/article.html?u=${encodeURIComponent(
          item.link
        )}">阅读速览</a>
        <a class="secondary-link" href="${escapeHtml(
          item.link
        )}" target="_blank" rel="noopener noreferrer">阅读原文</a>
      </div>
    </div>
  `;
  return slide;
};

const renderHeadlines = (items) => {
  const unique = uniqueBy(
    items,
    (item) => `${item.title || ""}|${item.sourceLabel || item.source || ""}`
  );
  const mixed = mixBySource(unique, { maxConsecutive: 1 });
  const top = pickItemsWithImages(mixed, 4);
  carousel.track.innerHTML = "";
  if (!top.length) {
    return;
  }
  top.forEach((item, index) => {
    carousel.track.appendChild(buildHeadlineSlide(item, index));
  });
  carousel.dotsWrap.innerHTML = "";
  top.forEach((_, index) => {
    const dot = document.createElement("button");
    dot.className = `dot ${index === 0 ? "active" : ""}`;
    dot.type = "button";
    dot.setAttribute("aria-label", `第 ${index + 1} 条头条`);
    carousel.dotsWrap.appendChild(dot);
  });
  syncCarousel();
};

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

const renderNewsGrid = (items, filter) => {
  const grid = document.querySelector(".news-grid");
  grid.innerHTML = "";
  const filtered =
    filter === "all"
      ? items
      : items.filter((item) => item.category === filter);
  const mixed = mixBySource(filtered, { maxConsecutive: 1 });
  const list = pickItemsWithImages(mixed, HOME_LIMIT);
  const ordered = rotateItems(list, newsState.refreshSeed);
  const totalPages = Math.max(1, Math.ceil(ordered.length / HOME_PAGE_SIZE));
  if (newsState.page > totalPages) {
    newsState.page = totalPages;
  }
  const start = (newsState.page - 1) * HOME_PAGE_SIZE;
  const visible = ordered.slice(start, start + HOME_PAGE_SIZE);
  visible.forEach((item) => {
    grid.appendChild(buildNewsCard(item));
  });
  const emptyState = document.querySelector(".empty-state");
  if (emptyState) {
    emptyState.style.display = visible.length === 0 ? "block" : "none";
  }
  const countEl = document.querySelector(".news-count");
  if (countEl) {
    countEl.textContent = `当前加载：${ordered.length} 条`;
  }
  updatePagination(totalPages, ordered.length);
};

const updatePagination = (totalPages, totalItems) => {
  const pagination = document.querySelector(".news-pagination");
  if (!pagination) {
    return;
  }
  const prevBtn = pagination.querySelector(".page-btn.prev");
  const nextBtn = pagination.querySelector(".page-btn.next");
  const indicator = pagination.querySelector(".page-indicator");
  if (indicator) {
    indicator.textContent = `${newsState.page} / ${totalPages}`;
  }
  if (prevBtn) {
    prevBtn.disabled = newsState.page <= 1;
  }
  if (nextBtn) {
    nextBtn.disabled = newsState.page >= totalPages;
  }
  pagination.style.display = totalItems > HOME_PAGE_SIZE ? "flex" : "none";
};

const renderTicker = (items) => {
  const track = document.querySelector(".ticker-track");
  if (!track) {
    return;
  }
  const unique = uniqueBy(
    items,
    (item) => `${item.title || ""}|${item.sourceLabel || item.source || ""}`
  );
  const mixed = mixBySource(unique, {
    maxConsecutive: 1,
    limit: TICKER_LIMIT,
  });
  const list = mixed.slice(0, TICKER_LIMIT);
  const html = list
    .map((item) => {
      const label = CATEGORY_LABELS[item.category] || "AI";
      const categoryLabel = `【${label}】`;
      return `<a class="ticker-item" href="/article.html?u=${encodeURIComponent(
        item.link
      )}">${escapeHtml(categoryLabel)}${escapeHtml(item.title)}</a>`;
    })
    .join("");
  const repeated = list.length > 8 ? html + html : html;
  track.innerHTML = repeated;
};

const renderHotList = (items) => {
  const list = document.querySelector(".rank-list");
  if (!list) {
    return;
  }
  const unique = uniqueBy(
    items,
    (item) => `${item.title || ""}|${item.sourceLabel || item.source || ""}`
  );
  const mixed = mixBySource(unique, { maxConsecutive: 1, limit: HOT_LIMIT });
  const hotItems = mixed.slice(0, HOT_LIMIT);
  list.innerHTML = hotItems
    .map(
      (item) => `
        <li>
          <a href="/article.html?u=${encodeURIComponent(item.link)}">${escapeHtml(
        item.title
      )}</a>
          <small>${escapeHtml(
            item.sourceLabel || item.source
          )} · ${timeAgo(item.publishedAt)}</small>
        </li>
      `
    )
    .join("");
};

const renderEvents = (events) => {
  const container = document.querySelector(".event-list");
  if (!container) {
    return;
  }
  container.innerHTML = events
    .map(
      (event) => `
        <a class="event event-link-card" href="/event.html?id=${encodeURIComponent(
          event.id
        )}">
          <div class="event-date">
            <span class="day">${escapeHtml(event.day)}</span>
            <span class="month">${escapeHtml(event.month)}</span>
          </div>
          <div>
            <strong>${escapeHtml(event.title)}</strong>
            <p>${escapeHtml(event.subtitle)}</p>
            <span class="event-link">查看详情</span>
          </div>
        </a>
      `
    )
    .join("");
};

const loadEvents = async () => {
  try {
    const res = await fetch("/events.json", { cache: "no-store" });
    if (!res.ok) {
      return;
    }
    const data = await res.json();
    if (Array.isArray(data)) {
      renderEvents(data);
    }
  } catch (error) {
    console.warn("Failed to load events.");
  }
};

const updateStats = (items, sources, updatedAt) => {
  const statItems = document.querySelector("[data-stat='items']");
  const statSources = document.querySelector("[data-stat='sources']");
  if (statItems) {
    statItems.textContent = items.length;
  }
  if (statSources) {
    statSources.textContent = sources.length;
  }
  const updateEl = document.querySelector(".update-time");
  if (updateEl && updatedAt) {
    const time = new Date(updatedAt).toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
    });
    updateEl.textContent = `更新时间：${time}`;
  }
  const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
  filterButtons.forEach((btn) => {
    const label = btn.dataset.label || btn.textContent.trim();
    const filter = btn.dataset.filter;
    const count =
      filter === "all"
        ? items.length
        : items.filter((item) => item.category === filter).length;
    btn.textContent = `${label} (${count})`;
  });
};

const loadNews = async (forceRefresh) => {
  try {
    const baseUrl = "/api/news?lang=cn";
    const url = forceRefresh
      ? `${baseUrl}&refresh=1&_=${Date.now()}`
      : `${baseUrl}&_=${Date.now()}`;
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Feed request failed");
    }
    const data = await response.json();
    if (!Array.isArray(data.items) || !data.items.length) {
      return;
    }
    if (forceRefresh) {
      newsState.refreshSeed = Date.now();
    }
    newsState.items = data.items;
    newsState.page = 1;
    renderHeadlines(data.items);
    renderNewsGrid(data.items, newsState.currentFilter);
    renderTicker(data.items);
    renderHotList(data.items);
    updateStats(data.items, data.sources || [], data.updatedAt);
  } catch (error) {
    console.warn("Failed to load news feeds.");
  }
};

const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));

const applyFilter = (filter) => {
  newsState.currentFilter = filter;
  newsState.page = 1;
  renderNewsGrid(newsState.items, filter);
};

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const filter = btn.dataset.filter;
    filterButtons.forEach((item) => item.classList.remove("active"));
    btn.classList.add("active");
    applyFilter(filter);
  });
});

const modeToggle = document.querySelector(".mode-toggle");
const storedTheme = localStorage.getItem("ai-news-theme");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

if (storedTheme) {
  document.body.dataset.theme = storedTheme;
}

if (!storedTheme && prefersDark) {
  document.body.dataset.theme = "dark";
}

const syncToggleState = () => {
  const isDark = document.body.dataset.theme === "dark";
  modeToggle.setAttribute("aria-pressed", String(isDark));
  modeToggle.innerHTML = isDark ? "夜间模式" : "日间模式";
};

syncToggleState();

modeToggle.addEventListener("click", () => {
  const nextTheme =
    document.body.dataset.theme === "dark" ? "light" : "dark";
  document.body.dataset.theme = nextTheme;
  localStorage.setItem("ai-news-theme", nextTheme);
  syncToggleState();
});

syncCarousel();
let loading = false;
const refreshNews = async (forceRefresh) => {
  if (loading) {
    return;
  }
  loading = true;
  await loadNews(forceRefresh);
  loading = false;
};

refreshNews(false);
setInterval(() => refreshNews(false), 120000);
loadEvents();

const refreshBtn = document.querySelector(".refresh-btn");
if (refreshBtn) {
  refreshBtn.addEventListener("click", async () => {
    refreshBtn.classList.add("loading");
    refreshBtn.textContent = "正在刷新...";
    await refreshNews(true);
    refreshBtn.classList.remove("loading");
    refreshBtn.textContent = "刷新";
  });
}

const pagination = document.querySelector(".news-pagination");
if (pagination) {
  const prevBtn = pagination.querySelector(".page-btn.prev");
  const nextBtn = pagination.querySelector(".page-btn.next");
  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      if (newsState.page > 1) {
        newsState.page -= 1;
        renderNewsGrid(newsState.items, newsState.currentFilter);
        window.scrollTo({ top: pagination.offsetTop - 120, behavior: "smooth" });
      }
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      newsState.page += 1;
      renderNewsGrid(newsState.items, newsState.currentFilter);
      window.scrollTo({ top: pagination.offsetTop - 120, behavior: "smooth" });
    });
  }
}

const subscribeForm = document.querySelector(".subscribe-form");
if (subscribeForm) {
  subscribeForm.addEventListener("submit", (event) => {
    event.preventDefault();
  });
}
