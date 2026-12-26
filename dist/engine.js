'use strict';
/* 값 계산과 검사. 캔버스·미리보기·인쇄·점검·빠른 인쇄가 모두 이 함수들을 쓴다. */
const LINEAR=['code128','ean13','ean8','code39','gs1-128','itf14'];
const SQUARE=['qrcode','datamatrix','gs1datamatrix','azteccode'];
const BARCODE_NAMES=[['code128','CODE 128'],['ean13','EAN-13'],['ean8','EAN-8'],['code39','CODE 39'],['gs1-128','GS1-128'],['itf14','ITF-14'],['qrcode','QR 코드'],['datamatrix','Data Matrix'],['gs1datamatrix','GS1 Data Matrix'],['pdf417','PDF417']];
/* 좌우 여백(조용한 영역) 표준 칸 수 [왼쪽, 오른쪽] / 2차원은 사방 */
const QUIET={ean13:[11,7],ean8:[7,7],code128:[10,10],code39:[10,10],'gs1-128':[10,10],itf14:[10,10],qrcode:[4,4],datamatrix:[1,1],gs1datamatrix:[1,1],azteccode:[1,1],pdf417:[2,2]};
const FONTS=[['Arial, Malgun Gothic, sans-serif','Arial'],['Malgun Gothic, sans-serif','맑은 고딕'],['Gulim, sans-serif','굴림'],['Dotum, sans-serif','돋움'],['Batang, serif','바탕'],['Gungsuh, serif','궁서'],['Times New Roman, Batang, serif','Times New Roman'],['Courier New, monospace','Courier New']];
const CHARSETS={'0-9':'0123456789','A-Z':'ABCDEFGHIJKLMNOPQRSTUVWXYZ','0-9A-Z':'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'};
const dotMm=()=>25.4/doc.paper.dpi;
const PT=.352778;

/* ---------- 날짜·다른 값 ---------- */
function formatDate(date,format){
  const two=n=>String(n).padStart(2,'0');
  const parts={yyyy:date.getFullYear(),yy:two(date.getFullYear()%100),MM:two(date.getMonth()+1),M:date.getMonth()+1,dd:two(date.getDate()),d:date.getDate(),HH:two(date.getHours()),mm:two(date.getMinutes()),ss:two(date.getSeconds())};
  return String(format).replace(/yyyy|yy|MM|M|dd|d|HH|mm|ss/g,k=>parts[k]);
}
let currentJob=null;          // 지금 그리는 장(장 번호·전체 장수)
const resolvingObjects=new Set();
/* {{오늘+180|yyyy.MM.dd}} {{시각|HH:mm}} {{개체:이름}} {{작업:장|총장|행}} */
function specialToken(key,row,index,seq){
  let m=key.match(/^(오늘|시각)(?:([+-]\d{1,6}))?(?:\|(.{1,40}))?$/);
  if(m){
    const date=new Date();if(m[2])date.setDate(date.getDate()+Number(m[2]));
    return formatDate(date,m[3]||(m[1]==='시각'?'HH:mm':'yyyy-MM-dd'));
  }
  if(key.startsWith('개체:')){
    const target=doc.items.find(i=>i.name===key.slice(3));
    if(!target||resolvingObjects.has(target.id))return '';
    resolvingObjects.add(target.id);
    try{const v=itemValue(target,row,index,seq);if(v.error)ruleErrors.push(v.error);return v.text}finally{resolvingObjects.delete(target.id)}
  }
  if(key.startsWith('입력:'))return formValue(key.slice(3));
  if(key.startsWith('=')){try{return evaluateExpression(key.slice(1),name=>fieldValue(name,row,index,seq))}catch(e){ruleErrors.push(e.message);return ''}}
  if(key==='작업:장')return String(currentJob?.label??1);
  if(key==='작업:총장')return String(currentJob?.total??1);
  if(key==='작업:행')return String(index+1);
  return undefined;
}
const isSpecial=key=>/^(오늘|시각)([+-]\d{1,6})?(\|.{1,40})?$/.test(key)||/^(개체:|작업:|입력:|=)/.test(key);

/* ---------- 일련번호 ---------- */
function toBase(value,alphabet){let text='';do{text=alphabet[value%alphabet.length]+text;value=Math.floor(value/alphabet.length)}while(value>0);return text}
function fromBase(text,charset){const a=CHARSETS[charset]||CHARSETS['0-9'];let v=0;for(const ch of String(text).toUpperCase()){const n=a.indexOf(ch);if(n<0)return NaN;v=v*a.length+n}return String(text).length?v:NaN}
function serialValue(n,s=doc.serial){
  if(s.reset==='limit'&&Number.isSafeInteger(s.limit)){
    const span=Math.floor(Math.abs(s.limit-s.start)/s.step)+1;n=n%span;
  }
  return s.start+(s.dir==='down'?-1:1)*n*s.step;
}
function serialFormat(value,s=doc.serial){
  if(value<0)return '';
  const alphabet=CHARSETS[s.chars]||CHARSETS['0-9'];
  return s.prefix+toBase(value,alphabet).padStart(s.digits,alphabet[0])+(s.suffix||'');
}
const serialText=(n,s=doc.serial)=>serialFormat(serialValue(n,s),s);
function serialProblem(n){
  const s=doc.serial,value=serialValue(n);
  if(value<0)return '일련번호가 0보다 작아집니다';
  if(s.keepDigits&&toBase(value,CHARSETS[s.chars]||CHARSETS['0-9']).length>s.digits)return `일련번호가 ${s.digits}자리를 넘습니다`;
  return '';
}
/* 'row'는 1.1 옛 파일 방식(같은 줄의 복사본은 같은 번호) */
const serialEvent=()=>doc.serial.perLabel?(doc.serial.event&&doc.serial.event!=='row'?doc.serial.event:'label'):'row';
const eventText={label:'라벨 1장마다',record:'데이터 줄마다',page:'A4 1쪽마다',job:'인쇄 작업마다',data:'필드 값이 바뀔 때',row:'줄 번호대로'};
/* 인쇄 순서대로 장마다 몇 번째 번호인지 정한다 */
function serialCounter(startCell){
  const s=doc.serial,event=serialEvent(),every=Math.max(1,s.every||1),per=Math.max(1,s.per||1);
  let count=0,events=0,previousRecord,previousData,page;
  return (index,row,perNumber=per)=>{
    if(event==='row')return index;
    const newRecord=index!==previousRecord,data=s.field?String(row[s.field]??''):'',newData=previousData!==undefined&&data!==previousData;
    if((s.reset==='record'&&newRecord)||(s.reset==='data'&&newData)){count=0;events=0;page=undefined}
    if(event==='label')events=Math.floor(count/perNumber);
    else if(event==='record'){if(newRecord&&count)events++}
    else if(event==='data'){if(newData)events++}
    else if(event==='page'){const per=sheetLayout().per,now=doc.paper.mode==='sheet'&&per?Math.floor((startCell-1+count)/per):count;if(page!==undefined&&now!==page)events++;page=now}
    else events=0;
    previousRecord=index;previousData=data;count++;
    return Math.floor(events/every);
  };
}

/* ---------- 바코드 크기 (X 치수가 정해진 개체) ---------- */
const exactCode=it=>Number.isFinite(it.xdim)&&it.xdim>0;
function encodedValue(it,content){
  if(it.checkDigit==='auto'){
    const n={ean13:12,ean8:7,itf14:13}[it.bcid];
    if(n&&new RegExp(`^\\d{${n},${n+1}}$`).test(content)){
      const body=content.slice(0,n);let sum=0;for(let i=body.length-1,w=3;i>=0;i--,w=4-w)sum+=Number(body[i])*w;
      return body+(10-sum%10)%10;
    }
  }
  return content;
}
const layoutCache=new Map();
/* 점 수로 반올림한 X 치수, 실제 폭, 좌우 여백. 칸보다 넓으면 줄이지 않고 오류를 돌려준다. */
function codeLayout(it,content){
  const dpi=doc.paper.dpi,key=[it.bcid,content,it.w,it.h,dpi,it.xdim,it.quiet,it.autoX,it.barHeight,it.showText,it.hrPos,it.hrGap,it.hrSize,it.checkDigit,it.ecc,it.version].join('|');
  let result=layoutCache.get(key);if(result)return result;
  const build=()=>{
    const problem=codeProblem(it.bcid,content);if(problem)return {error:problem};
    const value=encodedValue(it,content);let symbol;
    try{
      const options={bcid:it.bcid,text:value};
      if(it.bcid==='qrcode'){options.eclevel=it.ecc||'M';if(it.version)options.version=it.version}
      symbol=bwipjs.raw(options)[0];
    }catch(e){return {error:codeMessage(e.message||String(e),content)}}
    const two=!!symbol.pixs,rows=two?symbol.pixs.length/symbol.pixx:1,square=SQUARE.includes(it.bcid);
    const modules=two?symbol.pixx:symbol.sbs.reduce((a,v)=>a+v,0);
    const [ql,qr]=QUIET[it.bcid]||[10,10],dot=25.4/dpi;
    const text=!square&&it.bcid!=='pdf417'&&it.showText&&it.hrPos!=='none';
    const textSize=(it.hrSize||8)*PT,gap=it.hrGap??.3,textH=text?textSize+gap:0;
    const rowRatio=two?symbol.pixy/rows:1;            // PDF417은 한 줄이 3칸 높이
    const measure=dots=>{
      const x=dots*dot,custom=Number.isFinite(it.quiet);
      const quietL=custom?it.quiet:ql*x,quietR=custom?it.quiet:qr*x,bars=modules*x,total=quietL+bars+quietR;
      const height=two?rows*rowRatio*x+(square?quietL+quietR:4*x):(it.barHeight||Math.max(0,it.h-textH))+textH;
      return {x,dots,quietL,quietR,bars,total,height};
    };
    let dots=Math.max(1,Math.round(it.xdim/dot));
    if(it.autoX)while(dots>1&&(measure(dots).total>it.w+.001||(two&&measure(dots).height>it.h+.001)))dots--;
    const size=measure(dots);
    if(size.total>it.w+.001)return {error:`규격 미달: 여백 포함 ${size.total.toFixed(1)}mm가 필요한데 칸은 ${it.w}mm입니다`,...size,modules};
    if(size.height>it.h+.001||(!two&&size.height-textH<1))return {error:`규격 미달: 높이 ${size.height.toFixed(1)}mm가 필요한데 칸은 ${it.h}mm입니다`,...size,modules};
    const warns=[];
    if((it.bcid==='ean13'||it.bcid==='ean8')&&size.x<.264)warns.push('X 치수가 규격 최소(0.264mm)보다 좁습니다');
    else if(size.x<(square||two?.25:.19))warns.push('바코드가 촘촘해 안 읽힐 수 있습니다');
    return {...size,modules,symbol,value,two,rows,square,rowRatio,textH,textSize,gap,text,module:size.x,warns};
  };
  result=build();layoutCache.set(key,result);
  if(layoutCache.size>3000)layoutCache.delete(layoutCache.keys().next().value);
  return result;
}
const hrFormat=(format,value)=>{if(!format)return value;let i=0;const out=format.replace(/#/g,()=>value[i++]??'');return out+value.slice(i)};
/* 개체 안 좌표(mm)로 막대를 그린다. 왼쪽 끝은 프린터 점에 맞춘다. */
function codeSVG(it,l){
  const dot=dotMm(),n=v=>Math.round(v*10000)/10000,color=esc(it.color);
  const align=it.align==='right'?1:it.align==='left'&&it.alignCode?0:.5;
  const snap=local=>Math.round((it.x+local)/dot)*dot-it.x;
  const left=snap((it.w-l.total)*align+l.quietL);
  let out=`<rect width="${it.w}" height="${it.h}" fill="white"/>`,path='';
  const box=(x,y,w,h)=>path+=`M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
  if(l.two){
    const s=l.symbol,rowH=l.rowRatio*l.x,top=Math.round((it.h-l.rows*rowH)/2/dot)*dot;
    for(let r=0;r<l.rows;r++)for(let c=0;c<s.pixx;c++){
      if(!s.pixs[r*s.pixx+c])continue;let end=c;while(end+1<s.pixx&&s.pixs[r*s.pixx+end+1])end++;
      box(left+c*l.x,top+r*rowH,(end-c+1)*l.x,rowH);c=end;
    }
    return out+`<path class="code" data-module="${n(l.x)}" data-left="${n(left)}" d="${path}" fill="${color}" shape-rendering="crispEdges"/>`;
  }
  const {sbs,bhs=[],bbs=[]}=l.symbol,textTop=it.hrPos==='above';
  const barH=it.barHeight||it.h-l.textH,y0=textTop?l.textH:0,base=Math.min(...bhs.filter(v=>v>0))||1;
  const ean=it.bcid==='ean13'||it.bcid==='ean8';
  let pos=0;
  sbs.forEach((width,i)=>{
    if(i%2===0){
      const k=i/2,guard=ean&&(bbs[k]||0)<0&&l.text&&!textTop?l.textH*.6:0;
      box(left+pos*l.x,y0,width*l.x,(it.bcid==='itf14'?1:Math.min(1,(bhs[k]??base)/base||1))*barH+guard);
    }
    pos+=width;
  });
  out+=`<path class="code" data-module="${n(l.x)}" data-left="${n(left)}" d="${path}" fill="${color}" shape-rendering="crispEdges"/>`;
  if(l.text){
    const size=l.textSize,ty=textTop?size*.82:y0+barH+l.gap+size*.82;
    const put=(x,value,anchor,fit)=>`<text x="${n(x)}" y="${n(ty)}" font-size="${n(size)}" font-family="Arial, Malgun Gothic, sans-serif" fill="${color}" text-anchor="${anchor}"${fit?` textLength="${n(fit)}" lengthAdjust="spacingAndGlyphs"`:''}>${esc(value)}</text>`;
    const v=l.value;
    if(ean&&!it.hrFormat&&!textTop){
      const half=it.bcid==='ean13'?6:4,first=it.bcid==='ean13'?v.slice(0,1):'',body=v.slice(first.length),span=half*7*l.x,w=Math.min(span*.9,half*size*.56);
      if(first)out+=put(left-l.x,first,'end');
      out+=put(left+3*l.x+span/2,body.slice(0,half),'middle',w)+put(left+(8*l.x)+span*1.5,body.slice(half),'middle',w);
    }else{
      const shown=hrFormat(it.hrFormat,v),a=it.hrAlign||'center';
      const x=a==='left'?left:a==='right'?left+l.bars:left+l.bars/2;
      out+=put(x,shown,a==='left'?'start':a==='right'?'end':'middle',shown.length*size*.55>l.bars?l.bars:0);
    }
  }
  return out;
}

/* ---------- 글자 ---------- */
/* 자동 맞춤을 반영한 글자 크기와 줄 */
function textFit(it,text){
  const measureItem=size=>({...it,fontSize:size,w:it.w/((it.hscale||100)/100)});
  const fits=size=>{const lines=textLines(measureItem(size),text);const overflow=lines.length*size*PT*1.25>it.h+.2;return {size,lines,overflow}};
  let result=fits(it.fontSize);
  if(it.autoFit){
    const min=it.minPt||6,max=Math.max(min,it.maxPt||it.fontSize);
    let size=max;result=fits(size);
    while(result.overflow&&size>min){size=Math.max(min,size-.5);result=fits(size)}
  }
  return result;
}

/* ---------- 검사와 장 목록 ---------- */
function labelProblems(row,index,seq,job){
  const errors=[],warns=[],skips=[];currentJob=job||null;
  for(const it of doc.items){
    if(it.hidden)continue;
    const found=[],condition=conditionResult(it,row,index,seq);
    if(condition.error)found.push('인쇄 조건: '+condition.error);else if(!condition.print)continue;
    const value=itemValue(it,row,index,seq);if(value.error)found.push(value.error);
    if(fieldsOf(it.content).includes('일련번호')&&!(doc.rows.length&&lookup('일련번호',row)!==undefined)){const p=serialProblem(serialEvent()==='row'?index:seq);if(p)found.push(p)}
    if(value.error){}else if(it.type==='barcode'||it.type==='qrcode'){
      if(exactCode(it)){
        const l=codeLayout(it,value.text);
        if(l.error)found.push(l.error);else warns.push(...l.warns);
      }else{
        const b=checkCode(it,row,index,seq);
        if(b.error)found.push(b.error);
        else if(b.module<(b.square?.25:.19))warns.push('바코드가 촘촘해 안 읽힐 수 있습니다');
      }
    }else if(it.type==='text'){
      const text=value.text;
      if(fieldsOf(it.content).length&&!text.trim())warns.push('빈 칸이 있습니다');
      else if(textFit(it,text).overflow)warns.push('글자가 칸보다 큽니다');
    }
    if(!found.length)continue;
    const name=it.name||typeNames[it.type];
    if(it.onError==='skip')skips.push(...found);
    else if(it.onError==='blank')warns.push(`${name}: 비우고 인쇄 (${found[0]})`);
    else errors.push(...found);
  }
  return {errors,warns:[...new Set(warns)],skips};
}
const MAX_LABELS=1000;
/* 화면에 보이는 것과 인쇄되는 것이 같도록 여기서 장 목록을 만든다. 빠지는 장은 번호를 쓰지 않는다.
   o: {copies, qtyField, start, end, sheetStart, rows?(줄 번호 목록), serialCount?, perNumber?} */
function planJobs(o){
  const total=doc.rows.length||1,whole=v=>Number.isInteger(v)&&v>=1&&v<=1000;
  const serial=serialInUse(),serialCount=serial?o.serialCount??1:1,perNumber=serial?o.perNumber??Math.max(1,doc.serial.per||1):1;
  if(!whole(o.copies)||!whole(serialCount)||!whole(perNumber))throw Error('매수와 출력 범위를 확인하세요.');
  let indexes;
  if(!doc.rows.length)indexes=[0];
  else if(o.rows)indexes=o.rows.filter(i=>Number.isInteger(i)&&i>=0&&i<total);
  else{
    if(!Number.isInteger(o.start)||!Number.isInteger(o.end)||o.start<1||o.end<o.start||o.end>total)throw Error('매수와 출력 범위를 확인하세요.');
    indexes=doc.checked.filter(i=>i>=o.start-1&&i<o.end).sort((a,b)=>a-b);
  }
  const planned=[],badRows=[];let zero=0;
  for(const i of indexes){
    const row=doc.rows[i]||{};
    const raw=o.qtyField?String(row[o.qtyField]??'').replace(/,/g,'').trim():'1';
    const q=raw===''?NaN:Number(raw);
    if(!Number.isInteger(q)||q<0||q>1000){badRows.push({index:i,row});planned.push({row,index:i,problem:`수량 값 확인 (${row[o.qtyField]||'빈 칸'})`});continue}
    if(!q){zero++;continue}
    const count=q*o.copies*serialCount*perNumber;
    if(planned.length+count>MAX_LABELS)throw Error('한 번에 최대 1,000장입니다. 출력 범위나 매수를 나눠 주세요.');
    for(let j=0;j<count;j++)planned.push({row,index:i});
  }
  if(!planned.length)throw Error(zero?'모든 줄의 수량이 0입니다.':'출력할 줄이 없습니다. 데이터 체크와 출력 범위를 확인하세요.');
  const jobs=[],take=[];
  // 1차: 빠질 장을 가려낸다(번호는 빠지는 장을 건너뛰고 매긴다)
  for(const p of planned){
    if(p.problem){jobs.push({row:p.row,index:p.index,seq:0,errors:[p.problem],warns:[],skips:[]});continue}
    const job={row:p.row,index:p.index,label:take.length+1,total:planned.length};
    const probe=serialCounterPeek(take,o,perNumber,p);
    job.seq=probe;Object.assign(job,labelProblems(p.row,p.index,probe,job));
    jobs.push(job);if(!job.errors.length&&!job.skips.length)take.push(job);
  }
  const good=take;
  const counter=serialCounter(o.sheetStart||1);
  good.forEach((job,k)=>{job.seq=counter(job.index,job.row,perNumber);job.label=k+1;job.total=good.length});
  currentJob=null;
  return {jobs,good,bad:jobs.filter(j=>j.errors.length),skipped:jobs.filter(j=>!j.errors.length&&j.skips.length),zero};
}
/* 검사할 때 쓸 번호: 지금까지 통과한 장 다음 차례 */
function serialCounterPeek(take,o,perNumber,next){
  const memo=take.memo||(take.memo={counter:serialCounter(o.sheetStart||1),length:0,last:null});
  while(memo.length<take.length){const j=take[memo.length++];memo.counter(j.index,j.row,perNumber)}
  const event=serialEvent();
  if(event==='row')return next.index;
  if(event==='label')return Math.floor(Math.floor(take.length/perNumber)/Math.max(1,doc.serial.every||1));
  return take.length?take[take.length-1].seq:0;
}
