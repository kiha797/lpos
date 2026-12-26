'use strict';
/* 창(대화 상자): 속성·일련번호·데이터베이스·페이지 설정·새 라벨·인쇄·점검.
   공통 창 틀: 확인 = 저장(되돌리기 1단계), 취소·Esc = 열기 전 값으로 복원, 여러 창은 위에서부터 닫힘. */
const winStack=[];
function openWindow(o){
  const d=document.createElement('dialog');d.className='win '+(o.className||'');
  const before=snapshot(),past=history.slice(),later=future.slice(),picked=[...selected],restore=o.restore!==false;
  d.innerHTML=`<div class="win-head"><h2>${esc(o.title)}</h2><button type="button" data-win="cancel" aria-label="닫기">${icon('x')}</button></div>
  <div class="win-body">${o.pages?'<nav class="win-pages"></nav>':''}<div class="win-main"></div>${o.preview?'<aside class="win-preview"></aside>':''}</div><div class="win-foot"></div>`;
  const w={el:d,page:o.page||o.pages?.[0]?.[0],state:{},open:true};
  w.$=s=>d.querySelector(s);
  w.preview=()=>{if(o.preview){o.preview(w.$('.win-preview'),w);icons()}};
  w.draw=()=>{
    if(!w.open)return;
    if(o.pages)w.$('.win-pages').innerHTML=o.pages.map(([id,n,off])=>`<button type="button" data-page="${id}" class="${w.page===id?'active':''}" ${off?`disabled title="${off}"`:''}>${n}${off?`<em>${off}</em>`:''}</button>`).join('');
    const main=w.$('.win-main'),top=main.scrollTop;o.render(main,w);main.scrollTop=top;
    w.$('.win-foot').innerHTML=o.foot?o.foot(w):'<span></span><button type="button" data-win="cancel">취소</button><button type="button" class="primary" data-win="ok">확인</button>';
    w.preview();icons();
  };
  w.close=ok=>{
    if(!w.open)return;
    if(ok&&o.onOk&&o.onOk(w)===false)return;
    w.open=false;winStack.splice(winStack.indexOf(w),1);
    if(restore){
      const edited=snapshot()!==before;history=past;future=later;
      if(ok){if(edited){history.push(before);future=[]}}
      else{if(edited)doc=JSON.parse(before);selected=picked}
    }
    d.close();d.remove();
    barcodeCache.clear();renderAll();saveLocal();
    if(document.body.dataset.view==='preview')renderPreview();
    o.onClose?.(ok);
  };
  d.addEventListener('cancel',e=>{e.preventDefault();w.close(false)});
  d.addEventListener('close',()=>w.close(false));
  d.addEventListener('click',e=>{
    const t=e.target.closest('[data-win],[data-page]');if(!t||t.disabled)return;
    e.stopPropagation();
    if(t.dataset.page){w.page=t.dataset.page;o.onPage?.(w);return w.draw()}
    if(t.dataset.win==='ok')w.close(true);else if(t.dataset.win==='cancel')w.close(false);else o.command?.(t.dataset.win,w,t);
  });
  d.addEventListener('change',e=>{o.change?.(e,w)});
  d.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input:not([type=file])')&&!o.foot){e.preventDefault();e.target.dispatchEvent(new Event('change',{bubbles:true}));w.close(true)}});
  document.body.append(d);winStack.push(w);w.draw();d.showModal();
  return w;
}
/* 입력 칸. data-k의 값이 바뀌면 대상 객체에 바로 넣는다 */
const opt=(list,value)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(value??'')===String(v)?'selected':''}>${esc(n)}</option>`).join('');
const F={
  num:(k,label,value,min,max,step=0.1)=>`<label>${label}<input type="number" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${value??''}"></label>`,
  text:(k,label,value)=>`<label>${label}<input type="text" data-k="${k}" maxlength="100" value="${esc(value??'')}"></label>`,
  sel:(k,label,list,value,redraw)=>`<label>${label}<select data-k="${k}" ${redraw?'data-redraw':''}>${opt(list,value)}</select></label>`,
  chk:(k,label,value,redraw)=>`<label class="check"><input type="checkbox" data-k="${k}" ${value?'checked':''} ${redraw?'data-redraw':''}>${label}</label>`,
  color:(k,label,value)=>`<label>${label}<input type="color" data-k="${k}" value="${/^#[0-9a-f]{6}$/i.test(value)?value:'#111111'}"></label>`,
};
function readInput(el){
  if(el.type==='checkbox')return {value:el.checked};
  if(el.type==='number'){
    if(el.value==='')return {value:undefined};
    const v=Number(el.value);
    if(!Number.isFinite(v)||(el.min!==''&&v<Number(el.min))||(el.max!==''&&v>Number(el.max))){toast(`${el.min}~${el.max} 사이 값을 넣으세요.`);return null}
    return {value:v};
  }
  return {value:el.value};
}
const setKey=(target,key,value)=>{if(value===undefined||value==='')delete target[key];else target[key]=value};

/* ---------- 개체 속성 ---------- */
const PAGE_NAMES={obj:'개체',code:'바코드 종류·크기',hr:'판독 문자',font:'글꼴',shape:'글자 모양',fit:'자동 맞춤',border:'테두리',pos:'위치',error:'오류 처리',source:'데이터 원본',format:'데이터 형식',transform:'변환'};
function pagesFor(it){
  const code=it.type==='barcode'||it.type==='qrcode';
  const ids=code?['obj','code','hr','border','pos','error','source','format','transform']:it.type==='text'?['obj','font','shape','fit','border','pos','error','source','format','transform']:['obj','border','pos'];
  return ids.map(id=>[id,PAGE_NAMES[id],'']);
}
const segmentKind=token=>{const key=token.match(/^\{\{([^{}]+)\}\}$/)?.[1];if(!key)return 'text';if(key==='일련번호')return 'serial';if(key.startsWith('입력:'))return 'form';if(key.startsWith('='))return 'calc';if(/^(오늘|시각)/.test(key))return 'date';if(key.startsWith('개체:'))return 'object';if(key.startsWith('작업:'))return 'job';return 'field'};
const KINDS=[['text','직접 입력'],['field','데이터베이스 필드'],['serial','일련번호'],['date','날짜·시간'],['object','다른 개체 값'],['job','인쇄 작업 정보'],['form','입력 양식'],['calc','계산식']];
function newSegment(kind,it){
  if(kind==='text')return '글자';
  if(kind==='field')return `{{${fieldNames()[0]||'상품명'}}}`;
  if(kind==='serial')return '{{일련번호}}';
  if(kind==='date')return '{{오늘|yyyy-MM-dd}}';
  if(kind==='job')return '{{작업:장}}';
  if(kind==='calc')return '{{=1}}';
  if(kind==='form'){let f=formFields()[0];if(!f){f=newControl('text');doc.form={fields:[f]}}return `{{입력:${f.name}}}`}
  const other=doc.items.find(i=>i.id!==it.id&&i.content&&(i.type==='text'||i.type==='barcode'||i.type==='qrcode'));
  if(!other){toast('값을 가져올 다른 개체가 없습니다.');return null}
  if(!other.name)other.name=`${typeNames[other.type]} ${doc.items.indexOf(other)+1}`;
  return `{{개체:${other.name}}}`;
}
function segmentValue(segment,i,it){
  const kind=segmentKind(segment),key=segment.slice(2,-2);
  if(kind==='text')return `<input type="text" data-seg="${i}" value="${esc(segment)}" aria-label="직접 입력 값">`;
  if(kind==='field')return `<select data-seg="${i}" aria-label="필드">${opt([...new Set([...fieldNames(),key])].map(f=>[`{{${f}}}`,f]),segment)}</select>`;
  if(kind==='form')return `<select data-seg="${i}" aria-label="입력 칸">${opt([...new Set([...formFields().map(f=>f.name),key.slice(3)])].map(n=>[`{{입력:${n}}}`,n]),segment)}</select>`;
  if(kind==='calc')return `<input type="text" data-calc="${i}" value="${esc(key.slice(1))}" aria-label="계산식" placeholder='[가격]*[수량] & "원"'>`;
  if(kind==='serial')return `<button type="button" data-win="serial">일련번호 설정</button>`;
  if(kind==='date'){const m=key.match(/^(오늘|시각)(?:([+-]\d+))?(?:\|(.*))?$/)||[];return `<span class="inline"><select data-date="${i}" data-part="base">${opt([['오늘','오늘 날짜'],['시각','지금 시각']],m[1])}</select><input type="number" data-date="${i}" data-part="days" value="${Number(m[2]||0)}" title="더할 날 수" aria-label="더할 날 수">일 <input type="text" data-date="${i}" data-part="format" value="${esc(m[3]||(m[1]==='시각'?'HH:mm':'yyyy-MM-dd'))}" aria-label="형식"></span>`}
  if(kind==='object')return `<select data-seg="${i}" aria-label="개체">${opt(doc.items.filter(x=>x.id!==it.id&&x.content).map(x=>[x.name?`{{개체:${x.name}}}`:`name:${x.id}`,x.name||`${typeNames[x.type]} ${doc.items.indexOf(x)+1}`]),segment)}</select>`;
  return `<select data-seg="${i}" aria-label="작업 정보">${opt([['{{작업:장}}','장 번호'],['{{작업:총장}}','전체 장수'],['{{작업:행}}','데이터 줄 번호']],segment)}</select>`;
}
function propsPage(main,w){
  const it=doc.items.find(i=>i.id===w.state.id);if(!it)return;
  const code=it.type==='barcode'||it.type==='qrcode';
  let body='';
  if(w.page==='obj')body=`${F.text('name','개체 이름',it.name||'')}<p>다른 개체 값을 가져올 때 이 이름을 씁니다.</p>${F.chk('hidden','숨김 (인쇄하지 않음)',it.hidden)}<p>인쇄 조건: <b>${conditionLabel(it)}</b></p><button type="button" data-win="condition">조건 바꾸기</button>${it.type==='image'?'<p>그림을 바꾸려면 개체를 지우고 다시 넣으세요.</p>':''}`;
  else if(w.page==='code')body=`${F.sel('bcid','종류',BARCODE_NAMES,it.bcid,true)}${['ean13','ean8','itf14'].includes(it.bcid)?F.sel('checkDigit','검사 숫자',[['given','입력한 값 그대로 검사'],['auto','자동 계산']],it.checkDigit||'given'):''}${it.bcid==='qrcode'?`<div class="grid2">${F.sel('ecc','오류 정정',[['L','L 7%'],['M','M 15%'],['Q','Q 25%'],['H','H 30%']],it.ecc||'M')}${F.num('version','버전 (비우면 자동)',it.version,1,40,1)}</div>`:''}
    <div class="grid2">${F.num('xdim','X 치수 (mm)',it.xdim,.05,5,.005)}${F.num('quiet','좌우 여백 (칸 수)',it.quiet,0,30,1)}${SQUARE.includes(it.bcid)?'':F.num('barHeight','막대 높이 (mm)',it.barHeight,1,500,.5)}</div>
    ${F.chk('autoX','개체보다 넓으면 점 수를 줄여 맞추기',it.autoX)}<p>X 치수를 비우면 1.1 방식(개체 폭에 늘림)입니다. ${exactCode(it)?'':''}</p>${codeInfo(it)}`;
  else if(w.page==='hr')body=`${F.chk('showText','판독 문자 보이기',it.showText,true)}${exactCode(it)?`<div class="grid2">${F.sel('hrPos','위치',[['below','아래'],['above','위'],['none','없음']],it.hrPos||'below')}${F.sel('hrAlign','정렬',[['center','가운데'],['left','왼쪽'],['right','오른쪽']],it.hrAlign||'center')}${F.num('hrGap','막대와 간격 (mm)',it.hrGap,0,10)}${F.num('hrSize','글자 크기 (pt)',it.hrSize,3,72,.5)}</div>${F.text('hrFormat','표시 형식 (# 하나가 글자 하나)',it.hrFormat)}<p>예: ###-####-###### · 바코드 값은 바뀌지 않습니다.</p>`:'<p>위치·간격은 X 치수를 정한 바코드에서 바꿀 수 있습니다.</p>'}`;
  else if(w.page==='font')body=`${F.sel('font','글꼴',FONTS,it.font)}<div class="grid2">${F.num('fontSize','크기 (pt)',it.fontSize,2,200,.5)}${F.color('color','글자 색',it.color)}</div>${F.chk('bold','굵게',it.bold)}${F.chk('italic','기울임',it.italic)}${F.chk('underline','밑줄',it.underline)}`;
  else if(w.page==='shape')body=`<div class="grid2">${F.num('hscale','장평 (%)',it.hscale??100,10,500,1)}${F.num('spacing','자간 (mm)',it.spacing??0,-2,10,.05)}</div>${F.sel('align','정렬',[['left','왼쪽'],['center','가운데'],['right','오른쪽']],it.align)}${F.chk('invert','반전 (검은 바탕에 흰 글자)',it.invert)}`;
  else if(w.page==='fit')body=`${F.chk('autoFit','칸에 맞춰 글자 크기 자동 조절',it.autoFit,true)}<div class="grid2">${F.num('minPt','가장 작게 (pt)',it.minPt,2,200,.5)}${F.num('maxPt','가장 크게 (pt)',it.maxPt,2,200,.5)}</div><p>가장 작게 해도 넘치면 점검에서 알려 줍니다.</p>`;
  else if(w.page==='border')body=code||it.type==='text'||it.type==='image'?`${F.chk('border','테두리 보이기',it.border)}${F.num('borderWidth','두께 (mm)',it.borderWidth,.05,5,.05)}`:`<div class="grid2">${F.color('color','선 색',it.color)}${F.num('stroke','선 두께 (mm)',it.stroke,.05,10,.05)}</div>${it.type==='line'?'':`${F.chk('noFill','채우지 않음',it.fill==='none',true)}${it.fill==='none'?'':F.color('fill','채움 색',it.fill)}`}`;
  else if(w.page==='pos'){
    const a=it.anchor||0,ax=(a%3)/2,ay=Math.floor(a/3)/2;
    body=`${F.sel('anchor','기준점',['왼쪽 위','위 가운데','오른쪽 위','왼쪽 가운데','한가운데','오른쪽 가운데','왼쪽 아래','아래 가운데','오른쪽 아래'].map((n,i)=>[i,n]),a,true)}<div class="grid2">${F.num('ax','X (mm)',mm(it.x+it.w*ax),-500,1000)}${F.num('ay','Y (mm)',mm(it.y+it.h*ay),-500,1000)}${F.num('w','폭 (mm)',it.w,.5,500)}${F.num('h','높이 (mm)',it.h,.1,500)}${F.num('rotation','회전 (도)',it.rotation,-360,360,1)}</div>${F.chk('locked','위치 잠금',it.locked)}`;
  }else if(w.page==='error')body=`${F.sel('onError','이 개체에 값 오류가 있으면',[['stop','인쇄를 멈춤 (기본)'],['skip','그 장을 건너뜀 (인쇄 뒤 목록으로 알림)'],['blank','이 개체만 비우고 인쇄']],it.onError||'stop')}<p>예: 바코드 값이 비었거나 자릿수가 틀린 경우.</p>`;
  else if(w.page==='source'){
    const list=w.state.segments;
    body=`<p>위에서부터 차례로 이어 붙입니다.</p>${list.map((s,i)=>`<div class="segment"><select data-kind="${i}" aria-label="원본 종류">${opt(KINDS,segmentKind(s))}</select>${segmentValue(s,i,it)}<button type="button" data-win="up" data-i="${i}" ${i?'':'disabled'} aria-label="위로">${icon('arrow-up')}</button><button type="button" data-win="drop" data-i="${i}" aria-label="빼기">${icon('trash-2')}</button></div>`).join('')}<button type="button" data-win="add">+ 원본 추가</button><p>지금 값: <b>${esc(itemValue(it).text)||'(빈 값)'}</b></p>${itemValue(it).error?`<p class="bad">${esc(itemValue(it).error)}</p>`:''}<p>계산식: [필드 이름], 숫자, "글자", + - * /, 잇기 &amp;</p>`;
  }
  main.innerHTML=`<h3>${PAGE_NAMES[w.page]}</h3>${body}`;
}
function loadSegments(w){const it=doc.items.find(i=>i.id===w.state.id);w.state.segments=String(it?.content||'').split(/(\{\{[^{}]+\}\})/).filter(Boolean)}
function openProperties(page){
  const first=current();if(!first)return toast('개체를 먼저 선택하세요.');
  const startPage=()=>{const pages=pagesFor(doc.items.find(i=>i.id===w.state.id));if(!pages.some(p=>p[0]===w.page&&!p[2]))w.page='obj';options.pages=pages};
  const save=(w,it)=>{it.content=w.state.segments.join('')};
  const options={title:'개체 속성',className:'props',pages:pagesFor(first),render:(main,w)=>propsPage(main,w),
    preview:(side,w)=>{const it=doc.items.find(i=>i.id===w.state.id);side.innerHTML=`<div class="label-preview">${labelSVG()}</div><p>${esc(it.name||typeNames[it.type])}</p>${it.type==='barcode'||it.type==='qrcode'?codeInfo(it):''}<div class="row2"><button type="button" data-win="prevItem">◀ 이전 개체</button><button type="button" data-win="nextItem">다음 개체 ▶</button></div>`},
    foot:()=>'<button type="button" data-win="help">단축키</button><span></span><button type="button" data-win="cancel">취소</button><button type="button" class="primary" data-win="ok">확인</button>',
    onPage:w=>{ui.propPage=w.page;saveUI();loadSegments(w)},
    command:(cmd,w,t)=>{
      const it=doc.items.find(i=>i.id===w.state.id),list=w.state.segments,i=Number(t.dataset.i);
      if(cmd==='prevItem'||cmd==='nextItem'){const n=doc.items.length,at=(doc.items.indexOf(it)+(cmd==='nextItem'?1:n-1))%n;w.state.id=doc.items[at].id;selected=[w.state.id];startPage();loadSegments(w);renderCanvas()}
      else if(cmd==='help')return openKeys();
      else if(cmd==='serial')return openSerial(()=>w.draw());
      else if(cmd==='condition')return openCondition(it.id,()=>w.draw());
      else if(cmd==='add'){list.push(newSegment('text',it));save(w,it)}
      else if(cmd==='drop'){list.splice(i,1);save(w,it)}
      else if(cmd==='up'){[list[i-1],list[i]]=[list[i],list[i-1]];save(w,it)}
      w.draw();
    },
    change:(e,w)=>{
      const el=e.target,it=doc.items.find(i=>i.id===w.state.id),list=w.state.segments;
      if(el.dataset.kind!==undefined){const i=Number(el.dataset.kind),v=newSegment(el.value,it);if(v!==null){list[i]=v;save(w,it)}return w.draw()}
      if(el.dataset.calc!==undefined){list[Number(el.dataset.calc)]=`{{=${el.value.replace(/[{}]/g,'').slice(0,300)||'""'}}}`;save(w,it);renderCanvas();return w.draw()}
      if(el.dataset.seg!==undefined){
        let v=el.value;
        if(v.startsWith('name:')){const other=doc.items.find(x=>x.id===v.slice(5));other.name=`${typeNames[other.type]} ${doc.items.indexOf(other)+1}`;v=`{{개체:${other.name}}}`}
        list[Number(el.dataset.seg)]=v;save(w,it);renderCanvas();return w.draw();
      }
      if(el.dataset.date!==undefined){
        const i=Number(el.dataset.date),get=part=>w.$(`[data-date="${i}"][data-part="${part}"]`).value;
        const days=Math.trunc(Number(get('days'))||0),format=get('format').replace(/[{}]/g,'').slice(0,40);
        list[i]=`{{${get('base')}${days?(days>0?'+':'')+days:''}${format?'|'+format:''}}}`;save(w,it);return w.draw();
      }
      const key=el.dataset.k;if(!key)return;
      const read=readInput(el);if(!read)return w.draw();
      const value=read.value;
      if(key==='noFill')it.fill=value?'none':'#ffffff';
      else if(key==='anchor')it.anchor=Number(value);
      else if(key==='ax'||key==='ay'){if(value===undefined)return w.draw();const a=it.anchor||0;if(key==='ax')it.x=mm(value-it.w*(a%3)/2);else it.y=mm(value-it.h*Math.floor(a/3)/2)}
      else if(['w','h','rotation','fontSize'].includes(key)){if(value===undefined)return w.draw();it[key]=value}
      else if(['showText','hidden','locked','bold','italic','underline'].includes(key))it[key]=value;
      else setKey(it,key,value);
      if(key==='bcid')it.type=SQUARE.includes(value)?'qrcode':'barcode';
      renderCanvas();
      if(el.hasAttribute('data-redraw')||el.tagName==='SELECT'||['xdim','quiet','barHeight','autoX'].includes(key))w.draw();else w.preview();
    }};
  const w=openWindowDeferred(options,w=>{w.state.id=first.id;const wanted=page||ui.propPage;w.page=options.pages.some(p=>p[0]===wanted&&!p[2])?wanted:'obj';loadSegments(w)});
  return w;
}
/* 상태를 먼저 채운 뒤 그리는 창 */
function openWindowDeferred(o,init){
  const render=o.render;let ready=false;
  o.render=(main,w)=>{if(!ready){ready=true;init(w);if(o.pages&&w.$('.win-pages'))w.$('.win-pages').innerHTML=o.pages.map(([id,n,off])=>`<button type="button" data-page="${id}" class="${w.page===id?'active':''}" ${off?`disabled title="${off}"`:''}>${n}${off?`<em>${off}</em>`:''}</button>`).join('')}render(main,w)};
  const preview=o.preview;if(preview)o.preview=(side,w)=>{if(ready)preview(side,w)};
  return openWindow(o);
}

/* ---------- 일련번호 ---------- */
function serialPreviewList(){
  const s=doc.serial,per=Math.max(1,s.per||1),event=serialEvent(),every=Math.max(1,s.every||1);
  const counter=serialCounter(1);
  return Array.from({length:12},(_,i)=>{
    const row=doc.rows[doc.rows.length?i%doc.rows.length:0]||{},record=event==='record'||event==='data'?i:Math.floor(i/per);
    const n=event==='row'?i:event==='label'?Math.floor(Math.floor(i/per)/every):counter(record,row,per);
    return serialProblem(n)?'(범위 넘음)':serialText(n);
  });
}
function openSerial(after){
  openWindow({title:'일련번호 설정',className:'serial',onClose:after,
    render:main=>{
      const s=doc.serial,event=serialEvent(),last=lastSerial();
      main.innerHTML=`<h3>번호</h3><div class="grid2">${F.num('start','시작 값',s.start,0,999999999999,1)}${F.num('digits','자릿수',s.digits,1,12,1)}${F.text('prefix','접두어',s.prefix)}${F.text('suffix','접미어',s.suffix||'')}</div>
      <div class="grid2">${F.sel('dir','방식',[['up','증가'],['down','감소']],s.dir||'up')}${F.sel('chars','문자 종류',[['0-9','숫자 0-9'],['A-Z','영문 A-Z'],['0-9A-Z','숫자+영문']],s.chars||'0-9')}${F.num('step','증가 값',s.step,1,1000000,1)}</div>${F.chk('keepDigits','자릿수를 넘으면 오류로 멈춤',s.keepDigits)}
      <h3>언제 올리나</h3><div class="grid2">${F.sel('event','기준',[['label','라벨 1장마다'],['record','데이터 줄마다'],['page','A4 1쪽마다'],['job','인쇄 작업마다'],['data','필드 값이 바뀔 때'],['row','줄 번호대로 (1.1 방식)']],event,true)}${F.num('every','몇 번마다',s.every??1,1,1000,1)}</div>${event==='data'?F.sel('field','기준 필드',fieldNames().map(f=>[f,f]),s.field):''}
      <div class="grid2">${F.sel('reset','되돌리기',[['none','안 함'],['limit','끝 값에 닿으면'],['record','데이터 줄이 바뀌면'],['data','필드 값이 바뀌면']],s.reset||'none',true)}${s.reset==='limit'?F.num('limit','끝 값',s.limit,0,999999999999,1):''}</div>
      <h3>인쇄 수량</h3><div class="grid2">${F.num('count','일련번호 수 (데이터 없을 때)',s.count,1,1000,1)}${F.num('per','번호당 매수',s.per??1,1,1000,1)}</div>
      <div class="buttons"><button type="button" data-win="insert">라벨에 번호 칸 넣기</button><button type="button" data-win="continue" ${last==null?'disabled':''}>지난 번호에 이어서</button><button type="button" data-win="list">번호만으로 목록 만들기</button><button type="button" data-win="labels">일련번호 라벨 새로 만들기</button></div>${last!=null?`<p>마지막 인쇄 번호 ${esc(serialFormat(last))}</p>`:''}`;
    },
    preview:side=>{const per=Math.max(1,doc.serial.per||1);side.innerHTML=`<h4>처음 12장</h4><ol class="serial-list">${serialPreviewList().map(v=>`<li>${esc(v)}</li>`).join('')}</ol><p>${serialEvent()==='label'?`같은 번호로 ${per}장 인쇄한 뒤 ${Math.max(1,doc.serial.every||1)>1?`(${doc.serial.every}번마다) `:''}${doc.serial.step} ${doc.serial.dir==='down'?'내립니다':'올립니다'}.`:eventText[serialEvent()]+' 번호가 바뀝니다.'}</p>`},
    change:(e,w)=>{
      const el=e.target,key=el.dataset.k;if(!key)return;
      const read=readInput(el);if(!read)return w.draw();
      if(['start','step','digits','count'].includes(key)){if(!Number.isInteger(read.value))return w.draw();doc.serial[key]=read.value}
      else if(key==='prefix'||key==='suffix')doc.serial[key]=String(read.value).slice(0,100);
      else if(key==='keepDigits')doc.serial[key]=read.value;
      else setKey(doc.serial,key,read.value);
      if(key==='event')doc.serial.perLabel=read.value!=='row';
      renderCanvas();
      if(el.tagName==='SELECT'||el.type==='checkbox')w.draw();else w.preview();
    },
    command:(cmd,w)=>{
      if(cmd==='insert'){actions.serialInsert();toast('번호 칸을 넣었습니다.')}
      else if(cmd==='continue')actions.serialContinue();
      else if(cmd==='list'){actions.serialGenerate()}
      else if(cmd==='labels'){w.close(true);return serialStartFlow()}
      w.draw();
    }});
}

/* ---------- 데이터베이스 ---------- */
const FILTER_OPS=[['contains','포함'],['equals','같음'],['differs','다름'],['filled','비어 있지 않음']];
function wizardRows(s){
  const sheet=s.file.sheets[s.sheet],data=LabelData.toRows(sheet,s.header,{skipHidden:s.skipHidden});
  const names=data.header.map(h=>(s.alias[h]||'').trim()||h);
  if(new Set(names).size!==names.length)throw Error('필드 이름이 겹칩니다.');
  const types=Object.fromEntries(names.map(n=>[n,s.types?.[n]||'text']));
  let rows=data.rows.map((r,i)=>({row:Object.fromEntries(data.header.map((h,k)=>[names[k],r[h]])),number:data.rowNumbers[i]}));
  const {filter,sort}=s;
  if(filter.field&&names.includes(filter.field))rows=rows.filter(({row})=>matchFilter(row,filter));
  if(sort.field&&names.includes(sort.field))rows.sort((a,b)=>String(a.row[sort.field]??'').localeCompare(String(b.row[sort.field]??''),'ko',{numeric:true})*(sort.desc?-1:1));
  return {header:names,raw:data.header,rows:rows.map(r=>typedRow(r.row,types)),rowNumbers:rows.map(r=>r.number),types,warnings:[...data.warnings,...typeWarnings(rows,types)]};
}
const FIELD_TYPES=[['text','글자'],['number','숫자'],['date','날짜']];
const matchFilter=(row,f)=>{const v=String(row[f.field]??'');return f.op==='filled'?v.trim()!=='':f.op==='equals'?v===f.value:f.op==='differs'?v!==f.value:v.includes(f.value)};
/* 필드 종류에 맞춰 값 모양을 맞춘다. 읽을 수 없는 값은 그대로 둔다 */
function typedRow(row,types){
  const out={...row};
  for(const [k,type] of Object.entries(types)){
    const v=String(out[k]??'').trim();if(!v)continue;
    if(type==='number'){const n=v.replace(/,/g,'');if(Number.isFinite(Number(n)))out[k]=n}
    else if(type==='date'){const d=parseDate(v);if(d)out[k]=formatDate(d,'yyyy-MM-dd')}
  }
  return out;
}
const typeWarnings=(rows,types)=>Object.entries(types).filter(([,t])=>t!=='text').flatMap(([k,t])=>{const bad=rows.filter(({row})=>{const v=String(row[k]??'').trim();return v&&(t==='date'?!parseDate(v):!Number.isFinite(Number(v.replace(/,/g,''))))}).length;return bad?[`${k}: ${t==='date'?'날짜':'숫자'}로 읽을 수 없는 값 ${bad}개`]:[]});
const gridHTML=(header,rows,numbers,limit=8)=>`<div class="map-table"><table><thead><tr><th>행</th>${header.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.slice(0,limit).map((r,i)=>`<tr><td>${numbers?numbers[i]:i+1}</td>${header.map(h=>`<td>${esc(r[h])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const STEPS=[['1','1 종류'],['2','2 파일'],['3','3 필드'],['4','4 정렬·거르기'],['5','5 확인']];
function openDbWizard(){
  const old=doc.db||{};
  const s={file:null,sheet:0,header:0,skipHidden:false,alias:{},types:{...(old.types||{})},sort:old.sort||{field:'',desc:false},filter:old.filter||{field:'',op:'contains',value:''},layout:null,error:''};
  const read=()=>{try{s.data=wizardRows(s);s.error=''}catch(e){s.data=null;s.error=e.message}};
  openWindow({title:'데이터베이스 연결 마법사',className:'wizard',pages:STEPS,
    render:(main,w)=>{
      const n=w.page,sheet=s.file?.sheets[s.sheet];
      let body='';
      if(n==='1')body=`<h3>데이터 종류</h3><label class="choice"><input type="radio" checked>엑셀 · CSV 파일</label><label class="choice off"><input type="radio" disabled>Access · SQL 서버 등 <em>PC판·나중</em></label>`;
      else if(n==='2')body=`<h3>파일 고르기</h3><button type="button" data-win="file">${s.file?'다른 파일':'파일 고르기'}</button><input type="file" id="wizardFile" accept=".xlsx,.xls,.csv,.tsv" hidden><p>${s.file?esc(s.file.name):old.file?`지난 파일: ${esc(old.file)} (웹은 다시 골라야 합니다)`:'파일은 이 기기 안에서만 읽습니다.'}</p>${s.file?`<div class="grid2">${F.sel('sheet','시트',s.file.sheets.map((x,i)=>[i,x.name+(x.hiddenSheet?' (숨김)':'')]),s.sheet,true)}${F.num('header','열 제목이 있는 줄',s.header+1,1,Math.max(1,sheet.grid.length),1)}</div>${F.chk('skipHidden',`숨긴 줄 빼기 (숨긴 줄 ${sheet.hidden||0}개)`,s.skipHidden,true)}${s.data?gridHTML(s.data.header,s.data.rows,s.data.rowNumbers,5):''}`:''}`;
      else if(!s.data)body=`<div class="check-item error">${esc(s.error||'2단계에서 파일을 먼저 고르세요.')}</div>`;
      else if(n==='3')body=`<h3>필드 이름</h3><table class="fields"><tr><th>파일의 열</th><th>라벨에서 쓸 이름</th><th>종류</th><th>첫 값</th></tr>${s.data.raw.map((h,i)=>`<tr><td>${esc(h)}</td><td><input type="text" data-alias="${esc(h)}" value="${esc(s.data.header[i])}" maxlength="100"></td><td><select data-type="${esc(s.data.header[i])}" aria-label="종류">${opt(FIELD_TYPES,s.data.types[s.data.header[i]])}</select></td><td>${esc(s.data.rows[0]?.[s.data.header[i]]??'')}</td></tr>`).join('')}</table><p>글자는 그대로 둡니다(앞자리 0 보존). 숫자는 쉼표를 빼고, 날짜는 yyyy-MM-dd로 맞춥니다.</p>`;
      else if(n==='4')body=`<h3>정렬</h3><div class="grid2">${F.sel('sortField','정렬할 필드',[['','파일 순서'],...s.data.header.map(h=>[h,h])],s.sort.field,true)}${F.sel('sortDir','차례',[['asc','오름차순'],['desc','내림차순']],s.sort.desc?'desc':'asc',true)}</div><h3>거르기</h3><div class="grid2">${F.sel('filterField','필드',[['','거르지 않음'],...s.data.header.map(h=>[h,h])],s.filter.field,true)}${F.sel('filterOp','조건',FILTER_OPS,s.filter.op,true)}${F.text('filterValue','값',s.filter.value)}</div><p>${s.data.rows.length.toLocaleString()}줄이 남습니다.</p>`;
      else{
        const guess=LabelData.guess(s.data.header,s.data.rows);
        s.map=s.map&&Object.values(s.map).every(c=>!c||s.data.header.includes(c))?s.map:Object.fromEntries(LabelData.ROLES.map(r=>[r,guess[r].col]));
        if(!s.layout)s.layout=canKeepDesign(s.data,s.map)?'keep':'auto';
        body=`<h3>미리보기 · ${s.data.rows.length.toLocaleString()}줄</h3>${gridHTML(s.data.header,s.data.rows,s.data.rowNumbers)}<h3>열 자동 연결</h3><div class="grid2">${LabelData.ROLES.map(r=>F.sel('map:'+r,r+(guess[r].col?(guess[r].sure?' · 자동 연결':' · 확인해 주세요'):''),[['','사용 안 함'],...s.data.header.map(h=>[h,h])],s.map[r],true)).join('')}</div>${F.sel('layout','라벨 모양',[['keep',`지금 디자인 그대로 (${doc.name})`],['auto','자동 배치 (상품명·가격·바코드)']],s.layout,true)}${s.data.warnings.length?`<div class="warn-box"><b>확인 필요 ${s.data.warnings.length}건</b><br>${s.data.warnings.slice(0,5).map(esc).join('<br>')}</div>`:''}`;
      }
      main.innerHTML=body;
    },
    foot:w=>`<button type="button" data-win="cancel">취소</button><span></span><button type="button" data-win="back" ${w.page==='1'?'disabled':''}>이전</button>${w.page==='5'?`<button type="button" class="primary" data-win="ok" ${s.data?.rows.length?'':'disabled'}>마침</button>`:`<button type="button" class="primary" data-win="next" ${w.page!=='1'&&!s.data?'disabled':''}>다음</button>`}`,
    command:(cmd,w)=>{
      if(cmd==='file')return w.$('#wizardFile').click();
      w.page=String(Number(w.page)+(cmd==='next'?1:-1));w.draw();
    },
    change:async(e,w)=>{
      const el=e.target;
      if(el.id==='wizardFile'){
        const file=el.files[0];if(!file)return;
        try{
          if(!/\.(xlsx|xls|csv|tsv|txt)$/i.test(file.name))throw Error('엑셀(.xlsx, .xls)이나 CSV 파일을 골라 주세요.');
          if(file.size>10000000)throw Error('데이터 파일은 10MB 이하로 가져오세요.');
          s.file=LabelData.readFile(file.name,await file.arrayBuffer());
          s.sheet=Math.max(0,s.file.sheets.findIndex(x=>!x.hiddenSheet&&x.grid.length>1));
          s.header=LabelData.guessHeaderRow(s.file.sheets[s.sheet].grid);s.alias={};s.map=null;s.layout=null;read();
        }catch(err){s.file=null;s.data=null;toast('파일을 읽지 못했습니다: '+err.message)}
        return w.draw();
      }
      if(el.dataset.type!==undefined){s.types[el.dataset.type]=el.value;read();return w.draw()}
      if(el.dataset.alias!==undefined){s.alias[el.dataset.alias]=el.value;s.map=null;s.layout=null;read();return w.draw()}
      const key=el.dataset.k;if(!key)return;
      const v=el.type==='checkbox'?el.checked:el.value;
      if(key==='sheet'){s.sheet=Number(v);s.header=LabelData.guessHeaderRow(s.file.sheets[s.sheet].grid);s.alias={};s.map=null;s.layout=null}
      else if(key==='header'){s.header=Math.max(0,Number(v)-1||0);s.alias={};s.map=null;s.layout=null}
      else if(key==='skipHidden')s.skipHidden=v;
      else if(key==='sortField')s.sort={...s.sort,field:v};else if(key==='sortDir')s.sort={...s.sort,desc:v==='desc'};
      else if(key==='filterField')s.filter={...s.filter,field:v};else if(key==='filterOp')s.filter={...s.filter,op:v};else if(key==='filterValue')s.filter={...s.filter,value:v};
      else if(key==='layout'){s.layout=v;return w.draw()}
      else if(key.startsWith('map:')){s.map[key.slice(4)]=v;return w.draw()}
      read();w.draw();
    },
    onOk:()=>{
      if(!s.data?.rows.length){toast('연결할 줄이 없습니다.');return false}
      doc.rows=s.data.rows;doc.checked=s.data.rows.map((_,i)=>i);rowIndex=0;
      doc.map=Object.fromEntries(Object.entries(s.map||{}).filter(([,v])=>v));
      if(s.layout==='auto'){const items=autoItems(s.data.rows,s.map,'');if(items.length){doc.items=items;doc.name=s.file.name.replace(/\.[^.]+$/,'').slice(0,100);selected=[]}}
      doc.db={types:Object.fromEntries(Object.entries(s.data.types).filter(([,v])=>v!=='text')),file:s.file.name,sheet:s.file.sheets[s.sheet].name,headerRow:s.header,fields:s.data.header,sort:s.sort.field?s.sort:null,filter:s.filter.field?s.filter:null};
      pv=null;
    },
    onClose:ok=>{if(ok){fitCanvas();toast(`${doc.rows.length.toLocaleString()}줄을 연결했습니다.`)}}});
}
function openDbSetup(page){
  const view={find:'',badOnly:false,at:0};
  openWindow({title:'데이터베이스 연결 설정',className:'dbsetup',page:page||'records',pages:[['conn','연결'],['fields','필드'],['sort','정렬'],['filter','거르기'],['records','레코드 보기'],['multi','한 라벨에 여러 줄','나중']],
    render:(main,w)=>{
      const db=doc.db,cols=Object.keys(doc.rows[0]||{}),sort=db?.sort,filter=db?.filter;
      let body='';
      if(w.page==='conn')body=`<h3>연결</h3>${doc.rows.length||db?`<dl><dt>파일</dt><dd>${esc(db?.file||'(파일 이름 없음)')}</dd><dt>시트</dt><dd>${esc(db?.sheet||'-')}</dd><dt>줄</dt><dd>${doc.rows.length.toLocaleString()}</dd></dl>`:'<p>연결된 데이터가 없습니다.</p>'}<div class="buttons"><button type="button" data-win="wizard">${doc.rows.length?'다시 읽기 · 새 파일':'추가'}</button><button type="button" data-win="quick">빠른 인쇄로 열기</button><button type="button" data-win="sample">예제 데이터</button><button type="button" data-win="disconnect" ${doc.rows.length?'':'disabled'}>끊기</button></div>`;
      else if(w.page==='fields')body=`<h3>필드</h3>${fieldNames().length?`<table class="fields"><tr><th>필드</th><th>종류</th><th>자동 연결</th></tr>${fieldNames().map(f=>`<tr><td>${esc(f)}</td><td><select data-fieldtype="${esc(f)}" aria-label="종류">${opt(FIELD_TYPES,db?.types?.[f]||'text')}</select></td><td>${Object.entries(doc.map||{}).filter(([,v])=>v===f).map(([k])=>`<em class="tag ok">${esc(k)}</em>`).join('')}</td></tr>`).join('')}</table><p>이름을 바꾸려면 「다시 읽기」를 하세요.</p>`:'<p>필드가 없습니다.</p>'}`;
      else if(w.page==='sort')body=`<h3>정렬</h3><p>지금: ${sort?`${esc(sort.field)} ${sort.desc?'내림차순':'오름차순'}`:'파일 순서'}</p><div class="grid2">${F.sel('sortNow','정렬할 필드',[['','고르세요'],...cols.map(c=>[c,c])],sort?.field||'')}${F.sel('sortWay','차례',[['asc','오름차순'],['desc','내림차순']],sort?.desc?'desc':'asc')}</div><p>파일 순서로 돌리려면 「다시 읽기」를 하세요.</p>`;
      else if(w.page==='filter')body=`<h3>거르기</h3><div class="grid2">${F.sel('fField','필드',[['','거르지 않음'],...cols.map(c=>[c,c])],filter?.field||'')}${F.sel('fOp','조건',FILTER_OPS,filter?.op||'contains')}${F.text('fValue','값',filter?.value||'')}</div><p>조건에 맞는 줄만 체크합니다(${doc.checked.length.toLocaleString()} / ${doc.rows.length.toLocaleString()}줄). 줄은 지우지 않아 언제든 바꿀 수 있습니다.</p>`;
      else{
        const bad=new Set(errorRows()),find=view.find.trim().toLowerCase();
        let list=doc.rows.map((_,i)=>i);if(view.badOnly)list=list.filter(i=>bad.has(i));if(find)list=list.filter(i=>Object.values(doc.rows[i]).some(v=>String(v).toLowerCase().includes(find)));
        const per=50,pages=Math.max(1,Math.ceil(list.length/per));view.at=Math.min(view.at,pages-1);
        const checked=new Set(doc.checked);
        body=doc.rows.length?`<div class="record-tools"><input type="text" data-k="find" placeholder="찾기" value="${esc(view.find)}" aria-label="찾기">${F.chk('badOnly',`오류 행만 (${bad.size})`,view.badOnly,true)}<button type="button" data-win="all">모두 체크</button><button type="button" data-win="none">모두 해제</button><button type="button" data-win="csv">CSV 저장</button><span>${checked.size.toLocaleString()} / ${doc.rows.length.toLocaleString()}줄 선택</span></div><div class="map-table records-table"><table><thead><tr><th></th><th>행</th>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${list.slice(view.at*per,(view.at+1)*per).map(i=>`<tr class="${bad.has(i)?'bad':''}"><td><input type="checkbox" data-check="${i}" ${checked.has(i)?'checked':''} aria-label="${i+1}행"></td><td><button type="button" data-win="go" data-i="${i}">${i+1}</button></td>${cols.map(c=>`<td contenteditable="plaintext-only" data-cell="${esc(c)}" data-index="${i}">${esc(doc.rows[i][c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="record-tools"><button type="button" data-win="pageBack" ${view.at?'':'disabled'}>◀</button><span>${view.at+1} / ${pages}</span><button type="button" data-win="pageNext" ${view.at<pages-1?'':'disabled'}>▶</button></div>`:'<p>레코드가 없습니다. 「연결」에서 추가하세요.</p>';
      }
      main.innerHTML=body;
    },
    command:(cmd,w,t)=>{
      if(cmd==='wizard'){w.close(true);return openDbWizard()}
      if(cmd==='quick'){w.close(true);return actions.importData()}
      if(cmd==='sample')actions.sampleData();
      else if(cmd==='disconnect'){if(!confirm('연결을 끊을까요? 필드 이름은 남습니다. (원본 파일은 그대로입니다)'))return;doc.db={...(doc.db||{file:'',sheet:'',headerRow:0}),fields:fieldNames()};doc.rows=[];doc.checked=[];rowIndex=0;pv=null}
      else if(cmd==='all'){doc.checked=doc.rows.map((_,i)=>i)}
      else if(cmd==='none'){doc.checked=[]}
      else if(cmd==='csv')return actions.exportData();
      else if(cmd==='go'){rowIndex=Number(t.dataset.i);w.close(true);return goRecord(rowIndex)}
      else if(cmd==='pageBack')view.at--;else if(cmd==='pageNext')view.at++;
      w.draw();
    },
    change:(e,w)=>{
      const el=e.target;
      if(el.dataset.check!==undefined){const i=Number(el.dataset.check);doc.checked=el.checked?[...new Set([...doc.checked,i])].sort((a,b)=>a-b):doc.checked.filter(v=>v!==i);return w.draw()}
      if(el.dataset.k==='find'){view.find=el.value;view.at=0;return w.draw()}
      if(el.dataset.k==='badOnly'){view.badOnly=el.checked;view.at=0;return w.draw()}
      const db={file:'',sheet:'',headerRow:0,fields:[],...doc.db};
      if(el.dataset.fieldtype!==undefined){
        const name=el.dataset.fieldtype,types={...db.types};if(el.value==='text')delete types[name];else types[name]=el.value;
        doc.db={...db,types};doc.rows=doc.rows.map(r=>typedRow(r,{[name]:el.value}));return w.draw();
      }
      if(el.dataset.k==='sortNow'||el.dataset.k==='sortWay'){
        const key=w.$('[data-k="sortNow"]').value,desc=w.$('[data-k="sortWay"]').value==='desc';if(!key)return;
        const order=doc.rows.map((row,i)=>({row,checked:doc.checked.includes(i)})).sort((a,b)=>compareValues(a.row[key]??'',b.row[key]??'')*(desc?-1:1));
        doc.rows=order.map(o=>o.row);doc.checked=order.flatMap((o,i)=>o.checked?[i]:[]);doc.db={...db,sort:{field:key,desc}};rowIndex=0;return w.draw();
      }
      if(['fField','fOp','fValue'].includes(el.dataset.k)){
        const get=k=>w.$(`[data-k="${k}"]`).value,filter={field:get('fField'),op:get('fOp'),value:get('fValue')};
        doc.db={...db,filter:filter.field?filter:null};
        doc.checked=doc.rows.flatMap((row,i)=>!filter.field||matchFilter(row,filter)?[i]:[]);return w.draw();
      }
    }});
  const top=winStack[winStack.length-1];
  top.el.addEventListener('focusout',e=>{const cell=e.target.dataset?.cell;if(!cell)return;const row=Number(e.target.dataset.index);if(String(doc.rows[row][cell])!==e.target.textContent){doc.rows[row][cell]=e.target.textContent;renderCanvas()}});
}

/* ---------- 페이지 설정 ---------- */
const PAPER_PAGES=[['stock','라벨지'],['page','용지'],['layout','배열'],['shape','모양'],['media','용지 처리','PC판'],['order','인쇄 순서','나중'],['back','배경']];
function openPageSetup(){
  const s={w:doc.paper.w,h:doc.paper.h,scale:true};
  openWindow({title:'페이지 설정',className:'pagesetup',pages:PAPER_PAGES,
    render:(main,w)=>{
      const p=doc.paper,l=sheetLayout();
      const body={
        stock:`<h3>라벨 크기</h3><div class="size-grid">${SIZES.map(([a,b])=>`<button type="button" data-win="size" data-w="${a}" data-h="${b}" class="${s.w===a&&s.h===b?'active':''}"><b>${a} × ${b}</b></button>`).join('')}</div><div class="grid2">${F.num('sw','가로 (mm)',s.w,5,500)}${F.num('sh','세로 (mm)',s.h,5,500)}</div>${F.chk('scale','내용도 새 크기에 맞추기',s.scale)}<p>라벨지 이름의 숫자와 실제 크기가 다를 수 있습니다. 1장 시험 인쇄로 확인하세요.</p>`,
        page:`<h3>용지</h3>${F.sel('mode','용지',[['roll','롤 라벨 · 한 장씩'],['sheet','A4 시트 · 여러 칸']],p.mode,true)}${F.sel('dpi','해상도',[[203,'203 dpi (기본)'],[300,'300 dpi'],[600,'600 dpi']],p.dpi,true)}<button type="button" data-win="swap">가로·세로 바꾸기 (방향)</button>`,
        layout:`<h3>배열·여백</h3><div class="grid2">${F.num('gapX','가로 간격',p.gapX,0,50)}${F.num('gapY','세로 간격',p.gapY,0,50)}${F.num('marginX','시트 왼쪽 여백',p.marginX,0,100)}${F.num('marginY','시트 위쪽 여백',p.marginY,0,100)}${F.num('safe','안전 여백',p.safe,0,20)}${F.num('offsetX','X 위치 보정',p.offsetX,-50,50)}${F.num('offsetY','Y 위치 보정',p.offsetY,-50,50)}${p.mode==='sheet'?F.num('cols','열 수 (비우면 자동)',p.cols,1,100,1)+F.num('rows','행 수 (비우면 자동)',p.rows,1,100,1):''}</div>${p.mode==='sheet'?`<p>A4에 가로 ${Math.max(0,l.cols)}칸 × 세로 ${Math.max(0,l.rows)}칸</p>`:''}`,
        shape:`<h3>모양</h3>${F.sel('shape','라벨 모양',[['rect','사각형(모서리 둥글게)'],['ellipse','원형 · 타원형']],p.shape||'rect',true)}${F.num('radius','모서리 반경 (mm)',p.radius,0,50)}`,
        back:`<h3>배경</h3>${F.color('color','배경색',p.color)}<label>배경 그림 (PNG·JPG·WEBP, 600KB 이하)<input type="file" id="bgFile" accept="image/png,image/jpeg,image/webp"></label>${p.bgImage?`${F.chk('bgPrint','배경 그림도 인쇄',p.bgPrint!==false)}<button type="button" data-win="bgClear">배경 그림 지우기</button>`:''}`,
      }[w.page];
      main.innerHTML=body;
    },
    preview:side=>{const p=doc.paper;side.innerHTML=`<div class="label-preview">${labelSVG()}</div><p>${s.w} × ${s.h} mm · ${p.dpi} dpi</p>`},
    command:(cmd,w,t)=>{if(cmd==='size'){s.w=Number(t.dataset.w);s.h=Number(t.dataset.h)}else if(cmd==='swap'){[s.w,s.h]=[s.h,s.w]}else if(cmd==='bgClear'){delete doc.paper.bgImage;delete doc.paper.bgPrint;renderCanvas()}w.draw()},
    change:(e,w)=>{
      if(e.target.id==='bgFile'){
        const file=e.target.files[0];if(!file)return;
        if(file.size>600000||!['image/png','image/jpeg','image/webp'].includes(file.type))return toast('PNG·JPG·WEBP 600KB 이하만 넣을 수 있습니다.');
        const reader=new FileReader();reader.onload=()=>{doc.paper.bgImage=reader.result;renderCanvas();w.draw()};return reader.readAsDataURL(file);
      }
      const key=e.target.dataset.k;if(!key)return;
      if(key==='cols'||key==='rows'){const read=readInput(e.target);if(read){setKey(doc.paper,key,read.value);renderCanvas()}return w.draw()}
      const read=readInput(e.target);if(!read||read.value===undefined)return w.draw();
      if(key==='sw')s.w=read.value;else if(key==='sh')s.h=read.value;else if(key==='scale')s.scale=read.value;
      else if(key==='dpi')doc.paper.dpi=Number(read.value);
      else if(key==='offsetX'||key==='offsetY'){doc.paper[key]=read.value;writeStore('labelpos.offset',{...readStore('labelpos.offset'),[`${doc.paper.w}x${doc.paper.h}`]:[doc.paper.offsetX,doc.paper.offsetY]})}
      else doc.paper[key]=read.value;
      renderCanvas();if(e.target.tagName==='SELECT'||key==='sw'||key==='sh')w.draw();else w.preview();
    },
    onOk:()=>{if(s.w!==doc.paper.w||s.h!==doc.paper.h)applySize(s.w,s.h,s.scale)},
    onClose:ok=>{if(ok)fitCanvas()}});
}

/* ---------- 새 라벨 마법사 ---------- */
const NEW_STEPS=[['1','1 시작 방법'],['2','2 프린터'],['3','3 라벨지'],['4','4 배열·여백'],['5','5 모양'],['6','6 방향'],['7','7 배경'],['8','8 확인']];
function openNewWizard(){
  const s={start:'blank',paper:{...defaults}};
  const build=()=>{
    const made=makeTemplate(s.start==='serial'?'blank':s.start);
    const sized=s.sizeSet||s.start==='blank'||s.start==='serial';
    const p={...made.paper,...(sized?s.paper:{dpi:s.paper.dpi,mode:s.paper.mode,color:s.paper.color,radius:s.paper.radius,shape:s.paper.shape})};
    const scaleX=p.w/made.paper.w,scaleY=p.h/made.paper.h;
    for(const it of made.items){it.x=mm(it.x*scaleX);it.w=mm(it.w*scaleX);it.y=mm(it.y*scaleY);it.h=mm(it.h*scaleY)}
    made.paper=p;return made;
  };
  openWindow({title:'새 라벨',className:'wizard',pages:NEW_STEPS,
    render:(main,w)=>{
      const p=s.paper;
      const body={
        1:`<h3>시작 방법</h3>${[['blank','빈 라벨'],...templateDefs.filter(t=>t.id!=='blank').map(t=>[t.id,t.name]),['serial','일련번호 라벨']].map(([v,n])=>`<label class="choice"><input type="radio" name="start" data-k="start" value="${v}" ${s.start===v?'checked':''}>${esc(n)}</label>`).join('')}`,
        2:`<h3>프린터 해상도</h3>${F.sel('dpi','해상도',[[203,'203 dpi (대부분의 라벨 프린터)'],[300,'300 dpi'],[600,'600 dpi']],p.dpi)}<p>프린터 목록에서 고르기는 PC판에서 합니다.</p>`,
        3:`<h3>라벨지</h3><div class="size-grid">${SIZES.map(([a,b])=>`<button type="button" data-win="size" data-w="${a}" data-h="${b}" class="${p.w===a&&p.h===b?'active':''}"><b>${a} × ${b}</b></button>`).join('')}</div><div class="grid2">${F.num('w','가로 (mm)',p.w,5,500)}${F.num('h','세로 (mm)',p.h,5,500)}</div>`,
        4:`<h3>배열·여백</h3>${F.sel('mode','용지',[['roll','롤 라벨'],['sheet','A4 시트']],p.mode)}<div class="grid2">${F.num('gapX','가로 간격',p.gapX,0,50)}${F.num('gapY','세로 간격',p.gapY,0,50)}${F.num('marginX','시트 왼쪽 여백',p.marginX,0,100)}${F.num('marginY','시트 위쪽 여백',p.marginY,0,100)}</div>`,
        5:`<h3>모양</h3>${F.sel('shape','라벨 모양',[['rect','사각형'],['ellipse','원형 · 타원형']],p.shape||'rect')}${F.num('radius','모서리 반경 (mm)',p.radius,0,50)}`,
        6:`<h3>방향</h3><p>${p.w} × ${p.h} mm (${p.w>=p.h?'가로형':'세로형'})</p><button type="button" data-win="swap">가로·세로 바꾸기</button>`,
        7:`<h3>배경</h3>${F.color('color','배경색',p.color)}<p>배경 그림은 만든 뒤 「페이지 설정 → 배경」에서 넣습니다.</p>`,
        8:`<h3>확인</h3><dl><dt>시작</dt><dd>${esc(s.start==='serial'?'일련번호 라벨':templateDefs.find(t=>t.id===s.start)?.name||'빈 라벨')}</dd><dt>해상도</dt><dd>${p.dpi} dpi</dd><dt>라벨</dt><dd>${build().paper.w} × ${build().paper.h} mm</dd><dt>용지</dt><dd>${p.mode==='sheet'?'A4 시트':'롤 라벨'}</dd></dl><p>지금 디자인은 새 라벨로 바뀝니다. 「실행 취소」로 돌릴 수 있고, 남겨 두려면 먼저 저장하세요.</p>`,
      }[w.page];
      main.innerHTML=body;
    },
    foot:w=>`<button type="button" data-win="finish">여기까지로 만들기</button><span></span><button type="button" data-win="cancel">취소</button><button type="button" data-win="back" ${w.page==='1'?'disabled':''}>이전</button>${w.page==='8'?'<button type="button" data-win="withData">마치고 데이터 연결</button><button type="button" class="primary" data-win="finish">마침</button>':'<button type="button" class="primary" data-win="next">다음</button>'}`,
    command:(cmd,w,t)=>{
      if(cmd==='finish'||cmd==='withData'){w.state.then=cmd;return w.close(true)}
      if(cmd==='size'){s.paper.w=Number(t.dataset.w);s.paper.h=Number(t.dataset.h);s.sizeSet=true}
      else if(cmd==='swap'){const made=build().paper;s.paper.w=made.h;s.paper.h=made.w;s.sizeSet=true}
      else w.page=String(Number(w.page)+(cmd==='next'?1:-1));
      w.draw();
    },
    change:(e,w)=>{
      const key=e.target.dataset.k;if(!key)return;
      if(key==='start'){s.start=e.target.value;return}
      const read=readInput(e.target);if(!read||read.value===undefined)return w.draw();
      s.paper[key]=key==='dpi'?Number(read.value):read.value;if(key==='w'||key==='h')s.sizeSet=true;
    },
    onOk:w=>{doc=build();selected=[];rowIndex=0;pv=null;w.state.done=w.state.then||'finish';w.state.start=s.start},
    onClose:ok=>{
      if(!ok)return;fitCanvas();
      if(s.start==='serial')openSerial();
      else if(s.after==='withData')openDbWizard();
    }});
  const w=winStack[winStack.length-1];
  w.el.addEventListener('click',e=>{const cmd=e.target.closest('[data-win]')?.dataset.win;if(cmd==='withData'||cmd==='finish')s.after=cmd},true);
}

/* ---------- 인쇄 ---------- */
function goError(index){
  while(winStack.length)winStack[winStack.length-1].close(true);
  showView('edit');goRecord(index);
}
function openPrint(){
  const host=window.printHost;host?.open();
  preparePrint();let at=0,result;
  const changeValue=(key,value)=>{pv[key]=value;at=0};
  openWindow({title:'인쇄',className:'print',restore:false,pages:[['print','인쇄'],['advanced','고급',host?'':'PC판']],
    render:(main,w)=>{
      result=inspect();
      if(w.page==='advanced'&&host){main.innerHTML=host.advancedHTML();return host.bind(main,w)}const {design,plan,error}=result,cols=Object.keys(doc.rows[0]||{}),p=doc.paper;
      const good=plan?.good.length||0,badRows=[...new Set(plan?.bad.map(j=>j.index)||[])],targets=new Set(plan?.good.map(j=>j.index)||[]).size;
      const problems=design.length+badRows.length+(error?1:0),skipped=new Set(plan?.skipped.map(j=>j.index)||[]).size;
      main.innerHTML=`<div class="cards"><div><small>총 라벨</small><b>${good.toLocaleString()}장</b></div><div><small>대상</small><b>${doc.rows.length?targets.toLocaleString()+'줄':'디자인 1개'}</b></div><div><small>용지</small><b>${p.w}×${p.h} ${p.mode==='sheet'?'A4':'롤'}</b></div><div class="${problems?'bad':''}"><small>확인 필요</small><b>${problems}</b></div></div>
      ${error?`<div class="error-bar">${esc(error)}</div>`:''}
      ${design.length?`<div class="error-bar">${design.slice(0,3).map(i=>esc(i.text)).join('<br>')}<div><button type="button" data-win="fix">디자인 고치기</button></div></div>`:''}
      ${badRows.length&&doc.rows.length?`<div class="error-bar"><b>${badRows[0]+1}행</b> ${esc(plan.bad[0].errors[0])}${badRows.length>1?` · 외 ${badRows.length-1}줄`:''}<div><button type="button" data-win="goRow" data-i="${badRows[0]}">해당 행으로 가서 고치기</button><button type="button" data-win="dropRow" data-i="${badRows[0]}">이 줄 빼기</button>${badRows.length>1?`<button type="button" data-win="dropAll">문제 줄 ${badRows.length}개 빼기</button>`:''}</div></div>`:badRows.length?`<div class="error-bar">${esc(plan.bad[0].errors[0])}</div>`:''}
      ${skipped?`<div class="warn-box">오류 처리 설정에 따라 ${skipped}줄은 건너뜁니다.</div>`:''}
      ${serialOverlap()}<h3>프린터</h3>${host?host.printerHTML():'<p>브라우저 인쇄 창에서 고릅니다. 배율 100% · 여백 없음 · 머리글/바닥글 해제로 맞추세요. (대화창 없이 바로 인쇄는 PC판)</p>'}
      <h3>수량</h3><div class="grid2">${F.num('copies',doc.rows.length?'각 줄 반복 매수':'인쇄 매수',pv.copies,1,1000,1)}
      <label>일련번호 수<input type="number" data-k="serialCount" min="1" max="1000" value="${serialInUse()&&!doc.rows.length?pv.serialCount:''}" ${serialInUse()?'':'disabled'} placeholder="일련번호 없음"></label>
      <label>번호당 매수<input type="number" data-k="perNumber" min="1" max="1000" value="${serialInUse()?pv.perNumber:''}" ${serialInUse()?'':'disabled'} placeholder="일련번호 없음"></label>
      ${doc.rows.length?F.sel('qtyField','줄마다 수량 필드',[['','사용 안 함 · 1장씩'],...cols.map(c=>[c,c])],pv.qtyField):''}</div>
      ${doc.rows.length?`<h3>레코드 선택</h3><div class="grid2">${F.sel('select','대상',[['checked','체크한 줄'],['all','모두'],['first','첫 것만'],['range','줄 번호 직접']],pv.select||'checked')}${pv.select==='range'?F.text('range','줄 번호 (예: 2-10, 15)',pv.range):''}</div>`:''}
      <h3>옵션</h3>${p.mode==='sheet'?F.num('sheetStart','A4 첫 장 시작 칸',pv.sheetStart,1,Math.max(1,sheetLayout().per),1):''}${calibrateHTML()}`;
      bindCalibrate(main,()=>winStack[winStack.length-1].draw());
      host?.bind(main,w);
    },
    preview:side=>{
      const list=result?.plan?.jobs||[];at=Math.max(0,Math.min(at,list.length-1));const job=list[at];
      side.innerHTML=job?`<div class="label-preview ${job.errors.length?'bad':''}">${labelSVG(job.row,job.index,job.seq,job)}</div><div class="row2"><button type="button" data-win="prevLabel" ${at?'':'disabled'}>◀</button><span>${at+1} / ${list.length}${doc.rows.length?` · ${job.index+1}행`:''}</span><button type="button" data-win="nextLabel" ${at<list.length-1?'':'disabled'}>▶</button></div>${job.errors.map(t=>`<p class="bad">${esc(t)}</p>`).join('')}<button type="button" data-win="full">전체 미리보기</button>`:'<p>보여 줄 라벨이 없습니다.</p>';
    },
    foot:()=>{const good=result?.plan?.good.length||0,waiting=host&&!host.ready();return `<button type="button" data-win="test" ${!good||result.design.length||waiting?'disabled':''}>1장 시험 인쇄</button><span></span><button type="button" data-win="full">미리보기</button><button type="button" class="primary" data-win="print" id="dlgPrint" ${result?.locked||waiting?`disabled title="${waiting?'프린터를 고르면 켜집니다':'오류를 해결하면 켜집니다'}"`:''}>${good.toLocaleString()}장 인쇄</button><button type="button" data-win="cancel">닫기</button>`},
    change:(e,w)=>{
      const key=e.target.dataset.k;if(!key)return;
      if(e.target.id==='nudgeStep')return;
      if(key==='select'||key==='range'||key==='qtyField')changeValue(key,e.target.value);
      else{const read=readInput(e.target);if(!read||read.value===undefined)return w.draw();changeValue(key,read.value)}
      if(key==='qtyField'){doc.map={...doc.map,'수량':pv.qtyField};if(!pv.qtyField)delete doc.map['수량']}
      w.draw();
    },
    command:(cmd,w,t)=>{
      const {plan}=result;
      if(cmd==='prevLabel'){at--;return w.preview()}
      if(cmd==='nextLabel'){at++;return w.preview()}
      if(cmd==='fix'){w.close(true);return showView('edit')}
      if(cmd==='serialNext'){actions.serialContinue();return w.draw()}
      if(cmd==='goRow')return goError(Number(t.dataset.i));
      if(cmd==='dropRow'){excludeRows([Number(t.dataset.i)]);return w.draw()}
      if(cmd==='dropAll'){excludeRows([...new Set(plan.bad.map(j=>j.index))]);return w.draw()}
      if(cmd==='full'){w.close(true);pvPage=0;pvOnlyBad=false;showView('preview');return renderPreview()}
      if(cmd==='test')return host?host.test(plan.good[0]):doPrint([plan.good[0]],pv.sheetStart,{marks:true});
      if(cmd==='print'){
        const fresh=inspect();if(fresh.locked)return w.draw();
        pvPlan=fresh.plan;
        if(host){w.close(true);return host.print(fresh.plan)}
        if(!doPrint(fresh.plan.good,pv.sheetStart))return;
        w.close(true);afterPrint(fresh.plan.good,fresh.plan.skipped);
      }
    }});
}
function serialOverlap(){
  const last=serialInUse()?lastSerial():null;if(last==null)return '';
  const down=doc.serial.dir==='down',next=last+(down?-1:1)*doc.serial.step;
  return (down?doc.serial.start>=last:doc.serial.start<=last)?`<div class="warn-box"><b>이미 인쇄한 번호와 겹칩니다</b> (마지막 ${esc(serialFormat(last))})<br><button type="button" data-win="serialNext">${esc(serialFormat(next))}부터 이어서</button></div>`:'';
}
/* 인쇄가 실제로 됐는지 확인하고 다음 번호를 저장 */
function askSerialResult(jobs){
  if(!jobs.length)return;
  const lastOf=count=>{const values=jobs.slice(0,count).map(j=>serialValue(j.seq??j.index));return doc.serial.dir==='down'?Math.min(...values):Math.max(...values)};
  openWindow({title:'인쇄가 잘 되었나요?',className:'small',restore:false,
    render:main=>{main.innerHTML=`<p>웹에서는 프린터가 실제로 뽑았는지 알 수 없습니다. 확인한 만큼만 일련번호를 넘깁니다.</p><p>이번에 보낸 라벨 <b>${jobs.length}장</b> · 번호 ${esc(serialFormat(serialValue(jobs[0].seq??jobs[0].index)))} ~ ${esc(serialFormat(serialValue(jobs[jobs.length-1].seq??jobs[jobs.length-1].index)))}</p><label>일부만 나왔다면, 나온 장수<input id="printedCount" type="number" min="1" max="${jobs.length}" value="${jobs.length}"></label>`},
    foot:()=>'<button type="button" data-win="cancel">인쇄 안 됨 (번호 유지)</button><span></span><button type="button" data-win="part">적은 장수까지만</button><button type="button" class="primary" data-win="all">모두 인쇄됨</button>',
    command:(cmd,w)=>{
      const count=cmd==='all'?jobs.length:Number(w.$('#printedCount').value);
      if(!Number.isInteger(count)||count<1||count>jobs.length)return toast(`1~${jobs.length} 사이로 넣으세요.`);
      const value=lastOf(count);w.close(true);saveSerialResult(value);toast(`다음 번호는 ${serialFormat(doc.serial.start)}입니다.`);
    }});
}

/* ---------- 점검·단축키 ---------- */
function openCheck(){
  preparePrint();
  openWindow({title:'출력 전 점검',className:'check',restore:false,
    render:main=>{
      const {plan,error}=inspect(),issues=printChecks(false);
      const rows=new Map();for(const j of plan?.jobs||[]){const text=[...j.errors,...j.skips,...j.warns];if(text.length&&!rows.has(j.index))rows.set(j.index,{error:!!j.errors.length,text})}
      main.innerHTML=`${error?`<div class="check-item error">${esc(error)}</div>`:''}${issues.map(i=>`<div class="check-item ${i.error?'error':''}">${i.error?'확인 필요':'참고'} · ${esc(i.text)}</div>`).join('')}${[...rows].slice(0,200).map(([i,r])=>`<div class="check-item ${r.error?'error':''}"><span>${r.error?'확인 필요':'참고'} · ${doc.rows.length?`${i+1}행: `:''}${esc(r.text.join(', '))}</span>${doc.rows.length?`<button type="button" data-win="go" data-i="${i}">이 행으로</button>`:''}</div>`).join('')}${!error&&!issues.length&&!rows.size?'<div class="check-item ok">개체 위치, 연결 필드, 바코드 값 점검을 통과했습니다.</div>':''}`;
    },
    foot:()=>'<span></span><button type="button" class="primary" data-win="cancel">닫기</button>',
    command:(cmd,w,t)=>{if(cmd==='go')goError(Number(t.dataset.i))}});
}
const KEYS=[['Ctrl+N / O / S / P','새로 · 열기 · 저장 · 인쇄'],['Ctrl+Z / Y','실행 취소 · 다시 실행'],['Ctrl+X / C / V / D','잘라내기 · 복사 · 붙여넣기 · 복제'],['Ctrl+A / G / L / 0','모두 선택 · 그룹 · 잠금 · 화면에 맞춤'],['Delete','삭제'],['F4','개체 속성'],['F8','데이터 입력 양식'],['V T B Q L R E','선택 · 텍스트 · 바코드 · 2차원 · 선 · 상자 · 타원'],['방향키 (Shift)','0.1mm (1mm) 이동'],['PageUp / PageDown','이전 · 다음 레코드'],['Esc','창 취소 · 선택 도구']];
function openKeys(){
  openWindow({title:'단축키',className:'small',restore:false,render:main=>{main.innerHTML=`<dl class="keys">${KEYS.map(([k,v])=>`<dt><kbd>${k}</kbd></dt><dd>${v}</dd>`).join('')}</dl>`},foot:()=>'<span></span><button type="button" class="primary" data-win="cancel">닫기</button>'});
}
Object.assign(actions,{
  new:openNewWizard,props:()=>openProperties(),source:()=>openProperties('source'),
  serialSetup:()=>openSerial(),dbwizard:openDbWizard,dbsetup:()=>doc.rows.length||doc.db?openDbSetup():openDbWizard(),
  pagesetup:openPageSetup,sizes:openPageSetup,print:openPrint,check:openCheck,keys:openKeys,
  saveAs:()=>{const name=prompt('새 파일 이름',doc.name);if(!name?.trim())return;checkpoint();doc.name=name.trim().slice(0,100);changed();actions.save()},
});
