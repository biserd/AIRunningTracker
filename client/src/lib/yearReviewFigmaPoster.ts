import { figmaRecapAssets, type figmaReviewShareData } from "@shared/yearReviewFigma";

let track: Promise<HTMLImageElement> | undefined;
function trackImage() {
  if (!track) track = new Promise<HTMLImageElement>((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>{track=undefined;reject(new Error("Poster artwork unavailable"));};
    img.src=figmaRecapAssets+"poster-track.svg";
  });
  return track;
}

/** Renders only the approved share model, client-side; the private recap is never serialized into the PNG. */
export async function renderFigmaYearPoster(data: ReturnType<typeof figmaReviewShareData>): Promise<Blob> {
  const [art]=await Promise.all([trackImage(),document.fonts.load('700 36px "Space Grotesk"'),document.fonts.load('750 10px "Review Inter"')]);
  const canvas=document.createElement("canvas");
  const width=360,height=450,margin=24;
  canvas.width=width*3;canvas.height=height*3;
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw new Error("Canvas unavailable");
  ctx.scale(3,3);
  const white="#fff",lime="#dfff50",light="#d9d9f7";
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
  ctx.fillStyle="#202072";ctx.fillRect(0,0,width,height);
  ctx.save();
  ctx.translate(180,108);ctx.rotate(-35*Math.PI/180);ctx.globalAlpha=.72;
  ctx.drawImage(art,-art.naturalWidth*.5,-art.naturalHeight*.5);
  ctx.restore();

  label("aitracker.run",margin,39,16,white,true,170,"left",-.4);
  label(`${data.year} RECAP`,width-margin,37,10,lime,false,125,"right",1);
  label(`MY RUNNING RECAP / ${data.year}`,margin,168,10,lime,false,312,"left",.95);
  label("A year in motion.",margin,214,37,white,true,312,"left",-1.9);
  const distanceWidth=label(data.headline,margin-1,301,72,white,true,271,"left",-4.4);
  label(data.unit,margin+distanceWidth+7,301,20,lime,true,42,"left",-.2);

  if(data.streakLength>0){
    label(data.streakText,margin,357,10,lime,false,179,"left",.55);
    label(data.streakDates,width-margin,357,9,light,false,128,"right",.3);
    const slots=312/data.weekMarks.length;
    data.weekMarks.forEach((week,i)=>{
      ctx.fillStyle=week===2?lime:week===1?"#999be6":"#4b4d97";
      ctx.beginPath();ctx.roundRect(margin+i*slots,365,Math.min(4.7,slots-.9),5,1.2);ctx.fill();
    });
    label("RUN ANALYTICS RECORDINGS",margin,339,7.5,light,false,312,"left",.55);
  } else {
    label("WEEKLY STREAK",margin,357,10,lime,false,312,"left",.55);
    label("No Run Analytics recording weeks to share.",margin,369,8,light);
  }
  ctx.strokeStyle="#595a9b";ctx.beginPath();ctx.moveTo(margin,380);ctx.lineTo(width-margin,380);ctx.stroke();
  const totals=[[data.runs,"RUNS"],[data.moving,"TIME ON FEET"],[data.elevation,"RECORDED ELEV."]];
  totals.forEach(([value,title],i)=>{
    const x=margin+(312/3)*i;
    label(value,x,406,18,white,true,98,"left",-.5);
    label(title,x,424,10,light,false,99,"left",.65);
  });
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG export failed")),"image/png"));
}
