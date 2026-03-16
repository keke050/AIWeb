const params = new URLSearchParams(window.location.search);
const eventId = params.get("id");

const titleEl = document.querySelector("#event-title");
const metaEl = document.querySelector("#event-meta");
const descEl = document.querySelector("#event-desc");
const agendaEl = document.querySelector("#event-agenda");
const topicsEl = document.querySelector("#event-topics");
const tagsEl = document.querySelector("#event-tags");
const registerEl = document.querySelector("#event-register");

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const renderError = () => {
  titleEl.textContent = "活动加载失败";
  descEl.textContent = "无法获取该活动详情，请稍后重试。";
};

const renderEvent = (event) => {
  titleEl.textContent = event.title;
  metaEl.textContent = `${event.date} · ${event.location}`;
  descEl.textContent = event.description;
  tagsEl.innerHTML = `
    <span class="tag">#${escapeHtml(event.month)}</span>
    <span class="tag">#${escapeHtml(event.day)}</span>
  `;
  agendaEl.innerHTML = (event.agenda || [])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("");
  topicsEl.innerHTML = (event.topics || [])
    .map((topic) => `<span class="tag">#${escapeHtml(topic)}</span>`)
    .join("");
  if (event.registerUrl) {
    registerEl.innerHTML = `报名入口：<a class="event-link" href="${escapeHtml(
      event.registerUrl
    )}" target="_blank" rel="noopener noreferrer">查看详情</a>`;
  } else {
    registerEl.textContent = "报名入口将于活动官网公布。";
  }
};

if (!eventId) {
  renderError();
} else {
  fetch("/events.json", { cache: "no-store" })
    .then((res) => res.json())
    .then((events) => {
      const event = Array.isArray(events)
        ? events.find((item) => item.id === eventId)
        : null;
      if (!event) {
        renderError();
        return;
      }
      renderEvent(event);
    })
    .catch(() => {
      renderError();
    });
}