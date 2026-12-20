import type { RequestHandler } from "express";
import { decode } from "html-entities";
import { names, labels, languages, localizedURL, parsePath, publicPaths, translate, type Dictionary, type Language } from "../shared/webLocale";
import es from "../shared/webLocales/es.json";
import ptBR from "../shared/webLocales/pt-BR.json";
import de from "../shared/webLocales/de.json";
import it from "../shared/webLocales/it.json";
import ja from "../shared/webLocales/ja.json";
import fr from "../shared/webLocales/fr.json";
import nl from "../shared/webLocales/nl.json";
import ko from "../shared/webLocales/ko.json";
import pl from "../shared/webLocales/pl.json";
import sv from "../shared/webLocales/sv.json";
import zhHans from "../shared/webLocales/zh-Hans.json";

const dictionaries:Record<Language,Dictionary> = {en:{}, es, fr, de, it, nl, pl, ko, ja, sv, "pt-BR":ptBR,"zh-Hans":zhHans};
const origin="https://aitracker.run";
const escape=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");

export function languageLinks(path:string){
  return [...languages,"x-default" as const].map(code=>
    '<link rel="alternate" hreflang="'+code+'" href="'+origin+localizedURL(path,code==="x-default"?"en":code)+'">'
  ).join("");
}

// Standalone landing documents have no React runtime.
function standalone(language:Language,path:string){
  return '<script>(()=>{const code='+JSON.stringify(language)+',paths='+JSON.stringify(Object.fromEntries(languages.map(l=>[l,localizedURL(path,l)])))+String.raw`;
    const picker=document.querySelector("select[data-language]");
    if(!picker)return;
    const go=l=>{if(Object.hasOwn(paths,l))location.assign(paths[l]+location.search+location.hash)};
    const save=l=>{document.cookie="ra_lang="+l+"; Path=/; Max-Age=31536000; SameSite=Lax"+(location.hostname==="aitracker.run"?"; Domain=aitracker.run; Secure":"")};
    picker.value=code;
    picker.addEventListener("change",()=>{save(picker.value);go(picker.value)});
    if(code!=="en"){save(code);return}
    const saved=document.cookie.match(/(?:^|;\s*)ra_lang=([^;]+)/)?.[1];
    const lang=Object.hasOwn(paths,saved)?saved:navigator.languages.map(v=>Object.keys(paths).find(l=>l.split("-")[0]===v.toLowerCase().split("-")[0])).find(Boolean);
    if(lang&&lang!==code)location.replace(paths[lang]+location.search+location.hash);
  })()</script>`;
}

export function localizedDocument(html:string,path:string,language:Language):string{
  const dict=dictionaries[language];
  const canonical=origin+localizedURL(path,language);
  const text=(s:string)=>{
    const decoded=decode(s);
    const value=translate(decoded,dict);
    return value===decoded?s:escape(value);
  };
  if(language!=="en"){
    // Tokenize only our public SSR documents. Never modify executable script,
    // CSS, serialized query state, source examples, or option values.
    html=html.replace(/<!--[\s\S]*?-->|<(script|style|pre|code|option)\b[^>]*>[\s\S]*?<\/\1>|<(?:[^>"']|"[^"]*"|'[^']*')+>|[^<]+/gi,(token,raw)=>{
      if(raw||token.startsWith("<!--"))return token;
      if(!token.startsWith("<"))return text(token);
      if(/^<html\b/i.test(token))return token.replace(/\slang="[^"]*"/i,' lang="'+language+'"');
      if(/^<a\s/i.test(token))token=token.replace(/ href="([^"]+)"/i,(_:string,url:string)=>' href="'+localizedURL(url,language)+'"');
      if(/^<meta\s/i.test(token)){
        if(/(?:name|property)="(?:description|og:title|og:description|twitter:title|twitter:description)"/i.test(token))
          return token.replace(/ content="([^"]*)"/i,(_:string,v:string)=>' content="'+text(v)+'"');
        if(/(?:name|property)="(?:og|twitter):url"/i.test(token))return token.replace(/ content="[^"]*"/i,' content="'+canonical+'"');
      }
      return token.replace(/ (aria-label|alt|title|placeholder)="([^"]+)"/gi,(_:string,attr:string,v:string)=>' '+attr+'="'+text(v)+'"');
    }).replace(/(<span data-language-code=""[^>]*>)[A-Z]{2}/,"$1"+language.slice(0,2).toUpperCase())
      .replace(/<select data-language=""[^>]*>[\s\S]*?<\/select>/,s=>s
        .replace(/aria-label="[^"]*"/,'aria-label="'+labels[language]+'"')
        .replace(/title="[^"]*"/,'title="'+names[language]+'"')
        .replace(/ selected=""/g,"")
        .replace('value="'+language+'"','value="'+language+'" selected=""'));
  }
  if(path==="/ios-app"||path==="/running-year-in-review")html=html.replace("</body>",()=>standalone(language,path)+"</body>");
  return html.replace(/<link\b[^>]*rel="canonical"[^>]*>/gi,"")
    .replace("</head>",()=>'<link rel="canonical" href="'+canonical+'">'+languageLinks(path)+'</head>');
}

export const publicLanguage:RequestHandler=(req,res,next)=>{
  if(req.method!=="GET"&&req.method!=="HEAD")return next();
  const {language,plain}=parsePath(req.path);
  if(language&&!publicPaths.has(plain))return res.status(404).type("text/plain").send("Not found");
  if(!publicPaths.has(plain))return next();
  if(language){
    const suffix=req.url.slice(req.path.length);
    if(!req.path.endsWith("/")&&plain==="/")return res.redirect(308,req.path+"/"+suffix);
    req.originalUrl=req.url=plain+suffix;
  }
  const send=res.send.bind(res);
  res.send=function(body){
    if(res.statusCode===200&&typeof body==="string"&&/<html\b/i.test(body)){
      res.set("Content-Language",language??"en");
      return send(localizedDocument(body,plain,language??"en"));
    }
    return send(body);
  };
  next();
};
