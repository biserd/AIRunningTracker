// Only translate presentation at the JSX boundary. Enum values, keys, state,
// input values, API requests, private messages and source data stay untouched.
export function localizeJSX({ types:t }:any) {
  return {visitor:{
    Program:{
      enter(path:any,state:any){
        const file=state.file.opts.filename.replaceAll("\\","/");
        state.enabled=/\/(?:client\/src|apps\/coach-cloudflare\/src|shared)\//.test(file)
          && !/\/(?:admin|LanguagePicker|webLocales|node_modules)/i.test(file);
      },
      exit(path:any,state:any){
        if(!state.changed)return;
        path.unshiftContainer("body",t.importDeclaration(["display","webHref"].map(name=>
          t.importSpecifier(t.identifier("__ra_"+name),t.identifier(name))
        ),t.stringLiteral("@ra-language")));
      },
    },
    JSXElement:{exit(path:any,state:any){
      if(!state.enabled)return;
      const element=path.node, tag=element.openingElement.name.name;
      if(["script","style","code","pre","textarea"].includes(tag))return;
      if(tag==="option"&&!element.openingElement.attributes.some((a:any)=>a.name?.name==="value"))return;
      const call=(value:any,fn="display")=>{
        state.changed=true;
        return t.jsxExpressionContainer(t.callExpression(t.identifier("__ra_"+fn),[value]));
      };
      for(const a of element.openingElement.attributes){
        if(!t.isJSXAttribute(a)||!a.value)continue;
        const name=a.name.name;
        const href=name==="href"&&["a","Link","link"].includes(tag);
        if(!href&&!["aria-label","placeholder","alt","title","aria-description"].includes(name))continue;
        const v=t.isStringLiteral(a.value)?a.value:a.value.expression;
        if(v&&!t.isJSXEmptyExpression(v))a.value=call(v,href?"webHref":"display");
      }
      element.children=element.children.map((c:any)=>{
        if(t.isJSXText(c)&&/[a-z]/i.test(c.value)){
          // Same newline and whitespace semantics as the React JSX transform.
          const parts=t.react.buildChildren({children:[c]});
          if(parts.length)return call(parts[0]);
        }
        if(t.isJSXExpressionContainer(c)){
          const v=c.expression;
          if(t.isJSXEmptyExpression(v)||t.isJSXElement(v)||t.isJSXFragment(v)||t.isArrowFunctionExpression(v))return c;
          const source=state.file.code.slice(v.start,v.end);
          if(!t.isStringLiteral(v)&&!t.isConditionalExpression(v)&&/^(?:user|athlete|activity|run\.(?:name|title|notes)|message|reply|questionText|email|profile|filename|input|prompt|query)\b/i.test(source.trim()))return c;
          return call(v);
        }
        return c;
      });
    }},
  }};
}
