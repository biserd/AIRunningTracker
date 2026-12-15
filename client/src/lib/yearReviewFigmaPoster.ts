import { yearReviewTrackArtwork, type figmaReviewShareData } from "@shared/yearReviewFigma";
import { posterFormats, type PosterFormat } from "@shared/yearReviewNarrative";

let track: Promise<HTMLImageElement> | undefined;
function trackImage() {
  if (!track) track = new Promise<HTMLImageElement>((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>{track=undefined;reject(new Error("Poster artwork unavailable"));};
    img.src=yearReviewTrackArtwork;
  });
  return track;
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
  const [art]=await Promise.all([trackImage(),document.fonts.load('700 36px "Space Grotesk"'),document.fonts.load('700 10px "Review Inter"')]);
  const canvas=document.createElement("canvas");
  const width=360,height=posterFormats[format].height/3,margin=24;
  canvas.width=width*3;canvas.height=height*3;
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw new Error("Canvas unavailable");
  ctx.scale(3,3);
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
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG export failed")),"image/png"));
}

// 360 design points, rendered at 3x. Both canvases keep their typography at the
// same size. On Stories the extra height goes to safe margins and section spacing.
function drawAnnual(ctx:CanvasRenderingContext2D, data:Annual, art:HTMLImageElement, format:PosterFormat) {
  const story = format === "stories";
  const ink = "#29231f", rust = "#b53b0c", paper = "#fff8f0", muted = "#695549", line = "#e8cdb7";
  const sans = '"Review Inter", system-ui, sans-serif';
  const display = '"Space Grotesk", system-ui, sans-serif';
  const left = 20, right = 340;
  const text = (value:string, x:number, y:number, size:number, maxWidth:number, color=ink,
    alignment:CanvasTextAlign="left", face=display) => {
    ctx.fillStyle=color;
    ctx.textAlign=alignment;
    ctx.font="700 "+size+"px "+face;
    ctx.fillText(value,x,y,maxWidth);
  };
  const small = (value:string,x:number,y:number,max:number,color=muted,align:CanvasTextAlign="left") =>
    text(value.toUpperCase(),x,y,9,max,color,align,sans);
  const rect = (x:number,y:number,w:number,h:number,color:string,radius=0) => {
    ctx.beginPath();
    if (radius && ctx.roundRect) ctx.roundRect(x,y,w,h,radius);
    else ctx.rect(x,y,w,h);
    ctx.fillStyle=color;
    ctx.fill();
  };
  const rule = (y:number) => rect(left,y,320,0.8,line);
  ctx.save();
  if(story) ctx.translate(0,68);
  rect(0,0,360,story?487:450,paper);
  // Three lane marks, followed by the horizontal lockup.
  ctx.save();
  ctx.translate(left+4,16);
  ctx.transform(1,0,-0.36,1,0,0);
  for(let i=0;i<3;i++) rect(i*5,0,3.5,12,rust);
  ctx.restore();
  text("RUN ANALYTICS",left+22,27,12,130,ink,"left",sans);
  small(data.year+"  /  YEAR IN REVIEW",right,26,150,rust,"right");
  rule(39);

  const distance = data.headline !== "—";
  const hero = distance ? data.headline : data.runs;
  const heroLabel = distance ? (data.unit==="mi" ? "Miles run" : "Kilometers run") : (data.runs==="1"?"Run logged":"Runs logged");
  const wide = hero.length > 6;
  const artWidth = wide ? 114 : 142;
  const scale = Math.min(artWidth/art.naturalWidth,94/art.naturalHeight);
  const w=art.naturalWidth*scale, h=art.naturalHeight*scale;
  ctx.save();
  ctx.beginPath();
  if(ctx.roundRect)ctx.roundRect(right-w,89-h/2,w,h,9);
  else ctx.rect(right-w,89-h/2,w,h);
  ctx.clip();
  ctx.drawImage(art,right-w,89-h/2,w,h);
  ctx.restore();
  text(hero,left-2,100,60,310-artWidth,rust);
  text(heroLabel.toUpperCase(),left,122,12,165,ink,"left",sans);

  const band = 143;
  const stats = [
    ...(distance ? [["Runs",data.runs]] : []),
    ["Active days",data.activeDays],
    ...(data.moving!=="—" ? [["Time on feet",data.moving]] : []),
  ];
  const cell = 320/stats.length;
  rect(0,band,360,62,rust);
  stats.forEach(([label,value],i)=>{
    const x=left+i*cell;
    if(i)rect(x-9,band+13,0.75,36,"#e88f68");
    small(label,x,band+20,cell-16,"#ffead7");
    text(value,x,band+47,24,cell-13,"#fff");
  });

  if(story) ctx.translate(0,13);
  const statsList = data.highlights;
  const recorded = statsList.some(s=>s.source==="recorded");
  const manual = statsList.some(s=>s.source==="entered");
  const onlyTotals = !recorded && !manual;
  const heading = onlyTotals ? "My running rhythm" : "My highlights";
  const legend = [recorded ? "App recordings" : "",manual ? "* Self-reported" : ""].filter(Boolean).join("   /   ");
  if(statsList.length){
    text(heading,left,229,15,146);
    small(legend,right,228,172,muted,"right");
    const twoRows = statsList.length>3;
    const rowSize = twoRows ? Math.ceil(statsList.length / 2) : statsList.length;
    for(let row=0;row<(twoRows?2:1);row++){
      const items=statsList.slice(row*rowSize,(row+1)*rowSize);
      const col=320/items.length;
      const y=twoRows ? 245+row*41 : 257;
      if(row)rule(y-10);
      items.forEach(({label,value,source},i)=>{
        const x=left+i*col;
        small(label+(source==="entered"?" *":""),x,y,col-9);
        text(value,x,y+(twoRows?21:29),twoRows?19:25,col-9,rust);
      });
    }
  }
  if(story)ctx.translate(0,11);
  const y=statsList.length>3 ? 320 : statsList.length?304:227;
  const bottom=411;
  rect(left,y,320,bottom-y,"#ffead7",10);
  if(data.peak && data.monthly.length){
    text("Monthly distance",left+12,y+19,13,120);
    text(data.peak.month+"  ·  "+data.peak.distance,right-12,y+19,12,156,rust,"right");
    small("Run Analytics recordings  /  "+data.chartRuns+" runs",left+12,y+32,294,muted);
    const max=Math.max(...data.monthly);
    const slot=296/data.monthly.length, base=bottom-18;
    data.monthly.forEach((v,i)=>{
      const x=left+12+slot*(i+.5);
      const height=Math.max(1,(base-y-40)*v/max);
      rect(x-slot*.31,base-height,slot*.62,height,v===max?rust:v?"#eb8d54":"#c8997b",2);
      text("JFMAMJJASOND"[i],x,bottom-6,8,slot, v===max?rust:muted,"center",sans);
      if(v===max)rect(x-2,base-height-6,4,4,rust,2);
    });
  } else if(data.equivalent){
    const {value,name}=data.equivalent;
    const middle=(y+bottom)/2;
    small("Distance equivalent",left+13,middle-24,144,rust);
    text(value.toLocaleString("en-US",{maximumFractionDigits:1})+"×",left+11,middle+11,34,139,rust);
    text("the "+name+" distance",left+13,middle+30,12,153,ink);
    // Each capsule is one unit of distance, never a claim about races finished.
    const units=value>30?value/Math.ceil(value/30):value;
    const slots=Math.ceil(units);
    const cols=Math.min(slots,6), rows=Math.ceil(slots/cols);
    const step=Math.min(23,138/cols,(bottom-y-23)/rows*1.6);
    const groupWidth=cols*step;
    for(let i=0;i<slots;i++){
      const x=right-13-groupWidth+(i%cols)*step;
      const top=middle+(Math.floor(i/cols)-rows/2)*step*.625;
      const width=step*.83, height=step*.42;
      rect(x,top,width,height,"#f5c8a6",height/2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x,top,width*Math.min(1,units-i),height);
      ctx.clip();
      rect(x,top,width,height,rust,height/2);
      ctx.restore();
      rect(x+height*.31,top+height*.31,width-height*.62,height*.38,"#ffead7",height*.19);
    }
  } else {
    const mid=(y+bottom)/2;
    small("Days with a run",left+12,mid-22,292,rust);
    text(data.activeDays+" of "+data.elapsedDays+" days",left+12,mid+8,26,292,rust);
    rect(left+12,mid+22,296,6,"#f5c8a6",3);
    rect(left+12,mid+22,Math.max(2,296*Number(data.activeDays)/data.elapsedDays),6,rust,3);
  }
  if(story)ctx.translate(0,11);
  rule(422);
  text("aitracker.run",left,439,12,135,rust);
  small(data.period,right,438,180,muted,"right");
  ctx.restore();
}
