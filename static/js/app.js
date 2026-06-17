/* ============================================================
   BigQuery Release Notes Viewer — app.js
   ============================================================ */

"use strict";

// ── DOM refs ──────────────────────────────────────────────────
const refreshBtn      = document.getElementById("refresh-btn");
const spinner         = document.getElementById("spinner");
const refreshIcon     = document.getElementById("refresh-icon");
const lastUpdatedEl   = document.getElementById("last-updated");
const statBar         = document.getElementById("stats-bar");
const statCount       = document.getElementById("stat-count");
const statUpdated     = document.getElementById("stat-updated");
const emptyState      = document.getElementById("empty-state");
const errorState      = document.getElementById("error-state");
const errorMsg        = document.getElementById("error-msg");
const cardsContainer  = document.getElementById("cards-container");

const tweetModal      = document.getElementById("tweet-modal");
const modalClose      = document.getElementById("modal-close");
const tweetTextarea   = document.getElementById("tweet-text");
const charCounter     = document.getElementById("char-counter");
const tweetLink       = document.getElementById("tweet-link");

// ── State ─────────────────────────────────────────────────────
let isLoading = false;

// ── Fetch release notes ───────────────────────────────────────
async function fetchReleaseNotes() {
  if (isLoading) return;
  isLoading = true;

  // UI: show spinner, disable button
  refreshBtn.disabled = true;
  spinner.classList.add("active");
  refreshIcon.classList.add("hidden");

  // Hide states
  emptyState.hidden   = true;
  errorState.hidden   = true;
  statBar.hidden      = true;

  try {
    const resp = await fetch("/api/release-notes");
    const data = await resp.json();

    if (!resp.ok || !data.success) {
      throw new Error(data.error || `HTTP ${resp.status}`);
    }

    renderCards(data.entries);
    statCount.textContent   = data.count;
    statUpdated.textContent = formatFeedDate(data.feed_updated);
    statBar.hidden          = false;
    lastUpdatedEl.textContent = `Refreshed ${new Date().toLocaleTimeString()}`;

  } catch (err) {
    showError(err.message);
  } finally {
    isLoading = false;
    refreshBtn.disabled = false;
    spinner.classList.remove("active");
    refreshIcon.classList.remove("hidden");
  }
}

// ── Render cards ──────────────────────────────────────────────
function renderCards(entries) {
  cardsContainer.innerHTML = "";

  if (!entries || entries.length === 0) {
    emptyState.hidden = false;
    return;
  }

  entries.forEach((entry, i) => {
    const card = buildCard(entry, i);
    cardsContainer.appendChild(card);
  });
}

function buildCard(entry, index) {
  const article = document.createElement("article");
  article.className  = "release-card";
  article.role       = "listitem";
  article.style.animationDelay = `${Math.min(index * 40, 400)}ms`;

  // Sanitised plain-text snippet for tweet default
  const plainText = htmlToPlainText(entry.content || "").slice(0, 200).trimEnd();

  article.innerHTML = `
    <div class="card-header">
      <div class="card-date-pill">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
          <line x1="16" y1="2" x2="16" y2="6"/>
          <line x1="8"  y1="2" x2="8"  y2="6"/>
          <line x1="3"  y1="10" x2="21" y2="10"/>
        </svg>
        ${escHtml(entry.published || "—")}
      </div>
      <span class="card-title">${escHtml(entry.title || "Release Notes")}</span>
    </div>

    <div class="card-body">
      <div class="card-content" id="content-${index}">
        ${entry.content || "<em>No content available.</em>"}
      </div>
    </div>

    <div class="card-footer">
      <button class="btn-expand" id="expand-btn-${index}"
              aria-expanded="false" aria-controls="content-${index}">
        Read more <span class="expand-arrow">↓</span>
      </button>
      <button class="btn-tweet" id="tweet-btn-${index}"
              aria-label="Tweet about this release note">
        <svg class="x-logo" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
        Tweet
      </button>
    </div>
  `;

  // ── Expand / collapse ────────────────────────────────────────
  const expandBtn = article.querySelector(`#expand-btn-${index}`);
  const contentEl = article.querySelector(`#content-${index}`);

  expandBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isExpanded = contentEl.classList.toggle("expanded");
    expandBtn.setAttribute("aria-expanded", String(isExpanded));
    expandBtn.innerHTML = isExpanded
      ? `Read less <span class="expand-arrow" style="transform:rotate(180deg)">↓</span>`
      : `Read more <span class="expand-arrow">↓</span>`;
  });

  // ── Tweet button ─────────────────────────────────────────────
  const tweetBtn = article.querySelector(`#tweet-btn-${index}`);
  tweetBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openTweetModal(entry, plainText);
  });

  return article;
}

// ── Tweet modal ───────────────────────────────────────────────
function openTweetModal(entry, plainText) {
  const defaultText = buildDefaultTweet(entry, plainText);
  tweetTextarea.value = defaultText;
  updateCharCounter();
  tweetLink.href = buildTweetUrl(defaultText);
  tweetModal.hidden = false;
  tweetTextarea.focus();
}

function buildDefaultTweet(entry, plainText) {
  const date  = entry.published || "";
  const title = entry.title     || "BigQuery release notes";
  const link  = entry.link      || "https://cloud.google.com/bigquery/docs/release-notes";

  let body = plainText || "";
  // Construct tweet, leaving room for link (≈23 chars) and overhead
  const prefix = `📢 ${title}${date ? ` (${date})` : ""}: `;
  const suffix = `\n\n${link}`;
  const maxBody = 280 - prefix.length - suffix.length;
  if (body.length > maxBody) {
    body = body.slice(0, maxBody - 1) + "…";
  }
  return `${prefix}${body}${suffix}`;
}

function buildTweetUrl(text) {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

// Keep tweet link updated as user edits
tweetTextarea.addEventListener("input", () => {
  updateCharCounter();
  tweetLink.href = buildTweetUrl(tweetTextarea.value);
});

function updateCharCounter() {
  const len = tweetTextarea.value.length;
  charCounter.textContent = `${len} / 280`;
  charCounter.classList.toggle("near-limit", len >= 240 && len <= 280);
  charCounter.classList.toggle("over-limit", len > 280);
}

// Close modal
modalClose.addEventListener("click", closeTweetModal);
tweetModal.addEventListener("click", (e) => {
  if (e.target === tweetModal) closeTweetModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !tweetModal.hidden) closeTweetModal();
});
function closeTweetModal() { tweetModal.hidden = true; }

// ── Error display ─────────────────────────────────────────────
function showError(message) {
  cardsContainer.innerHTML = "";
  errorMsg.textContent = message;
  errorState.hidden = false;
  emptyState.hidden = true;
}

// ── Helpers ───────────────────────────────────────────────────
function escHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function htmlToPlainText(html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return (tmp.textContent || tmp.innerText || "").replace(/\s+/g, " ").trim();
}

function formatFeedDate(isoStr) {
  if (!isoStr) return "—";
  try {
    return new Date(isoStr).toLocaleDateString(undefined, {
      year: "numeric", month: "long", day: "numeric",
    });
  } catch {
    return isoStr;
  }
}

// ── Boot ──────────────────────────────────────────────────────
refreshBtn.addEventListener("click", fetchReleaseNotes);
// Auto-load on page open
fetchReleaseNotes();
