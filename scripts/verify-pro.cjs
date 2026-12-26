/* 전문가용 화면 시험 (verify.cjs와 같은 jsdom 준비) */
const vm=require('vm');const fs=require('fs');const assert=require('assert/strict');const {JSDOM}=require('jsdom');const {createCanvas}=require('@napi-rs/canvas');
const html=fs.readFileSync('dist/index.html','utf8').replace(/<script[\s\S]*?<\/script>/g,'');
const dom=new JSDOM(html,{url:'http://127.0.0.1:18763/',runScripts:'outside-only'});const w=dom.window;const context=dom.getInternalVMContext();const canvases=new WeakMap();const proto=w.HTMLCanvasElement.prototype;const wd=Object.getOwnPropertyDescriptor(proto,'width'),hd=Object.getOwnPropertyDescriptor(proto,'height');
Object.defineProperty(proto,'width',{get(){return wd.get.call(this)},set(v){wd.set.call(this,v);if(canvases.has(this))canvases.get(this).width=v}});Object.defineProperty(proto,'height',{get(){return hd.get.call(this)},set(v){hd.set.call(this,v);if(canvases.has(this))canvases.get(this).height=v}});
proto.getContext=function(){if(!canvases.has(this))canvases.set(this,createCanvas(this.width,this.height));return canvases.get(this).getContext('2d')};proto.toDataURL=function(){return canvases.get(this).toDataURL('image/png')};w.structuredClone=structuredClone;w.confirm=()=>true;w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};
for(const file of ['vendor/bwip-js-min.js','vendor/xlsx.full.min.js','vendor/lucide.min.js','data.js','engine.js','rules.js','app.js','flow.js','pro.js','dialogs.js','extra.js'])vm.runInContext(fs.readFileSync('dist/'+file,'utf8'),context);
w.TextDecoder=TextDecoder;
const ev=s=>vm.runInContext(s,context);const checks=[];
async function test(name,fn){await fn();checks.push(name)}
const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)];
const change=(el,value)=>{assert(el,'입력 칸이 없습니다');if(value!==undefined){if(el.type==='checkbox')el.checked=value;else el.value=value}el.dispatchEvent(new w.Event('change',{bubbles:true}))};
const fire=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const click=s=>{const el=$(s);assert(el,'단추 없음: '+s);fire(el)};
const top=s=>ev('winStack.at(-1).el').querySelector(s);
const press=s=>{const el=top(s);assert(el,'창 단추 없음: '+s);assert(!el.disabled,'잠긴 단추: '+s);fire(el)};
const closeAll=()=>ev('while(winStack.length)winStack.at(-1).close(false)');
const printed=()=>{const f=$$('iframe').at(-1);f.contentWindow.print=()=>{};f.contentWindow.focus=()=>{};return f.contentDocument};
(async()=>{
await test('X 치수는 점 수로 반올림하고 인쇄 결과에도 같은 폭·여백',()=>{
  ev('doc=makeTemplate("blank");doc.paper.dpi=300;doc.paper.w=60;doc.items=[item("barcode",2,2,50,20,"880123456789",{bcid:"ean13",xdim:.33,checkDigit:"auto"})]');
  const a=ev('codeLayout(doc.items[0],"880123456789")');assert.equal(a.dots,4);assert.equal(a.x.toFixed(3),'0.339');assert.equal(a.bars.toFixed(1),'32.2');assert.equal(a.total.toFixed(1),'38.3');
  ev('doPrint([{row:{},index:0}],1)');const code=printed().querySelector('.code');assert.equal(Number(code.getAttribute('data-module')).toFixed(3),'0.339');
  assert.equal(ev('doc.paper.dpi=203;codeLayout(doc.items[0],"880123456789").dots'),3);assert.equal(ev('defaults.dpi'),203)});
await test('개체보다 넓으면 규격 미달로 알리고 줄이지 않으며 인쇄를 잠금',()=>{
  ev('doc.items[0].w=20;pv=null;preparePrint()');assert.match(ev('codeLayout(doc.items[0],"880123456789").error'),/규격 미달/);assert.equal(ev('inspect().locked'),true);
  ev('actions.print()');assert.equal(top('#dlgPrint').disabled,true);closeAll()});
await test('xlsx 열기 → 필드 연결 → 레코드 넘기기 → 오류 행 빼기 → 매수 → 인쇄 결과',async()=>{
  ev('doc=makeTemplate("product");pv=null;renderAll();actions.dbwizard()');
  press('[data-page="2"]');
  const bytes=ev(`(()=>{const b=XLSX.utils.book_new();XLSX.utils.book_append_sheet(b,XLSX.utils.aoa_to_sheet([['상품명','바코드','수량','가격'],['가 상품','8801234567893','2','1,000'],['나 상품','123','1','2,000'],['다 상품','8809876543213','3','3,000']]),'목록');return XLSX.write(b,{type:'array',bookType:'xlsx'})})()`);
  const input=top('#wizardFile');Object.defineProperty(input,'files',{value:[{name:'상품.xlsx',size:bytes.byteLength,arrayBuffer:async()=>bytes}]});change(input);await new Promise(r=>setTimeout(r,20));
  press('[data-win="next"]');press('[data-win="next"]');press('[data-win="next"]');change(top('[data-k="layout"]'),'auto');press('[data-win="ok"]');
  assert.equal(ev('doc.rows.length'),3);assert.equal(ev('doc.map["수량"]'),'수량');assert.equal(ev('doc.db.file'),'상품.xlsx');
  ev('doc.items.find(i=>i.type==="barcode").bcid="ean13";renderAll()');
  click('#records [data-record="next"]');assert.equal($('#recordNo').value,'2');assert.equal(ev('resolve("{{상품명}}")'),'나 상품');
  assert.match($('#records [data-record="bad"]').textContent,/오류 행 1/);
  ev('pv=null;actions.print()');assert.equal(top('#dlgPrint').disabled,true);assert.match(top('.error-bar').textContent,/2행/);
  press('[data-win="dropRow"]');assert.match(top('#dlgPrint').textContent,/^5장/);assert.equal(top('#dlgPrint').disabled,false);
  press('#dlgPrint');const out=printed();assert.equal(out.querySelectorAll('.roll').length,5);assert.equal((out.body.textContent.match(/가 상품/g)||[]).length,2);assert.equal(out.body.textContent.includes('나 상품'),false);assert.equal(ev('winStack.length'),0)});
await test('「해당 행으로」는 창을 닫고 그 레코드를 보여 줌',()=>{
  ev('doc.checked=[0,1,2];pv=null;actions.print()');press('[data-win="goRow"]');assert.equal(ev('winStack.length'),0);assert.equal(ev('rowIndex'),1)});
await test('일련번호는 데이터 행 없이 번호당 N장, 인쇄 확인 뒤에만 다음 번호 저장',()=>{
  ev('doc=makeTemplate("blank");rowIndex=0;doc.items=[item("text",2,2,50,10,"{{일련번호}}")];doc.serial={prefix:"T-",start:1,step:1,digits:3,count:3,per:2,perLabel:true};pv=null;renderAll();actions.print()');
  assert.equal(top('[data-k="perNumber"]').value,'2');press('#dlgPrint');
  const labels=[...printed().querySelectorAll('.label text')].map(t=>t.textContent.trim());assert.deepEqual(labels,['T-001','T-001','T-002','T-002','T-003','T-003']);assert.equal(ev('doc.rows.length'),0);
  press('[data-win="cancel"]');assert.equal(ev('doc.serial.start'),1,'확인 전에는 번호 유지');
  ev('pv=null;actions.print()');press('#dlgPrint');printed();press('[data-win="all"]');assert.equal(ev('doc.serial.start'),4);assert.equal(ev('doc.serial.last'),3)});
await test('취소·Esc는 열기 전 값 복원, 확인은 되돌리기 1단계',()=>{
  ev('doc=makeTemplate("product");history=[];future=[];renderAll();select([doc.items[0].id])');const before=ev('snapshot()');
  ev('actions.props()');press('[data-page="pos"]');change(top('[data-k="w"]'),'33');assert.equal(ev('doc.items[0].w'),33);press('.win-foot [data-win="cancel"]');assert.equal(ev('snapshot()'),before);assert.equal(ev('history.length'),0);
  ev('actions.props()');press('[data-page="pos"]');change(top('[data-k="w"]'),'34');ev('winStack.at(-1).el').dispatchEvent(new w.Event('cancel',{cancelable:true}));assert.equal(ev('winStack.length'),0);assert.equal(ev('snapshot()'),before);
  ev('actions.props()');press('[data-page="pos"]');change(top('[data-k="w"]'),'35');change(top('[data-k="h"]'),'9');press('[data-win="ok"]');assert.equal(ev('history.length'),1);ev('actions.undo()');assert.equal(ev('snapshot()'),before);ev('actions.redo()');assert.equal(ev('doc.items[0].w'),35)});
await test('겹친 창은 위 창만 닫히고 아래 창 값은 유지',()=>{
  ev('select([doc.items[0].id]);actions.props()');press('[data-page="pos"]');change(top('[data-k="w"]'),'30');ev('actions.serialSetup()');change(top('[data-k="start"]'),'77');assert.equal(ev('winStack.length'),2);press('.win-foot [data-win="cancel"]');assert.equal(ev('winStack.length'),1);assert.equal(ev('doc.items[0].w'),30);assert.equal(ev('doc.serial.start'),1);closeAll()});
await test('데이터 원본 여러 조각을 이어 붙임',()=>{
  ev('select([doc.items[0].id]);actions.source()');press('[data-win="add"]');change(top('[data-kind="1"]'),'date');change(top('[data-date="1"][data-part="days"]'),'180');press('[data-win="ok"]');assert.match(ev('doc.items[0].content'),/^\{\{상품명\}\}.*\{\{오늘\+180\|yyyy-MM-dd\}\}$/);assert.equal(ev('resolve(doc.items[0].content).includes("{{")'),false)});
await test('페이지 설정·새 라벨 마법사·점검·단축키 창',()=>{
  ev('actions.pagesetup()');press('[data-w="40"][data-h="30"]');press('[data-win="ok"]');assert.equal(ev('doc.paper.w'),40);ev('actions.undo()');assert.equal(ev('doc.paper.w'),60);
  ev('actions.new()');press('[data-page="3"]');press('[data-w="50"][data-h="30"]');press('[data-win="finish"]');assert.equal(ev('doc.paper.w'),50);assert.equal(ev('doc.items.length'),0);
  ev('actions.check()');assert.match(top('.win-main').textContent,/출력할 개체가 없습니다/);closeAll();ev('actions.keys()');closeAll()});
await test('옛 .lpos(1.1)는 그대로 열리고 늘림 방식 바코드 유지',async()=>{
  const old={version:1,name:'옛 파일',paper:{w:60,h:40,radius:1.5,color:'#ffffff',mode:'roll',dpi:300,safe:2,gapX:2,gapY:2,marginX:10,marginY:10,offsetX:0,offsetY:0},items:[{id:'a',type:'barcode',x:4,y:8,w:50,h:18,content:'{{바코드}}',fontSize:11,font:'Arial',color:'#111111',fill:'none',stroke:.3,rotation:0,bold:false,italic:false,underline:false,align:'left',bcid:'code128',showText:true,locked:false,hidden:false}],rows:[{'바코드':'ABC123'}],checked:[0],serial:{prefix:'LP-',start:1,step:1,digits:6,count:20}};
  const input=$('#fileProject');Object.defineProperty(input,'files',{value:[{size:1000,text:async()=>JSON.stringify(old)}],configurable:true});await input.onchange({target:input});
  assert.equal(ev('doc.name'),'옛 파일');assert.equal(ev('doc.paper.dpi'),300);assert.equal(ev('doc.items[0].xdim'),undefined);assert.equal($$('#board image').length,1)});
await test('없는 기능은 흐리게 표시, 켜진 메뉴는 모두 동작 연결',()=>{
  const broken=ev(`Object.values(MENUS).flat().filter(m=>m&&!m[4]&&!actions[m[1]]).map(m=>m[0])`);assert.equal(broken.length,0,broken.join());
  for(const b of $$('#menus button[disabled]'))assert.match(b.textContent,/준비 중|PC판|나중/);assert.equal($$('#menus .menu').length,9)});
await test('화면 파일에 외부 접속 없음',()=>{for(const f of ['index.html','pro.css','pro.js','dialogs.js','engine.js','app.js','flow.js','data.js','stage1.css','style.css'])assert.equal(/(src|href)=["']https?:|fetch\(\s*["'`]https?:|url\(\s*["']?https?:/.test(fs.readFileSync('dist/'+f,'utf8')),false,f)});
console.log(JSON.stringify({passed:checks.length,checks},null,2));setTimeout(()=>dom.window.close(),10);
})().catch(e=>{console.error('실패 (통과 '+checks.length+'개 뒤):',e);process.exit(1)});
