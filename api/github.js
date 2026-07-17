const { Octokit } = require("@octokit/rest");

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN,
});

const OWNER = process.env.GITHUB_OWNER;
const REPO = process.env.GITHUB_REPO;

// 目录结构映射
const DIR_MAP = {
  hot: "热榜数据",
  articles: "我的文章",
  inspiration: "我的灵感库",
  topics: "选题推荐库",
};

module.exports = async (req, res) => {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const { action, dir, path } = req.query;

    // ===== 列出目录内容 =====
    if (action === "list") {
      const dirName = DIR_MAP[dir];
      if (!dirName) return res.status(400).json({ error: "无效的目录参数" });

      const { data } = await octokit.repos.getContent({
        owner: OWNER,
        repo: REPO,
        path: dirName,
      });

      // 只返回 .md 文件（排除 INDEX.md）
      const files = data
        .filter(
          (item) =>
            item.type === "file" &&
            item.name.endsWith(".md") &&
            item.name !== "INDEX.md"
        )
        .sort((a, b) => b.name.localeCompare(a.name))
        .map((item) => ({
          name: item.name,
          path: item.path,
          size: item.size,
          sha: item.sha,
        }));

      // 同时尝试读取 INDEX.md 获取结构化数据
      let indexContent = null;
      try {
        const indexRes = await octokit.repos.getContent({
          owner: OWNER,
          repo: REPO,
          path: `${dirName}/INDEX.md`,
        });
        indexContent = Buffer.from(indexRes.data.content, "base64").toString(
          "utf-8"
        );
      } catch (e) {
        // INDEX.md 不存在也没关系
      }

      return res.json({ files, index: indexContent });
    }

    // ===== 读取单个文件内容 =====
    if (action === "content") {
      if (!path) return res.status(400).json({ error: "缺少 path 参数" });

      const { data } = await octokit.repos.getContent({
        owner: OWNER,
        repo: REPO,
        path,
      });

      const content = Buffer.from(data.content, "base64").toString("utf-8");
      return res.json({
        content,
        name: data.name,
        path: data.path,
        size: data.size,
      });
    }

    // ===== 获取仓库整体统计 =====
    if (action === "stats") {
      const stats = {};
      for (const [key, dirName] of Object.entries(DIR_MAP)) {
        try {
          const { data } = await octokit.repos.getContent({
            owner: OWNER,
            repo: REPO,
            path: dirName,
          });
          stats[key] = data.filter(
            (item) => item.name.endsWith(".md") && item.name !== "INDEX.md"
          ).length;
        } catch (e) {
          stats[key] = 0;
        }
      }
      return res.json(stats);
    }

    return res.status(400).json({ error: "无效的 action 参数" });
  } catch (error) {
    console.error("GitHub API Error:", error.message);
    return res.status(error.status || 500).json({
      error: error.message || "服务器内部错误",
    });
  }
};
