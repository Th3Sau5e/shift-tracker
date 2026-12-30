// Reads a holiday list on this device: file -> text -> dates. Nothing is sent anywhere.
const Reader=(()=>{
const base=new URL('lib/',document.baseURI).href,loaded={};
const script=f=>loaded[f]??=new Promise((ok,no)=>{const s=document.createElement('script');s.src=base+f;s.onload=ok;s.onerror=()=>{delete loaded[f];no(new Error('load'))};document.head.append(s)});

// ---- photos: text recognition with Tesseract
let ocr,report=()=>{};
const lang=async code=>{const r=await fetch(base+code+'.txt');if(!r.ok)throw new Error('load');const b=atob((await r.text()).trim());return{code,data:Uint8Array.from(b,c=>c.charCodeAt(0))}};
const engine=()=>ocr??=(async()=>{report('Getting the text reader ready. This takes longer the first time.');await script('tesseract.min.js');const langs=await Promise.all([lang('spa'),lang('eng')]);
  // lib/tesseract-worker.js has one fix: languages given as data are started by their code, not their bytes.
  return new Promise((ok,no)=>Tesseract.createWorker(langs,1,{workerBlobURL:false,errorHandler:e=>no(new Error('load',{cause:e})),workerPath:base+'tesseract-worker.js',corePath:base+'tesseract-core.js',cacheMethod:'none',logger:m=>{if(m.status==='recognizing text')report('Reading the picture, '+Math.round(m.progress*100)+'%')}}).then(ok,no))})().catch(e=>{ocr=null;throw e});
const readCanvas=async c=>{const w=await engine(),{data}=await w.recognize(c);return data.text};
const paint=(w,h,draw)=>{const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);draw(x,c);return c};
const photo=async file=>{const u=URL.createObjectURL(file);try{const i=new Image();i.src=u;await i.decode();const big=Math.max(i.naturalWidth,i.naturalHeight),k=Math.min(3,Math.max(1600,Math.min(2600,big))/big);return readCanvas(paint(i.naturalWidth*k,i.naturalHeight*k,(x,c)=>x.drawImage(i,0,0,c.width,c.height)))}catch(e){if(e.name==='EncodingError')throw new Error('type');throw e}finally{URL.revokeObjectURL(u)}};

// ---- PDF: its own text, or text recognition for scanned pages
const pdf=async file=>{report('Reading the PDF');await script('pdf.min.js');pdfjsLib.GlobalWorkerOptions.workerSrc=base+'pdf-worker.js';
  const doc=await pdfjsLib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise,out=[];
  for(let n=1;n<=Math.min(doc.numPages,20);n++){const page=await doc.getPage(n),items=(await page.getTextContent()).items.filter(i=>i.str.trim());
    if(items.reduce((a,i)=>a+i.str.length,0)<20){const v=page.getViewport({scale:Math.min(3,2200/page.getViewport({scale:1}).width)}),c=paint(v.width,v.height,()=>{});await page.render({canvasContext:c.getContext('2d'),viewport:v}).promise;out.push(await readCanvas(c));continue}
    const rows=[];for(const i of items){const y=i.transform[5],x=i.transform[4],r=rows.find(r=>Math.abs(r.y-y)<4);r?r.c.push([x,i.str]):rows.push({y,c:[[x,i.str]]})}
    out.push(rows.sort((a,b)=>b.y-a.y).map(r=>r.c.sort((a,b)=>a[0]-b[0]).map(c=>c[1]).join(' ')).join('\n'))}
  await doc.destroy();return out.join('\n')};

const plain=html=>{const d=new DOMParser().parseFromString(html.replace(/<\/(td|th)>/gi,' $&').replace(/<\/(tr|p|li|h\d|div)>|<br\s*\/?>/gi,'\n$&'),'text/html');d.querySelectorAll('script,style').forEach(e=>e.remove());return d.body.textContent};
const word=async file=>{await script('jszip.min.js');const z=await JSZip.loadAsync(file),f=z.file('word/document.xml');if(!f)throw new Error('type');
  const x=new DOMParser().parseFromString(await f.async('string'),'text/xml'),W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',t=e=>[...e.getElementsByTagNameNS(W,'t')].map(n=>n.textContent).join(''),out=[];
  const walk=e=>{for(const k of e.children){if(k.localName==='tr')out.push([...k.getElementsByTagNameNS(W,'tc')].map(t).join(' '));else if(k.localName==='p')out.push(t(k));else walk(k)}};walk(x.documentElement);return out.join('\n')};
const ics=s=>s.replace(/\r?\n[ \t]/g,'').split('BEGIN:VEVENT').slice(1).map(e=>{const d=/DTSTART[^:\n]*:(\d{4})(\d\d)(\d\d)/.exec(e),n=/SUMMARY[^:\n]*:(.*)/.exec(e);return d?`${d[1]}-${d[2]}-${d[3]} ${n?n[1].replace(/\\([,;])/g,'$1').trim():''}`:''}).join('\n');
const read=async(file,onReport)=>{report=onReport;const n=file.name.toLowerCase(),t=file.type;
  if(file.size>40e6)throw new Error('big');
  if(t==='application/pdf'||n.endsWith('.pdf'))return pdf(file);
  if(t.startsWith('image/')||/\.(jpe?g|png|webp|gif|heic|heif)$/.test(n))return photo(file);
  if(n.endsWith('.docx'))return word(file);
  if(n.endsWith('.ics'))return ics(await file.text());
  if(/\.html?$/.test(n))return plain(await file.text());
  if(t.startsWith('text/')||/\.(txt|csv|md)$/.test(n))return file.text();
  throw new Error('type')};

// ---- text -> holidays, in English or Spanish
const flat=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const MON={jan:0,january:0,ene:0,enero:0,feb:1,february:1,febrero:1,mar:2,march:2,marzo:2,apr:3,april:3,abr:3,abril:3,may:4,mayo:4,jun:5,june:5,junio:5,jul:6,july:6,julio:6,aug:7,august:7,ago:7,agosto:7,sep:8,sept:8,september:8,septiembre:8,setiembre:8,oct:9,october:9,octubre:9,nov:10,november:10,noviembre:10,dec:11,december:11,dic:11,diciembre:11};
const WD={sunday:0,sun:0,domingo:0,monday:1,mon:1,lunes:1,tuesday:2,tue:2,tues:2,martes:2,wednesday:3,wed:3,miercoles:3,thursday:4,thu:4,thur:4,thurs:4,jueves:4,friday:5,fri:5,viernes:5,saturday:6,sat:6,sabado:6};
const alt=o=>Object.keys(o).sort((a,b)=>b.length-a.length).join('|');
const M=`(${alt(MON)})\\b\\.?`,Y=`(?:,?\\s*(?:de\\s+|del\\s+)?((?:19|20)\\d\\d)\\b)?`,D='(\\d{1,2})(?:st|nd|rd|th|ro|°|º)?(?!\\d)',TO='\\s*(-|–|—|to|through|thru|al?|hasta|and|&|y)\\s*';
// OCR and tables may put the weekday inside a range, as in "Thursday, Nov 25 - Friday, Nov 26".
const W=`(?:(?:${alt(WD)})\\b\\.?,?\\s*)?`;
const FORMS=[
 [new RegExp(`\\b((?:19|20)\\d\\d)-(\\d\\d)-(\\d\\d)\\b`),m=>({y:+m[1],a:[+m[2]-1,+m[3]]})],
 [new RegExp(`\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d\\d))?\\b(?:${TO}(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d\\d))?\\b)?`),m=>({y:yr(m[3]??m[7]),a:[m[1]-1,+m[2]],j:m[4],b:m[5]&&[m[5]-1,+m[6]]})],
 [new RegExp(`\\b${M}\\s*${D}${Y}${TO}${W}${M}\\s*${D}${Y}`),m=>({y:yr(m[3]),y2:yr(m[7]),a:[MON[m[1]],+m[2]],j:m[4],b:[MON[m[5]],+m[6]]})],
 [new RegExp(`\\b${D}\\s*(?:de\\s+)?${M}${Y}${TO}${W}${D}\\s*(?:de\\s+)?${M}${Y}`),m=>({y:yr(m[3]),y2:yr(m[7]),a:[MON[m[2]],+m[1]],j:m[4],b:[MON[m[6]],+m[5]]})],
 [new RegExp(`\\b${M}\\s*${D}(?:${TO}${W}${D})?${Y}`),m=>({y:yr(m[5]),a:[MON[m[1]],+m[2]],j:m[3],b:m[4]&&[MON[m[1]],+m[4]]})],
 [new RegExp(`\\b${D}(?:${TO}${W}${D})?\\s*(?:de\\s+)?${M}${Y}`),m=>({y:yr(m[5]),a:[MON[m[4]],+m[1]],j:m[2],b:m[3]&&[MON[m[4]],+m[3]]})]];
function yr(v){return v?(+v<100?2000+ +v:+v):undefined}
const DAYS=[31,29,31,30,31,30,31,31,30,31,30,31],ok=a=>a&&a[0]>=0&&a[0]<12&&a[1]>0&&a[1]<=DAYS[a[0]];
const NOT=/\b(updated?|revised|revision|effective|approved|aprobado|rev|page|pagina|printed|class(?:es)?|clases|semester|semestre|trimestre|exams?|examen(?:es)?|finals|matricula|registration|deadline|fecha limite|grades|notas|commencement|graduacion|payday|payroll|nomina)\b/;
const parse=(text,today=new Date())=>{
  const t0=new Date(today.getFullYear(),today.getMonth(),today.getDate()),lines=text.split(/\r?\n/).map(l=>l.replace(/[|_•·*]+/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
  let head=[],past=0;const rows=[];
  lines.forEach((raw,i)=>{const nfc=raw.normalize('NFC'),low=[...nfc].map(c=>{const f=flat(c);return f.length===1?f:c==='’'?"'":f[0]??' '}).join('');let hit;
    for(const[re,f]of FORMS){const m=re.exec(low);if(m){const h=f(m);if(ok(h.a)&&(!h.b||ok(h.b))){hit={...h,at:[m.index,m.index+m[0].length]};break}}}
    const years=(low.match(/\b20\d\d\b/g)??[]).map(Number),pair=/\b(20\d\d)\s*[-–/]\s*(\d\d)\b(?!\d|\s*[-–/]\s*\d)/.exec(low);if(!hit&&years.length)head=pair&&+pair[2]===(+pair[1]+1)%100?[+pair[1],+pair[1]+1]:years.slice(0,2);
    if(!hit){rows.push({text:nfc});return}
    const wd=new RegExp(`\\b(${alt(WD)})\\b\\.?`,'g');let rest=[...nfc],chars=[...low];for(let k=hit.at[0];k<hit.at[1];k++)rest[k]=' ';
    const days=[...chars.join('').matchAll(wd)].map(m=>{const first=m.index<hit.at[0]||m.index>=hit.at[1];return first?[m.index,m[0].length,WD[m[1]]]:null}).filter(Boolean);
    // A weekday next to the date belongs to it. One inside a name, such as Good Friday, stays.
    let day;const near=days.filter(([p,n])=>/^[\s,.()\-–—:]*$/.test(p<hit.at[0]?low.slice(p+n,hit.at[0]):low.slice(hit.at[1],p))&&!/\b(good|black|easter|cyber|holy|palm|ash)\s*$/.test(low.slice(0,p)));
    for(const[p,n,w]of near){day??=w;for(let k=p;k<p+n;k++)rest[k]=' '}
    const name=rest.join('').replace(/\(\s*[,.\-–]*\s*\)/g,' ').replace(/\s+/g,' ').replace(/(?:\s*[,;:\-–—]\s*){2,}/g,' ').replace(/^[\s,;:.\-–—()\d]+(?=\D)|[\s,;:\-–—(]+$/g,'').trim();
    rows.push({hit,day,name:/[a-z]{3}/i.test(flat(name))?name:'',text:nfc,low,head:[...head]})});
  // Dates alone on a line take their name from the line after or before, whichever this list uses.
  const bare=rows.map((r,i)=>r.hit&&!r.name?i:-1).filter(i=>i>=0),free=i=>rows[i]&&!rows[i].hit&&/[a-z]{3}/i.test(flat(rows[i].text)),aft=bare.filter(i=>free(i+1)).length,bef=bare.filter(i=>free(i-1)).length;
  const step=aft>bef||aft===bef&&bare.length&&!free(bare[0]-1)?1:-1;for(const i of bare)if(free(i+step))rows[i].name=rows[i+step].text;
  const seen=new Map();
  for(const r of rows)if(r.hit){const h=r.hit,mk=(y,a)=>new Date(y,a[0],a[1]),years=h.y?[h.y]:h.y2?[h.b[0]<h.a[0]?h.y2-1:h.y2]:r.head.length>1?[h.a[0]>=6?r.head[0]:r.head[1]]:r.head.length?[r.head[0]]:[t0.getFullYear(),t0.getFullYear()+1];
    let pick=years[0];if(years.length>1)pick=years.find(y=>mk(y,h.a)>=t0&&(r.day==null||mk(y,h.a).getDay()===r.day))??years.find(y=>mk(y,h.a)>=t0)??years[1];
    const from=mk(pick,h.a);if(from.getMonth()!==h.a[0])continue;let days=[from];
    if(h.b){let to=mk(h.y2??pick,h.b);if(to<from)to=mk(pick+1,h.b);const n=Math.round((to-from)/864e5);if(/^(and|&|y)$/.test(h.j))days=[from,to];else if(n>0&&n<=45)days=Array.from({length:n+1},(_,i)=>new Date(from.getFullYear(),from.getMonth(),from.getDate()+i))}
    for(const d of days){if(d<t0){past++;continue}const k=+d,name=(r.name||'Holiday').slice(0,60),on=!NOT.test(flat(r.low)),o=seen.get(k);if(!o||(o.name==='Holiday'&&name!=='Holiday')||(!o.on&&on))seen.set(k,{d,name,on,odd:r.day!=null&&days.length===1&&d.getDay()!==r.day})}}
  return{found:[...seen.values()].sort((a,b)=>a.d-b.d),past}};
return{read,parse};
})();
