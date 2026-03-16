const listEl = document.querySelector("#events-list");
const emptyEl = document.querySelector("#events-empty");
const countEl = document.querySelector("#events-count");
const updateEl = document.querySelector("#events-update");
const refreshBtn = document.querySelector("#events-refresh");

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const renderEvents = (events) => {
  if (!listEl) {
    return;
  }
  listEl.innerHTML = events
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
            <span class="event-link">${escapeHtml(event.location)}</span>
          </div>
        </a>
      `
    )
    .join("");

  if (emptyEl) {
    emptyEl.style.display = events.length === 0 ? "block" : "none";
  }
  if (countEl) {
    countEl.textContent = `活动数量：${events.length}`;
  }
};

const loadEvents = async () => {
  try {
    const res = await fetch("/events.json", { cache: "no-store" });
    if (!res.ok) {
      throw new Error("Failed");
    }
    const data = await res.json();
    const events = Array.isArray(data) ? data : [];
    renderEvents(events);
    if (updateEl) {
      const time = new Date().toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      });
      updateEl.textContent = `更新时间：${time}`;
    }
  } catch (error) {
    if (emptyEl) {
      emptyEl.style.display = "block";
    }
  }
};

if (refreshBtn) {
  refreshBtn.addEventListener("click", () => {
    refreshBtn.classList.add("loading");
    refreshBtn.textContent = "正在刷新...";
    loadEvents().finally(() => {
      refreshBtn.classList.remove("loading");
      refreshBtn.textContent = "刷新活动列表";
    });
  });
}

loadEvents();