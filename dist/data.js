'use strict';
/* 엑셀·CSV 읽기와 열 자동 연결. 화면과 무관한 부분(웹·PC판 공용). 파일은 기기 안에서만 처리한다. */
const LabelData=(()=>{
  const MAX_ROWS=1000,MAX_COLS=100;
  const ROLES=['상품명','바코드','수량','가격'];
  function plainNumber(v){
    if(Number.isInteger(v))return Math.abs(v)<1e21?BigInt(v).toString():String(v);
    const s=String(Number(v.toPrecision(15)));
    if(!/e-/i.test(s))return s;
    return v.toFixed(20).replace(/0+$/,'').replace(/\.$/,'');
  }
  const pad=n=>String(n).padStart(2,'0');
  function dateText(serial,format,date1904){
    const d=XLSX.SSF.parse_date_code(serial,{date1904});
    if(!d)return null;
    const builtin=/^(m\/d\/yy|m\/d\/yyyy|m\/d\/yy h:mm|d-mmm-yy|yyyy-mm-dd)$/i.test(format);
    if(!builtin){
      try{return XLSX.SSF.format(format,serial,{date1904})}catch{}
    }
    const day=`${d.y}-${pad(d.m)}-${pad(d.d)}`;
    return d.H||d.M?`${day} ${pad(d.H)}:${pad(d.M)}`:day;
  }
  function cellText(cell,date1904,warn){
    if(!cell||cell.t==='z')return '';
    if(cell.t==='e'){warn('엑셀 오류 값(#N/A 등)');return ''}
    if(cell.t==='b')return cell.v?'TRUE':'FALSE';
    if(cell.t==='s'||cell.t==='str')return String(cell.v??'');
    if(cell.t!=='n')return String(cell.w??cell.v??'');
    const v=Number(cell.v);
    // 한국어 엑셀의 지역 날짜 서식(번호 27~36, 50~58)은 서식 글자가 없고 m/d/yy 모양으로만 읽힌다.
    const format=String(cell.z??(/^\d{1,2}\/\d{1,2}\/\d{2}$/.test(cell.w||'')?'m/d/yy':'General'));
    if(format!=='General'&&format!=='@'&&XLSX.SSF.is_date(format)){const t=dateText(v,format,date1904);if(t!=null)return t.trim()}
    if(Math.abs(v)>=1e15)warn('16자리 이상 숫자는 엑셀에서 이미 끝자리가 바뀌었을 수 있습니다');
    if(format==='General'||format==='@')return plainNumber(v);
    let shown;
    try{shown=XLSX.SSF.format(format,v,{date1904}).trim()}catch{shown=cell.w}
    if(shown==null||/\dE[+-]?\d/i.test(shown)||/^#+$/.test(shown))return plainNumber(v);
    return shown;
  }
  function sheetGrid(ws,date1904){
    const cells=[],warnings=[];let maxR=-1,maxC=-1;
    for(const key of Object.keys(ws)){
      if(key[0]==='!')continue;
      const {r,c}=XLSX.utils.decode_cell(key),cell=ws[key];
      const text=cellText(cell,date1904,message=>warnings.push({r,c,message}));
      if(cell.f&&cell.v===undefined)warnings.push({r,c,message:'계산 결과가 저장되지 않은 수식'});
      if(text==='')continue;
      cells.push([r,c,text]);if(r>maxR)maxR=r;if(c>maxC)maxC=c;
    }
    if(maxC>=MAX_COLS)throw Error(`열은 최대 ${MAX_COLS}개까지 가져올 수 있습니다.`);
    if(maxR>20000)throw Error('줄이 너무 많습니다. 1,000줄씩 나눠 주세요.');
    const grid=Array.from({length:maxR+1},()=>Array(maxC+1).fill(''));
    for(const [r,c,t] of cells)grid[r][c]=t;
    const hiddenRows=new Set();(ws['!rows']||[]).forEach((row,i)=>{if(row&&row.hidden&&grid[i]?.some(Boolean))hiddenRows.add(i)});
    return {grid,warnings,hidden:hiddenRows.size,hiddenRows};
  }
  function decodeText(buffer){
    const b=new Uint8Array(buffer);
    if(b[0]===0xFF&&b[1]===0xFE)return new TextDecoder('utf-16le').decode(b.subarray(2));
    if(b[0]===0xFE&&b[1]===0xFF)return new TextDecoder('utf-16be').decode(b.subarray(2));
    try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('euc-kr').decode(b)}
  }
  // CSV는 모든 칸을 글자 그대로 읽는다(앞자리 0, 긴 숫자 보존).
  function parseDelimited(text,delimiter){
    text=text.replace(/^\uFEFF/,'');
    if(!delimiter){
      const first=text.split(/\r?\n/,1)[0].replace(/"[^"]*"/g,'');
      delimiter=['\t',',',';'].map(d=>[d,first.split(d).length]).sort((a,b)=>b[1]-a[1])[0][0];
    }
    const rows=[];let row=[],field='',quoted=false;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(quoted){
        if(ch==='"'){if(text[i+1]==='"'){field+='"';i++}else quoted=false}else field+=ch;
      }else if(ch==='"'&&(field===''||field==='='))quoted=true;
      else if(ch===delimiter){row.push(field);field=''}
      else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field=''}
      else field+=ch;
    }
    if(field!==''||row.length){row.push(field);rows.push(row)}
    // 엑셀의 ="00123" 표기
    return rows.map(r=>r.map(v=>v.startsWith('=')&&/^=\d[\d-]*$/.test(v)?v.slice(1):v));
  }
  const brokenNumber=v=>/^\d(\.\d+)?E\+\d+$/i.test(v);
  function readFile(name,buffer){
    if(buffer.byteLength>10000000)throw Error('데이터 파일은 10MB 이하로 가져오세요.');
    if(/\.(csv|tsv|txt)$/i.test(name)){
      const grid=parseDelimited(decodeText(buffer),/\.tsv$/i.test(name)?'\t':undefined);
      return {name,sheets:[{name:name.replace(/\.[^.]+$/,''),grid,warnings:[],hidden:0}]};
    }
    const wb=XLSX.read(buffer,{type:'array',cellNF:true,cellDates:false,cellStyles:true,raw:true});
    const date1904=!!wb.Workbook?.WBProps?.date1904;
    return {name,sheets:wb.SheetNames.map((sheet,i)=>{
      let cache;
      return {name:sheet,hiddenSheet:!!wb.Workbook?.Sheets?.[i]?.Hidden,get data(){return cache||(cache=sheetGrid(wb.Sheets[sheet],date1904))},get grid(){return this.data.grid},get warnings(){return this.data.warnings},get hidden(){return this.data.hidden},get hiddenRows(){return this.data.hiddenRows}};
    })};
  }
  const filled=row=>row.filter(v=>String(v).trim()).length;
  /* 제목 줄: 앞 15줄 가운데 칸이 가장 많이 채워진 첫 줄 */
  function guessHeaderRow(grid){
    const head=grid.slice(0,15),most=Math.max(0,...head.map(filled));
    const i=head.findIndex(r=>filled(r)>=Math.max(1,Math.ceil(most*.7)));
    return Math.max(0,i);
  }
  function toRows(sheet,headerRow,options={}){
    const grid=sheet.grid,head=grid[headerRow]||[];
    const body=grid.slice(headerRow+1);
    const width=Math.max(head.length,...body.map(r=>r.length),0);
    if(width>MAX_COLS)throw Error(`열은 최대 ${MAX_COLS}개까지 가져올 수 있습니다.`);
    const header=[],used=new Set(),columns=[];
    for(let c=0;c<width;c++){
      let title=String(head[c]??'').replace(/[{}]/g,'').replace(/\s+/g,' ').trim();
      if(!title&&!body.some(r=>String(r[c]??'').trim()))continue;
      title=title||`${XLSX.utils.encode_col(c)}열`;
      let unique=title,n=2;while(used.has(unique))unique=`${title} (${n++})`;
      used.add(unique);header.push(unique);columns.push(c);
    }
    const rows=[],rowNumbers=[],warnings=[];
    body.forEach((r,i)=>{
      if(options.skipHidden&&sheet.hiddenRows?.has(headerRow+1+i))return;
      if(!columns.some(c=>String(r[c]??'').trim()))return;
      rowNumbers.push(headerRow+i+2);
      rows.push(Object.fromEntries(columns.map((c,k)=>[header[k],String(r[c]??'')])));
    });
    if(!header.length||!rows.length)throw Error('첫 줄 제목과 한 줄 이상의 내용이 필요합니다.');
    if(rows.length>MAX_ROWS)throw Error(`한 번에 1,000줄까지 가져올 수 있습니다(지금 ${rows.length.toLocaleString()}줄). 파일을 나눠 주세요.`);
    for(const w of sheet.warnings){const k=columns.indexOf(w.c);if(w.r>headerRow&&k>=0)warnings.push(`${w.r+1}행 ${header[k]}: ${w.message}`)}
    rows.forEach((row,i)=>{for(const k of header)if(brokenNumber(row[k]))warnings.push(`${rowNumbers[i]}행 ${k}: 숫자가 ${row[k]} 모양으로 이미 깨져 있습니다. 원본 엑셀을 가져오세요.`)});
    return {header,rows,rowNumbers,warnings};
  }
  function eanValid(s){
    if(!/^(\d{8}|\d{13})$/.test(s))return false;
    let sum=0;for(let i=s.length-2,w=3;i>=0;i--,w=4-w)sum+=Number(s[i])*w;
    return (10-sum%10)%10===Number(s.at(-1));
  }
  const WORDS={
    '상품명':[/^(상품명|품명|제품명|품목명|상품 ?이름|제품 ?이름|name|title|product ?name|item ?name)$/i,/상품명|품명|제품명|품목|노출상품|이름|product|item|name/i],
    '바코드':[/^(바코드|바코드 ?번호|상품 ?바코드|barcode|ean|ean13|upc|gtin|jan)$/i,/바코드|barcode|ean|upc|gtin|sku|상품코드|상품 ?번호|품번|코드/i],
    '수량':[/^(수량|출력 ?수량|인쇄 ?수량|라벨 ?수량|매수|장수|qty|quantity|count)$/i,/수량|매수|장수|개수|qty|quantity/i],
    '가격':[/^(가격|판매가|판매 ?가격|소비자가|price)$/i,/가격|판매가|단가|price/i],
  };
  function score(role,title,values){
    const name=WORDS[role][0].test(title)?60:WORDS[role][1].test(title)?35:0;
    const some=values.filter(v=>v.trim()!=='');
    const rate=test=>some.length?some.filter(test).length/some.length:0;
    let value=0;
    if(role==='바코드'){
      value=rate(v=>eanValid(v))*40+rate(v=>/^\d{8,14}$/.test(v))*20+rate(v=>/^[A-Za-z0-9._-]{4,30}$/.test(v)&&/\d/.test(v))*5;
      if(!name&&value<35)return {total:0};
    }else if(role==='상품명'){
      const distinct=new Set(some).size/(some.length||1),length=some.reduce((s,v)=>s+v.length,0)/(some.length||1);
      value=rate(v=>/[가-힣A-Za-z]/.test(v))*20+distinct*5+Math.min(length,20)/2;
      if(rate(v=>/[가-힣A-Za-z]/.test(v))<.5&&!name)return {total:0};
    }else if(role==='수량'){
      // 수량은 제목이 맞을 때만 연결한다(잘못 연결하면 라벨이 수백 장 나온다).
      if(!name)return {total:0};
      value=rate(v=>/^\d{1,4}$/.test(v)&&Number(v)<=1000)*40;
    }else{
      if(!name)return {total:0};
      value=rate(v=>/^[\d,]+\s*원?$/.test(v))*40;
    }
    return {total:name+value,name,value};
  }
  function guess(header,rows){
    const sample=rows.slice(0,300),result={},taken=new Set();
    for(const role of ['바코드','수량','가격','상품명']){
      const ranked=header.filter(h=>!taken.has(h)).map(h=>({col:h,...score(role,h,sample.map(r=>r[h]))})).filter(x=>x.total>=20).sort((a,b)=>b.total-a.total);
      const best=ranked[0];
      if(!best){result[role]={col:'',sure:false};continue}
      const need={'바코드':20,'수량':36,'가격':30,'상품명':10}[role];
      const close=ranked[1]&&best.total-ranked[1].total<15;
      result[role]={col:best.col,sure:!close&&best.name>0&&best.value>=need};
      taken.add(best.col);
    }
    return result;
  }
  /* 바코드 값 모양을 보고 종류를 고른다. 13자리가 대부분이면 EAN-13으로 두어 끝자리 오류를 잡는다. */
  function barcodeType(values){
    const some=values.filter(v=>v!=='');
    if(!some.length)return 'code128';
    const share=test=>some.filter(test).length/some.length;
    for(const [n,type] of [[13,'ean13'],[8,'ean8']]){
      const re=new RegExp(`^\\d{${n}}$`);
      if(share(v=>re.test(v))>=.8&&share(eanValid)>=.5)return type;
    }
    return 'code128';
  }
  return {ROLES,readFile,parseDelimited,decodeText,guessHeaderRow,toRows,guess,eanValid,barcodeType,plainNumber,brokenNumber};
})();
