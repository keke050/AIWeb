const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getImageUrl = (item) => item.image || item.logo || "";

const buildTags = (tags) => {
  if (!Array.isArray(tags) || !tags.length) {
    return "";
  }
  return tags
    .slice(0, 4)
    .map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`)
    .join("");
};

const buildCard = (item) => {
  const card = document.createElement("article");
  card.className = "catalog-card glass";
  const keywords = Array.isArray(item.keywords) ? item.keywords : [];
  const imageUrl = getImageUrl(item);
  const query = encodeURIComponent(keywords.join(","));
  const title = encodeURIComponent(item.name || "");
  const subhead = encodeURIComponent(item.summary || "");
  const relatedLink = `/topic.html?q=${query}&title=${title}&subhead=${subhead}`;
  card.innerHTML = `
    ${
      imageUrl
        ? `<div class="catalog-media"><img src="${escapeHtml(
            imageUrl
          )}" alt="${escapeHtml(item.name)}" loading="lazy" /></div>`
        : ""
    }
    <div class="catalog-header">
      <h3>${escapeHtml(item.name)}</h3>
      ${item.url ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">官网</a>` : ""}
    </div>
    <p>${escapeHtml(item.summary || "暂无描述")}</p>
    <div class="catalog-tags">${buildTags(item.tags)}</div>
    <div class="catalog-actions">
      <a class="primary-link" href="${relatedLink}">查看相关资讯</a>
      ${item.url ? `<a class="secondary-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">打开官网</a>` : ""}
    </div>
  `;
  const img = card.querySelector("img");
  if (img) {
    img.addEventListener("error", () => {
      const wrapper = img.closest(".catalog-media");
      if (wrapper) {
        wrapper.remove();
      }
    });
  }
  return card;
};

const updateMeta = (total, type) => {
  const countEl = document.querySelector(".catalog-count");
  if (!countEl) {
    return;
  }
  const label = type === "tools" ? "AI 工具" : "技术博客";
  countEl.textContent = `收录 ${total} 个${label}`;
};

const loadCatalog = async () => {
  const grid = document.querySelector(".catalog-grid");
  if (!grid) {
    return;
  }
  const type = grid.dataset.catalog || "tools";
  try {
    const res = await fetch("/catalog.json", { cache: "no-store" });
    if (!res.ok) {
      throw new Error("catalog load failed");
    }
    const data = await res.json();
    const list = Array.isArray(data[type]) ? data[type] : [];
    grid.innerHTML = "";
    list.forEach((item) => grid.appendChild(buildCard(item)));
    updateMeta(list.length, type);
  } catch (error) {
    grid.innerHTML =
      '<div class="empty-state">暂无内容，请稍后再试。</div>';
  }
};

loadCatalog();
