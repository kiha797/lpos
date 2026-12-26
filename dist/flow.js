'use strict';
/* 쉬운 흐름: 처음 화면 → 열 확인 → 전체 미리보기 → 인쇄. app.js 다음에 불러온다(웹·PC판 공용). */
const SIZES=[[30,20],[40,30],[47,27],[50,30],[60,40],[80,50],[100,70],[100,100],[100,150]];
let pv=null,pvPage=0,pvPlan=null,pvOnlyBad=false,nudgeStep=.5,dataFile=null;
const readStore=key=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}};
const writeStore=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const mm=v=>Math.round(v*10)/10;
const fieldsOf=content=>[...String(content||'').matchAll(/\{\{([^{}]+)\}\}/g)].map(m=>m[1]);

/* ---------- 화면 전환 ---------- */
function showView(view){
  document.body.dataset.view=view;
  if($('#modal').open)$('#modal').close();
  if(view==='home')renderHome();
  if(view==='edit'){renderAll();fitCanvas()}
  document.documentElement.scrollTop=0;
}
function renderHome(){
  $('#homeSize').textContent=`지금 ${doc.paper.w} × ${doc.paper.h} mm`;
  $('#resume').innerHTML=`<div><small>이어서 작업</small><strong>${esc(doc.name)}</strong><span>${doc.paper.w} × ${doc.paper.h} mm · ${doc.rows.length?doc.rows.length.toLocaleString()+'줄 연결':'연결 데이터 없음'}</span></div><button data-action="edit">디자인 고치기</button><button class="primary" data-action="print">미리보기·인쇄</button>`;
  icons();
}
function afterOpen(){pv=null;if(window.matchMedia?.('(max-width:760px)').matches)return showPreview();if(document.body.dataset.view!=='edit')showView('edit');else fitCanvas()}

/* ---------- 엑셀 열기와 열 확인 ---------- */
async function openDataFile(file){
  try{
    if(!/\.(xlsx|xls|csv|tsv|txt)$/i.test(file.name))throw Error('엑셀(.xlsx, .xls)이나 CSV 파일을 골라 주세요.');
    if(file.size>10000000)throw Error('데이터 파일은 10MB 이하로 가져오세요.');
    dataFile=LabelData.readFile(file.name,await file.arrayBuffer());
    let index=dataFile.sheets.findIndex(s=>!s.hiddenSheet&&s.grid.length>1);
    showMapping(Math.max(0,index));
  }catch(err){toast('파일을 읽지 못했습니다: '+err.message)}
}
function showMapping(sheetIndex,headerRow){
  const sheet=dataFile.sheets[sheetIndex];
  if(headerRow==null)headerRow=LabelData.guessHeaderRow(sheet.grid);
  let data,error='';
  try{data=LabelData.toRows(sheet,headerRow)}catch(e){error=e.message}
  const chooser=`<div class="two">${dataFile.sheets.length>1?`<label>시트<select id="importSheet">${dataFile.sheets.map((s,i)=>`<option value="${i}" ${i===sheetIndex?'selected':''}>${esc(s.name)}${s.hiddenSheet?' (숨김)':''}</option>`).join('')}</select></label>`:''}<label>열 제목이 있는 줄<input id="headerRow" type="number" min="1" max="${Math.max(1,sheet.grid.length)}" value="${headerRow+1}"></label></div>`;
  openModal('2. 열 확인',chooser+(error?`<div class="check-item error">${esc(error)}</div>`:'<div id="mapBody"></div>'));
  $('#headerRow').onchange=e=>showMapping(sheetIndex,Math.max(0,Number(e.target.value)-1||0));
  if($('#importSheet'))$('#importSheet').onchange=e=>showMapping(Number(e.target.value));
  if(!error)renderMapping(data,sheet);
}
function canKeepDesign(data,map){
  const need=doc.items.filter(i=>!i.hidden).flatMap(i=>fieldsOf(i.content));
  return need.length>0&&need.every(k=>k==='일련번호'||isSpecial(k)||map[k]||data.header.includes(k));
}
function renderMapping(data,sheet){
  const guess=LabelData.guess(data.header,data.rows);
  const map=Object.fromEntries(LabelData.ROLES.map(r=>[r,guess[r].col]));
  const keep=canKeepDesign(data,map);
  const help={'상품명':'라벨 위에 크게 인쇄','바코드':'막대 바코드로 인쇄','수량':'줄마다 인쇄할 장수','가격':'있으면 함께 인쇄'};
  const sample=col=>col?data.rows.slice(0,3).map(r=>r[col]||'(빈 칸)').join(' · '):'';
  const badge=role=>guess[role].col?(guess[role].sure?'<em class="tag ok">자동 연결</em>':'<em class="tag ask">확인해 주세요</em>'):(role==='바코드'||role==='상품명'?'<em class="tag ask">못 찾음 · 골라 주세요</em>':'<em class="tag">없음</em>');
  $('#mapBody').innerHTML=`<p class="map-count"><b>${data.rows.length.toLocaleString()}줄</b>을 읽었습니다. 아래 연결이 맞는지 확인하세요.</p>
  <div class="map-list">${LabelData.ROLES.map(role=>`<div class="map-row"><div><b>${role}</b><small>${help[role]}</small></div><select data-role="${role}" aria-label="${role} 열"><option value="">${role==='수량'?'사용 안 함 · 1장씩':'사용 안 함'}</option>${data.header.map(h=>`<option value="${esc(h)}" ${map[role]===h?'selected':''}>${esc(h)}</option>`).join('')}</select><span data-badge="${role}">${badge(role)}</span><small class="sample" data-sample="${role}">${esc(sample(map[role]))}</small></div>`).join('')}</div>
  <div class="two"><label>라벨 모양<select id="layoutMode"><option value="auto" ${keep?'':'selected'}>자동 배치 (상품명·가격·바코드)</option><option value="keep" ${keep?'selected':''}>지금 디자인 그대로 (${esc(doc.name)})</option></select></label><label>바코드 종류<select id="codeType"><option value="">자동</option><option value="code128">CODE 128</option><option value="ean13">EAN-13</option><option value="ean8">EAN-8</option><option value="code39">CODE 39</option><option value="itf14">ITF-14</option></select></label></div>
  ${data.warnings.length?`<div class="warn-box"><b>확인 필요 ${data.warnings.length}건</b><br>${data.warnings.slice(0,5).map(esc).join('<br>')}${data.warnings.length>5?`<br>외 ${data.warnings.length-5}건`:''}</div>`:''}
  ${sheet.hidden?`<div class="warn-box">숨겨진(필터된) ${sheet.hidden}줄도 함께 읽었습니다. 빼려면 편집 화면의 「데이터 연결」 레코드 보기에서 체크를 해제하세요.</div>`:''}
  <div class="map-table"><table><thead><tr><th>행</th>${data.header.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${data.rows.slice(0,5).map((r,i)=>`<tr><td>${data.rowNumbers[i]}</td>${data.header.map(h=>`<td>${esc(r[h])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="modal-actions"><button class="primary big" id="applyData">3. 전체 미리보기</button></div>`;
  $('#mapBody').querySelectorAll('[data-role]').forEach(select=>select.onchange=()=>{
    const role=select.dataset.role;map[role]=select.value;
    $(`[data-sample="${role}"]`).textContent=sample(map[role]);
    $(`[data-badge="${role}"]`).innerHTML=select.value?'<em class="tag ok">직접 고름</em>':'<em class="tag">사용 안 함</em>';
  });
  $('#applyData').onclick=()=>applyData(data,map,$('#layoutMode').value,$('#codeType').value,dataFile.name);
}
function autoItems(rows,map,codeType){
  const p=doc.paper,m=mm(Math.min(5,Math.max(p.safe,Math.min(p.w,p.h)*.06))),w=mm(p.w-2*m),inner=p.h-2*m;
  const items=[],hasCode=!!map['바코드'];
  let y=m;
  if(map['상품명']){
    const h=mm(inner*(hasCode?.34:map['가격']?.65:1));
    const name=item('text',m,y,w,h,'{{상품명}}',{bold:true,align:'center',fontSize:Math.min(18,Math.max(6,Math.round(p.h*.24)))});
    // 가장 긴 이름이 들어가도록 글자 크기를 맞춘다.
    const longest=rows.map(r=>String(r[map['상품명']]||'')).sort((a,b)=>b.length-a.length).slice(0,20);
    while(name.fontSize>5&&longest.some(t=>textLines(name,t).length*name.fontSize*.352778*1.25>h))name.fontSize-=.5;
    items.push(name);y=mm(y+h);
  }
  if(map['가격']){
    const h=mm(inner*(hasCode?.18:.3)),won=rows.some(r=>/원/.test(r[map['가격']]||''));
    items.push(item('text',m,y,w,h,won?'{{가격}}':'{{가격}}원',{bold:true,align:'center',fontSize:Math.max(6,Math.floor(h/.45))}));y=mm(y+h);
  }
  if(hasCode){
    const values=rows.map(r=>lookupIn(r,map['바코드']));
    const code=item('barcode',m,y,w,mm(p.h-m-y),'{{바코드}}',{bcid:codeType||LabelData.barcodeType(values)});
    // 모든 값이 들어가는 점 수(3점, 안 되면 2점)를 X 치수로 정해 둔다. 둘 다 안 되면 1.1처럼 칸 폭에 늘린다.
    const present=values.filter(v=>v.trim()),dot=25.4/p.dpi;
    const dots=[3,2].find(n=>present.some(v=>!codeProblem(code.bcid,v))&&present.every(v=>codeProblem(code.bcid,v)||!codeLayout({...code,xdim:n*dot},v).error));
    if(dots)code.xdim=Math.round(dots*dot*1000)/1000;
    items.push(code);
  }
  return items;
}
function lookupIn(row,col){const v=String(row[col]??'');return /^\d{1,3}(,\d{3})+$/.test(v)&&v.replace(/,/g,'').length>=8?v.replace(/,/g,''):v}
function applyData(data,map,layout,codeType,fileName){
  checkpoint();
  doc.rows=data.rows;doc.checked=data.rows.map((_,i)=>i);rowIndex=0;selected=[];
  doc.map=Object.fromEntries(Object.entries(map).filter(([,v])=>v));
  if(layout==='auto'){
    const items=autoItems(data.rows,map,codeType);
    if(items.length){doc.items=items;doc.name=fileName.replace(/\.[^.]+$/,'').slice(0,100)}
  }else if(codeType)doc.items.filter(i=>i.type==='barcode'&&i.content.includes('{{바코드}}')).forEach(i=>i.bcid=codeType);
  barcodeCache.clear();changed();pv=null;showPreview();
}

/* ---------- 전체 미리보기 ---------- */
const serialInUse=()=>doc.items.some(i=>!i.hidden&&(fieldsOf(i.content).includes('일련번호')||String(i.content).includes('[일련번호]')))&&!(doc.rows.length&&lookup('일련번호',doc.rows[0])!==undefined);
/* 인쇄에 쓸 줄 번호. '체크한 줄'이면 undefined(시작·끝 줄과 체크를 따른다) */
function parseRange(text,total){
  const out=new Set();
  for(const part of String(text).split(',').map(v=>v.trim()).filter(Boolean)){
    const m=part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)return null;
    const a=Number(m[1]),b=Number(m[2]||m[1]);if(a<1||b<a||b>total)return null;
    for(let i=a;i<=b;i++)out.add(i-1);
  }
  return out.size?[...out].sort((x,y)=>x-y):null;
}
function planOptions(){
  const o={...pv};
  if(o.select==='all')o.rows=doc.rows.map((_,i)=>i);
  else if(o.select==='first')o.rows=[0];
  else if(o.select==='range'){o.rows=parseRange(o.range,doc.rows.length);if(!o.rows)throw Error('선택한 줄은 2-10, 15 처럼 입력하세요.')}
  return o;
}
const designErrors=()=>printChecks(false).filter(i=>i.error);
/* 인쇄 창·미리보기·점검이 함께 쓰는 검사 */
function inspect(){
  const design=designErrors();let plan=null,error='';
  try{plan=planJobs(planOptions())}catch(e){error=e.message}
  return {design,plan,error,locked:!!(error||design.length||!plan?.good.length||plan.bad.length)};
}
function excludeRows(indexes){
  checkpoint();const drop=new Set(indexes);
  if(pv.select&&pv.select!=='checked'){const base=planOptions().rows;doc.checked=base.filter(i=>!drop.has(i));pv.select='checked';pv.start=1;pv.end=doc.rows.length}
  else doc.checked=doc.checked.filter(i=>!drop.has(i));
  saveLocal();
}
function defaultOptions(){
  const qty=doc.map?.['수량'];
  return {copies:1,serialCount:!doc.rows.length&&serialInUse()&&doc.serial.perLabel?doc.serial.count:1,perNumber:Math.max(1,doc.serial.per||1),qtyField:qty&&doc.rows[0]&&Object.hasOwn(doc.rows[0],qty)?qty:'',select:'checked',range:'',start:1,end:doc.rows.length||1,sheetStart:1};
}
function preparePrint(){
  // 줄 수나 번호 설정이 바뀌었으면 매수·범위를 처음 값으로
  const signature=`${doc.rows.length}|${serialInUse()?`${doc.serial.count}/${doc.serial.per||1}`:''}`;
  if(!pv||pv.signature!==signature)pv={...defaultOptions(),signature};
}
function showPreview(){preparePrint();pvPage=0;pvOnlyBad=false;showView('preview');renderPreview()}
const serialKey=()=>`${doc.serial.prefix}|${doc.serial.suffix||''}`;
function lastSerial(){
  const own=doc.serial.lastKey===serialKey()?doc.serial.last:undefined,stored=readStore('labelpos.serial')[serialKey()];
  const all=[own,stored].filter(Number.isSafeInteger);
  return all.length?(doc.serial.dir==='down'?Math.min(...all):Math.max(...all)):null;
}
const serialNumberText=value=>serialFormat(value);
function offsetText(){
  const {offsetX:x,offsetY:y}=doc.paper;
  if(!x&&!y)return '보정 없음';
  return [x?`${x>0?'오른쪽':'왼쪽'} ${Math.abs(x)}mm`:'',y?`${y>0?'아래':'위'} ${Math.abs(y)}mm`:''].filter(Boolean).join(' · ');
}
function renderPreview(){
  const {design,plan,error,locked}=inspect();pvPlan=plan;
  const cols=Object.keys(doc.rows[0]||{}),p=doc.paper,sheet=p.mode==='sheet';
  const good=plan?.good.length||0,bad=plan?.bad.length||0,warned=plan?.good.filter(j=>j.warns.length).length||0;
  const badRows=[...new Set(plan?.bad.map(j=>j.index)||[])],skipped=new Set(plan?.skipped.map(j=>j.index)||[]).size;
  const last=serialInUse()?lastSerial():null;
  const next=last==null?null:last+(doc.serial.dir==='down'?-1:1)*doc.serial.step;
  const overlap=last!=null&&(doc.serial.dir==='down'?doc.serial.start>=last:doc.serial.start<=last);
  const pages=sheet?Math.ceil((good+pv.sheetStart-1)/(sheetLayout().per||1)):good;
  $('#previewSide').innerHTML=`
  <div class="summary"><strong>${good.toLocaleString()}장</strong> 인쇄 ${sheet?`· A4 ${pages}쪽`:''}${bad?`<span class="bad">문제 ${badRows.length}줄 (${bad}장)</span>`:'<span class="good">문제 없음</span>'}${warned?`<span class="warn">참고 ${warned}장</span>`:''}${skipped?`<span class="warn">건너뜀 ${skipped}줄</span>`:''}${plan?.zero?`<span>수량 0인 ${plan.zero}줄 제외</span>`:''}</div>
  ${error?`<div class="check-item error">${esc(error)}</div>`:''}
  ${design.length?`<div class="warn-box error"><b>디자인을 먼저 고쳐 주세요</b><br>${design.slice(0,4).map(i=>esc(i.text)).join('<br>')}<br><button data-action="edit">디자인 고치기</button></div>`:''}
  ${bad&&doc.rows.length?`<div class="warn-box error"><b>오류가 있는 줄 ${badRows.length}개</b><br>고치거나 빼야 인쇄할 수 있습니다.<br><button id="dropBad">문제 줄 ${badRows.length}개 빼기</button></div>`:''}
  ${!doc.rows.length&&doc.items.some(i=>!i.hidden&&fieldsOf(i.content).some(k=>!isSpecial(k)&&k!=='일련번호'))?'<div class="warn-box"><b>엑셀이 연결되지 않았습니다</b><br>지금은 예시 글자가 인쇄됩니다.<br><button data-action="importData">엑셀 가져오기</button></div>':''}
  ${overlap?`<div class="warn-box"><b>이미 인쇄한 번호와 겹칩니다</b><br>마지막 인쇄 번호 ${esc(serialNumberText(last))}<br><button data-action="serialContinue">${esc(serialNumberText(next))}부터 이어서</button></div>`:''}
  <button class="primary big" id="startPrint" ${locked?'disabled':''}>${bad?`오류 ${badRows.length}줄 해결 후 인쇄`:`4. ${good.toLocaleString()}장 인쇄`}</button>
  <button class="outline" id="testPrint" ${!good||design.length?'disabled':''}>1장 시험 인쇄 (테두리 표시)</button>
  ${calibrateHTML()}
  <details ${pv.copies>1||pv.qtyField?'open':''}><summary>매수·범위</summary>
    <label>${doc.rows.length?'각 줄 반복 매수':'인쇄 매수'}<input id="printCopies" type="number" min="1" max="1000" value="${pv.copies}"></label>
    ${serialInUse()?`<div class="two"><label>일련번호 수<input id="serialCountInput" type="number" min="1" max="1000" value="${pv.serialCount}"></label><label>번호당 매수<input id="perNumber" type="number" min="1" max="1000" value="${pv.perNumber}"></label></div>`:''}
    ${doc.rows.length?`<label>줄마다 수량 열<select id="quantityField"><option value="">사용 안 함 · 1장씩</option>${cols.map(c=>`<option value="${esc(c)}" ${pv.qtyField===c?'selected':''}>${esc(c)}</option>`).join('')}</select></label><div class="two"><label>시작 줄<input id="printStart" type="number" min="1" max="${doc.rows.length}" value="${pv.start}"></label><label>마지막 줄<input id="printEnd" type="number" min="1" max="${doc.rows.length}" value="${pv.end}"></label></div>`:''}
    ${sheet?`<label>A4 첫 장 시작 칸<input id="sheetStart" type="number" min="1" value="${pv.sheetStart}"></label>`:''}
  </details>
  <button class="outline desktop-only" data-action="sizes">라벨 크기 ${p.w} × ${p.h} mm 바꾸기</button>
  <p class="hint">프린터 설정에서 용지 ${sheet?'A4':`${p.w} × ${p.h} mm`}, <b>배율 100% · 여백 없음 · 머리글/바닥글 해제</b>로 맞추세요. 휴대폰은 확인용이고 인쇄는 PC에서 하세요.</p>`;
  const bind=(id,key,text)=>{const el=$('#'+id);if(el)el.onchange=()=>{pv[key]=text?el.value:Number(el.value);if(key==='qtyField'){doc.map={...doc.map,'수량':el.value};if(!el.value)delete doc.map['수량'];saveLocal()}pvPage=0;renderPreview()}};
  bind('printCopies','copies');bind('serialCountInput','serialCount');bind('perNumber','perNumber');bind('quantityField','qtyField',true);bind('printStart','start');bind('printEnd','end');bind('sheetStart','sheetStart');
  bindCalibrate($('#previewSide'),renderPreview);
  if($('#dropBad'))$('#dropBad').onclick=()=>{excludeRows(badRows);renderPreview()};
  $('#testPrint').onclick=()=>doPrint([plan.good[0]],pv.sheetStart,{marks:true});
  $('#startPrint').onclick=printAll;
  renderPreviewGrid();
}
function calibrateHTML(){
  return `<div class="calibrate"><div><b>위치가 밀리면</b><small>${offsetText()}</small></div>
    <div class="pad"><button data-nudge="0,-1" aria-label="위로">▲</button><button data-nudge="-1,0" aria-label="왼쪽으로">◀</button><button data-nudge="0,0" aria-label="보정 0으로">0</button><button data-nudge="1,0" aria-label="오른쪽으로">▶</button><button data-nudge="0,1" aria-label="아래로">▼</button></div>
    <label>한 번에<select id="nudgeStep">${[.1,.5,1].map(v=>`<option value="${v}" ${v===nudgeStep?'selected':''}>${v}mm</option>`).join('')}</select></label>
    <small>인쇄물이 왼쪽으로 밀려 나왔으면 ▶를 누릅니다.</small></div>`;
}
function bindCalibrate(root,refresh){
  const step=root.querySelector('#nudgeStep');if(step)step.onchange=e=>nudgeStep=Number(e.target.value);
  root.querySelectorAll('[data-nudge]').forEach(b=>b.onclick=()=>{nudge(...b.dataset.nudge.split(',').map(Number));if(refresh!==renderPreview)refresh()});
}
function renderPreviewGrid(){
  const list=pvPlan?(pvOnlyBad?pvPlan.bad:pvPlan.jobs):[];
  const size=window.innerWidth<=800?8:24,pages=Math.max(1,Math.ceil(list.length/size));
  pvPage=Math.min(Math.max(0,pvPage),pages-1);
  $('#previewBar').innerHTML=`<button data-action="home">← 다른 파일</button><button data-action="edit">라벨 디자인</button><div class="pager"><button id="pagePrev" ${pvPage?'':'disabled'} aria-label="이전 쪽">‹</button><span><input id="pageNumber" type="number" min="1" max="${pages}" value="${pvPage+1}" aria-label="쪽 번호"> / ${pages}쪽</span><button id="pageNext" ${pvPage<pages-1?'':'disabled'} aria-label="다음 쪽">›</button></div>${pvPlan?.bad.length?`<label class="switch"><input type="checkbox" id="onlyBad" ${pvOnlyBad?'checked':''}>문제 장만 보기</label>`:'<span></span>'}`;
  $('#pagePrev').onclick=()=>{pvPage--;renderPreviewGrid()};
  $('#pageNext').onclick=()=>{pvPage++;renderPreviewGrid()};
  $('#pageNumber').onchange=e=>{pvPage=(Number(e.target.value)||1)-1;renderPreviewGrid()};
  if($('#onlyBad'))$('#onlyBad').onchange=e=>{pvOnlyBad=e.target.checked;pvPage=0;renderPreviewGrid()};
  $('#previewGrid').style.setProperty('--card',`${Math.round(Math.min(300,Math.max(170,doc.paper.w*3.6)))}px`);
  $('#previewGrid').innerHTML=list.slice(pvPage*size,(pvPage+1)*size).map((j,k)=>`<figure class="${j.errors.length?'bad':j.warns.length?'warn':''}" data-job="${j.index}" tabindex="0">${labelSVG(j.row,j.index,j.seq)}<figcaption><span>${doc.rows.length?`${j.index+1}번째 줄`:`${pvPage*size+k+1}번째 장`}</span>${j.errors.length?`<b>${esc(j.errors[0])} · 인쇄에서 빠짐</b>`:j.warns.length?`<em>${esc(j.warns.join(', '))}</em>`:''}</figcaption></figure>`).join('');
  $('#previewGrid').querySelectorAll('figure.bad,figure.warn').forEach(f=>f.onclick=()=>{
    if(!doc.rows.length)return showView('edit');
    rowIndex=Number(f.dataset.job);showView('edit');toast(`${rowIndex+1}번째 줄입니다. 아래 데이터 표에서 고친 뒤 「인쇄」를 누르세요.`);
    $(`#dataTable [data-row="${rowIndex}"]`)?.scrollIntoView?.({block:'nearest'});
  });
}
function nudge(dx,dy){
  checkpoint();
  const clamp=v=>Math.min(50,Math.max(-50,mm(v)));
  doc.paper.offsetX=dx||dy?clamp(doc.paper.offsetX+dx*nudgeStep):0;
  doc.paper.offsetY=dx||dy?clamp(doc.paper.offsetY+dy*nudgeStep):0;
  writeStore('labelpos.offset',{...readStore('labelpos.offset'),[`${doc.paper.w}x${doc.paper.h}`]:[doc.paper.offsetX,doc.paper.offsetY]});
  changed();if(document.body.dataset.view==='preview')renderPreview();
}
/* 화면 미리보기의 「인쇄」 */
function printAll(){
  const jobs=pvPlan.good;
  if(!doPrint(jobs,pv.sheetStart))return;
  afterPrint(jobs,pvPlan.skipped);
}
/* 웹은 출력 성공을 알 수 없으므로, 일련번호는 물어본 뒤에 저장한다 */
function afterPrint(jobs,skipped=[]){
  const rows=[...new Set(skipped.map(j=>j.index+1))];
  if(rows.length)toast(`오류 처리 설정에 따라 ${rows.length}줄을 건너뛰었습니다: ${rows.slice(0,10).join(', ')}행`);
  if(serialInUse())askSerialResult(jobs);
}
function saveSerialResult(value){
  const s=doc.serial;s.last=value;s.lastKey=serialKey();
  writeStore('labelpos.serial',{...readStore('labelpos.serial'),[serialKey()]:value});
  s.first=s.first??s.start;
  let next=value+(s.dir==='down'?-1:1)*s.step;
  if(s.reset==='limit'&&Number.isSafeInteger(s.limit)&&(s.dir==='down'?next<s.limit:next>s.limit))next=s.first;
  if(s.reset==='job')next=s.first;
  s.start=Math.max(0,next);
  if(pv)pv.signature=null;
  saveLocal();renderAll();if(document.body.dataset.view==='preview')renderPreview();
}

/* ---------- 라벨 크기 ---------- */
function applySize(w,h,scale){
  if(![w,h].every(v=>Number.isFinite(v)&&v>=5&&v<=500))return toast('가로·세로는 5~500mm로 입력하세요.');
  checkpoint();
  const rx=w/doc.paper.w,ry=h/doc.paper.h,r=Math.min(rx,ry);
  if(scale)for(const it of doc.items){it.x=mm(it.x*rx);it.w=Math.max(.5,mm(it.w*rx));it.y=mm(it.y*ry);it.h=Math.max(it.type==='line'?.1:.5,mm(it.h*ry));if(it.type==='text')it.fontSize=Math.max(4,Math.round(it.fontSize*r*2)/2)}
  const saved=readStore('labelpos.offset')[`${w}x${h}`];
  doc.paper.w=w;doc.paper.h=h;[doc.paper.offsetX,doc.paper.offsetY]=saved||[0,0];
  changed();$('#modal').close();
  const view=document.body.dataset.view;
  if(view==='preview')renderPreview();else if(view==='home')renderHome();else fitCanvas();
}
function showSizes(){
  openModal('라벨 크기 고르기',`<div class="size-grid">${SIZES.map(([w,h])=>`<button data-size="${w},${h}" class="${doc.paper.w===w&&doc.paper.h===h?'active':''}"><span class="size-box"><i style="width:${w*.7}px;height:${h*.7}px"></i></span><b>${w} × ${h}</b></button>`).join('')}</div>
  <div class="section-title">직접 입력 <span>라벨 한 장을 자로 재서 넣으세요</span></div><div class="size-custom"><label>가로 mm<input id="customW" type="number" min="5" max="500" step="0.1" value="${doc.paper.w}"></label><label>세로 mm<input id="customH" type="number" min="5" max="500" step="0.1" value="${doc.paper.h}"></label><button class="primary" id="customSize">적용</button></div>
  <label class="switch"><input type="checkbox" id="scaleItems" checked>내용도 새 크기에 맞추기</label><div class="note">라벨지 이름의 숫자와 실제 크기가 다를 수 있습니다. 적용한 뒤 1장 시험 인쇄로 확인하세요.</div>`);
  $('#modalBody').querySelectorAll('[data-size]').forEach(b=>b.onclick=()=>applySize(...b.dataset.size.split(',').map(Number),$('#scaleItems').checked));
  $('#customSize').onclick=()=>applySize(Number($('#customW').value),Number($('#customH').value),$('#scaleItems').checked);
}

/* ---------- 일련번호 ---------- */
function serialExample(s,count){
  const at=n=>s.prefix+String(s.start+n*s.step).padStart(s.digits,'0')+(s.suffix||'');
  const head=Array.from({length:Math.min(3,count)},(_,i)=>at(i)).join(', ');
  return count>3?`${head} … ${at(count-1)}`:head;
}
function updateSerialInfo(){
  const s=doc.serial,count=doc.rows.length||s.count;
  $('#serialExample').textContent=`예: ${serialExample(s,count)}${s.perLabel?'':' (같은 줄의 복사본은 같은 번호)'}`;
  const last=lastSerial();
  $('#serialLast').textContent=last==null?'':`마지막 인쇄 번호 ${serialNumberText(last)}`;
}
function serialContinue(){
  const last=lastSerial();
  if(last==null)return toast('이 접두어·접미어로 인쇄한 기록이 없습니다.');
  checkpoint();doc.serial.start=last+doc.serial.step;changed();
  toast(`${serialNumberText(doc.serial.start)}부터 시작합니다.`);
  if(document.body.dataset.view==='preview')renderPreview();
}
function serialInsert(){
  checkpoint();doc.serial.perLabel=true;
  let it=doc.items.find(i=>i.content.includes('{{일련번호}}'));
  if(!it){const p=doc.paper;it=item('text',p.safe,mm(Math.max(0,p.h-p.safe-5)),mm(p.w-2*p.safe),5,'{{일련번호}}',{fontSize:10,bold:true,align:'center'});doc.items.push(it)}
  // 번호 칸과 겹치는 바코드는 위로 줄인다.
  for(const code of doc.items)if(code.type==='barcode'&&code.y<it.y&&code.y+code.h>it.y)code.h=Math.max(4,mm(it.y-code.y-.3));
  selected=[it.id];changed();toast('번호 칸을 넣었습니다. 끌어서 원하는 곳에 놓으세요.');
}
function serialStartFlow(){
  const s=doc.serial,key=serialKey(),last=lastSerial();
  openModal('일련번호 라벨',`<div class="two"><label>접두어<input id="sfPrefix" value="${esc(s.prefix)}"></label><label>접미어<input id="sfSuffix" value="${esc(s.suffix||'')}"></label></div><div class="two"><label>시작 번호<input id="sfStart" type="number" min="0" value="${last!=null&&s.start<=last?last+s.step:s.start}"></label><label>자릿수<input id="sfDigits" type="number" min="1" max="12" value="${s.digits}"></label></div><div class="two"><label>증가 값<input id="sfStep" type="number" min="1" value="${s.step}"></label><label>몇 장<input id="sfCount" type="number" min="1" max="1000" value="${s.count}"></label></div><label>라벨 모양<select id="sfType"><option value="code128">바코드 + 번호</option><option value="qrcode">QR 코드 + 번호</option><option value="text">번호만 크게</option></select></label>${last!=null?`<p>마지막 인쇄 번호 ${esc(key===serialKey()?serialNumberText(last):'')} 다음부터 채웠습니다.</p>`:''}<div class="note" id="sfExample"></div><div class="modal-actions"><button class="primary big" id="sfApply">전체 미리보기</button></div>`);
  const read=()=>({prefix:$('#sfPrefix').value.slice(0,100),suffix:$('#sfSuffix').value.slice(0,100),start:Number($('#sfStart').value),digits:Number($('#sfDigits').value),step:Number($('#sfStep').value),count:Number($('#sfCount').value)});
  const valid=v=>Number.isSafeInteger(v.start)&&v.start>=0&&Number.isInteger(v.digits)&&v.digits>=1&&v.digits<=12&&Number.isSafeInteger(v.step)&&v.step>=1&&Number.isInteger(v.count)&&v.count>=1&&v.count<=1000;
  const example=()=>{const v=read();$('#sfExample').textContent=valid(v)?`예: ${serialExample(v,v.count)}`:'숫자를 확인하세요 (장수 1~1000, 자릿수 1~12)'};
  $('#modalBody').oninput=example;example();
  $('#sfApply').onclick=()=>{
    const v=read();if(!valid(v))return toast('일련번호 설정을 확인하세요.');
    if(doc.rows.length&&!confirm('연결된 엑셀 데이터를 빼고 번호만 인쇄할까요? (원본 파일은 그대로입니다)'))return;
    checkpoint();
    doc.serial={...doc.serial,...v,perLabel:true};doc.rows=[];doc.checked=[];delete doc.map;rowIndex=0;selected=[];
    doc.items=serialItems($('#sfType').value);doc.name='일련번호 라벨';
    barcodeCache.clear();changed();pv=null;showPreview();
  };
}
function serialItems(type){
  const p=doc.paper,m=Math.max(p.safe,1.5),w=mm(p.w-2*m),h=mm(p.h-2*m),text='{{일련번호}}';
  if(type==='text')return [item('text',m,mm(p.h/2-h*.2),w,mm(h*.5),text,{bold:true,align:'center',fontSize:Math.min(28,Math.round(p.h*.4))})];
  if(type==='qrcode'){const side=mm(Math.min(h*.7,w));return [item('qrcode',mm((p.w-side)/2),m,side,side,text,{bcid:'qrcode'}),item('text',m,mm(m+side+.5),w,mm(h-side-.5),text,{bold:true,align:'center',fontSize:Math.max(6,Math.round((h-side)*2))})]}
  return [item('barcode',m,mm(m+h*.1),w,mm(h*.8),text)];
}

/* ---------- 끌어놓기 ---------- */
async function openDropped(file){
  if(/\.(xlsx|xls|csv|tsv|txt)$/i.test(file.name))return openDataFile(file);
  const target=/\.(lpos|json)$/i.test(file.name)?$('#fileProject'):/^image\//.test(file.type)?$('#fileImage'):null;
  if(!target)return toast('엑셀·CSV, .lpos, 그림 파일만 놓을 수 있습니다.');
  if(target.id==='fileImage')showView('edit');
  target.onchange({target:{files:[file],value:''}});
}
const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes('Files');
window.addEventListener('dragover',e=>{if(!hasFiles(e))return;e.preventDefault();$('#dropHint').hidden=false});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('#dropHint').hidden=true});
window.addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();$('#dropHint').hidden=true;const file=e.dataTransfer.files[0];if(file)openDropped(file)});

Object.assign(actions,{
  home:()=>showView('home'),edit:()=>showView('edit'),sizes:showSizes,serialStartFlow,serialInsert,serialContinue,
  trySample:()=>{
    const data={header:Object.keys(sample[0]).slice(0,6).concat('수량'),rows:sample.map(r=>({...r})),rowNumbers:[2,3,4]};
    applyData(data,{'상품명':'상품명','바코드':'바코드','수량':'수량','가격':'가격'},'auto','','예제 상품 라벨.xlsx');
  },
});

