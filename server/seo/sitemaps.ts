import { languages, localizedURL, publicPaths, type Language } from "../../shared/webLocale";

export const indexPath = "/sitemap-index.xml";
export const languageMap = (lang:Language) => "/sitemap-" + lang.toLowerCase() + ".xml";
export const mapRoutes = ["/sitemap.xml", ...languages.map(languageMap)];

const declaration = '<?xml version="1.0" encoding="UTF-8"?>\n';
const namespace = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
const escape = (s:string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");

export function sitemapIndex(origin:string) {
  const entries = languages.map(lang => "  <sitemap><loc>"+origin+languageMap(lang)+"</loc></sitemap>");
  return declaration + "<sitemapindex "+namespace+">\n"+entries.join("\n")+"\n</sitemapindex>";
}

type Page = {url:string; lastmod?:string; changefreq:string; priority:string};
export function sitemapXML(origin:string, pages:Page[], lang?:Language) {
  const urls = new Map<string,Page>();
  for (const page of pages) {
    if (!publicPaths.has(page.url)) {
      if (!lang || lang==="en") urls.set(page.url,page);
    } else {
      for (const code of lang ? [lang] : languages) urls.set(localizedURL(page.url,code),page);
    }
  }
  const entries = Array.from(urls,([path,page]) =>
    "  <url>\n    <loc>"+origin+escape(path)+"</loc>\n"+
    (page.lastmod ? "    <lastmod>"+page.lastmod+"</lastmod>\n" : "")+
    "    <changefreq>"+page.changefreq+"</changefreq>\n    <priority>"+page.priority+"</priority>\n  </url>");
  return declaration + "<urlset "+namespace+">\n"+entries.join("\n")+"\n</urlset>";
}
