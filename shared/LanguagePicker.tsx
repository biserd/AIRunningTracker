import React from "react";
import { labels, names, languages } from "./webLocale";
import { choose, language } from "./webLanguage";

export function LanguagePicker() {
  return <label data-language-picker="" style={{position:"relative",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:4,minWidth:50,minHeight:44,color:"inherit",fontSize:13,fontWeight:600,flexShrink:0}}>
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/></svg>
    <span data-language-code="" aria-hidden="true">{language.slice(0,2).toUpperCase()}</span>
    <select data-language="" defaultValue={language} aria-label={labels[language]} title={names[language]} onChange={e=>choose(e.currentTarget.value)}
      style={{position:"absolute",inset:0,width:"100%",height:"100%",opacity:0,cursor:"pointer",fontSize:16}}>
      {languages.map(code=><option key={code} value={code} lang={code}>{names[code]}</option>)}
    </select>
    <style>{'[data-language-picker]:focus-within{outline:3px solid #07838d;outline-offset:1px;border-radius:8px}'}</style>
  </label>;
}
