// ===== Knowledge Hub - App Logic =====

(function () {
  "use strict";

  // ===== 配置 =====
  const VIEWS = [
    { id: "hot", label: "热榜数据", icon: "🔥", apiDir: "hot" },
    { id: "articles", label: "文章知识库", icon: "📄", apiDir: "articles" },
    { id: "inspiration", label: "灵感库", icon: "💡", apiDir: "inspiration" },
    { id: "topics", label: "选题推荐", icon: "🎯", apiDir: "topics" },
  ];

  const STAT_COLORS = [
    { bg: "bg-primary-light", text: "text-primary" },
    { bg: "bg-success-bg", text: "text-success" },
    { bg: "bg-warn-bg", text: "text-warn" },
    { bg: "bg-info-bg", text: "text-info" },
  ];

  const TAG_COLORS = [
    { bg: "#eef2ff", text: "#4f46e5" }, { bg: "#ecfdf5", text: "#059669" },
    { bg: "#fef3c7", text: "#d97706" }, { bg: "#ede9fe", text: "#7c3aed" },
    { bg: "#fce7f3", text: "#db2777" }, { bg: "#e0f2fe", text: "#0284c7" },
  ];

  const INSPO_GRADIENTS = [
    "linear-gradient(135deg, #eef2ff, #eff6ff)",
    "linear-gradient(135deg, #ecfdf5, #f0fdf4)",
    "linear-gradient(135deg, #fffbeb, #fef3c7)",
    "linear-gradient(135deg, #f5f3ff, #ede9fe)",
    "linear-gradient(135deg, #fdf2f8, #fce7f3)",
  ];

  // ===== 状态 =====
  let state = {
    authed: false,
    token: null,
    currentView: "hot",
    search: "",
    sidebarOpen: true,
    data: {},      // { hot: { files: [], index: "" }, ... }
    stats: {},     // { hot: 5, articles: 3, ... }
    loading: false,
  };

  // ===== DOM 引用 =====
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const authScreen = $("#auth-screen");
  const appScreen = $("#app-screen");
  const authForm = $("#auth-form");
  const passwordInput = $("#password-input");
  const authError = $("#auth-error");
  const sidebar = $("#sidebar");
  const sidebarNav = $("#sidebar-nav");
  const viewTitle = $("#view-title");
  const searchInput = $("#search-input");
  const statsBar = $("#stats-bar");
  const contentArea = $("#content-area");
  const loadingIndicator = $("#loading-indicator");
  const readerModal = $("#reader-modal");
  const modalTitle = $("#modal-title");
  const modalBody = $("#modal-body");

  // ===== 工具函数 =====
  function el(tag, attrs, ...children) {
    const elem = document.createElement(tag);
    if (attrs) {
      Object.entries(attrs).forEach(([k, v]) => {
        if (k === "className") elem.className = v;
        else if (k === "style" && typeof v === "object")
          Object.assign(elem.style, v);
        else if (k.startsWith("on"))
          elem.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === "innerHTML") elem.innerHTML = v;
        else elem.setAttribute(k, v);
      });
    }
    children.flat().forEach((c) => {
      if (c == null || c === false) return;
      if (typeof c === "string") elem.appendChild(document.createTextNode(c));
      else elem.appendChild(c);
    });
    return elem;
  }

  function setLoading(v) {
    state.loading = v;
    loadingIndicator.classList.toggle("hidden", !v);
  }

  // ===== API 调用 =====
  async function api(endpoint, params) {
    const url = new URL(`/api/${endpoint}`, window.location.origin);
    if (params) Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    const res = await fetch(url);
    if (!res.ok) throw new Error(`API Error: ${res.status}`);
    return res.json();
  }

  async function authApi(password) {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    return res.json();
  }

  // ===== 认证 =====
  authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pw = passwordInput.value.trim();
    if (!pw) return;

    try {
      const result = await authApi(pw);
      if (result.success) {
        state.authed = true;
        state.token = result.token;
        sessionStorage.setItem("kb_token", result.token);
        showApp();
      } else {
        authError.classList.remove("hidden");
        passwordInput.style.borderColor = "#ef4444";
        setTimeout(() => {
          authError.classList.add("hidden");
          passwordInput.style.borderColor = "";
        }, 2000);
      }
    } catch (err) {
      authError.textContent = "网络连接失败，请重试";
      authError.classList.remove("hidden");
    }
  });

  // 检查是否有缓存的 token
  const cachedToken = sessionStorage.getItem("kb_token");
  if (cachedToken) {
    state.authed = true;
    state.token = cachedToken;
    showApp();
  }

  // ===== 显示主界面 =====
  function showApp() {
    authScreen.classList.remove("active");
    appScreen.classList.add("active");
    buildSidebar();
    loadAllData();
  }

  // ===== 退出登录 =====
  $("#logout-btn").addEventListener("click", () => {
    state.authed = false;
    state.token = null;
    sessionStorage.removeItem("kb_token");
    appScreen.classList.remove("active");
    authScreen.classList.add("active");
    passwordInput.value = "";
  });

  // ===== 侧边栏 =====
  function buildSidebar() {
    sidebarNav.innerHTML = "";
    VIEWS.forEach((v) => {
      const btn = el("button", {
        className: `nav-item ${state.currentView === v.id ? "active" : ""}`,
        onClick: () => switchView(v.id),
      },
        el("span", { className: "nav-icon" }, v.icon),
        el("span", { className: "nav-label" }, v.label),
        el("span", { className: "nav-count" }, String(state.stats[v.id] || state.data[v.id]?.files?.length || 0))
      );
      sidebarNav.appendChild(btn);
    });
  }

  // 侧边栏折叠
  $("#toggle-sidebar").addEventListener("click", () => {
    state.sidebarOpen = !state.sidebarOpen;
    sidebar.classList.toggle("collapsed", !state.sidebarOpen);
  });

  // ===== 刷新数据 =====
  $("#refresh-btn").addEventListener("click", () => {
    loadAllData();
  });

  // ===== 切换视图 =====
  function switchView(viewId) {
    state.currentView = viewId;
    state.search = "";
    searchInput.value = "";

    const view = VIEWS.find((v) => v.id === viewId);
    viewTitle.textContent = `${view.icon} ${view.label}`;
    searchInput.placeholder = `搜索${view.label}...`;

    buildSidebar();
    renderView();
  }

  // ===== 搜索 =====
  searchInput.addEventListener("input", (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderView();
  });

  // ===== 加载所有数据 =====
  async function loadAllData() {
    setLoading(true);
    try {
      // 并行加载所有目录
      const results = await Promise.all(
        VIEWS.map(async (v) => {
          try {
            const data = await api("github", { action: "list", dir: v.apiDir });
            return { id: v.id, data };
          } catch (e) {
            console.warn(`加载 ${v.label} 失败:`, e);
            return { id: v.id, data: { files: [], index: null } };
          }
        })
      );

      results.forEach(({ id, data }) => {
        state.data[id] = data;
        state.stats[id] = data.files.length;
      });

      buildSidebar();
      renderStats();
      renderView();
    } catch (err) {
      console.error("加载数据失败:", err);
      contentArea.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-text">数据加载失败，请稍后重试</div></div>`;
    } finally {
      setLoading(false);
    }
  }

  // ===== 渲染统计栏 =====
  function renderStats() {
    statsBar.innerHTML = "";
    VIEWS.forEach((v, i) => {
      const count = state.stats[v.id] || 0;
      const card = el("div", { className: "stat-card" },
        el("div", { className: `stat-icon ${STAT_COLORS[i].bg}` }, v.icon),
        el("div", null,
          el("div", { className: "stat-value" }, String(count)),
          el("div", { className: "stat-label" }, v.label)
        )
      );
      statsBar.appendChild(card);
    });
  }

  // ===== 渲染当前视图 =====
  function renderView() {
    contentArea.innerHTML = "";
    const data = state.data[state.currentView];
    if (!data) {
      contentArea.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><div class="empty-text">暂无数据</div></div>`;
      return;
    }

    switch (state.currentView) {
      case "hot": renderHotTopics(data); break;
      case "articles": renderArticles(data); break;
      case "inspiration": renderInspiration(data); break;
      case "topics": renderTopics(data); break;
    }
  }

  // ===== 解析 INDEX.md 中的表格 =====
  function parseIndexTable(indexContent) {
    if (!indexContent) return [];
    const lines = indexContent.split("\n");
    const rows = [];
    let headerParsed = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("|")) continue;
      if (trimmed.match(/^\|[\s\-:|]+\|$/)) { headerParsed = true; continue; }

      const cells = trimmed.split("|").filter((_, i, arr) => i > 0 && i < arr.length - 1).map((c) => c.trim());
      if (!headerParsed) continue; // 跳过表头
      if (cells.length > 0) rows.push(cells);
    }
    return rows;
  }

  // ===== 渲染热榜数据 =====
  function renderHotTopics(data) {
    const rows = parseIndexTable(data.index);
    if (rows.length === 0) {
      // 退回到文件名列表
      renderFileList(data.files, "hot");
      return;
    }

    // 搜索过滤
    let filtered = rows;
    if (state.search) {
      filtered = rows.filter((r) => r.some((c) => c.toLowerCase().includes(state.search)));
    }

    if (filtered.length === 0) {
      contentArea.appendChild(el("div", { className: "empty-state" },
        el("div", { className: "empty-icon" }, "📭"),
        el("div", { className: "empty-text" }, "没有找到匹配的热榜数据")
      ));
      return;
    }

    // 创建日期标签页
    const tabs = el("div", { className: "tabs" });
    let selectedIdx = 0;

    filtered.forEach((row, i) => {
      const label = `${row[0]} ${row[1]}`;
      const btn = el("button", {
        className: `tab-btn ${i === selectedIdx ? "active" : ""}`,
        onClick: () => {
          selectedIdx = i;
          tabs.querySelectorAll(".tab-btn").forEach((b, j) => b.classList.toggle("active", j === i));
          renderHotDetail(filtered[i], data.files);
        },
      }, label);
      tabs.appendChild(btn);
    });
    contentArea.appendChild(tabs);

    // 详情容器
    const detailContainer = el("div", { id: "hot-detail" });
    contentArea.appendChild(detailContainer);

    // 渲染第一个
    renderHotDetail(filtered[0], data.files);
  }

  function renderHotDetail(row, files) {
    const container = document.getElementById("hot-detail");
    if (!container) return;
    container.innerHTML = "";

    const fileName = row[row.length - 1]; // 最后一列是文件路径
    const filePath = fileName.includes("/") ? fileName : `热榜数据/${fileName}`;

    // 文件信息卡
    const infoCard = el("div", {
      className: "card fade-in",
      style: { marginBottom: "20px" },
      onClick: () => openReader(filePath, `热榜数据 · ${row[0]} ${row[1]}`),
    },
      el("div", { className: "card-title" }, `📊 ${row[0]} ${row[1]} 热榜汇总`),
      el("div", { className: "card-meta" },
        el("span", null, `${row[2]} 个平台`),
        el("span", null, `${row[3]} 条数据`),
        el("span", { style: { color: "var(--primary)", fontWeight: "600" } }, "点击查看完整内容 →")
      )
    );
    container.appendChild(infoCard);
  }

  // ===== 渲染文章 =====
  function renderArticles(data) {
    const rows = parseIndexTable(data.index);

    let items = rows.map((r) => ({
      seq: r[0] || "", title: r[1] || "", author: r[2] || "",
      source: r[3] || "", category: r[4] || "", date: r[5] || "",
      addDate: r[6] || "", path: r[7] || "",
    }));

    if (state.search) {
      items = items.filter((i) =>
        i.title.toLowerCase().includes(state.search) ||
        i.category.toLowerCase().includes(state.search) ||
        i.author.toLowerCase().includes(state.search) ||
        i.source.toLowerCase().includes(state.search)
      );
    }

    if (items.length === 0) {
      contentArea.appendChild(el("div", { className: "empty-state" },
        el("div", { className: "empty-icon" }, "📭"),
        el("div", { className: "empty-text" }, "没有找到匹配的文章")
      ));
      return;
    }

    const grid = el("div", { className: "cards-grid fade-in" });
    items.forEach((item, idx) => {
      const card = el("div", {
        className: "card",
        onClick: () => openReader(item.path, item.title),
      },
        el("div", { className: "card-title" }, item.title),
        el("div", { className: "card-tags", style: { marginBottom: "10px" } },
          makeBadge(item.category, "primary")
        ),
        el("div", { className: "card-meta" },
          el("span", null, item.author),
          el("span", null, item.source),
          el("span", null, item.date)
        )
      );
      grid.appendChild(card);
    });
    contentArea.appendChild(grid);
  }

  // ===== 渲染灵感库 =====
  function renderInspiration(data) {
    let files = data.files || [];

    if (state.search) {
      files = files.filter((f) => f.name.toLowerCase().includes(state.search));
    }

    if (files.length === 0) {
      contentArea.appendChild(el("div", { className: "empty-state" },
        el("div", { className: "empty-icon" }, "📭"),
        el("div", { className: "empty-text" }, "没有找到匹配的灵感案例")
      ));
      return;
    }

    const grid = el("div", { className: "inspo-grid fade-in" });
    files.forEach((file, idx) => {
      const name = file.name.replace(".md", "").replace(/[_-]/g, " ");
      const card = el("div", {
        className: "inspo-card",
        onClick: () => openReader(file.path, name),
      },
        el("div", {
          className: "inspo-cover",
          style: { background: INSPO_GRADIENTS[idx % INSPO_GRADIENTS.length] },
        }, "🎬"),
        el("div", { className: "inspo-body" },
          el("div", { className: "card-title" }, name),
          el("div", { className: "card-meta" },
            el("span", null, `📁 ${formatFileSize(file.size)}`),
          )
        )
      );
      grid.appendChild(card);
    });
    contentArea.appendChild(grid);
  }

  // ===== 渲染选题推荐 =====
  function renderTopics(data) {
    let files = data.files || [];

    if (state.search) {
      files = files.filter((f) => f.name.toLowerCase().includes(state.search));
    }

    if (files.length === 0) {
      contentArea.appendChild(el("div", { className: "empty-state" },
        el("div", { className: "empty-icon" }, "📭"),
        el("div", { className: "empty-text" }, "没有找到匹配的选题")
      ));
      return;
    }

    const list = el("div", { className: "topic-list fade-in" });
    files.forEach((file) => {
      const name = file.name.replace(".md", "").replace(/[_-]/g, " ");
      // 尝试从文件名提取日期
      const dateMatch = file.name.match(/(\d{4}-\d{2}-\d{2})/);
      const date = dateMatch ? dateMatch[1] : "";

      const item = el("div", {
        className: "topic-item",
        onClick: () => openReader(file.path, name),
      },
        el("div", { className: "topic-header" },
          el("div", { className: "topic-title" }, name),
          el("div", { className: "topic-badges" },
            makeBadge("📄 " + formatFileSize(file.size), "info")
          )
        ),
        el("div", { className: "topic-date" }, date ? `📅 ${date}` : "")
      );
      list.appendChild(item);
    });
    contentArea.appendChild(list);
  }

  // ===== 通用文件列表渲染 =====
  function renderFileList(files, dir) {
    let filtered = files || [];
    if (state.search) {
      filtered = filtered.filter((f) => f.name.toLowerCase().includes(state.search));
    }

    if (filtered.length === 0) {
      contentArea.appendChild(el("div", { className: "empty-state" },
        el("div", { className: "empty-icon" }, "📭"),
        el("div", { className: "empty-text" }, "没有找到匹配的文件")
      ));
      return;
    }

    const tableWrap = el("div", { className: "data-table-wrap fade-in" });
    const table = el("table", { className: "data-table" });
    const thead = el("thead", null,
      el("tr", null,
        el("th", null, "文件名"),
        el("th", null, "大小"),
        el("th", null, "操作"),
      )
    );
    const tbody = el("tbody");

    filtered.forEach((file) => {
      const tr = el("tr", { className: "clickable" },
        el("td", null, file.name.replace(".md", "")),
        el("td", null, formatFileSize(file.size)),
        el("td", null,
          el("a", {
            href: "#",
            style: { color: "var(--primary)", textDecoration: "none", fontWeight: "600" },
            onClick: (e) => { e.preventDefault(); e.stopPropagation(); openReader(file.path, file.name); },
          }, "查看")
        )
      );
      tr.addEventListener("click", () => openReader(file.path, file.name));
      tbody.appendChild(tr);
    });

    table.appendChild(thead);
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    contentArea.appendChild(tableWrap);
  }

  // ===== Markdown 阅读器 =====
  async function openReader(filePath, title) {
    modalTitle.textContent = title.replace(".md", "");
    modalBody.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-3)"><div class="spinner" style="margin:0 auto 12px"></div>加载中...</div>';
    readerModal.classList.remove("hidden");

    try {
      const result = await api("github", { action: "content", path: filePath });
      if (typeof marked !== "undefined") {
        modalBody.innerHTML = marked.parse(result.content);
      } else {
        // fallback: 简单展示
        modalBody.innerHTML = `<pre style="white-space:pre-wrap;font-size:14px;line-height:1.6">${escapeHtml(result.content)}</pre>`;
      }
    } catch (err) {
      modalBody.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-text">加载失败: ${err.message}</div></div>`;
    }
  }

  // 关闭弹窗
  $("#modal-close").addEventListener("click", () => readerModal.classList.add("hidden"));
  $("#modal-backdrop").addEventListener("click", () => readerModal.classList.add("hidden"));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") readerModal.classList.add("hidden");
  });

  // ===== 辅助函数 =====
  function makeBadge(text, colorName) {
    const colorMap = {
      primary: { bg: "var(--primary-light)", text: "var(--primary)" },
      success: { bg: "var(--success-bg)", text: "var(--success)" },
      warn: { bg: "var(--warn-bg)", text: "var(--warn)" },
      info: { bg: "var(--info-bg)", text: "var(--info)" },
      purple: { bg: "var(--purple-bg)", text: "var(--purple)" },
      red: { bg: "var(--red-bg)", text: "var(--red)" },
    };
    const c = colorMap[colorName] || colorMap.primary;
    const span = document.createElement("span");
    span.className = "badge";
    span.style.background = c.bg;
    span.style.color = c.text;
    span.textContent = text;
    return span;
  }

  function makeTag(text, idx) {
    const c = TAG_COLORS[idx % TAG_COLORS.length];
    const span = document.createElement("span");
    span.className = "tag";
    span.style.background = c.bg;
    span.style.color = c.text;
    span.textContent = text;
    return span;
  }

  function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // ===== 初始化视图标题 =====
  const initView = VIEWS.find((v) => v.id === state.currentView);
  if (initView) {
    viewTitle.textContent = `${initView.icon} ${initView.label}`;
    searchInput.placeholder = `搜索${initView.label}...`;
  }
})();
