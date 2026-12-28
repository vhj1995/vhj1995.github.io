/* ==========================================================================
   vhj1995.github.io — Interactive App + Live GitHub Releases Sync
   ========================================================================== */

(() => {
  "use strict";

  const cfg = window.SITE_CONFIG;
  let projects = JSON.parse(JSON.stringify(window.FALLBACK_PROJECTS || []));
  let activeFilter = "all";
  let searchQuery = "";
  let sortMode = "featured";
  let activeStageId = "winx-cleanup-and-uninstaller";
  let syncMode = "fallback"; // "live" | "cache" | "fallback"

  const CACHE_KEY = `vhj1995_gh_cache_v1`;
  const THEME_KEY = `vhj1995_theme`;

  // ---------- Helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return "—";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(bytes >= 100 * 1024 * 1024 ? 1 : 2)} MB`;
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString();
  }

  function detectKind(filename) {
    const lower = filename.toLowerCase();
    if (lower.endsWith(".sha256") || lower.endsWith(".sha512")) return "SHA256";
    if (lower.includes("extension") && lower.endsWith(".zip")) return "EXT";
    if (lower.endsWith(".msi")) return "MSI";
    if (lower.endsWith(".exe")) return "EXE";
    if (lower.endsWith(".zip") || lower.endsWith(".7z")) return "ZIP";
    return "FILE";
  }

  function friendlyAssetLabel(name, kind) {
    const lower = name.toLowerCase();
    if (kind === "SHA256") return "SHA-256 Checksum";
    if (kind === "EXT") return "Chrome / Edge Extension";
    if (lower.includes("portable") && kind === "EXE") return "Portable Single-File EXE";
    if (lower.includes("portable") && kind === "ZIP") return "Portable ZIP (Zero Install)";
    if (lower.includes("setup") || lower.includes("installer")) return "Windows Setup Installer";
    if (kind === "MSI") return "MSI Installer";
    if (kind === "ZIP") return "ZIP Archive";
    return name;
  }

  function relativeDate(iso) {
    if (!iso) return "";
    const diff = Date.now() - new Date(iso).getTime();
    const days = Math.floor(diff / 86400000);
    if (days <= 0) return "Updated today";
    if (days === 1) return "Updated yesterday";
    if (days < 30) return `Updated ${days}d ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `Updated ${months}mo ago`;
    const years = Math.floor(months / 12);
    return `Updated ${years}y ago`;
  }

  function showToast(msg) {
    const region = $("#toastRegion");
    if (!region) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    region.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "opacity 0.25s, transform 0.25s";
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  function iconClass(style) {
    if (style === "contained") return "style-contained";
    if (style === "light-plate") return "style-light-plate";
    return "";
  }

  // ---------- Theme (Light Mode Default, Dark Mode Hidden) ----------
  function initTheme() {
    document.documentElement.setAttribute("data-theme", "light");
    try {
      localStorage.removeItem(THEME_KEY);
    } catch { /* ignore storage errors */ }
  }

  // ---------- Spotlight Pointer Tracking ----------
  function bindSpotlights() {
    $$(".spotlight").forEach((el) => {
      if (el.dataset.spotBound) return;
      el.dataset.spotBound = "1";
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
    });
  }

  // ---------- Render Stats & Footer ----------
  function renderStats() {
    const totalDl = projects.reduce((sum, p) => sum + (p.totalDownloads || 0), 0);
    const totalStars = projects.reduce((sum, p) => sum + (p.stars || 0), 0);
    $("#statProjects").textContent = formatNumber(projects.length);
    $("#statDownloads").textContent = formatNumber(totalDl);
    $("#statStars").textContent = formatNumber(totalStars);
    $("#countAll").textContent = String(projects.length);
    $("#year").textContent = String(new Date().getFullYear());

    const footerLinks = $("#footerRepoLinks");
    if (footerLinks) {
      footerLinks.innerHTML = projects
        .map((p) => `<a href="${esc(p.htmlUrl)}" target="_blank" rel="noopener noreferrer">${esc(p.name)}</a>`)
        .join("");
    }

    const syncDot = $(".sync-dot");
    const syncText = $("#syncStatusText");
    const badgeText = $("#syncBadgeText");
    if (syncMode === "live") {
      syncDot?.classList.remove("fallback");
      if (syncText) syncText.textContent = "Synced live with GitHub API";
      if (badgeText) badgeText.textContent = "Live from GitHub";
    } else if (syncMode === "cache") {
      syncDot?.classList.remove("fallback");
      if (syncText) syncText.textContent = "Synced with GitHub (cached)";
      if (badgeText) badgeText.textContent = "GitHub Synced";
    } else {
      syncDot?.classList.add("fallback");
      if (syncText) syncText.textContent = "Showing latest bundled metadata";
      if (badgeText) badgeText.textContent = "Direct Releases";
    }
  }

  // ---------- Render Projects ----------
  function getFilteredProjects() {
    const q = searchQuery.trim().toLowerCase();
    let list = projects.filter((p) => {
      if (activeFilter !== "all" && p.category !== activeFilter) return false;
      if (!q) return true;
      const hay = [
        p.name,
        p.tagline,
        p.description,
        p.language,
        p.categoryLabel,
        p.license,
        ...(p.stack || []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    if (sortMode === "downloads") {
      list.sort((a, b) => (b.totalDownloads || 0) - (a.totalDownloads || 0));
    } else if (sortMode === "updated") {
      list.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
    } else if (sortMode === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      list.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
    }
    return list;
  }

  function renderProjects() {
    const grid = $("#projectsGrid");
    const empty = $("#emptyState");
    const list = getFilteredProjects();

    if (!list.length) {
      grid.innerHTML = "";
      empty.classList.remove("hidden");
      return;
    }
    empty.classList.add("hidden");

    grid.innerHTML = list
      .map((p) => {
        const hasAssets = p.assets && p.assets.length > 0;
        const primaryAsset = hasAssets ? p.assets.find((a) => a.primary) || p.assets[0] : null;
        const extraAssets = hasAssets && p.assets.length > 1;
        const verLabel = p.latestVersion || "Source";

        const downloadControl = primaryAsset
          ? extraAssets
            ? `
              <div class="dl-group">
                <a href="${esc(primaryAsset.url)}" class="btn btn-primary btn-sm btn-dl-left" target="_blank" rel="noopener noreferrer">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  <span>Download</span>
                </a>
                <button type="button" class="btn btn-primary btn-sm btn-dl-toggle" data-dl-toggle="${esc(p.id)}" aria-label="More download options for ${esc(p.name)}">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>
                </button>
                <div class="dl-menu" data-dl-menu="${esc(p.id)}">
                  ${p.assets
                    .map(
                      (a) => `
                    <a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer" class="dl-menu-item">
                      <div>
                        <strong>${esc(a.label)}</strong>
                        <span>${esc(a.kind)} · ${esc(a.sizeLabel)}</span>
                      </div>
                      <span class="fmt-badge fmt-${esc(a.kind)}">${esc(a.kind)}</span>
                    </a>`
                    )
                    .join("")}
                </div>
              </div>`
            : `
              <a href="${esc(primaryAsset.url)}" class="btn btn-primary btn-sm btn-download-main" target="_blank" rel="noopener noreferrer">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                <span>Download (${esc(primaryAsset.sizeLabel)})</span>
              </a>`
          : `
            <a href="${esc(p.releasesUrl)}" class="btn btn-glass btn-sm btn-download-main" target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>
              <span>Source &amp; Releases</span>
            </a>`;

        const dlBadge =
          p.totalDownloads > 0
            ? `<span class="meta-stat" title="Total release downloads"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>${formatNumber(p.totalDownloads)}</span>`
            : `<span class="meta-stat">${esc(p.license || "OSS")}</span>`;

        return `
          <article class="project-card glass-panel spotlight" data-project-card="${esc(p.id)}">
            <div class="card-top">
              <div class="app-icon-wrap ${iconClass(p.iconStyle)}">
                <img src="${esc(p.icon)}" alt="${esc(p.name)} icon" loading="lazy" />
              </div>
              <div class="card-badges">
                <span class="badge badge-ver" style="background: ${esc(p.accent || "#3b82f6")}">${esc(verLabel)}</span>
                ${p.totalDownloads >= 500 ? `<span class="badge badge-dl">Popular</span>` : `<span class="badge">${esc(p.language || "App")}</span>`}
              </div>
            </div>

            <div class="badge-cat">
              <span class="cat-dot" style="background: ${esc(p.accent || "#3b82f6")}"></span>
              <span>${esc(p.categoryLabel)}</span>
            </div>

            <h3 class="card-title">${esc(p.name)}</h3>
            <p class="card-tagline">${esc(p.tagline)}</p>
            <p class="card-desc">${esc(p.description)}</p>

            <div class="stack-tags">
              ${(p.stack || []).slice(0, 4).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}
            </div>

            <div class="card-meta-row">
              <div class="meta-group">
                ${dlBadge}
                <span class="meta-stat" title="GitHub stars"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>${formatNumber(p.stars)}</span>
              </div>
              <span>${esc(relativeDate(p.updatedAt))}</span>
            </div>

            <div class="card-actions">
              ${downloadControl}
              <button type="button" class="btn btn-ghost btn-sm" data-open-modal="${esc(p.id)}">
                Details
              </button>
            </div>
          </article>
        `;
      })
      .join("");

    bindSpotlights();
  }

  // ---------- Render Direct Downloads Table ----------
  function renderDownloadsTable() {
    const tbody = $("#downloadsTableBody");
    if (!tbody) return;

    const rows = [];
    projects.forEach((p) => {
      if (p.assets && p.assets.length) {
        p.assets.forEach((a) => {
          rows.push({
            project: p,
            asset: a,
          });
        });
      }
    });

    tbody.innerHTML = rows
      .map(({ project: p, asset: a }) => {
        return `
          <tr>
            <td>
              <div class="dl-app-cell">
                <span class="dl-mini-icon ${iconClass(p.iconStyle)}">
                  <img src="${esc(p.icon)}" alt="" loading="lazy" />
                </span>
                <span>${esc(p.name)}</span>
              </div>
            </td>
            <td>${esc(a.label)}</td>
            <td><span class="fmt-badge fmt-${esc(a.kind)}">${esc(a.kind)}</span></td>
            <td class="mono">${esc(p.latestVersion)}</td>
            <td class="mono">${esc(a.sizeLabel)}</td>
            <td class="mono">${formatNumber(a.downloadCount)}</td>
            <td class="align-right">
              <a href="${esc(a.url)}" class="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                <span>Get</span>
              </a>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  // ---------- Hero Stage ----------
  function initStage() {
    const meta = {
      winx: {
        id: "winx-cleanup-and-uninstaller",
        name: "WinX Cleanup Free",
        sub: () => {
          const p = projects.find((x) => x.id === "winx-cleanup-and-uninstaller");
          return `${p?.latestVersion || "v1.1.1"} · Portable EXE · ${p?.assets?.[0]?.sizeLabel || "84.8 MB"}`;
        },
      },
      idm: {
        id: "instant-download-manager",
        name: "Instant Download Manager Free",
        sub: () => {
          const p = projects.find((x) => x.id === "instant-download-manager");
          return `${p?.latestVersion || "v0.8.1"} · Setup / MSI / Portable / Extension`;
        },
      },
    };

    const switchPreview = (key) => {
      const m = meta[key];
      if (!m) return;
      activeStageId = m.id;
      $$(".stage-tab").forEach((t) => {
        const active = t.dataset.preview === key;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
      });
      $$(".stage-img").forEach((img) => {
        img.classList.toggle("active", img.dataset.previewImg === key);
      });
      const sm = $("#stageMeta");
      if (sm) {
        sm.innerHTML = `<span class="stage-app-name">${esc(m.name)}</span><span class="stage-app-ver mono">${esc(m.sub())}</span>`;
      }
    };

    $$(".stage-tab").forEach((tab) => {
      tab.addEventListener("click", () => switchPreview(tab.dataset.preview));
    });

    $("#stageActionBtn")?.addEventListener("click", () => openModal(activeStageId));
    switchPreview("winx");
  }

  // ---------- Project Detail Modal ----------
  function openModal(id) {
    const p = projects.find((x) => x.id === id);
    if (!p) return;

    const modal = $("#projectModal");
    const body = $("#modalBody");

    const shotsHtml =
      p.screenshots && p.screenshots.length
        ? `
        <div class="modal-shot-viewer">
          <img src="${esc(p.screenshots[0].src)}" alt="${esc(p.screenshots[0].caption)}" class="modal-shot-main" id="modalMainShot" />
          <div class="modal-shot-caption">
            <span id="modalShotCaption">${esc(p.screenshots[0].caption)}</span>
            <span class="mono">${p.screenshots.length} screenshot${p.screenshots.length > 1 ? "s" : ""}</span>
          </div>
        </div>
        ${
          p.screenshots.length > 1
            ? `<div class="modal-thumbs">
                ${p.screenshots
                  .map(
                    (s, i) => `
                  <button type="button" class="modal-thumb ${i === 0 ? "active" : ""}" data-shot-idx="${i}" aria-pressed="${i === 0 ? "true" : "false"}" aria-label="View screenshot: ${esc(s.caption)}">
                    <img src="${esc(s.src)}" alt="" />
                  </button>`
                  )
                  .join("")}
              </div>`
            : ""
        }`
        : "";

    const assetsHtml =
      p.assets && p.assets.length
        ? `<div class="modal-assets">
            ${p.assets
              .map(
                (a) => `
              <div class="asset-row">
                <div class="asset-info">
                  <strong>${esc(a.label)}</strong>
                  <span>${esc(a.name)} · ${esc(a.sizeLabel)} · ${formatNumber(a.downloadCount)} downloads</span>
                </div>
                <div class="asset-btns">
                  <button type="button" class="btn btn-ghost btn-sm" data-copy-url="${esc(a.url)}">Copy Link</button>
                  <a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Download</a>
                </div>
              </div>`
              )
              .join("")}
          </div>`
        : `<p class="modal-desc">${esc(p.sourceNote || "Check GitHub Releases or build from source.")}</p>`;

    body.innerHTML = `
      <div class="modal-head">
        <div class="app-icon-wrap ${iconClass(p.iconStyle)}">
          <img src="${esc(p.icon)}" alt="${esc(p.name)} icon" />
        </div>
        <div>
          <h2 class="modal-title" id="modalTitle">${esc(p.name)}</h2>
          <p class="modal-sub">${esc(p.tagline)}</p>
          <div class="modal-badges">
            <span class="badge badge-ver" style="background: ${esc(p.accent || "#3b82f6")}">${esc(p.latestVersion)}</span>
            <span class="badge">${esc(p.platform)}</span>
            <span class="badge">${esc(p.license)} License</span>
            <span class="badge">${formatNumber(p.totalDownloads)} downloads</span>
          </div>
        </div>
      </div>

      ${shotsHtml}

      <p class="modal-desc">${esc(p.description)}</p>

      <div class="modal-section-title">Key Highlights</div>
      <ul class="feature-list">
        ${(p.features || [])
          .map(
            (f) => `
          <li>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            <span>${esc(f)}</span>
          </li>`
          )
          .join("")}
      </ul>

      <div class="modal-section-title">Downloads</div>
      ${assetsHtml}

      <div class="modal-footer-links">
        <a href="${esc(p.htmlUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-glass btn-sm">View Source on GitHub</a>
        <a href="${esc(p.releasesUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">All Releases</a>
        <a href="${esc(p.htmlUrl)}/issues" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">Report Issue</a>
      </div>
    `;

    // Bind screenshot switcher
    $$(".modal-thumb", body).forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.shotIdx);
        const shot = p.screenshots[idx];
        if (!shot) return;
        $("#modalMainShot").src = shot.src;
        $("#modalMainShot").alt = shot.caption;
        $("#modalShotCaption").textContent = shot.caption;
        $$(".modal-thumb", body).forEach((t) => {
          const isCurrent = t === btn;
          t.classList.toggle("active", isCurrent);
          t.setAttribute("aria-pressed", String(isCurrent));
        });
      });
    });

    // Bind copy links
    $$("[data-copy-url]", body).forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copyUrl);
          showToast("Download URL copied to clipboard");
        } catch {
          showToast("Couldn't copy automatically");
        }
      });
    });

    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    $("#projectModal").classList.add("hidden");
    document.body.style.overflow = "";
  }

  // ---------- Command Palette ----------
  let paletteItems = [];

  function buildPaletteItems() {
    const items = [];
    projects.forEach((p) => {
      items.push({
        title: p.name,
        sub: `${p.latestVersion} · ${p.tagline}`,
        kind: "DETAILS",
        icon: p.icon,
        action: () => openModal(p.id),
      });
      if (p.assets && p.assets[0]) {
        items.push({
          title: `Download ${p.name}`,
          sub: `${p.assets[0].label} (${p.assets[0].sizeLabel})`,
          kind: p.assets[0].kind,
          icon: p.icon,
          action: () => window.open(p.assets[0].url, "_blank", "noopener,noreferrer"),
        });
      }
    });
    items.push({
      title: "Open GitHub Profile",
      sub: cfg.profileUrl,
      kind: "GITHUB",
      icon: cfg.avatarUrl,
      action: () => window.open(cfg.profileUrl, "_blank", "noopener,noreferrer"),
    });
    return items;
  }

  function renderPalette(q = "") {
    const listEl = $("#paletteList");
    const term = q.trim().toLowerCase();
    paletteItems = buildPaletteItems().filter(
      (item) => !term || `${item.title} ${item.sub} ${item.kind}`.toLowerCase().includes(term)
    );
    if (!paletteItems.length) {
      listEl.innerHTML = `<div class="empty-state" style="padding:1.5rem">No matches found.</div>`;
      return;
    }
    listEl.innerHTML = paletteItems
      .map(
        (it, i) => `
      <button type="button" class="palette-item ${i === 0 ? "active" : ""}" data-pidx="${i}">
        <div class="palette-left">
          <img src="${esc(it.icon)}" alt="" />
          <div>
            <strong>${esc(it.title)}</strong>
            <span>${esc(it.sub)}</span>
          </div>
        </div>
        <span class="palette-kind">${esc(it.kind)}</span>
      </button>`
      )
      .join("");
    $$(".palette-item", listEl).forEach((el) => {
      el.addEventListener("click", () => {
        const it = paletteItems[Number(el.dataset.pidx)];
        closePalette();
        it?.action();
      });
    });
  }

  function openPalette() {
    $("#cmdPalette").classList.remove("hidden");
    const inp = $("#paletteInput");
    inp.value = "";
    renderPalette("");
    setTimeout(() => inp.focus(), 20);
  }

  function closePalette() {
    $("#cmdPalette").classList.add("hidden");
  }

  // ---------- Live GitHub API Sync ----------
  function applyLivePayload(reposData, releasesMap) {
    const byName = new Map(projects.map((p) => [p.repo.toLowerCase(), p]));

    reposData.forEach((repo) => {
      const nameLower = repo.name.toLowerCase();
      if (repo.fork || nameLower === `${cfg.username.toLowerCase()}.github.io`) return;

      let target = byName.get(nameLower);
      if (target) {
        target.stars = repo.stargazers_count ?? target.stars;
        target.forks = repo.forks_count ?? target.forks;
        target.updatedAt = repo.pushed_at || repo.updated_at || target.updatedAt;
        target.htmlUrl = repo.html_url || target.htmlUrl;
        if (repo.license?.spdx_id && repo.license.spdx_id !== "NOASSERTION") {
          target.license = repo.license.spdx_id;
        }
      } else {
        // Auto-discover future public repositories added to vhj1995!
        target = {
          id: nameLower,
          repo: repo.name,
          name: repo.name.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          tagline: repo.language ? `${repo.language} Open-Source Project` : "Open-Source Project",
          description: repo.description || "Open-source project hosted on GitHub.",
          category: "system",
          categoryLabel: "Open Source",
          accent: "#06b6d4",
          icon: "assets/icons/favicon.svg",
          iconStyle: "contained",
          featured: false,
          platform: "Windows",
          language: repo.language || "Code",
          stack: [repo.language || "GitHub", ...(repo.topics || []).slice(0, 3)],
          license: repo.license?.spdx_id || "OSS",
          stars: repo.stargazers_count || 0,
          forks: repo.forks_count || 0,
          totalDownloads: 0,
          updatedAt: repo.pushed_at || repo.updated_at,
          htmlUrl: repo.html_url,
          releasesUrl: `${repo.html_url}/releases`,
          latestVersion: "Source",
          features: ["Open-source repository auto-synced from GitHub."],
          screenshots: [],
          assets: [],
        };
        projects.push(target);
        byName.set(nameLower, target);
      }

      const rels = releasesMap[repo.name];
      if (Array.isArray(rels) && rels.length > 0) {
        const latest = rels[0];
        target.latestVersion = latest.tag_name || target.latestVersion;
        target.publishedAt = latest.published_at || target.publishedAt;
        target.totalDownloads = rels.reduce(
          (sum, r) => sum + (r.assets || []).reduce((s, a) => s + (a.download_count || 0), 0),
          0
        );
        if (Array.isArray(latest.assets) && latest.assets.length > 0) {
          const parsedAssets = latest.assets.map((a) => {
            const kind = detectKind(a.name);
            return {
              name: a.name,
              label: friendlyAssetLabel(a.name, kind),
              kind,
              size: a.size || 0,
              sizeLabel: formatBytes(a.size || 0),
              downloadCount: a.download_count || 0,
              url: a.browser_download_url,
              primary: false,
            };
          });
          // Mark best primary download
          const prefOrder = ["EXE", "MSI", "ZIP", "EXT", "FILE", "SHA256"];
          const best = [...parsedAssets].sort((a, b) => {
            const ai = prefOrder.indexOf(a.kind);
            const bi = prefOrder.indexOf(b.kind);
            if (ai !== bi) return ai - bi;
            const aSetup = /setup|portable/i.test(a.name) ? 0 : 1;
            const bSetup = /setup|portable/i.test(b.name) ? 0 : 1;
            return aSetup - bSetup;
          })[0];
          if (best) best.primary = true;
          target.assets = parsedAssets;
        }
      }
    });
  }

  async function syncGitHub() {
    if (location.protocol === "file:") return;

    try {
      const cachedRaw = sessionStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        const ageMs = Date.now() - (cached.ts || 0);
        if (ageMs < (cfg.cacheMinutes || 15) * 60 * 1000 && cached.repos) {
          applyLivePayload(cached.repos, cached.releases || {});
          syncMode = "cache";
          renderAll();
          return;
        }
      }
    } catch { /* ignore storage errors */ }

    try {
      const reposRes = await fetch(`https://api.github.com/users/${cfg.username}/repos?per_page=100&sort=updated`);
      if (!reposRes.ok) throw new Error("GitHub API limit");
      const repos = await reposRes.json();

      const releasesMap = {};
      await Promise.all(
        repos
          .filter((r) => !r.fork && r.name.toLowerCase() !== `${cfg.username.toLowerCase()}.github.io`)
          .map(async (r) => {
            try {
              const rr = await fetch(`https://api.github.com/repos/${cfg.username}/${r.name}/releases?per_page=30`);
              if (rr.ok) releasesMap[r.name] = await rr.json();
            } catch { /* skip */ }
          })
      );

      applyLivePayload(repos, releasesMap);
      syncMode = "live";
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), repos, releases: releasesMap }));
      } catch { /* ignore quota */ }
      renderAll();
    } catch {
      syncMode = "fallback";
      renderStats();
    }
  }

  function renderAll() {
    renderStats();
    renderProjects();
    renderDownloadsTable();
  }

  // ---------- Events ----------
  function bindEvents() {
    // Category filters
    $$(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        activeFilter = pill.dataset.filter;
        $$(".filter-pill").forEach((p) => p.classList.toggle("active", p === pill));
        renderProjects();
      });
    });

    // Search & sort
    $("#searchInput")?.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      renderProjects();
    });
    $("#sortSelect")?.addEventListener("change", (e) => {
      sortMode = e.target.value;
      renderProjects();
    });
    $("#resetFiltersBtn")?.addEventListener("click", () => {
      activeFilter = "all";
      searchQuery = "";
      sortMode = "featured";
      $("#searchInput").value = "";
      $("#sortSelect").value = "featured";
      $$(".filter-pill").forEach((p) => p.classList.toggle("active", p.dataset.filter === "all"));
      renderProjects();
    });

    // Delegated clicks for modal + dropdowns
    document.addEventListener("click", (e) => {
      const openBtn = e.target.closest("[data-open-modal]");
      if (openBtn) {
        openModal(openBtn.dataset.openModal);
        return;
      }

      const toggleBtn = e.target.closest("[data-dl-toggle]");
      if (toggleBtn) {
        const id = toggleBtn.dataset.dlToggle;
        const menu = $(`[data-dl-menu="${id}"]`);
        const wasOpen = menu?.classList.contains("open");
        $$(".dl-menu.open").forEach((m) => m.classList.remove("open"));
        if (menu && !wasOpen) menu.classList.add("open");
        return;
      }

      if (!e.target.closest(".dl-group")) {
        $$(".dl-menu.open").forEach((m) => m.classList.remove("open"));
      }
    });

    // Modal close
    $("#modalClose")?.addEventListener("click", closeModal);
    $("#projectModal")?.addEventListener("click", (e) => {
      if (e.target.id === "projectModal") closeModal();
    });

    // Command palette
    $("#cmdTrigger")?.addEventListener("click", openPalette);
    $("#cmdPalette")?.addEventListener("click", (e) => {
      if (e.target.id === "cmdPalette") closePalette();
    });
    $("#paletteInput")?.addEventListener("input", (e) => renderPalette(e.target.value));
    $("#paletteInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && paletteItems[0]) {
        const first = paletteItems[0];
        closePalette();
        first.action();
      }
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openPalette();
      } else if (e.key === "Escape") {
        closeModal();
        closePalette();
        $$(".dl-menu.open").forEach((m) => m.classList.remove("open"));
      }
    });
  }

  // ---------- Scroll Reveal ----------
  function initReveal() {
    const els = $$(".reveal");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    els.forEach((el) => io.observe(el));
  }

  // ---------- Boot ----------
  initTheme();
  initStage();
  bindEvents();
  renderAll();
  initReveal();
  syncGitHub();
})();
