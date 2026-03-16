const params = new URLSearchParams(window.location.search);
const targetUrl = params.get("u");

const sourceEl = document.querySelector(".article-source");
const titleEl = document.querySelector(".article-title");
const metaEl = document.querySelector(".article-meta");
const linkEl = document.querySelector(".article-actions .primary-link");
const heroImg = document.querySelector(".article-hero img");
const summaryEl = document.querySelector(".article-summary");
const contentEl = document.querySelector(".article-content");
const loadFullBtn = document.querySelector("#load-full");

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const renderError = () => {
  titleEl.textContent = "资讯加载失败";
  summaryEl.textContent = "无法获取该资讯内容，请稍后重试。";
};

const fetchArticle = (full) =>
  fetch(
    `/api/article?u=${encodeURIComponent(targetUrl)}${
      full ? "&full=1" : ""
    }`,
    { cache: "no-store" }
  );

const renderContent = (data) => {
  sourceEl.textContent = data.sourceLabel || data.source || "AI Pulse";
  titleEl.textContent = data.title;
  metaEl.textContent = data.publishedAt
    ? `发布时间：${new Date(data.publishedAt).toLocaleString("zh-CN")}`
    : "发布时间：未知";
  linkEl.href = data.link || targetUrl;
  summaryEl.textContent = data.summary || "暂无摘要";

  if (data.image) {
    heroImg.src = data.imageProxy || data.image;
    heroImg.alt = data.title;
    heroImg.addEventListener("error", () => {
      if (data.image && heroImg.src !== data.image) {
        heroImg.src = data.image;
        return;
      }
      heroImg.closest(".article-hero").style.display = "none";
    });
  } else {
    heroImg.closest(".article-hero").style.display = "none";
  }

  const paragraphs = Array.isArray(data.content) ? data.content : [];
  contentEl.innerHTML = paragraphs
    .map((text) => `<p>${escapeHtml(text)}</p>`)
    .join("");
};

const loadArticle = async (preferFull) => {
  try {
    const res = await fetchArticle(preferFull);
    const data = await res.json();
    if (!data || !data.title) {
      renderError();
      return null;
    }
    renderContent(data);
    return data;
  } catch (error) {
    renderError();
    return null;
  }
};

if (!targetUrl) {
  renderError();
} else {
  loadArticle(true).then((data) => {
    if (!data) {
      return;
    }
    if (loadFullBtn) {
      loadFullBtn.style.display = data.hasMore ? "inline-flex" : "none";
      loadFullBtn.onclick = async () => {
        loadFullBtn.disabled = true;
        loadFullBtn.textContent = "正在加载...";
        try {
          const res = await fetchArticle(true);
          const fullData = await res.json();
          renderContent(fullData);
          loadFullBtn.style.display = "none";
        } catch (error) {
          loadFullBtn.disabled = false;
          loadFullBtn.textContent = "展开全文";
        }
      };
    }
  });
}