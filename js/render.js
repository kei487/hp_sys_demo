import { formatDateJa, safeEmail, safeHttpUrl, selectSchedule } from "./schedule.js";

export const EMPTY_SCHEDULE_MESSAGE = "現在、公開中の出演予定はありません";
export const LOAD_ERROR_MESSAGE = "情報を読み込めませんでした";

function textOf(record, key) {
  const value = record?.[key];
  return typeof value === "string" ? value.trim() : "";
}

function clear(node) {
  node.replaceChildren();
}

function element(doc, tag, className, value) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = value;
  return node;
}

function showError(doc, node) {
  clear(node);
  node.appendChild(element(doc, "p", "load-error", LOAD_ERROR_MESSAGE));
}

function appendImage(doc, parent, url, alt, className) {
  const safe = safeHttpUrl(url);
  if (!safe) return;
  const img = doc.createElement("img");
  img.src = safe;
  img.alt = alt || "写真";
  img.className = className;
  img.addEventListener("error", () => {
    img.remove();
  });
  parent.appendChild(img);
}

function appendExternalLink(doc, parent, url, label, className) {
  const safe = safeHttpUrl(url);
  if (!safe) return null;
  const link = element(doc, "a", className, label);
  link.href = safe;
  if (/^https?:/i.test(safe)) {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  parent.appendChild(link);
  return link;
}

function safeVideoEmbedUrl(value) {
  const safe = safeHttpUrl(value);
  if (!safe) return "";
  try {
    const url = new URL(safe, "https://example.com");
    const host = url.hostname.toLowerCase();
    if (host === "youtu.be") {
      const id = url.pathname.slice(1).trim();
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : "";
    }
    if (host === "www.youtube.com" || host === "youtube.com" || host === "m.youtube.com") {
      if (url.pathname === "/watch") {
        const id = url.searchParams.get("v")?.trim() ?? "";
        return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : "";
      }
      if (url.pathname.startsWith("/embed/")) {
        const id = url.pathname.slice("/embed/".length).trim();
        return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : "";
      }
      if (url.pathname.startsWith("/shorts/")) {
        const id = url.pathname.slice("/shorts/".length).trim();
        return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : "";
      }
    }
    if (host === "vimeo.com" || host === "www.vimeo.com") {
      const id = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
      return /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : "";
    }
    if (host === "player.vimeo.com" && url.pathname.startsWith("/video/")) {
      const id = url.pathname.slice("/video/".length).trim();
      return /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : "";
    }
  } catch {
    return "";
  }
  return "";
}

function eventDetail(event) {
  const time = textOf(event, "time");
  const place = textOf(event, "place");
  if (time && place) return `${time} ｜ ${place}`;
  return time || place;
}

function isCanceled(event) {
  return String(event.status ?? "").trim() === "canceled";
}

function appendBadge(doc, parent) {
  parent.appendChild(element(doc, "span", "badge", "中止"));
}

function renderNext(doc, container, next) {
  clear(container);
  if (!next) {
    container.appendChild(element(doc, "p", "empty-message", EMPTY_SCHEDULE_MESSAGE));
    return;
  }
  container.appendChild(element(doc, "p", "next-date", formatDateJa(next.date)));
  const title = textOf(next, "title");
  if (title) {
    const titleNode = element(doc, "p", "next-title", title);
    if (isCanceled(next)) appendBadge(doc, titleNode);
    container.appendChild(titleNode);
  }
  const detail = eventDetail(next);
  if (detail) container.appendChild(element(doc, "p", "next-detail", detail));
  const note = textOf(next, "note");
  if (note) container.appendChild(element(doc, "p", "next-note multiline", note));
  const actions = element(doc, "div", "next-actions");
  const scheduleLink = element(doc, "a", "btn", "スケジュール一覧を見る");
  scheduleLink.href = "#schedule";
  actions.appendChild(scheduleLink);
  appendExternalLink(doc, actions, textOf(next, "event_url"), "イベントのページを見る", "btn btn-secondary");
  container.appendChild(actions);
}

function renderTable(doc, upcoming, next) {
  const table = element(doc, "table", "event-table");
  const thead = doc.createElement("thead");
  const headRow = doc.createElement("tr");
  ["日付", "時間", "場所", "内容", "備考"].forEach((label) => {
    headRow.appendChild(element(doc, "th", null, label));
  });
  thead.appendChild(headRow);
  const tbody = doc.createElement("tbody");
  upcoming.forEach((event) => {
    const row = doc.createElement("tr");
    if (event === next) row.classList.add("next");
    if (isCanceled(event)) row.classList.add("canceled");
    row.appendChild(element(doc, "td", null, formatDateJa(event.date)));
    row.appendChild(element(doc, "td", null, textOf(event, "time") || "—"));
    row.appendChild(element(doc, "td", null, textOf(event, "place") || "—"));
    const content = doc.createElement("td");
    content.appendChild(doc.createTextNode(textOf(event, "title") || "—"));
    if (isCanceled(event)) appendBadge(doc, content);
    const link = appendExternalLink(doc, content, textOf(event, "event_url"), "詳細", "event-link");
    if (link) {
      link.before(doc.createElement("br"));
    }
    row.appendChild(content);
    row.appendChild(element(doc, "td", "multiline", textOf(event, "note") || "—"));
    tbody.appendChild(row);
  });
  table.append(thead, tbody);
  return table;
}

function renderCards(doc, upcoming, next) {
  const list = element(doc, "ul", "event-cards");
  upcoming.forEach((event) => {
    const card = doc.createElement("li");
    card.className = "event-card";
    if (event === next) card.classList.add("next");
    if (isCanceled(event)) card.classList.add("canceled");
    const date = element(doc, "p", "event-card-date", formatDateJa(event.date));
    if (isCanceled(event)) appendBadge(doc, date);
    const title = textOf(event, "title");
    card.appendChild(date);
    if (title) card.appendChild(element(doc, "p", "event-card-title", title));
    const facts = doc.createElement("dl");
    [
      ["時間", textOf(event, "time")],
      ["場所", textOf(event, "place")],
      ["備考", textOf(event, "note")],
    ].forEach(([label, value]) => {
      if (!value) return;
      const wrap = doc.createElement("div");
      wrap.appendChild(element(doc, "dt", null, label));
      wrap.appendChild(element(doc, "dd", label === "備考" ? "multiline" : null, value));
      facts.appendChild(wrap);
    });
    if (facts.childElementCount) card.appendChild(facts);
    appendExternalLink(doc, card, textOf(event, "event_url"), "詳細", "event-link");
    list.appendChild(card);
  });
  return list;
}

function renderEvents(doc, result, today) {
  const nextBox = doc.getElementById("next-event");
  const list = doc.getElementById("event-list");
  if (!result?.ok || !Array.isArray(result.data)) {
    showError(doc, nextBox);
    showError(doc, list);
    return;
  }
  const { upcoming, next } = selectSchedule(result.data, today);
  renderNext(doc, nextBox, next);
  clear(list);
  if (upcoming.length === 0) {
    list.appendChild(element(doc, "p", "empty-message", EMPTY_SCHEDULE_MESSAGE));
    return;
  }
  list.append(renderTable(doc, upcoming, next), renderCards(doc, upcoming, next));
}

function appendOptionalImages(doc, parent, urls, altPrefix, listClass) {
  const safeUrls = urls.map((url) => safeHttpUrl(url)).filter(Boolean);
  if (!safeUrls.length) return;
  const list = element(doc, "ul", listClass);
  safeUrls.forEach((url, index) => {
    const item = doc.createElement("li");
    appendImage(doc, item, url, `${altPrefix}${index + 1}`, null);
    if (item.childElementCount) list.appendChild(item);
  });
  if (list.childElementCount) parent.appendChild(list);
}

function unescapeMarkdown(value) {
  return value.replace(/\\([\\`*_{}[\]()#+.!|-])/g, "$1");
}

function appendInlineMarkdown(doc, parent, text) {
  const pattern = /(!)?\[((?:\\.|[^\]])+)\]\((<[^>\s]+>|[^)\s]+)\)/g;
  let lastIndex = 0;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.appendChild(doc.createTextNode(text.slice(lastIndex, match.index)));
    }
    const isImage = Boolean(match[1]);
    const label = unescapeMarkdown(match[2]);
    if (isImage) {
      parent.appendChild(doc.createTextNode(label));
    } else {
      const rawUrl = match[3].startsWith("<") && match[3].endsWith(">")
        ? match[3].slice(1, -1)
        : match[3];
      const link = appendExternalLink(doc, parent, rawUrl, label, "inline-link");
      if (!link) parent.appendChild(doc.createTextNode(match[0]));
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parent.appendChild(doc.createTextNode(text.slice(lastIndex)));
  }
}

function appendRichTextBody(doc, parent, body) {
  const wrap = element(doc, "div", "text rich-text");
  const blocks = body.split(/\n{2,}/);
  blocks.forEach((block) => {
    if (!block.trim()) return;
    const paragraph = element(doc, "p", null);
    const lines = block.split("\n");
    lines.forEach((line, index) => {
      if (index > 0) paragraph.appendChild(doc.createElement("br"));
      appendInlineMarkdown(doc, paragraph, line);
    });
    wrap.appendChild(paragraph);
  });
  if (wrap.childElementCount) parent.appendChild(wrap);
}

function renderStorySection(doc, mount, result, emptyMessage, altPrefix, imageKeys, listClass) {
  if (!result?.ok || !result.data || typeof result.data !== "object" || Array.isArray(result.data)) {
    showError(doc, mount);
    return;
  }
  const data = result.data;
  const body = textOf(data, "body");
  const images = imageKeys.map((key) => textOf(data, key));
  clear(mount);
  if (body) appendRichTextBody(doc, mount, body);
  appendOptionalImages(doc, mount, images, altPrefix, listClass);
  if (!mount.childElementCount) {
    mount.appendChild(element(doc, "p", "empty-message", emptyMessage));
  }
}

function renderEncounter(doc, result) {
  renderStorySection(
    doc,
    doc.getElementById("encounter-mount"),
    result,
    "大道芸との出逢いはまだ登録されていません",
    "大道芸との出逢いの写真",
    ["image_1", "image_2"],
    "story-images story-images-pair"
  );
}

function renderMayumuto(doc, result) {
  renderStorySection(
    doc,
    doc.getElementById("mayumuto-mount"),
    result,
    "パントマイム舞⭐︎夢⭐︎踏についての文章はまだ登録されていません",
    "パントマイム舞⭐︎夢⭐︎踏の写真",
    ["image_1", "image_2", "image_3"],
    "story-images"
  );
}

function renderSite(doc, result, today) {
  const headerPhoto = doc.getElementById("header-profile-photo");
  const nameEl = doc.getElementById("stage-name");
  const taglineEl = doc.getElementById("site-tagline");
  const profile = doc.getElementById("profile-content");
  const contact = doc.getElementById("contact-box");
  const footer = doc.getElementById("footer-content");
  if (!result?.ok || !result.data || typeof result.data !== "object" || Array.isArray(result.data)) {
    nameEl.textContent = LOAD_ERROR_MESSAGE;
    taglineEl.textContent = "";
    clear(headerPhoto);
    showError(doc, profile);
    showError(doc, contact);
    showError(doc, footer);
    return;
  }

  const site = result.data;
  const stageName = textOf(site, "stage_name");
  const profileImage = textOf(site, "profile_image");
  nameEl.textContent = stageName;
  taglineEl.textContent = textOf(site, "tagline");
  if (stageName) doc.title = `${stageName} | 大道芸人`;

  clear(headerPhoto);
  appendImage(
    doc,
    headerPhoto,
    profileImage,
    stageName ? `${stageName}のプロフィール写真` : "プロフィール写真",
    "header-profile-photo"
  );

  clear(profile);
  const catchphrase = textOf(site, "catchphrase");
  if (catchphrase) profile.appendChild(element(doc, "p", "lead multiline", catchphrase));

  const introduction = textOf(site, "introduction");
  if (introduction) appendRichTextBody(doc, profile, introduction);

  const heroImage = textOf(site, "hero_image");
  const sectionPhoto = heroImage || profileImage;
  appendImage(
    doc,
    profile,
    sectionPhoto,
    stageName ? `${stageName}の写真` : "プロフィール写真",
    "hero-image"
  );

  const details = element(doc, "div", "profile-details");
  const rows = [
    ["芸名", stageName],
    ["本名", textOf(site, "real_name")],
    ["ジャンル", textOf(site, "genre")],
    ["活動エリア", textOf(site, "area")],
    ["出演時間", textOf(site, "duration")],
  ].filter(([, value]) => value);
  if (rows.length) {
    const dl = element(doc, "dl", "profile");
    rows.forEach(([label, value]) => {
      dl.appendChild(element(doc, "dt", null, label));
      dl.appendChild(element(doc, "dd", null, value));
    });
    details.appendChild(dl);
  }
  if (details.childElementCount) profile.appendChild(details);

  if (!profile.childElementCount) {
    profile.appendChild(element(doc, "p", "empty-message", "プロフィールはまだ登録されていません"));
  }

  const message = textOf(site, "contact_message");
  const email = safeEmail(textOf(site, "contact_email"));
  clear(contact);
  if (message) contact.appendChild(element(doc, "p", "text multiline", message));
  if (email) {
    const line = element(doc, "p");
    const link = element(doc, "a", "email", email);
    link.href = `mailto:${email}`;
    line.appendChild(link);
    contact.appendChild(line);
  }
  if (safeHttpUrl(textOf(site, "inquiry_url"))) {
    const line = element(doc, "p");
    appendExternalLink(doc, line, textOf(site, "inquiry_url"), "お問い合わせフォーム", null);
    contact.appendChild(line);
  }
  if (!contact.childElementCount) {
    contact.appendChild(element(doc, "p", "empty-message", "問い合わせ先はまだ設定されていません"));
  }

  clear(footer);
  if (email) {
    const line = element(doc, "p");
    line.appendChild(doc.createTextNode("依頼・お問い合わせ: "));
    const link = element(doc, "a", null, email);
    link.href = `mailto:${email}`;
    line.appendChild(link);
    footer.appendChild(line);
  }
  const year = today.slice(0, 4);
  const copy = stageName
    ? `© ${year} ${stageName}. All rights reserved.`
    : `© ${year} All rights reserved.`;
  footer.appendChild(element(doc, "p", null, copy));
  footer.appendChild(element(doc, "p", "credit", "Create by Keitaro NAKAMURA"));
}

function renderSns(doc, result) {
  const sns = doc.getElementById("sns-mount");
  if (!result?.ok || !result.data || typeof result.data !== "object" || Array.isArray(result.data)) {
    showError(doc, sns);
    return;
  }
  const data = result.data;
  const snsLinks = [
    [textOf(data, "instagram_url"), "Instagram"],
    [textOf(data, "youtube_url"), "YouTube"],
    [textOf(data, "x_url"), "X"],
    [textOf(data, "tiktok_url"), "TikTok"],
  ].filter(([url]) => safeHttpUrl(url));
  clear(sns);
  if (snsLinks.length) {
    const list = element(doc, "ul", "sns-list");
    snsLinks.forEach(([url, label]) => {
      const item = doc.createElement("li");
      appendExternalLink(doc, item, url, label, null);
      list.appendChild(item);
    });
    sns.appendChild(list);
  } else {
    sns.appendChild(element(doc, "p", "empty-message", "SNSリンクはまだ設定されていません"));
  }
}

function renderPerformanceIntro(doc, result) {
  const mount = doc.getElementById("performance-intro");
  if (!result?.ok || !result.data || typeof result.data !== "object" || Array.isArray(result.data)) {
    showError(doc, mount);
    return;
  }
  const body = textOf(result.data, "body");
  clear(mount);
  if (body) appendRichTextBody(doc, mount, body);
}

function renderPerformances(doc, result) {
  const mount = doc.getElementById("performance-mount");
  if (!result?.ok || !Array.isArray(result.data)) {
    showError(doc, mount);
    return;
  }
  const items = result.data.filter((item) => item && (textOf(item, "title") || textOf(item, "description") || safeHttpUrl(textOf(item, "image"))));
  clear(mount);
  if (!items.length) {
    mount.appendChild(element(doc, "p", "empty-message", "パフォーマンス内容はまだ登録されていません"));
    return;
  }
  const list = element(doc, "ul", "cards");
  items.forEach((item) => {
    const card = doc.createElement("li");
    const title = textOf(item, "title");
    appendImage(doc, card, textOf(item, "image"), title || "パフォーマンスの写真", null);
    if (title) card.appendChild(element(doc, "h3", null, title));
    const description = textOf(item, "description");
    if (description) card.appendChild(element(doc, "p", "multiline", description));
    list.appendChild(card);
  });
  mount.appendChild(list);
}

function renderHistory(doc, result) {
  const mount = doc.getElementById("history-mount");
  if (!result?.ok || !Array.isArray(result.data)) {
    showError(doc, mount);
    return;
  }
  const items = result.data.filter((item) => item && (textOf(item, "period") || textOf(item, "description")));
  clear(mount);
  if (!items.length) {
    mount.appendChild(element(doc, "p", "empty-message", "出演歴の詳細はまだ登録されていません"));
    return;
  }
  const list = element(doc, "ul", "history");
  items.forEach((item) => {
    const row = doc.createElement("li");
    const period = textOf(item, "period");
    if (period) row.appendChild(element(doc, "span", "year", period));
    row.appendChild(element(doc, "span", "desc multiline", textOf(item, "description")));
    list.appendChild(row);
  });
  mount.appendChild(list);
}

function achievementCaption(item) {
  return textOf(item, "caption") || textOf(item, "description");
}

function formatAchievementPeriod(value) {
  const period = String(value ?? "").trim();
  if (!period) return "";
  const match = period.match(/^(\d{4})-(\d{2})$/);
  if (match) {
    return `${Number(match[1])}年${Number(match[2])}月`;
  }
  return period;
}

function buildAchievementSlide(doc, item, index, total) {
  const slide = element(doc, "figure", "achievement-slide");
  slide.setAttribute("role", "group");
  slide.setAttribute("aria-roledescription", "スライド");
  slide.setAttribute("aria-label", `${index + 1} / ${total}`);
  if (index === 0) slide.classList.add("is-active");

  const caption = achievementCaption(item);
  const period = formatAchievementPeriod(textOf(item, "period"));
  const alt = caption || period || "出演歴の写真";
  appendImage(doc, slide, textOf(item, "image"), alt, "achievement-slide-image");

  if (caption || period) {
    const figcaption = element(doc, "figcaption", "achievement-slide-caption");
    if (period) figcaption.appendChild(element(doc, "span", "achievement-period", period));
    if (caption) figcaption.appendChild(element(doc, "span", "achievement-caption multiline", caption));
    slide.appendChild(figcaption);
  }
  return slide;
}

function mountAchievementSlideshow(doc, mount, items) {
  const INTERVAL_MS = 5000;
  const FADE_MS = 700;
  const CAPTION_DELAY_MS = INTERVAL_MS / 2;

  const slideshow = element(doc, "div", "achievement-slideshow");
  slideshow.setAttribute("role", "region");
  slideshow.setAttribute("aria-roledescription", "カルーセル");
  slideshow.setAttribute("aria-label", "出演歴の写真");

  const viewport = element(doc, "div", "achievement-slideshow-viewport");
  const slides = items.map((item, index) => buildAchievementSlide(doc, item, index, items.length));
  slides.forEach((slide) => viewport.appendChild(slide));

  const playPause = element(doc, "button", "achievement-playpause");
  playPause.type = "button";
  playPause.setAttribute("aria-label", "自動再生を一時停止");
  playPause.innerHTML = '<span class="achievement-playpause-icon" aria-hidden="true"></span>';
  viewport.appendChild(playPause);
  slideshow.appendChild(viewport);

  let current = 0;
  let playing = items.length > 1;
  let advanceTimer = null;
  let captionTimer = null;

  function clearTimers() {
    if (advanceTimer != null) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
    if (captionTimer != null) {
      clearTimeout(captionTimer);
      captionTimer = null;
    }
  }

  function hideCaptions() {
    slides.forEach((slide) => slide.classList.remove("is-caption-visible"));
  }

  function scheduleCaption() {
    if (captionTimer != null) {
      clearTimeout(captionTimer);
      captionTimer = null;
    }
    const active = slides[current];
    if (!active?.querySelector(".achievement-slide-caption")) return;
    captionTimer = setTimeout(() => {
      captionTimer = null;
      if (slides[current] === active) active.classList.add("is-caption-visible");
    }, CAPTION_DELAY_MS);
  }

  function show(index) {
    current = (index + items.length) % items.length;
    hideCaptions();
    slides.forEach((slide, i) => {
      slide.classList.toggle("is-active", i === current);
    });
    scheduleCaption();
  }

  function scheduleAdvance() {
    if (advanceTimer != null) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
    if (!playing || items.length < 2) return;
    advanceTimer = setTimeout(() => {
      advanceTimer = null;
      show(current + 1);
      scheduleAdvance();
    }, INTERVAL_MS);
  }

  function setPlaying(nextPlaying) {
    playing = nextPlaying && items.length > 1;
    playPause.classList.toggle("is-paused", !playing);
    playPause.setAttribute("aria-label", playing ? "自動再生を一時停止" : "自動再生を開始");
    clearTimers();
    if (playing) {
      if (!slides[current].classList.contains("is-caption-visible")) scheduleCaption();
      scheduleAdvance();
    }
  }

  playPause.addEventListener("click", () => setPlaying(!playing));

  show(0);
  if (items.length > 1) {
    setPlaying(true);
  } else {
    playPause.hidden = true;
    scheduleCaption();
  }

  slideshow.style.setProperty("--achievement-fade-ms", `${FADE_MS}ms`);
  mount.appendChild(slideshow);
}

function renderAchievements(doc, result) {
  const mount = doc.getElementById("achievements-mount");
  if (!result?.ok || !Array.isArray(result.data)) {
    showError(doc, mount);
    return;
  }
  const items = result.data.filter((item) => {
    if (!item) return false;
    return Boolean(safeHttpUrl(textOf(item, "image")) || achievementCaption(item) || textOf(item, "period"));
  });
  clear(mount);
  if (!items.length) {
    mount.appendChild(element(doc, "p", "empty-message", "出演歴の写真はまだ登録されていません"));
    return;
  }

  const withPhotos = items.filter((item) => safeHttpUrl(textOf(item, "image")));
  if (withPhotos.length) {
    mountAchievementSlideshow(doc, mount, withPhotos);
    return;
  }

  const list = element(doc, "ul", "achievements");
  items.forEach((item) => {
    const row = doc.createElement("li");
    const period = formatAchievementPeriod(textOf(item, "period"));
    const caption = achievementCaption(item);
    if (period) row.appendChild(element(doc, "span", "achievement-period", period));
    if (caption) row.appendChild(element(doc, "span", "achievement-caption multiline", caption));
    list.appendChild(row);
  });
  mount.appendChild(list);
}

function setNavVisibility(doc, sectionId, visible) {
  doc.querySelectorAll(`nav a[href="#${sectionId}"]`).forEach((link) => {
    link.hidden = !visible;
  });
}

function renderGallery(doc, result) {
  const section = doc.getElementById("gallery");
  const mount = doc.getElementById("gallery-mount");
  if (!result?.ok || !Array.isArray(result.data)) {
    section.hidden = false;
    setNavVisibility(doc, "gallery", true);
    showError(doc, mount);
    return;
  }
  const items = result.data.filter((item) => item && (safeHttpUrl(textOf(item, "image")) || textOf(item, "caption")));
  clear(mount);
  if (!items.length) {
    section.hidden = true;
    setNavVisibility(doc, "gallery", false);
    return;
  }
  const list = element(doc, "ul", "gallery");
  items.forEach((item) => {
    const figure = doc.createElement("figure");
    const caption = textOf(item, "caption");
    const alt = textOf(item, "alt_text") || caption || "写真";
    appendImage(doc, figure, textOf(item, "image"), alt, null);
    if (caption) figure.appendChild(element(doc, "figcaption", "multiline", caption));
    if (!figure.childElementCount) return;
    const card = doc.createElement("li");
    card.appendChild(figure);
    list.appendChild(card);
  });
  if (!list.childElementCount) {
    section.hidden = true;
    setNavVisibility(doc, "gallery", false);
    return;
  }
  mount.appendChild(list);
  section.hidden = false;
  setNavVisibility(doc, "gallery", true);
}

function renderVideos(doc, result) {
  const section = doc.getElementById("videos");
  const mount = doc.getElementById("videos-mount");
  clear(mount);
  if (!result?.ok || !Array.isArray(result.data)) {
    section.hidden = true;
    setNavVisibility(doc, "videos", false);
    return;
  }
  const items = result.data.filter((item) => item && safeVideoEmbedUrl(textOf(item, "video_url")));
  if (!items.length) {
    section.hidden = true;
    setNavVisibility(doc, "videos", false);
    return;
  }
  const list = element(doc, "ul", "video-gallery");
  items.forEach((item) => {
    const embedUrl = safeVideoEmbedUrl(textOf(item, "video_url"));
    if (!embedUrl) return;
    const card = doc.createElement("li");
    card.className = "video-card";
    const frame = element(doc, "div", "video-frame");
    const iframe = doc.createElement("iframe");
    iframe.src = embedUrl;
    iframe.title = textOf(item, "title") || "埋め込み動画";
    iframe.loading = "lazy";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.allowFullscreen = true;
    frame.appendChild(iframe);
    card.appendChild(frame);
    const title = textOf(item, "title");
    if (title) card.appendChild(element(doc, "h3", "video-title", title));
    const caption = textOf(item, "caption");
    if (caption) card.appendChild(element(doc, "p", "video-caption multiline", caption));
    list.appendChild(card);
  });
  if (!list.childElementCount) {
    section.hidden = true;
    setNavVisibility(doc, "videos", false);
    return;
  }
  mount.appendChild(list);
  section.hidden = false;
  setNavVisibility(doc, "videos", true);
}

export function renderPage(doc, content, today) {
  renderSite(doc, content.site, today);
  renderEvents(doc, content.events, today);
  renderEncounter(doc, content.encounter);
  renderAchievements(doc, content.achievements);
  renderHistory(doc, content.history);
  renderPerformanceIntro(doc, content.performanceIntro);
  renderPerformances(doc, content.performances);
  renderMayumuto(doc, content.mayumuto);
  renderGallery(doc, content.gallery);
  renderVideos(doc, content.videos);
  renderSns(doc, content.sns);
}
