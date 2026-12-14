import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

interface PostsManifest {
  posts: string[];
}

const MAX_POSTS = 4;
const X_POST_PATTERN = /^https:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\/(?:([A-Za-z0-9_]+)\/status|i\/web\/status)\/(\d+)(?:[?#].*)?$/;

function parsePostUrl(rawUrl: string): { canonicalUrl: string; handle: string | null; statusId: string } {
  const trimmed = rawUrl.trim();
  const match = X_POST_PATTERN.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid X post URL in POSTS.json: ${rawUrl}`);
  }
  const handle = match[1] ? match[1].toLowerCase() : null;
  const statusId = match[2];
  if (handle === "makefunai") {
    throw new Error("POSTS.json must list your own X posts, not @makefunai's.");
  }
  const canonicalUrl = handle
    ? `https://x.com/${handle}/status/${statusId}`
    : `https://x.com/i/web/status/${statusId}`;
  return { canonicalUrl, handle, statusId };
}

function loadManifest(botDir: string): PostsManifest {
  const sourcePath = join(botDir, "POSTS.json");
  const raw = readFileSync(sourcePath, "utf8");
  const parsed: unknown = JSON.parse(raw);

  if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as PostsManifest).posts)) {
    throw new Error("POSTS.json must contain a JSON object with a 'posts' string array.");
  }

  const posts = (parsed as PostsManifest).posts;
  if (posts.length === 0 || posts.length > MAX_POSTS) {
    throw new Error(`POSTS.json must list between 1 and ${MAX_POSTS} post URLs.`);
  }

  const normalized: string[] = [];
  const seenIds = new Set<string>();
  let expectedHandle: string | null = null;

  for (const entry of posts) {
    if (typeof entry !== "string") {
      throw new Error(`Non-string entry in POSTS.json: ${String(entry)}`);
    }
    const { canonicalUrl, handle, statusId } = parsePostUrl(entry);
    if (seenIds.has(statusId)) {
      throw new Error(`Duplicate X post status ID in POSTS.json: ${statusId}`);
    }
    if (handle !== null) {
      if (expectedHandle === null) {
        expectedHandle = handle;
      } else if (expectedHandle !== handle) {
        throw new Error(`All posts in POSTS.json must come from one X account (${expectedHandle} vs ${handle}).`);
      }
    }
    seenIds.add(statusId);
    normalized.push(canonicalUrl);
  }

  return { posts: normalized };
}

function main(): void {
  const botDir = resolve(process.env.MAKEFUN_BOT_DIR ?? ".");
  const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

  const manifest = loadManifest(botDir);
  mkdirSync(outputDir, { recursive: true });

  const canonical = `${JSON.stringify(manifest, null, 2)}\n`;
  writeFileSync(join(outputDir, "POSTS.json"), canonical, "utf8");
}

main();
