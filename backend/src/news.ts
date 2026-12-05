import {categoryFor,verificationFor,publishable} from "./news-policy";
import {classifyNews} from "./classify-news";
import { XMLParser } from "fast-xml-parser";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
const feedUrl=process.env.NEWS_RSS_URL;
const publisherName=process.env.NEWS_PUBLISHER;
const feedKey=createHash("sha256").update(JSON.stringify([feedUrl,publisherName])).digest("hex");
const cache = path.resolve(".football-iq","news-"+feedKey+".json");
type Story = {
  id: string;
  headline: string;
  category: string;
  date: string;
  publisher: string;
  url: string;
  summary: string;
  status:string; fetchedAt:string; reliability:string;
  teams: string[];
  players: string[];
};
let feed: { stories: Story[]; retrievedAt: string | null } = {
  stories: [],
  retrievedAt: null,
};
if (feedUrl && publisherName && fs.existsSync(cache)) {
  try {
    const stored=JSON.parse(fs.readFileSync(cache,"utf8"));
    if(Array.isArray(stored.stories) && stored.stories.every((s:Story)=>s.publisher===publisherName && s.status && s.reliability && Number.isFinite(Date.parse(s.date)) && Number.isFinite(Date.parse(s.fetchedAt)))) feed=stored;
  } catch {
    console.warn("News cache unavailable");
  }
}
export const currentNews = () => feed;
const plain = (value: unknown) =>
  String(value || "")
    .replace(/<[^>]*>/g, "")
    .trim();
export function startNews() {
  const url = feedUrl, publisher = publisherName;
  if (!url || !publisher) return () => {};
  if (new URL(url).protocol !== "https:")
    throw Error("NEWS_RSS_URL requires HTTPS");
  const sync = async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw Error("Feed returned " + response.status);
      const xml = await response.text();
      if (xml.length > 3000000) throw Error("Feed exceeds size limit");
      const channel = new XMLParser({ processEntities: false }).parse(xml)?.rss
        ?.channel;
      if (!channel?.item) throw Error("No RSS items");
      const stories: Story[] = [];
      for (const i of [channel.item].flat().slice(0, 100)) {
        if (
          !i.title || !publishable(plain(i.title)) ||
          !i.link ||
          !i.pubDate ||
          !/^https?:\/\//i.test(i.link) ||
          !Number.isFinite(Date.parse(i.pubDate))
        )
          continue;
        stories.push({
          id: createHash("sha256").update(i.link).digest("hex").slice(0, 24),
          status:verificationFor(plain(i.title)),fetchedAt:new Date().toISOString(),reliability:"Publisher feed",headline: plain(i.title),
          url: String(i.link),
          summary: plain(i.description).slice(0, 800),
          category: categoryFor(plain(i.title)),
          date: new Date(i.pubDate).toISOString(),
          publisher,
          teams: [],
          players: [],
        });
      }
      if (!stories.length) throw Error("No dated articles");
      await classifyNews(stories,feed.stories).catch(err=>console.warn("[news]",err.message));
      const unique=[...new Map(stories.map(s=>[s.headline.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," "),s])).values()];const next={retrievedAt:new Date().toISOString(),stories:unique};
      fs.mkdirSync(path.dirname(cache), { recursive: true });
      fs.writeFileSync(cache + ".tmp", JSON.stringify(next));
      fs.renameSync(cache + ".tmp", cache);
      feed = next;
    } catch (e) {
      console.warn("[news]", (e as Error).message);
    }
  };
  void sync();
  const timer = setInterval(sync, 10 * 60000);
  timer.unref();
  return () => clearInterval(timer);
}
