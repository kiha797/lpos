/* 3단계(형식·변환·조건·양식·계산식·이력)와 보완 기능 시험 */
const vm=require('vm');const fs=require('fs');const assert=require('assert/strict');const {JSDOM}=require('jsdom');const {createCanvas}=require('@napi-rs/canvas');
const html=fs.readFileSync('dist/index.html','utf8').replace(/<script[\s\S]*?<\/script>/g,'');
const dom=new JSDOM(html,{url:'http://127.0.0.1:18763/',runScripts:'outside-only'});const w=dom.window;const context=dom.getInternalVMContext();const canvases=new WeakMap();const proto=w.HTMLCanvasElement.prototype;const wd=Object.getOwnPropertyDescriptor(proto,'width'),hd=Object.getOwnPropertyDescriptor(proto,'height');
Object.defineProperty(proto,'width',{get(){return wd.get.call(this)},set(v){wd.set.call(this,v);if(canvases.has(this))canvases.get(this).width=v}});Object.defineProperty(proto,'height',{get(){return hd.get.call(this)},set(v){hd.set.call(this,v);if(canvases.has(this))canvases.get(this).height=v}});
proto.getContext=function(){if(!canvases.has(this))canvases.set(this,createCanvas(this.width,this.height));return canvases.get(this).getContext('2d')};proto.toDataURL=function(){return canvases.get(this).toDataURL('image/png')};w.structuredClone=structuredClone;w.confirm=()=>true;w.prompt=()=>'내 묶음';w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};
for(const file of ['vendor/bwip-js-min.js','vendor/xlsx.full.min.js','vendor/lucide.min.js','data.js','engine.js','rules.js','app.js','flow.js','pro.js','dialogs.js','extra.js'])vm.runInContext(fs.readFileSync('dist/'+file,'utf8'),context);
w.TextDecoder=TextDecoder;
const ev=s=>vm.runInContext(s,context);const checks=[];
async function test(name,fn){await fn();checks.push(name)}
const same=(a,b,m)=>assert.equal(JSON.stringify(a),JSON.stringify(b),m);
const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)];
const change=(el,value)=>{assert(el,'입력 칸이 없습니다');if(value!==undefined){if(el.type==='checkbox')el.checked=value;else el.value=value}el.dispatchEvent(new w.Event('change',{bubbles:true}))};
const fire=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const top=s=>ev('winStack.at(-1).el').querySelector(s);
const press=s=>{const el=top(s);assert(el,'창 단추 없음: '+s);assert(!el.disabled,'잠긴 단추: '+s);fire(el)};
const closeAll=()=>ev('while(winStack.length)winStack.at(-1).close(false)');
const printed=()=>{const f=$$('iframe').at(-1);f.contentWindow.print=()=>{};f.contentWindow.focus=()=>{};return f.contentDocument};
const texts=root=>[...root.querySelectorAll('g[data-id] text')].map(t=>t.textContent);
const fresh=(items,rows=[])=>ev(`doc=makeTemplate("blank");doc.items=${items};doc.rows=${JSON.stringify(rows)};doc.checked=doc.rows.map((_,i)=>i);rowIndex=0;selected=[];pv=null;history=[];formValues={};renderAll()`);
const T=(content,extra='{}')=>`item("text",2,2,50,8,${JSON.stringify(content)},${extra})`;
(async()=>{
await test('날짜: 제조일+일·개월, 말일 처리, 못 읽는 날짜는 인쇄 잠금',()=>{
  const d=(v,f)=>ev(`formatValue(${JSON.stringify({type:'date',...f})},${JSON.stringify(v)})`);
  assert.equal(d('2026-01-31',{addMonths:1}),'2026-02-28');assert.equal(d('2028-01-31',{addMonths:1}),'2028-02-29');assert.equal(d('2026-02-28',{addMonths:1}),'2026-03-28');
  assert.equal(d('2026-12-31',{addMonths:2}),'2027-02-28');assert.equal(d('20260101',{addDays:180,outFormat:'yyyy.MM.dd'}),'2026.06.30');assert.equal(d('2026.3.1',{addMonths:-1,addDays:-1,outFormat:'yy년 M월 d일'}),'26년 1월 31일');
  fresh(`[${T('{{제조일}}','{format:{type:"date",addMonths:6,outFormat:"yyyy-MM-dd"}}')}]`,[{'제조일':'2026-08-31'},{'제조일':'2026-02-30'}]);
  assert.equal(ev('itemText(doc.items[0],doc.rows[0],0,0)'),'2027-02-28');assert.match(ev('itemValue(doc.items[0],doc.rows[1],1,1).error'),/날짜/);ev('preparePrint()');assert.equal(ev('inspect().locked'),true);assert.equal(ev('inspect().plan.bad[0].index'),1)});
await test('숫자·통화·글자 형식',()=>{
  const f=(v,o)=>ev(`formatValue(${JSON.stringify(o)},${JSON.stringify(v)})`);
  assert.equal(f('000123',{type:'text'}),'000123');assert.equal(f('1234567.5',{type:'number'}),'1,234,567.5');assert.equal(f('1,234.567',{type:'number',decimals:2,group:false}),'1234.57');
  assert.equal(f('3500',{type:'currency'}),'3,500원');assert.equal(f('-1200',{type:'currency',symbol:'₩'}),'-₩1,200');assert.throws(()=>f('abc',{type:'number'}))});
await test('변환은 위에서 아래로, 순서를 바꾸면 결과가 달라짐',()=>{
  fresh(`[${T('{{코드}}')}]`,[{'코드':' ab-12 '}]);
  ev('doc.items[0].transforms=[{type:"filter",keep:"trim"},{type:"replace",find:"-",with:""},{type:"case",mode:"upper"},{type:"pad",length:6,char:"0",side:"left"},{type:"affix",prefix:"[",suffix:"]"},{type:"cut",start:2,length:5}]');
  assert.equal(ev('itemText(doc.items[0],doc.rows[0],0,0)'),'00AB1');
  ev('doc.items[0].transforms=[{type:"cut",start:1,length:3},{type:"filter",keep:"digits"}]');assert.equal(ev('itemText(doc.items[0],doc.rows[0],0,0)'),'');
  ev('doc.items[0].transforms=[{type:"filter",keep:"digits"},{type:"cut",start:1,length:3}]');assert.equal(ev('itemText(doc.items[0],doc.rows[0],0,0)'),'12');
  ev('doc.items[0].transforms[0].on=false');assert.equal(ev('itemText(doc.items[0],doc.rows[0],0,0)'),' ab')});
await test('계산식: 사칙연산·잇기·오류, 코드 실행 불가',()=>{
  const x=s=>ev(`evaluateExpression(${JSON.stringify(s)},n=>({수량:'3',가격:'1,500'})[n]??'')`);
  assert.equal(x('[수량]*[가격]'),'4500');assert.equal(x('1+2*3-(4-1)'),'4');assert.equal(x('0.1+0.2'),'0.3');assert.equal(x('"합 "&[수량]+1&"개"'),'합 4개');assert.equal(x('[수량]>=3'),'1');
  for(const bad of ['alert(1)','constructor','this.doc','1;2','[수량]/0','"a"+1','(1','window["x"]','`1`','1 2','('.repeat(60)+'1'+')'.repeat(60)])assert.throws(()=>x(bad),undefined,bad);
  fresh(`[${T('{{=[가격]*[수량]}}','{format:{type:"currency"}}')}]`,[{'가격':'1,500','수량':'3'},{'가격':'x','수량':'1'}]);
  assert.equal(ev('itemText(doc.items[0],doc.rows[0],0,0)'),'4,500원');assert.equal(ev('planJobs({copies:1,start:1,end:2}).bad.length'),1);
  assert.equal(/\beval\(|new Function/.test(['rules.js','extra.js','engine.js','app.js','dialogs.js','pro.js','flow.js'].map(f=>fs.readFileSync('dist/'+f,'utf8')).join('')),false)});
await test('인쇄 조건: 그리고·또는·묶음, 숨은 개체는 오류 검사에서 제외, 창의 줄 수',()=>{
  fresh(`[${T('{{이름}}')},item("barcode",2,12,50,14,"{{코드}}",{bcid:"ean13"})]`,[{'이름':'가','냉장':'Y','수량':'2',코드:'8801234567893'},{'이름':'나','냉장':'N','수량':'0',코드:'12'},{'이름':'다','냉장':'Y','수량':'0',코드:'8801234567893'}]);
  ev('select([doc.items[1].id]);actions.condition()');press('[data-page="rules"]');
  change(top('[data-rule="0"][data-part="field"]'),'냉장');change(top('[data-rule="0"][data-part="value"]'),'Y');
  assert.match(top('.condition-count').textContent,/3줄 중 2줄/);
  press('[data-win="addRule"]');change(top('[data-rule="1"][data-part="field"]'),'수량');change(top('[data-rule="1"][data-part="op"]'),'gt');change(top('[data-rule="1"][data-part="value"]'),'0');assert.match(top('.condition-count').textContent,/1줄에서/);
  change(top('[data-join=""]'),'or');assert.match(top('.condition-count').textContent,/2줄에서/);press('[data-win="ok"]');
  assert.equal(ev('planJobs({copies:1,start:1,end:3}).bad.length'),0,'조건으로 빠진 바코드 값 12는 오류가 아님');assert.equal(ev('printChecks().filter(i=>i.error).length'),0);
  assert.equal(ev('labelSVG(doc.rows[1],1,1).includes(\'class="code"\')||labelSVG(doc.rows[1],1,1).includes("<image")'),false);
  ev('delete doc.items[1].when');assert.equal(ev('planJobs({copies:1,start:1,end:3}).bad.length'),1);
  ev('doc.items[1].when={mode:"rules",join:"and",rules:[{field:"냉장",op:"equals",value:"Y"},{join:"or",rules:[{field:"수량",op:"gt",value:"1"},{field:"이름",op:"contains",value:"다"}]}]}');assert.equal(ev('conditionCount(doc.items[1])'),2);
  ev('doc.items[1].when={mode:"expr",expr:"[수량]>0"}');assert.equal(ev('conditionCount(doc.items[1])'),1);
  ev('doc.items[1].when={mode:"never"}');assert.equal(ev('conditionCount(doc.items[1])'),0);
  ev('doc.items[1].when={mode:"rules",join:"and",rules:[{field:"없는열",op:"equals",value:""}]};preparePrint()');assert.equal(ev('inspect().locked'),true)});
await test('조건·변환·날짜·계산식·일련번호가 미리보기와 인쇄 결과에서 같음',()=>{
  fresh(`[${T('{{상품}}','{transforms:[{type:"affix",prefix:"★"}]}')},${T('{{제조일}}','{format:{type:"date",addDays:10}}')},${T('{{=[단가]*[개수]}}','{format:{type:"currency"}}')},${T('{{일련번호}}')},${T('냉장','{when:{mode:"rules",join:"and",rules:[{field:"냉장",op:"truthy",value:""}]}}')}]`,[{'상품':'가','제조일':'2026-02-20','단가':'100','개수':'2','냉장':'Y'},{'상품':'나','제조일':'2026-12-25','단가':'300','개수':'3','냉장':'N'}]);
  ev('doc.serial={prefix:"S",start:5,step:1,digits:3,count:1,per:2,perLabel:true};pv=null;preparePrint()');
  const preview=ev('inspect().plan.good.map(j=>labelSVG(j.row,j.index,j.seq,j))').map(s=>texts(new w.DOMParser().parseFromString(s,'image/svg+xml')));
  ev('actions.print()');press('#dlgPrint');const out=[...printed().querySelectorAll('.label svg')].map(texts);closeAll();
  same(out,preview);same(out.map(t=>t.join('|')),['★가|2026-03-02|200원|S005|냉장','★가|2026-03-02|200원|S005|냉장','★나|2027-01-04|900원|S006','★나|2027-01-04|900원|S006'])});
await test('속성 창: 데이터 형식·변환 고치기와 취소 복원, 전/후 표시',()=>{
  fresh(`[${T('{{값}}')}]`,[{'값':'1234'}]);ev('select([doc.items[0].id]);actions.props()');press('[data-page="format"]');change(top('[data-f="type"]'),'currency');assert.match(top('.before-after').textContent,/1234.*1,234원/s);
  press('[data-page="transform"]');change(top('[data-add-transform]'),'affix');change(top('[data-t="0"][data-key="prefix"]'),'가격 ');assert.match(top('.before-after').textContent,/가격 1,234원/);press('.win-foot [data-win="cancel"]');
  assert.equal(ev('doc.items[0].format'),undefined);assert.equal(ev('doc.items[0].transforms'),undefined)});
await test('입력 양식: 자동 만들기·필수 빈칸 잠금·입력 창·인쇄 결과·기억·이름 바꾸기',()=>{
  fresh(`[${T('{{입력:담당}}')},${T('{{입력:제조일}}','{format:{type:"date",addDays:1}}')}]`);
  ev('actions.formView()');assert.equal($('#formView').hidden,false);fire($('#formView [data-form="auto"]'));assert.equal(ev('formFields().length'),2);
  change($('[data-c="required"]'),true);change($('[data-c="remember"]'),true);
  fire($$('#formView [data-control]')[1]);change($('[data-c="type"]'),'date');assert.equal(ev('formValue("제조일")'),ev('todayText()'));
  ev('pv=null;preparePrint()');assert.equal(ev('inspect().locked'),true);assert.match(ev('inspect().design[0].text'),/필수 입력/);
  ev('actions.print()');assert.equal(top('#inputPrint').disabled,true);const input=top('[data-in="담당"]');input.value='김담당';input.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(top('#inputPrint').disabled,false);
  const date=top('[data-in="제조일"]');date.value='2026-05-31';date.dispatchEvent(new w.Event('input',{bubbles:true}));press('#inputPrint');press('#dlgPrint');same(texts(printed().querySelector('.label')),['김담당','2026-06-01']);closeAll();
  ev('formValues={}');assert.equal(ev('formValue("담당")'),'김담당');
  fire($$('#formView [data-control]')[0]);change($('[data-c="name"]'),'작업자');assert.equal(ev('doc.items[0].content'),'{{입력:작업자}}');
  ev('actions.designView()');assert.equal($('#formView').hidden,true)});
await test('인쇄 이력: 데이터 값은 저장하지 않고, 같은 라벨·데이터일 때만 다시 인쇄, 지우기·개수 제한',()=>{
  w.localStorage.removeItem('labelpos.history');
  fresh(`[${T('{{이름}}')},${T('{{일련번호}}')}]`,[{'이름':'비밀값-12345'}]);ev('doc.serial={prefix:"H",start:7,step:1,digits:2,count:1,per:3,perLabel:true};pv=null;actions.print()');press('#dlgPrint');printed();press('[data-win="all"]');
  const stored=w.localStorage.getItem('labelpos.history');assert.equal(stored.includes('비밀값'),false);const e=JSON.parse(stored)[0];assert.equal(e.count,3);same(e.serial,['H07','H07']);assert.equal(ev('doc.serial.start'),8);
  ev('actions.printLog()');press('[data-win="again"]');same(texts(printed()).filter(t=>t.startsWith('H')),['H07','H07','H07']);assert.equal(ev('doc.serial.start'),8);
  ev('doc.rows[0].이름="바뀜";actions.printLog()');assert.equal(top('[data-win="again"]').disabled,true);press('[data-win="clear"]');assert.equal(JSON.parse(w.localStorage.getItem('labelpos.history')).length,0);closeAll();
  ev('for(let i=0;i<60;i++)recordHistory([[0,i]],1,"x")');assert.equal(JSON.parse(w.localStorage.getItem('labelpos.history')).length,50)});
await test('크기 손잡이 8개: 왼쪽 위를 끌면 반대쪽 모서리 고정',()=>{
  fresh(`[item("rect",10,10,20,10)]`);ev('select([doc.items[0].id])');assert.equal($$('#board [data-resize]').length,8);
  ev('$("#snap").checked=false;svgPoint=e=>({x:e.clientX,y:e.clientY});$("#board").setPointerCapture=()=>{}');
  const down=new w.MouseEvent('pointerdown',{bubbles:true,button:0,clientX:10,clientY:10});$('#board [data-dir="nw"]').dispatchEvent(down);
  $('#board').dispatchEvent(new w.MouseEvent('pointermove',{bubbles:true,clientX:6,clientY:8}));$('#board').dispatchEvent(new w.MouseEvent('pointerup',{bubbles:true}));
  same(JSON.parse(ev('JSON.stringify([doc.items[0].x,doc.items[0].y,doc.items[0].w,doc.items[0].h])')),[6,8,24,12])});
await test('패널 접기 단추, 구성 요소 저장·넣기, 최근 라벨, 닫기, 문서 속성, 환경 설정',()=>{
  fire($('#tabs [data-action="toggleToolbox"]'));assert($('#app').classList.contains('no-toolbox'));fire($('#openToolbox'));assert.equal($('#app').classList.contains('no-toolbox'),false);
  fresh(`[${T('묶음A')},item("rect",5,20,10,5)]`);ev('select(doc.items.map(i=>i.id));actions.savePart()');assert.equal(ev('savedParts()[0].name'),'내 묶음');ev('ui.tab="parts";renderShell()');fire($('#tabBody [data-part="0"]'));assert.equal(ev('doc.items.length'),4);assert.equal(ev('doc.items[2].group===doc.items[3].group'),true);
  ev('doc.name="최근것";actions.save();renderHome()');assert.match($('#resume .recent').textContent,/최근것/);
  ev('actions.docProps()');change(top('[data-k="memo"]'),'메모입니다');press('[data-win="ok"]');assert.equal(ev('validateDoc(JSON.parse(snapshot())).meta.memo'),'메모입니다');
  ev('actions.closeDoc()');assert.equal(ev('doc.items.length'),0);
  ev('actions.prefs()');change(top('[data-k="snapStep"]'),'0.5');change(top('[data-k="newDpi"]'),'300');assert.equal(ev('defaults.dpi'),300);change(top('[data-k="newDpi"]'),'203');closeAll()});
await test('배열 열·행 직접 입력, 원형 라벨, 배경 그림(인쇄 여부)',()=>{
  fresh(`[${T('A')}]`);ev('doc.paper={...doc.paper,mode:"sheet",w:40,h:30,cols:3,rows:5}');assert.equal(ev('sheetLayout().per'),15);ev('doc.paper.cols=9');assert.equal(ev('sheetLayout().per'),0);assert(ev('printChecks().some(i=>i.error&&i.text.includes("A4에 들어가지"))'));
  ev('delete doc.paper.cols;delete doc.paper.rows;doc.paper.shape="ellipse";doc.paper.bgImage="data:image/png;base64,iVBORw0KGgo=";renderAll()');assert.match(ev('labelSVG()'),/<clipPath[^>]*><ellipse/);assert.match(ev('labelSVG()'),/<image href="data:image\/png/);assert.equal($('#board').style.borderRadius,'50%');
  ev('doc.paper.bgPrint=false');assert.equal(ev('labelSVG().includes("<image")'),false);assert($('#board image'));
  ev('actions.pagesetup()');press('[data-page="back"]');press('[data-win="bgClear"]');press('[data-win="ok"]');assert.equal(ev('doc.paper.bgImage'),undefined)});
await test('연결 설정 창에서 정렬·거르기·필드 종류를 바로 고침',()=>{
  fresh(`[${T('{{이름}}')}]`,[{'이름':'다','값':'10'},{'이름':'가','값':'9'},{'이름':'나','값':'1,000'}]);ev('doc.db={file:"a.xlsx",sheet:"s",headerRow:0,fields:["이름","값"]};actions.dbsetup()');
  press('[data-page="sort"]');change(top('[data-k="sortNow"]'),'값');assert.equal(ev('doc.rows.map(r=>r.값).join("/")'),'9/10/1,000');change(top('[data-k="sortWay"]'),'desc');assert.equal(ev('doc.rows[0].이름'),'나');
  press('[data-page="filter"]');change(top('[data-k="fField"]'),'이름');change(top('[data-k="fValue"]'),'가');assert.equal(ev('doc.checked.length'),1);assert.equal(ev('doc.rows.length'),3);
  press('[data-page="fields"]');change(top('[data-fieldtype="값"]'),'number');assert.equal(ev('doc.rows[0].값'),'1000');assert.equal(ev('doc.db.types.값'),'number');
  assert(top('.win-foot span'),'확인·취소는 오른쪽');press('[data-win="ok"]')});
await test('옛 파일(1.0·1.1·1·2단계)은 그대로, 새 항목은 형식 검사 뒤 받음',()=>{
  const base={version:1,name:'옛',paper:{w:60,h:40,radius:1.5,color:'#ffffff',mode:'roll',dpi:300,safe:2,gapX:2,gapY:2,marginX:10,marginY:10,offsetX:0,offsetY:0},items:[{type:'text',x:1,y:1,w:30,h:6,content:'{{상품명}} {{오늘+3}}',fontSize:11,color:'#111111',fill:'none',stroke:.3,rotation:0}],rows:[],serial:{prefix:'LP-',start:1,step:1,digits:6,count:20}};
  const load=d=>{w.__file=JSON.stringify(d);return ev('doc=validateDoc(JSON.parse(window.__file));renderAll();JSON.stringify(doc)')};
  for(const d of [base,{...base,serial:{...base.serial,perLabel:true,suffix:'-A'},checked:[],map:{}},{...base,items:[{...base.items[0],xdim:.25,autoX:false,onError:'skip',hscale:90}],db:{file:'a',sheet:'b',headerRow:0,fields:['x']},serial:{...base.serial,per:2,event:'label',perLabel:true}}]){const out=JSON.parse(load(d));assert.equal(out.items[0].content,'{{상품명}} {{오늘+3}}');assert.equal(out.items[0].when,undefined);assert.equal(out.form,undefined)}
  const bad=JSON.parse(load({...base,form:{fields:[{name:'a{}',type:'script',options:'x'},{name:''}]},meta:{memo:5},paper:{...base.paper,shape:'<x>',cols:-3,bgImage:'https://x/y.png'},items:[{...base.items[0],format:{type:'eval'},transforms:[{type:'script',code:'1'},{type:'case',mode:'<b>'}],when:{mode:'rules',join:'xor',rules:[{field:'a',op:'run',value:{}},null]}}]}));
  assert.equal(bad.items[0].format,undefined);same(bad.items[0].transforms,[{type:'case',on:true,mode:'upper'}]);assert.equal(bad.items[0].when.join,'and');assert.equal(bad.items[0].when.rules[0].op,'equals');
  same(bad.form.fields.map(f=>[f.name,f.type]),[['a','text']]);assert.equal(bad.paper.shape,undefined);assert.equal(bad.paper.bgImage,undefined);assert.equal(bad.paper.cols,1)});
await test('메뉴: 켜진 항목은 모두 동작, 흐린 항목은 「나중」·「PC판」만',()=>{
  const broken=ev(`Object.values(MENUS).flat().filter(m=>m&&!m[4]&&!actions[m[1]]).map(m=>m[0])`);assert.equal(broken.length,0,broken.join());
  const off=ev(`Object.values(MENUS).flat().filter(m=>m&&m[4]).map(m=>m[0]+':'+m[4])`);assert(off.every(t=>/:(나중|PC판)$/.test(t)),off.join())});
console.log(JSON.stringify({passed:checks.length,checks},null,2));setTimeout(()=>dom.window.close(),10);
})().catch(e=>{console.error('실패 (통과 '+checks.length+'개 뒤):',e);process.exit(1)});
