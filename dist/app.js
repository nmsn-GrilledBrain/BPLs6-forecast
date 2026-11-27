'use strict';
const fixtures = window.BPL_FIXTURES;
const catalog = window.BPL_CATALOG;
const games = ['IIDX', 'SDVX', 'DDR'];
const $ = id => document.getElementById(id);
const make = (tag, value, cls) => {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (cls) node.className = cls;
  return node;
};
const icons = {
  IIDX:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 6v12m5-12v12m5-12v12"/>',
  SDVX:'<path d="M2 14h4l3-10 4 16 3-11 2 5h4"/>',
  DDR:'<path d="M5 19V7M1 11l4-4 4 4m9-7v12m-4-4 4 4 4-4"/>'
};
let game = 'IIDX';
const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
let fixture = fixtures.find(f => f.date >= today) || fixtures[fixtures.length-1];
let activePicker;
let draft = {};
const storageKey = () => 'bpls6-v1:' + game + ':' + fixture.number;
function readDraft() {
  try { draft = JSON.parse(localStorage.getItem(storageKey())) || {}; }
  catch { draft = {}; }
  $('status').textContent = '下書きはこの端末のブラウザーに自動保存されます。';
}
function update(key, value) {
  draft[key] = value;
  try {
    localStorage.setItem(storageKey(), JSON.stringify(draft));
    $('status').textContent = '下書きをこの端末に保存しました。';
  } catch { $('status').textContent = 'このブラウザーでは下書きを保存できません。画像で保存してください。'; }
}
function matchName(i) { return ['1st','2nd','3rd','4th'][i] + ' match'; }
const noteKey = index => index + '.note';
function playerCount(i) { return (game === 'DDR' && i === 2 || game === 'SDVX' && i === 1) ? 2 : 1; }
function songCount(i) { return game === 'SDVX' && i === 0 ? 5 : 1; }
function condition(m) {
  const lv = m.min ? 'Lv.' + m.min + (m.max && m.min !== m.max ? '–' + m.max : '') : '';
  return [lv,m.theme || '課題発表待ち'].filter(Boolean).join('　');
}
function chartName(c) { return c.title + (c.difficulty ? ' [' + c.difficulty + ']' : '') + (c.level ? ' Lv.' + c.levelLabel : ''); }
function eligible(m) {
  if (!m.theme) return [];
  return catalog[game].filter(c => c.theme === m.theme && (!m.min || c.level >= m.min) && (!m.max || c.level <= m.max));
}
function setFixture(value) {
  fixture = fixtures.find(f => f.number === Number(value)) || fixtures[0];
  readDraft(); render();
  try { localStorage.setItem('bpls6-last',JSON.stringify([game,fixture.number])); } catch {}
}
function render() {
  for (const button of $('games').children) button.setAttribute('aria-pressed',String(button.dataset.game === game));
  $('fixture').value = fixture.number;
  const day = fixture.date ? new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'long',day:'numeric',weekday:'short',timeZone:'Asia/Tokyo'}).format(new Date(fixture.date+'T12:00:00+09:00')) + ' 配信' : '配信日未発表';
  $('date').textContent = day;
  $('versus').replaceChildren(make('strong',fixture.teams[0]),make('b','VS'),make('strong',fixture.teams[1]));
  $('matches').replaceChildren();
  fixture.matches[game].forEach((m,i) => {
    const card = make('section',null,'match');
    const heading = make('div',null,'matchhead');
    heading.append(make('h3',matchName(i)),make('span',condition(m),'chip'));
    const grid = make('div',null,'sidegrid');
    fixture.teams.forEach((team,s) => {
      const side = make('div',null,'side');
      side.append(make('h4',team));
      for (let j=0;j<playerCount(i);j++) {
        const key = [i,s,'p',j].join('.');
        const label = make('label','出場選手'+(playerCount(i)>1?' '+(j+1):''));
        const select = make('select');
        select.append(new Option('選手を選択（任意）',''));
        (window.BPL_ROSTERS[game][team] || []).forEach(p => select.append(new Option(p,p)));
        select.value = draft[key] || '';
        select.onchange = () => update(key,select.value);
        label.append(select);side.append(label);
      }
      for (let j=0;j<songCount(i);j++) {
        const key = [i,s,'s',j].join('.');
        const label = make('label','自選曲'+(songCount(i)>1?' '+(j+1):''));
        const btn = make('button',draft[key] || (m.theme?'課題曲から選択':'課題発表待ち'),'song');
        btn.disabled = !m.theme;
        btn.onclick = () => openPicker(key,m,btn,i,s);
        label.append(btn);side.append(label);
      }
      grid.append(side);
    });
    card.append(heading,grid);
    if (game==='SDVX' && i===2) card.append(make('p','3曲目　初公開楽曲','fixed'));
    const note = make('label', '備考（任意）', 'match-note');
    const input = make('textarea');
    input.rows = 3;
    input.maxLength = 240;
    input.placeholder = '第2・第3候補や予想の理由など（240文字まで）';
    input.value = draft[noteKey(i)] || '';
    input.addEventListener('input', () => update(noteKey(i), input.value));
    note.append(input);
    card.append(note);
    $('matches').append(card);
  });
}
function openPicker(key,m,button,i,s) {
  const used = new Set();
  for(let j=0;j<songCount(i);j++) {
    const k = [i,s,'s',j].join('.');
    if(k !== key && draft[k]) used.add(draft[k]);
  }
  const seen = new Set();
  activePicker = {key,button,rows:eligible(m).filter(c => {
    const name = chartName(c);
    if(used.has(name)||seen.has(name)) return false;
    seen.add(name); return true;
  })};
  $('filterlabel').textContent = condition(m);
  $('query').value = '';
  listSongs();
  $('picker').showModal();
  $('query').focus();
}
function listSongs() {
  const norm = s => s.normalize('NFKC').toLowerCase();
  const q = norm($('query').value.trim());
  const rows = activePicker.rows.filter(c => norm(chartName(c)).includes(q));
  const results = $('results');
  results.replaceChildren();
  function choose(value) {
    update(activePicker.key,value);
    activePicker.button.textContent = value || '課題曲から選択';
    $('picker').close();
  }
  if(draft[activePicker.key]) {
    const clear = make('button','この選曲を空欄に戻す');clear.onclick = () => choose('');results.append(clear);
  }
  if(!rows.length) results.append(make('p',q?'一致する課題曲がありません。':'選択可能な課題曲がありません。'));
  let count=0;
  function more() {
    const end=Math.min(rows.length,count+80);
    for(;count<end;count++) {
      const c=rows[count], btn=make('button',c.title);
      btn.append(make('small',[c.difficulty,c.level?'Lv.'+c.levelLabel:''].filter(Boolean).join('　')));
      btn.onclick=()=>choose(chartName(c)); results.append(btn);
    }
    if(count<rows.length) {
      const next=make('button','さらに表示（残り'+(rows.length-count)+'件）');
      next.onclick=()=>{next.remove();more();};results.append(next);
    }
  }
  more();results.scrollTop=0;
}
$('query').oninput=listSongs;
$('close').onclick=()=>$('picker').close();
$('fixture').onchange=e=>setFixture(e.target.value);
for(const g of games){
  const btn=make('button');
  btn.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">'+icons[g]+'</svg>';
  btn.append(document.createTextNode(g));btn.dataset.game=g;
  btn.onclick=()=>{game=g;setFixture(fixture.number);};$('games').append(btn);
}
fixtures.forEach(f=>$('fixture').append(new Option('第'+f.number+'試合　'+f.teams.join(' vs '),f.number)));
try {
  const last=JSON.parse(localStorage.getItem('bpls6-last'));
  if(last && games.includes(last[0])) {game=last[0];fixture=fixtures.find(f=>f.number===last[1])||fixture;}
} catch {}
readDraft();render();
$('export').onclick = async () => {
  const btn=$('export');btn.disabled=true;
  try {
    const spec={game,number:fixture.number,date:$('date').textContent,teams:fixture.teams,
      matches:fixture.matches[game].map((m,i)=>({
        label:matchName(i), condition:condition(m),
        fixed:game==='SDVX'&&i===2?'初公開楽曲':'',
        note: draft[noteKey(i)] || '',
        sides:fixture.teams.map((t,s)=>({
          players:Array.from({length:playerCount(i)},(_,j)=>draft[[i,s,'p',j].join('.')]||''),
          songs:Array.from({length:songCount(i)},(_,j)=>draft[[i,s,'s',j].join('.')]||'')
        }))
      }))};
    const blob=await window.exportPrediction(spec);
    const url=URL.createObjectURL(blob), link=make('a');
    link.href=url;link.download='BPLS6-'+spec.game+'-第'+spec.number+'試合.png';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    $('status').textContent='予想シートをPNG画像に書き出しました。';
  } catch { $('status').textContent='画像を作成できませんでした。もう一度お試しください。'; }
  finally {btn.disabled=false;}
};
