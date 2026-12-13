import { yearReviewTrackArtwork, type figmaReviewShareData } from "@shared/yearReviewFigma";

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
export async function renderFigmaYearPoster(data: ReturnType<typeof figmaReviewShareData>): Promise<Blob> {
  return renderPoster(data);
}
async function renderPoster(data:ReturnType<typeof figmaReviewShareData>|{period:"week"|"month";lines:ReturnType<typeof recapLines>;sample:boolean;attribution?:string}):Promise<Blob>{
  const [art]=await Promise.all([trackImage(),document.fonts.load('700 36px "Space Grotesk"'),document.fonts.load('700 10px "Review Inter"')]);
  const canvas=document.createElement("canvas");
  const width=360,height=450,margin=24;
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
    ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(value,x,y);
    return ctx.measureText(value).width;
  }
  function roundedRect(x:number,y:number,w:number,h:number,r:number) {
    if (!ctx) return;
    ctx.beginPath();
    if(typeof ctx.roundRect==="function")ctx.roundRect(x,y,w,h,r);
    else ctx.rect(x,y,w,h);
  }
  ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);
  const artY=50, artHeight=190;
  ctx.save();
  roundedRect(margin,artY,contentWidth,artHeight,12);
  ctx.clip();
  ctx.fillStyle="#fcf1e5";ctx.fillRect(margin,artY,contentWidth,artHeight);
  const artScale=Math.min(contentWidth/art.naturalWidth,artHeight/art.naturalHeight);
  const artW=art.naturalWidth*artScale, artH=art.naturalHeight*artScale;
  ctx.drawImage(art,(width-artW)/2,artY+(artHeight-artH)/2,artW,artH);
  ctx.restore();

  if("period" in data){
    label("RunAnalytics",margin,34,16,ink,true);
    label(data.sample?"SAMPLE DATA":"RUNNING RECAP",width-margin,34,10,rust,false,138,"right");
    label(data.period==="week"?"This week on the run":"This month on the run",margin,275,24,ink,true);
    if(data.attribution)label(data.attribution,margin,292,11,ink,true,contentWidth,"left");
    data.lines.forEach(({label:title,value},i)=>{
      label(title,margin,314+37*i,15,muted);
      label(value,width-margin,314+37*i,23,rust,true,180,"right");
    });
    label("aitracker.run/training-recap",margin,428,13,ink,true);
  }else{
  label("aitracker.run",margin,34,16,ink,true,150,"left",-.4);
  label(`${data.year} YEAR IN REVIEW`,width-margin,33,9,rust,false,146,"right",.7);
  label("A year in motion.",margin,265,22,ink,true,contentWidth,"left",-.7);
  const distanceWidth=label(data.headline,margin-1,323,60,ink,true,253,"left",-3.5);
  label(data.unit,margin+distanceWidth+6,323,19,rust,true,40,"left",-.2);

  if(data.streakLength>0){
    label("RUN ANALYTICS RECORDINGS",margin,341,7.5,muted,false,contentWidth,"left",.52);
    label(data.streakText,margin,355,10,rust,false,179,"left",.52);
    label(data.streakDates,width-margin,355,9,muted,false,128,"right",.3);
    const slots=contentWidth/data.weekMarks.length;
    data.weekMarks.forEach((week,i)=>{
      ctx.fillStyle=week===2?orange:week===1?"#f2a46f":"#f5dfcd";
      roundedRect(margin+i*slots,363,Math.min(4.7,slots-.9),5,1.2);ctx.fill();
    });
  } else {
    label("WEEKLY STREAK",margin,351,10,rust,false,contentWidth,"left",.52);
    label("No Run Analytics recording weeks to share.",margin,365,8,muted);
  }
  ctx.strokeStyle=line;ctx.beginPath();ctx.moveTo(margin,380);ctx.lineTo(width-margin,380);ctx.stroke();
  const totals=[[data.runs,"RUNS"],[data.moving,"TIME ON FEET"],[data.elevation,"RECORDED ELEV."]];
  totals.forEach(([value,title],i)=>{
    const x=margin+(contentWidth/3)*i;
    label(value,x,407,18,ink,true,98,"left",-.5);
    label(title,x,425,9,muted,false,99,"left",.55);
  });
  }
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG export failed")),"image/png"));
}
