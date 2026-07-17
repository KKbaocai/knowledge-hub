const { Octokit } = require("@octokit/rest");

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN,
});

const OWNER = process.env.GITHUB_OWNER;
const REPO = process.env.GITHUB_REPO;

const DIR_MAP = {
  hot: "我的知识库/热榜数据",
  articles: "我的知识库/我的文章",
  inspiration: "我的灵感库",
  topics: "选题推荐库",
};

exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  try {
    const params = event.queryStringParameters || {};
    const { action, dir, path } = params;

    // List directory
    if (action === "list") {
      const dirName = DIR_MAP[dir];
      if (!dirName) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: "Invalid dir" }) };
      }

      let files = [];
      let indexContent = null;

      try {
        const { data } = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path: dirName });
        files = data
          .filter((item) => item.type === "file" && item.name.endsWith(".md") && item.name !== "INDEX.md")
          .sort((a, b) => b.name.localeCompare(a.name))
          .map((item) => ({ name: item.name, path: item.path, size: item.size, sha: item.sha }));
      } catch (e) {
        console.warn("List error:", e.message);
      }

      // Try to read INDEX.md
      try {
        const indexRes = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path: `${dirName}/INDEX.md` });
        indexContent = Buffer.from(indexRes.data.content, "base64").toString("utf-8");
      } catch (e) {
        // INDEX.md may not exist
      }

      return { statusCode: 200, headers, body: JSON.stringify({ files, index: indexContent }) };
    }

    // Read file content
    if (action === "content") {
      if (!path) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: "Missing path" }) };
      }
      const { data } = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path });
      const content = Buffer.from(data.content, "base64").toString("utf-8");
      return { statusCode: 200, headers, body: JSON.stringify({ content, name: data.name, path: data.path, size: data.size }) };
    }

    // Stats
    if (action === "stats") {
      const stats = {};
      for (const [key, dirName] of Object.entries(DIR_MAP)) {
        try {
          const { data } = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path: dirName });
          stats[key] = data.filter((item) => item.name.endsWith(".md") && item.name !== "INDEX.md").length;
        } catch (e) {
          stats[key] = 0;
        }
      }
      return { statusCode: 200, headers, body: JSON.stringify(stats) };
    }

    return { statusCode: 400, headers, body: JSON.stringify({ error: "Invalid action" }) };
  } catch (error) {
    console.error("GitHub API Error:", error.message);
    return { statusCode: error.status || 500, headers, body: JSON.stringify({ error: error.message }) };
  }
};
