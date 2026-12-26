'use strict';
/* 전문가용 편집 화면: 메뉴·도구 줄·도구 상자·빠른 속성·상태줄. app.js, flow.js 다음에 불러온다. */
const ui={tool:'select',codeType:'code128',tab:'source',toolbox:true,inspector:true,status:true,ruler:true,...readStore('labelpos.ui')};
const saveUI=()=>{const {tool,...keep}=ui;writeStore('labelpos.ui',keep)};
const MM_PX=3.779527559;
const isMobile=()=>!!window.matchMedia?.('(max-width:760px)').matches;
const isPC=()=>document.body.classList.contains('pc');
const SOON='준비 중';
const current=()=>doc.items.find(i=>i.id===selected[0]);
const unlocked=()=>doc.items.filter(i=>selected.includes(i.id)&&!i.locked);
const needSelection=()=>selected.length?true:(toast('개체를 먼저 선택하세요.'),false);
const icon=name=>`<i data-lucide="${name}"></i>`;

/* ---------- 메뉴 · 도구 줄 ---------- */
// [이름, 동작, 아이콘, 단축키, 흐리게 표시할 까닭]
const MENUS={
  '파일':[['새로 만들기','new','file-plus-2','Ctrl+N'],['열기','open','folder-open','Ctrl+O'],['내 디자인','projects','library'],0,['닫기','closeDoc','x'],['저장 (.lpos)','save','save','Ctrl+S'],['다른 이름으로 저장','saveAs','save-all'],0,['데이터베이스 연결 설정','dbsetup','database'],['페이지 설정','pagesetup','file-cog'],['인쇄 미리보기','preview','scan-eye'],['인쇄','print','printer','Ctrl+P'],['최근 라벨','projects','history'],0,['이미지 내보내기 (PNG·SVG)','export','image-down'],['프린터 명령 내보내기 (ZPL)','export','file-code'],['문서 속성','docProps','info'],0,['오프라인 설치','install','monitor-down']],
  '편집':[['실행 취소','undo','undo-2','Ctrl+Z'],['다시 실행','redo','redo-2','Ctrl+Y'],0,['잘라내기','cut','scissors','Ctrl+X'],['복사','copy','copy','Ctrl+C'],['붙여넣기','paste','clipboard-paste','Ctrl+V'],['복제','duplicate','copy-plus','Ctrl+D'],['삭제','delete','trash-2','Del'],0,['모두 선택','selectAll','box-select','Ctrl+A'],['개체 속성','props','sliders-horizontal','F4']],
  '보기':[['라벨 디자인','edit','pencil-ruler'],['데이터 입력 양식','formView','clipboard-list','F8'],['인쇄 미리보기','preview','scan-eye'],0,['눈금자','toggleRuler','ruler'],['격자','toggleGrid','grid-3x3'],['격자에 맞추기','toggleSnap','magnet'],['도구 상자','toggleToolbox','panel-left'],['빠른 속성','toggleInspector','panel-right'],['상태 표시줄','toggleStatus','panel-bottom'],0,['화면에 맞춤','fit','maximize','Ctrl+0']],
  '만들기':[['텍스트','tool-text','type','T'],['1차원 바코드','tool-barcode','barcode','B'],['2차원 코드 (QR·DataMatrix·PDF417)','tool-qrcode','qr-code','Q'],['선','tool-line','minus','L'],['상자','tool-rect','square','R'],['타원','tool-ellipse','circle','E'],['삼각형','tool-triangle','triangle'],['그림','tool-image','image'],['표','','table','','나중'],0,['데이터 입력 컨트롤','formView','text-cursor-input']],
  '배치':[['왼쪽 맞춤','alignLeft','align-start-vertical'],['가로 가운데 맞춤','alignCenter','align-center-vertical'],['오른쪽 맞춤','alignRight','align-end-vertical'],['위 맞춤','alignTop','align-start-horizontal'],['세로 가운데 맞춤','alignMiddle','align-center-horizontal'],['가로 간격 같게','distributeX','align-horizontal-distribute-center'],['세로 간격 같게','distributeY','align-vertical-distribute-center'],['라벨 가운데로','centerOnLabel','focus'],0,['맨 앞으로','front','bring-to-front'],['맨 뒤로','back','send-to-back'],['90° 돌리기','rotate','rotate-cw'],['그룹','group','group','Ctrl+G'],['그룹 해제','ungroup','ungroup'],['위치 잠금','lock','lock','Ctrl+L']],
  '관리':[['인쇄 이력','printLog','history'],['저장된 라벨 규격','pagesetup','layout-grid'],['프린터별 위치 보정값','','move','','PC판'],['사용자·승인·중앙 관리','','users','','나중']],
  '도구':[['빠른 인쇄 (엑셀 끌어놓기)','home','zap'],['출력 전 점검','check','scan-line'],['일련번호 설정','serialSetup','list-ordered'],['환경 설정','prefs','settings']],
  '창':[['새 탭에서 새 라벨','','app-window','','나중'],['빠른 속성 접기·펴기','toggleInspector','panel-right']],
  '도움말':[['단축키 보기','keys','keyboard'],['사용 안내','help','circle-help'],['라벨·스티커 구매','shop','shopping-bag']],
};
const renderMenus=()=>{$('#menus').innerHTML=Object.entries(MENUS).map(([name,list])=>`<div class="menu"><button class="menu-title" aria-haspopup="true">${name}</button><div class="menu-list" role="menu">${list.map(menuItem).join('')}</div></div>`).join('');icons()};
const menuItem=m=>m?`<button role="menuitem" ${m[4]?`disabled title="${m[4]}"`:`data-action="${m[1]}"`}>${icon(m[2])}<span>${m[0]}</span>${m[4]?`<em>${m[4]}</em>`:`<kbd>${m[3]||''}</kbd>`}</button>`:'<hr>';
const tb=(action,name,label,title,text)=>`<button data-action="${action}" title="${title||label}" aria-label="${label}">${icon(name)}${text?`<span>${label}</span>`:''}</button>`;
/* 라벨포스 쇼핑몰로 가는 단추. 누를 때만 새 창으로 열고, 화면이 스스로 접속하지는 않는다 */
const SHOP='https://labelpos.com/product/list.html?utm_source=labelstudio&cate_no=';
const SHOP_ITEMS=[[57,'tag','인쇄용 무지 라벨지','이 프로그램으로 뽑을 빈 라벨'],[50,'calendar-clock','소비기한 스티커','날짜를 적어 붙이는 스티커'],[43,'package','택배 스티커','파손주의·취급주의·당일배송'],[45,'leaf','크라프트 스티커','핸드메이드·포장용'],[42,'layout-grid','전체 상품 보기','라벨포스 쇼핑몰']];
function buildShop(){
  $('#shop').innerHTML=`<summary>${icon('shopping-bag')}<span>라벨 구입하기</span></summary><div class="shop-list">${SHOP_ITEMS.map(([no,i,name,note])=>`<a href="${SHOP+no}" target="_blank" rel="noopener">${icon(i)}<span><b>${name}</b><small>${note}</small></span></a>`).join('')}</div>`;
  document.addEventListener('click',e=>{if($('#shop').open&&(!e.target.closest('#shop')||e.target.closest('#shop a')))setTimeout(()=>{$('#shop').open=false})});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#shop').open=false});
}
actions.shop=()=>setTimeout(()=>{$('#shop').open=true},10);
function buildChrome(){
  buildShop();renderMenus();
  $('#tbMain').innerHTML=`<div>${tb('new','file-plus-2','새로','새로 만들기 Ctrl+N')}${tb('open','folder-open','열기','열기 Ctrl+O')}${tb('save','save','저장','저장 Ctrl+S')}</div>
  <div>${tb('print','printer','인쇄','인쇄 Ctrl+P',true)}${tb('preview','scan-eye','미리보기','인쇄 미리보기',true)}<button data-action="check" title="출력 전 점검">${icon('scan-line')}<span>점검</span><b id="checkCount"></b></button></div>
  <div>${tb('pagesetup','file-cog','페이지 설정','',true)}${tb('dbsetup','database','데이터 연결','',true)}${tb('serialSetup','list-ordered','일련번호','',true)}${tb('condition','filter','인쇄 조건','',true)}</div>
  <div>${tb('cut','scissors','잘라내기')}${tb('copy','copy','복사')}${tb('paste','clipboard-paste','붙여넣기')}${tb('undo','undo-2','실행 취소')}${tb('redo','redo-2','다시 실행')}${tb('props','sliders-horizontal','속성','개체 속성 F4',true)}</div>`;
  $('#tbFormat').innerHTML=`<div><select id="fontFamily" aria-label="글꼴">${FONTS.map(([v,n])=>`<option value="${esc(v)}">${n}</option>`).join('')}</select><input id="fontSize" type="number" min="2" max="200" step="0.5" aria-label="글자 크기"><button data-style="bold" aria-label="굵게"><b>B</b></button><button data-style="italic" aria-label="기울임"><i style="font-style:italic">I</i></button><button data-style="underline" aria-label="밑줄"><u>U</u></button>${tb('textLeft','align-left','글자 왼쪽')}${tb('textCenter','align-center','글자 가운데')}${tb('textRight','align-right','글자 오른쪽')}</div>
  <div>${['alignLeft','alignCenter','alignRight','alignTop','alignMiddle','distributeX','distributeY'].map(a=>{const m=MENUS['배치'].find(x=>x&&x[1]===a);return tb(a,m[2],m[0])}).join('')}</div>
  <div>${tb('front','bring-to-front','맨 앞으로')}${tb('back','send-to-back','맨 뒤로')}${tb('rotate','rotate-cw','90° 돌리기')}${tb('group','group','그룹')}${tb('ungroup','ungroup','그룹 해제')}${tb('lock','lock','위치 잠금')}</div>
  <div><label class="swatch" title="채움 색">${icon('paint-bucket')}<input id="fillColor" type="color" aria-label="채움 색"></label><label class="swatch" title="글자·선 색">${icon('pen-line')}<input id="strokeColor" type="color" aria-label="선 색"></label></div>
  <div class="end"><label><input type="checkbox" id="grid" checked>격자</label><label><input type="checkbox" id="snap" checked>맞춤 이동</label><label><input type="checkbox" id="ruler" ${ui.ruler?'checked':''}>눈금자</label></div>`;
  const tools=[['select','mouse-pointer-2','선택','V'],['text','type','텍스트','T'],['barcode','barcode','바코드','B'],['qrcode','qr-code','2차원 코드','Q'],['line','minus','선','L'],['rect','square','상자','R'],['ellipse','circle','타원','E'],['triangle','triangle','삼각형',''],['image','image','그림','']];
  $('#tools').innerHTML=tools.map(([t,i,n,k])=>`<button data-action="tool-${t}" data-tool="${t}" title="${n}${k?' ('+k+')':''}" aria-label="${n}">${icon(i)}<small>${n}</small></button>`).join('')+`<button disabled title="표 · 나중">${icon('table')}<small>표</small></button>`;
}

/* ---------- 도구 상자 ---------- */
const TABS=[['source','데이터 원본'],['parts','구성 요소'],['codes','바코드'],['layers','레이어']];
const fieldNames=()=>Object.keys(doc.rows[0]||{}).length?Object.keys(doc.rows[0]):(doc.db?.fields||[]);
function renderToolbox(){
  $('#tabs').innerHTML=TABS.map(([id,n])=>`<button data-tab="${id}" class="${ui.tab===id?'active':''}">${n}</button>`).join('');
  const list=$('#tabBody');
  if(ui.tab==='source'){
    const fields=fieldNames();
    list.innerHTML=`<h4>데이터베이스 필드</h4>${fields.length?fields.map(f=>`<button class="row" draggable="true" data-insert="{{${esc(f)}}}">${icon('columns-3')}<span>${esc(f)}</span></button>`).join(''):'<p>연결된 데이터가 없습니다.</p>'}<button class="wide" data-action="${fields.length?'dbsetup':'dbwizard'}">${fields.length?'연결 설정·레코드 보기':'데이터 연결'}</button>
    ${formFields().length?`<h4>입력 양식 값</h4>${formFields().map(f=>`<button class="row" draggable="true" data-insert="{{입력:${esc(f.name)}}}">${icon('text-cursor-input')}<span>${esc(f.label||f.name)}</span></button>`).join('')}`:''}<h4>넣을 수 있는 값</h4>${[['{{일련번호}}','일련번호','list-ordered'],['{{오늘}}','오늘 날짜','calendar'],['{{시각}}','지금 시각','clock'],['{{작업:장}}','장 번호','hash'],['{{작업:총장}}','전체 장수','sigma'],['{{작업:행}}','데이터 줄 번호','list']].map(([v,n,i])=>`<button class="row" draggable="true" data-insert="${v}">${icon(i)}<span>${n}</span></button>`).join('')}<p>누르거나 라벨로 끌면 글자 개체가 만들어집니다.</p>`;
  }else if(ui.tab==='parts'){
    list.innerHTML=`<h4>빠른 시작 템플릿</h4>${templateDefs.map(t=>`<button class="row" data-template="${t.id}">${icon(t.icon)}<span>${esc(t.name)}<small>${esc(t.size||'')}</small></span></button>`).join('')}<button class="wide" data-action="projects">내 디자인</button><h4>내 구성 요소 (이 기기)</h4>${savedParts().map((p,i)=>`<div class="layer"><button class="row" draggable="true" data-part="${i}">${icon('component')}<span>${esc(p.name)}<small>개체 ${p.items.length}개</small></span></button><button data-partdrop="${i}" aria-label="구성 요소 지우기">${icon('trash-2')}</button></div>`).join('')||'<p>저장한 것이 없습니다.</p>'}<button class="wide" data-action="savePart">선택 개체 저장</button>`;
  }else if(ui.tab==='codes'){
    list.innerHTML=`<p>종류를 고른 뒤 라벨에서 끌어 그립니다.</p>${BARCODE_NAMES.map(([v,n])=>`<button class="row ${ui.tool.match(/code$/)&&ui.codeType===v?'active':''}" data-code="${v}">${icon(SQUARE.includes(v)||v==='pdf417'?'qr-code':'barcode')}<span>${n}</span></button>`).join('')}`;
  }else{
    list.innerHTML=doc.items.length?doc.items.map((it,i)=>[it,i]).reverse().map(([it])=>`<div class="layer ${selected.includes(it.id)?'active':''}"><button class="row" data-layer="${it.id}">${icon(typeIcons[it.type])}<span>${esc(it.name||typeNames[it.type])}${it.when?' · 조건부':''}<small>${esc(String(it.content||'').slice(0,30))}</small></span></button><button data-visibility="${it.id}" aria-label="보이기·숨기기">${icon(it.hidden?'eye-off':'eye')}</button><button data-locking="${it.id}" aria-label="잠금">${icon(it.locked?'lock':'lock-open')}</button></div>`).join(''):'<p>개체가 없습니다.</p>';
  }
}

/* ---------- 빠른 속성 · 레코드 · 상태줄 ---------- */
const numberField=(key,label,value,extra='')=>`<label>${label}<input type="number" step="0.1" data-quick="${key}" value="${value}" ${extra}></label>`;
function codeInfo(it){
  const value=itemValue(it);if(value.error)return `<p class="bad">${esc(value.error)}</p>`;
  if(!exactCode(it))return '<p>옛 방식: 개체 폭에 맞춰 늘립니다. X 치수를 넣으면 점 수에 맞춰 인쇄합니다.</p>';
  const l=codeLayout(it,value.text);
  if(l.error)return `<p class="bad">${esc(l.error)}</p>`;
  return `<p>실제 X ${l.x.toFixed(3)} mm (${l.dots}점 · ${doc.paper.dpi}dpi)<br>막대 ${l.bars.toFixed(1)} mm · 여백 포함 ${l.total.toFixed(1)} mm</p>`;
}
function renderInspector(){
  const box=$('#inspector'),it=current();
  if(!it){box.innerHTML=`<h3>라벨</h3><dl><dt>크기</dt><dd>${doc.paper.w} × ${doc.paper.h} mm</dd><dt>해상도</dt><dd>${doc.paper.dpi} dpi</dd><dt>용지</dt><dd>${doc.paper.mode==='sheet'?'A4 시트':'롤 라벨'}</dd><dt>개체</dt><dd>${doc.items.length}개</dd></dl><button class="wide" data-action="pagesetup">페이지 설정</button><p>개체를 누르면 여기서 바로 고칩니다. 두 번 누르면 속성 창이 열립니다.</p>`;return}
  const code=it.type==='barcode'||it.type==='qrcode';
  box.innerHTML=`<h3>${esc(typeNames[it.type])}${selected.length>1?` <small>외 ${selected.length-1}개</small>`:''}</h3>
  <div class="grid2">${numberField('x','X',it.x)}${numberField('y','Y',it.y)}${numberField('w','폭',it.w,'min="0.5"')}${numberField('h','높이',it.h,'min="0.1"')}${numberField('rotation','회전 °',it.rotation,'step="1"')}<label class="check"><input type="checkbox" data-quick="locked" ${it.locked?'checked':''}>잠금</label></div>
  ${code?`<h4>바코드</h4><label>종류<select data-quick="bcid">${BARCODE_NAMES.map(([v,n])=>`<option value="${v}" ${it.bcid===v?'selected':''}>${n}</option>`).join('')}</select></label>${numberField('xdim','X 치수 mm',it.xdim??'','min="0.05" step="0.005" placeholder="자동 늘림"')}${codeInfo(it)}<label class="check"><input type="checkbox" data-quick="showText" ${it.showText?'checked':''}>판독 문자</label>`:''}
  ${code||it.type==='text'?`<h4>데이터 원본</h4><textarea data-quick="content" rows="2" aria-label="데이터 원본">${esc(it.content)}</textarea><button class="wide" data-action="source">원본 편집</button>`:''}<h4>인쇄 조건</h4><button class="wide" data-action="condition">${conditionLabel(it)}</button>
  <button class="wide primary" data-action="props">속성 전체 열기 (F4)</button>`;
}
function errorRows(){
  const out=[];if(!doc.rows.length)return out;
  for(const i of doc.checked){if(out.length>999)break;if(labelProblems(doc.rows[i]||{},i,i).errors.length)out.push(i)}
  return out;
}
function renderRecords(){
  const n=doc.rows.length,bad=errorRows();
  $('#records').innerHTML=n?`<button data-record="first" aria-label="처음">⏮</button><button data-record="prev" aria-label="이전">◀</button><label><input id="recordNo" type="number" min="1" max="${n}" value="${rowIndex+1}" aria-label="레코드 번호"> / ${n.toLocaleString()}</label><button data-record="next" aria-label="다음">▶</button><button data-record="last" aria-label="마지막">⏭</button>${bad.length?`<button class="bad" data-record="bad">오류 행 ${bad.length}</button>`:'<span class="ok">오류 없음</span>'}<button data-record="long">가장 긴 글자</button>${doc.checked.includes(rowIndex)?'':'<span class="bad">이 줄은 인쇄에서 뺌</span>'}`:'<span>데이터 미연결 · 예시 값을 보여 줍니다.</span><button data-action="dbwizard">데이터 연결</button>';
}
function goRecord(i){
  const n=doc.rows.length;if(!n)return;
  rowIndex=Math.max(0,Math.min(n-1,i));renderCanvas();renderInspector();renderRecords();renderStatus();
}
function renderStatus(){
  const it=current();
  $('#selectionInfo').textContent=it?`${typeNames[it.type]}${selected.length>1?` 외 ${selected.length-1}`:''} · X ${it.x} Y ${it.y} · ${it.w}×${it.h} mm${it.locked?' · 잠금':''}`:'선택 없음';
  $('#statusPaper').textContent=`${doc.paper.w} × ${doc.paper.h} mm ${doc.paper.mode==='sheet'?'A4 시트':'롤'}`;
  $('#statusData').textContent=doc.rows.length?`데이터 ${doc.rows.length.toLocaleString()}줄`:'데이터 없음';
  $('#statusDpi').textContent=`mm · ${doc.paper.dpi}dpi`;
}
function renderShell(){
  if(document.activeElement?.id!=='projectName')$('#projectName').value=doc.name;
  renderToolbox();renderInspector();renderRecords();renderStatus();
  const it=current(),text=it?.type==='text';
  for(const id of ['fontFamily','fontSize'])$('#'+id).disabled=!text;
  if(text){$('#fontFamily').value=it.font;$('#fontSize').value=it.fontSize}else{$('#fontSize').value=''}
  $$('[data-style]').forEach(b=>{b.disabled=!text;b.classList.toggle('active',text&&!!it[b.dataset.style])});
  for(const [a,v] of [['textLeft','left'],['textCenter','center'],['textRight','right']]){const b=$(`#tbFormat [data-action=${a}]`);b.disabled=!text;b.classList.toggle('active',text&&it.align===v)}
  $('#fillColor').value=it&&/^#[0-9a-f]{6}$/i.test(it.fill)?it.fill:'#ffffff';$('#strokeColor').value=it&&/^#[0-9a-f]{6}$/i.test(it.color)?it.color:'#111111';
  $$('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===ui.tool));
  const errors=printChecks(false).filter(i=>i.error).length+errorRows().length;
  $('#checkCount').textContent=errors||'';
  $('#board').classList.toggle('drawing',ui.tool!=='select');
  for(const [key,cls] of [['toolbox','no-toolbox'],['inspector','no-inspector'],['status','no-status'],['ruler','no-ruler']])$('#app').classList.toggle(cls,!ui[key]);
  icons();
}

/* ---------- 개체 만들기 ---------- */
function newItem(type,box){
  const p=doc.paper,draw=!!box,base={text:[35,7],barcode:[37,14],qrcode:[18,18],line:[20,.3],image:[20,16]}[type]||[20,12];
  let {x=5,y=5,w=base[0],h=base[1]}=box||{};
  if(!draw||(box.w<1&&box.h<1)){w=base[0];h=base[1]}
  w=Math.min(Math.max(.5,w),p.w);h=Math.min(Math.max(type==='line'?.1:.5,h),p.h);x=mm(Math.max(0,Math.min(x,p.w-w)));y=mm(Math.max(0,Math.min(y,p.h-h)));
  const it=item(type,x,y,mm(w),mm(h));
  if(type==='text'){it.content='새 텍스트';it.fontSize=14}
  if(type==='barcode'||type==='qrcode'){
    it.bcid=ui.codeType;it.type=SQUARE.includes(it.bcid)?'qrcode':'barcode';
    it.content={ean13:'880123456789',ean8:'8801234',itf14:'1880123456789','gs1-128':'(01)08801234567893',gs1datamatrix:'(01)08801234567893'}[it.bcid]||'8801234567893';
    it.xdim={qrcode:.375,datamatrix:.375,gs1datamatrix:.375,azteccode:.375}[it.bcid]||.25;
  }
  return it;
}
function addItem(it){checkpoint();doc.items.push(it);selected=[it.id];changed()}
function setTool(tool){
  if(tool==='image'){ui.tool='select';$('#fileImage').click();return renderShell()}
  if(tool==='barcode'&&SQUARE.concat('pdf417').includes(ui.codeType))ui.codeType='code128';
  if(tool==='qrcode'&&!SQUARE.concat('pdf417').includes(ui.codeType))ui.codeType='qrcode';
  ui.tool=tool;renderShell();
}
function insertContent(content,x=5,y=5){const it=newItem('text',{x,y,w:35,h:7});it.content=content;addItem(it)}

/* ---------- 편집 명령 ---------- */
function move(change){
  if(!needSelection())return;
  const items=unlocked();if(!items.length)return toast('잠긴 개체입니다.');
  checkpoint();change(items);for(const i of items){i.x=mm(i.x);i.y=mm(i.y)}changed();
}
const copyItems=()=>{clipboard=structuredClone(doc.items.filter(i=>selected.includes(i.id)))};
function pasteItems(){
  if(!clipboard.length)return toast('붙여 넣을 개체가 없습니다.');
  checkpoint();const groups={};
  const pasted=clipboard.map(i=>({...structuredClone(i),id:uid(),x:mm(i.x+2),y:mm(i.y+2),...(i.group?{group:groups[i.group]||(groups[i.group]=uid())}:{})}));
  doc.items.push(...pasted);selected=pasted.map(i=>i.id);changed();
}
function distribute(axis,size){
  if(selected.length<3)return toast('세 개 이상 선택하세요.');
  move(items=>{const list=[...items].sort((a,b)=>a[axis]-b[axis]),last=list[list.length-1];const gap=(last[axis]+last[size]-list[0][axis]-list.reduce((s,i)=>s+i[size],0))/(list.length-1);let at=list[0][axis];for(const i of list){i[axis]=at;at+=i[size]+gap}});
}
function alignEdge(axis,size,ratio){
  move(items=>{const label=axis==='x'?doc.paper.w:doc.paper.h,one=items.length<2;const min=one?0:Math.min(...items.map(i=>i[axis])),max=one?label:Math.max(...items.map(i=>i[axis]+i[size]));for(const i of items)i[axis]=min+(max-min-i[size])*ratio});
}
function setStyle(key,value){const items=unlocked().filter(i=>i.type==='text');if(!items.length)return;checkpoint();for(const i of items)i[key]=value;changed()}
const toggleUI=key=>{ui[key]=!ui[key];saveUI();renderShell();if(key==='ruler')$('#ruler').checked=ui.ruler;fitCanvas()};
const toggleBox=id=>{const el=$('#'+id);el.checked=!el.checked;renderCanvas()};
Object.assign(actions,{
  cut:()=>{if(!needSelection())return;copyItems();actions.delete()},
  copy:()=>{if(needSelection()){copyItems();toast('복사했습니다.')}},
  paste:pasteItems,
  selectAll:()=>select(doc.items.filter(i=>!i.hidden).map(i=>i.id)),
  alignLeft:()=>alignEdge('x','w',0),alignCenter:()=>alignEdge('x','w',.5),alignRight:()=>alignEdge('x','w',1),
  alignTop:()=>alignEdge('y','h',0),alignMiddle:()=>alignEdge('y','h',.5),
  distributeX:()=>distribute('x','w'),distributeY:()=>distribute('y','h'),
  centerOnLabel:()=>move(items=>{const x=Math.min(...items.map(i=>i.x)),y=Math.min(...items.map(i=>i.y)),r=Math.max(...items.map(i=>i.x+i.w)),b=Math.max(...items.map(i=>i.y+i.h));const dx=(doc.paper.w-(r-x))/2-x,dy=(doc.paper.h-(b-y))/2-y;for(const i of items){i.x+=dx;i.y+=dy}}),
  rotate:()=>move(items=>{for(const i of items)i.rotation=(Number(i.rotation||0)+90)%360}),
  textLeft:()=>setStyle('align','left'),textCenter:()=>setStyle('align','center'),textRight:()=>setStyle('align','right'),
  toggleGrid:()=>toggleBox('grid'),toggleSnap:()=>toggleBox('snap'),
  toggleToolbox:()=>toggleUI('toolbox'),toggleInspector:()=>toggleUI('inspector'),toggleStatus:()=>toggleUI('status'),toggleRuler:()=>toggleUI('ruler'),
  preview:()=>showPreview(),
});
for(const t of ['select','text','barcode','qrcode','line','rect','ellipse','triangle','image'])actions['tool-'+t]=()=>setTool(t);

/* ---------- 마우스·키보드 ---------- */
function closeMenus(){$$('.menu.open').forEach(m=>m.classList.remove('open'));$('#context').hidden=true}
document.addEventListener('click',e=>{
  const title=e.target.closest('.menu-title');
  if(title){const menu=title.parentElement,open=!menu.classList.contains('open');closeMenus();menu.classList.toggle('open',open);return}
  closeMenus();
  const hit=name=>e.target.closest(`[data-${name}]`)?.dataset[name];
  const action=hit('action');if(action&&actions[action]){try{actions[action]()}catch(err){toast(err.message)}return}
  const template=hit('template');if(template)return applyTemplate(template);
  const tab=hit('tab');if(tab){ui.tab=tab;saveUI();return renderShell()}
  const insert=hit('insert');if(insert)return insertContent(insert);
  const code=hit('code');if(code){ui.codeType=code;ui.tool=SQUARE.concat('pdf417').includes(code)?'qrcode':'barcode';return renderShell()}
  const layer=hit('layer');if(layer)return select(e.shiftKey?[...new Set([...selected,layer])]:[layer]);
  for(const [name,key] of [['visibility','hidden'],['locking','locked']]){const id=hit(name);if(id){checkpoint();const it=doc.items.find(i=>i.id===id);it[key]=!it[key];return changed()}}
  const record=hit('record');if(record){
    if(record==='bad'){const list=errorRows();return goRecord(list.find(i=>i>rowIndex)??list[0])}
    if(record==='long'){const length=r=>doc.items.filter(i=>!i.hidden&&i.type==='text').reduce((s,i)=>s+itemText(i,r,0,0).length,0);const all=doc.rows.map(length);return goRecord(all.indexOf(Math.max(...all)))}
    return goRecord({first:0,prev:rowIndex-1,next:rowIndex+1,last:doc.rows.length-1}[record]);
  }
  const output=hit('export');if(output)exportImage(output).catch(err=>toast(err.message));
  const load=hit('loadsaved');if(load!==undefined){try{const saved=JSON.parse(localStorage.getItem('labelpos.projects')||'[]');const next=validateDoc(structuredClone(saved[+load].doc));checkpoint();doc=next;selected=[];rowIndex=0;$('#modal').close();changed();fitCanvas();afterOpen()}catch(err){toast(err.message)}}
  const remove=hit('removesaved');if(remove!==undefined&&confirm('이 저장 디자인을 삭제할까요?')){const saved=JSON.parse(localStorage.getItem('labelpos.projects')||'[]');saved.splice(+remove,1);localStorage.setItem('labelpos.projects',JSON.stringify(saved));$('#modal').close();showProjects()}
});
function wirePro(){
  $('#menus').addEventListener('pointerover',e=>{const title=e.target.closest('.menu-title');if(title&&$('.menu.open')&&!title.parentElement.classList.contains('open')){closeMenus();title.parentElement.classList.add('open')}});
  $('#projectName').onchange=()=>{checkpoint();doc.name=$('#projectName').value.trim().slice(0,100)||'이름 없는 라벨';changed()};
  $('#zoom').oninput=e=>{zoom=Number(e.target.value);renderCanvas()};
  $('#grid').onchange=$('#snap').onchange=renderCanvas;
  $('#ruler').onchange=()=>toggleUI('ruler');
  $('#fontFamily').onchange=e=>setStyle('font',e.target.value);
  $('#fontSize').onchange=e=>{const v=Number(e.target.value);if(v>=2&&v<=200)setStyle('fontSize',v)};
  $$('[data-style]').forEach(b=>b.onclick=()=>setStyle(b.dataset.style,!current()?.[b.dataset.style]));
  for(const [id,key] of [['fillColor','fill'],['strokeColor','color']])$('#'+id).onchange=e=>{const items=unlocked();if(!items.length)return;checkpoint();for(const i of items)i[key]=e.target.value;changed()};
  $('#inspector').addEventListener('change',e=>{
    const key=e.target.dataset.quick,it=current();if(!key||!it)return;
    if(it.locked&&key!=='locked'){toast('잠금을 푼 뒤 고치세요.');return renderShell()}
    let value=e.target.type==='checkbox'?e.target.checked:e.target.type==='number'?Number(e.target.value):e.target.value;
    if(key==='xdim'&&e.target.value===''){checkpoint();delete it.xdim;delete it.autoX;return changed()}
    if(e.target.type==='number'&&(e.target.value===''||!Number.isFinite(value)||Math.abs(value)>1000||(['w','h'].includes(key)&&value<=0)||(key==='xdim'&&(value<.05||value>5)))){toast('수치를 확인하세요.');return renderShell()}
    checkpoint();it[key]=value;
    if(key==='bcid')it.type=SQUARE.includes(value)?'qrcode':'barcode';
    if(key==='xdim')delete it.autoX;
    changed();
  });
  $('#records').addEventListener('change',e=>{if(e.target.id==='recordNo')goRecord((Number(e.target.value)||1)-1)});
  const board=$('#board'),bubble=$('#bubble');
  const tip=(e,text)=>{bubble.hidden=false;bubble.textContent=text;bubble.style.left=e.clientX+14+'px';bubble.style.top=e.clientY+14+'px'};
  let making=null;
  $('#stage').addEventListener('pointerdown',e=>{
    if(ui.tool==='select'||e.button!==0||!e.target.closest('#board'))return;
    e.stopPropagation();e.preventDefault();const p=svgPoint(e);making={start:p,end:p};board.setPointerCapture(e.pointerId);
  },true);
  const boxOf=()=>({x:mm(Math.min(making.start.x,making.end.x)),y:mm(Math.min(making.start.y,making.end.y)),w:mm(Math.abs(making.end.x-making.start.x)),h:mm(Math.abs(making.end.y-making.start.y))});
  board.addEventListener('pointermove',e=>{
    if(making){making.end=svgPoint(e);const b=boxOf();return tip(e,`X ${b.x} Y ${b.y} · ${b.w}×${b.h} mm`)}
    if(drag){const it=doc.items.find(i=>i.id===drag.id);if(it)tip(e,drag.resize?`${it.w}×${it.h} mm`:`X ${it.x} Y ${it.y} mm`)}
  });
  board.addEventListener('pointerup',e=>{
    bubble.hidden=true;if(!making)return;making.end=svgPoint(e);const box=boxOf(),tool=ui.tool;making=null;ui.tool='select';addItem(newItem(tool,box));
  });
  board.addEventListener('pointercancel',()=>{making=null;bubble.hidden=true});
  board.addEventListener('dblclick',e=>{if(e.target.closest('[data-id],[data-resize]')||selected.length)actions.props()});
  $('#stage').addEventListener('contextmenu',e=>{
    e.preventDefault();const id=e.target.closest('[data-id]')?.dataset.id;if(id&&!selected.includes(id))select([id]);
    const pick=['props','cut','copy','paste','duplicate','front','back','group','ungroup','lock','delete'];
    const all=Object.values(MENUS).flat(),box=$('#context');
    box.innerHTML=pick.map(a=>menuItem(all.find(m=>m&&m[1]===a))).join('')+menuItem(['인쇄 조건','condition','filter']);
    box.hidden=false;icons();box.style.left=Math.min(e.clientX,innerWidth-box.offsetWidth-4)+'px';box.style.top=Math.min(e.clientY,innerHeight-box.offsetHeight-4)+'px';
  });
  $('#stage').addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('text/x-labelpos'))e.preventDefault()});
  $('#stage').addEventListener('drop',e=>{const content=e.dataTransfer.getData('text/x-labelpos');if(!content)return;e.preventDefault();const p=svgPoint(e);insertContent(content,p.x,p.y)});
  $('#tabBody').addEventListener('dragstart',e=>{const v=e.target.closest('[data-insert]')?.dataset.insert;if(v)e.dataTransfer.setData('text/x-labelpos',v)});
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]'))return;
    const ctrl=e.ctrlKey||e.metaKey,key=e.key.toLowerCase(),view=document.body.dataset.view;
    if(e.key==='Escape'){closeMenus();if(view==='edit'&&ui.tool!=='select')setTool('select')}
    if(ctrl&&['n','o','p'].includes(key)){e.preventDefault();return actions[{n:'new',o:'open',p:'print'}[key]]()}
    if(view!=='edit'||e.target.matches?.('input,textarea,select,[contenteditable="true"]'))return;
    if(ctrl&&['x','g','l','0'].includes(key)){e.preventDefault();return actions[{x:'cut',g:'group',l:'lock',0:'fit'}[key]]()}
    if(e.key==='F4'){e.preventDefault();return actions.props()}
    if(e.key==='F8'){e.preventDefault();return actions.formView()}
    if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();return goRecord(rowIndex+(e.key==='PageUp'?-1:1))}
    const tool={v:'select',t:'text',b:'barcode',q:'qrcode',l:'line',r:'rect',e:'ellipse'}[key];
    if(!ctrl&&!e.altKey&&tool)setTool(tool);
  });
}
/* 휴대폰: 열기와 미리보기만 */
function startPro(){
  buildChrome();wirePro();
  if(isMobile()){showView('home')}else showView('edit');
}
