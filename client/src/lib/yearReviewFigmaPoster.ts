import { annualPosterSizes, yearReviewTrackArtwork, type figmaReviewShareData } from "@shared/yearReviewFigma";
import { posterFormats, type PosterFormat } from "@shared/yearReviewNarrative";

const tracks = new Map<string,Promise<HTMLImageElement>>();
function trackImage(path:string) {
  const cached = tracks.get(path);
  if(cached)return cached;
  const loading = new Promise<HTMLImageElement>((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>{tracks.delete(path);reject(new Error("Poster artwork unavailable"));};
    img.src=path;
  });
  tracks.set(path,loading);
  return loading;
}

import type { recapLines } from "@shared/yearInReview";
export function renderPeriodPoster(period:"week"|"month",lines:ReturnType<typeof recapLines>,sample:boolean,attribution?:string){
  return renderPoster({period,lines,sample,attribution});
}
/** Renders only the approved share model, client-side; the private recap is never serialized into the PNG. */
type Annual = ReturnType<typeof figmaReviewShareData>;
export async function renderFigmaYearPoster(data: Annual, format: PosterFormat = "feed"): Promise<Blob> {
  return renderPoster(data, format);
}
async function renderPoster(data:Annual|{period:"week"|"month";lines:ReturnType<typeof recapLines>;sample:boolean;attribution?:string}, format: PosterFormat = "feed"):Promise<Blob>{
  const [art]=await Promise.all([trackImage("headline" in data?"/year-review-lanes.svg":yearReviewTrackArtwork),document.fonts.load('700 36px "Space Grotesk"'),document.fonts.load('700 10px "Review Inter"')]);
  const canvas=document.createElement("canvas");
  const size="headline" in data ? annualPosterSizes[format] : posterFormats[format];
  const width=360, scale=size.width/width, height=size.height/scale, margin=24;
  canvas.width=size.width;canvas.height=size.height;
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw new Error("Canvas unavailable");
  ctx.scale(scale,scale);
  const paper="#fff7ed", ink="#333333", rust="#9a3412", orange="#c2410c", muted="#57534e", line="#efcfb6";
  const contentWidth=width-margin*2;
  function label(value:string,x:number,y:number,size:number,color:string,display=false,
    max=312,align:"left"|"right"="left",tracking=0) {
    if(!ctx)return 0;
    const family=display?'"Space Grotesk"':'"Review Inter"';
    const spacing=(ctx as CanvasRenderingContext2D&{letterSpacing:string});
    spacing.letterSpacing=tracking+"px";
    do{ctx.font=`700 ${size}px ${family}, system-ui, sans-serif`;}while(ctx.measureText(value).width>max&&--size>9);
    ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(value,x,y,max);
    return ctx.measureText(value).width;
  }
  function roundedRect(x:number,y:number,w:number,h:number,r:number) {
    if (!ctx) return;
    ctx.beginPath();
    if(typeof ctx.roundRect==="function")ctx.roundRect(x,y,w,h,r);
    else ctx.rect(x,y,w,h);
  }
  ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);
  if("headline" in data){
    drawAnnual(ctx, data, art, format);
  }else{
  const artY=50, artHeight=190;
  ctx.save();
  roundedRect(margin,artY,contentWidth,artHeight,12);
  ctx.clip();
  ctx.fillStyle="#fcf1e5";ctx.fillRect(margin,artY,contentWidth,artHeight);
  const artScale=Math.min(contentWidth/art.naturalWidth,artHeight/art.naturalHeight);
  const artW=art.naturalWidth*artScale, artH=art.naturalHeight*artScale;
  ctx.drawImage(art,(width-artW)/2,artY+(artHeight-artH)/2,artW,artH);
  ctx.restore();

    label("RunAnalytics",margin,34,16,ink,true);
    label(data.sample?"SAMPLE DATA":"RUNNING RECAP",width-margin,34,10,rust,false,138,"right");
    label(data.period==="week"?"This week on the run":"This month on the run",margin,275,24,ink,true);
    if(data.attribution)label(data.attribution,margin,292,11,ink,true,contentWidth,"left");
    data.lines.forEach(({label:title,value},i)=>{
      label(title,margin,314+37*i,15,muted);
      label(value,width-margin,314+37*i,23,rust,true,180,"right");
    });
    label("aitracker.run/training-recap",margin,428,13,ink,true);
  }
  try {
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG export failed")),"image/png"));
  } finally {
    // Release the high-resolution backing store promptly when switching formats on mobile.
    canvas.width=canvas.height=0;
  }
}

// Posters share the dashboard's lanes and use the same validated model as the preview.
function drawAnnual(ctx: CanvasRenderingContext2D, data: Annual, art: HTMLImageElement, format: PosterFormat) {
  const story = format === "stories";
  const ink="#302a26", rust="#a43b12", tint="#fdefdf", muted="#65564b", line="#e9cfb7";
  const left=20, right=340, width=320;
  const text=(value:string,x:number,y:number,size:number,max:number,color=ink,align:CanvasTextAlign="left",display=false)=>{
    ctx.fillStyle=color;
    ctx.textAlign=align;
    const family=display?'"Space Grotesk"':'"Review Inter"';
    ctx.font="700 "+size+"px "+family+", system-ui, sans-serif";
    const measured=ctx.measureText(value).width;
    if (measured>max) ctx.font="700 "+Math.max(9,size*max/measured)+"px "+family+", system-ui, sans-serif";
    ctx.fillText(value,x,y,max);
  };
  const box=(x:number,y:number,w:number,h:number,c:string,r=0)=>{
    ctx.beginPath();
    if(r && ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
    ctx.fillStyle=c;
    ctx.fill();
  };
  const rule=(y:number)=>box(left,y,width,.7,line);
  // Keep the primary stats inside the Stories safe area. Only decoration bleeds.
  const top=story?54:0;
  ctx.save();
  ctx.translate(0,top);
  ctx.save();
  ctx.translate(left+4,15);
  ctx.transform(1,0,-.36,1,0,0);
  for(let i=0;i<3;i++)box(i*5,0,3.5,12,rust);
  ctx.restore();
  text("RUN ANALYTICS",42,27,12,138);
  text(data.year+"  /  YEAR IN REVIEW",right,26,9,154,rust,"right");
  rule(38);
  const distance=data.headline!=="—";
  const number=distance?data.headline:data.runs;
  const unit=distance?(data.unit==="mi"?"MILES RUN":"KILOMETERS RUN"):(data.runs==="1"?"RUN LOGGED":"RUNS LOGGED");
  const artWidth=number.length>6?92:108;
  const artHeight=artWidth*art.naturalHeight/art.naturalWidth;
  ctx.drawImage(art,right-artWidth,84-artHeight/2,artWidth,artHeight);
  text(number,17,97,68,313-artWidth,rust,"left",true);
  text(unit,left,117,12,113);
  if(data.alternate)text(data.alternate,330-artWidth,117,13,87,muted,"right");

  const bandTop=story?139:128, bandHeight=story?72:59;
  const stats=[
    ...(distance?[["Runs",data.runs]]:[]),["Active days",data.activeDays],
    ...(data.moving!=="—"?[["Time on feet",data.moving]]:[])
  ];
  const cell=width/stats.length;
  box(0,bandTop,360,bandHeight,rust);
  stats.forEach(([label,value],i)=>{
    const x=left+cell*i;
    if(i)box(x-8,bandTop+10,.7,bandHeight-20,"#ffbd91");
    text(label.toUpperCase(),x,bandTop+bandHeight*.31,10,cell-12,tint);
    text(value,x,bandTop+bandHeight-10,story?34:29,cell-11,"white","left",true);
  });

  const {highlights:list,coverage}=data;
  const recorded=list.some(h=>h.source==="recorded"), entered=list.some(h=>h.source==="entered");
  const legend=[recorded?(data.includesStrava?"† INCL. STRAVA":"† APP RUNS"):"",entered?"* SELF-REPORTED":""].filter(Boolean).join("   ");
  const cols=list.length===4?2:3;
  const rows=Math.ceil(list.length/cols);
  const bottom=story?484:416;
  const gridStart=bandTop+bandHeight+(story?29:26);
  const hasPanel=!!(data.peak || data.equivalent);
  const roomy=coverage && (rows<=2 || !hasPanel);
  const panelHeight=hasPanel?(story?94:78):0;
  const coverageHeight=roomy?(story?64:57):0;
  const step=Math.min(story?72:59,(bottom-gridStart-panelHeight-coverageHeight)/Math.max(rows,1));
  const gridEnd=gridStart+rows*step;
  const panelTop=!hasPanel?bottom:roomy?Math.max(gridEnd+coverageHeight,bottom-panelHeight-12):gridEnd;
  const heading=coverage && !roomy?coverage.text+" · "+coverage.percent:
    recorded||entered?"My highlights":"My running rhythm";
  text(heading,left,gridStart-7,15,legend?158:320,ink,"left",true);
  text(legend,right,gridStart-8,9,156,muted,"right");

  list.forEach(({label,value,source},i)=>{
    const row=Math.floor(i/cols),col=i%cols;
    const slot=width/Math.min(cols,list.length-row*cols);
    const x=left+col*slot,y=gridStart+row*step;
    if(row>0 && !col)rule(y);
    const mark=source==="entered"?" *":source==="recorded"?" †":"";
    text(label.toUpperCase()+mark,x,y+step*.32,Math.min(10,step*.265),slot-6,muted);
    text(value,x,y+step*.86,Math.min(30,step*.48),slot-6,rust,"left",true);
  });

  if(coverage && roomy) {
    if(rows)rule(gridEnd);
    const compact=panelTop-gridEnd<90;
    const y=(gridEnd+panelTop)/2-(compact?0:6);
    text("Ran on "+coverage.text,left,y,compact?17:21,229,ink,"left",true);
    text(coverage.percent,right,y,compact?21:26,86,rust,"right",true);
    const h=compact?9:15;
    box(left,y+9,width,h,line,h/2);
    ctx.save();
    ctx.clip();
    box(left,y+9,width*coverage.fraction,h,rust);
    ctx.restore();
  }

  if(hasPanel)box(left,panelTop,width,bottom-panelTop,tint,10);
  if(data.peak && data.monthly.length) {
    text("Monthly distance",30,panelTop+16,12,117);
    text(data.peak.month+" · "+data.peak.distance,330,panelTop+16,12,172,rust,"right");
    text((data.includesStrava?"INCLUDING STRAVA":"RUN ANALYTICS RECORDINGS")+"  /  "+data.chartRuns+" RUNS",30,panelTop+28,8.5,296,muted);
    const max=Math.max(...data.monthly),slot=300/data.monthly.length;
    data.monthly.forEach((v,i)=>{
      const x=30+slot*(i+.5), h=(bottom-panelTop-52)*v/max;
      const w=Math.min(26,slot*.64);
      if(v>0)box(x-w/2,bottom-16-h,w,h,v===max?rust:"#f78a46",2);
      if(v===max)box(x-1.5,bottom-20.5-h,3,3,rust,1.5);
      text(data.monthLabels[i],x,bottom-5,8.5,slot-2,muted,"center");
    });
  } else if(data.equivalent) {
    const mid=(panelTop+bottom)/2;
    const value=data.equivalent.value.toLocaleString("en-US",{maximumFractionDigits:1})+"×";
    const title=data.equivalent.name==="400 m lap"?"a 400 m lap":"the "+data.equivalent.name+" distance";
    text("DISTANCE EQUIVALENT",31,mid-22,9,290,muted);
    text(value,30,mid+7,27,143,rust,"left",true);
    text(title,31,mid+23,12,143);
    if(data.trackLaps){
      box(179,mid-12,.8,36,line);
      text(data.trackLaps,192,mid+7,27,136,rust,"left",true);
      text("400 m track laps",193,mid+23,12,136);
    }
  }
  rule(bottom+8);
  text("aitracker.run",left,bottom+25,12,95,rust);
  text(data.period.toUpperCase(),right,bottom+24,9,213,muted,"right");
  ctx.restore();
}
