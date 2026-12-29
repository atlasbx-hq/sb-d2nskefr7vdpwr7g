/* Bobby's Daily Storyboard renderer. Reads window.STORYBOARD = {board, history}. */
(function(){
"use strict";
var D = window.STORYBOARD || {board:{}, history:[]};
var B = D.board || {};
var COMPS = (B.compartments && B.compartments.length) ? B.compartments : [
  {id:"personal",label:"Personal"},{id:"professional",label:"Professional"},{id:"business",label:"Business"}];
var STATUS = {active:"Active", waiting:"Waiting", parked:"Parked", done:"Done"};
var MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
var DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function parseDate(s){ if(!s) return null; var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m? new Date(+m[1],+m[2]-1,+m[3]) : null; }
function fmtDate(s, withDay){ var d=parseDate(s); if(!d) return s||""; return (withDay? DAYS[d.getDay()]+", ":"")+MONTHS[d.getMonth()]+" "+d.getDate()+", "+d.getFullYear(); }
function fmtShort(s){ var d=parseDate(s); if(!d) return s||""; return MONTHS[d.getMonth()].slice(0,3)+" "+d.getDate(); }
function daysBetween(a,b){ return Math.round((b-a)/86400000); }
function num(v){ return (typeof v==="number" && isFinite(v)) ? Math.max(0,Math.min(100,Math.round(v))) : null; }
function compLabel(id){ for(var i=0;i<COMPS.length;i++) if(COMPS[i].id===id) return COMPS[i].label; return id; }

function greeting(){
  if (B.greeting) return B.greeting;
  var h = new Date().getHours(), n = B.greeting_name || "Bobby";
  return (h<12?"Good morning, ":h<17?"Good afternoon, ":"Good evening, ") + n;
}

function achPct(a){
  var to = num(a.percent_to);
  if (a.delivered) return {text:"Delivered", cls:"done"};
  if (to!=null){ var from=num(a.percent_from); return {text:(from!=null&&from>0? from+"% → ":"")+to+"%", cls:"part"}; }
  return {text:a.status_label || "In progress", cls:"part"};
}
function dayScore(b){
  if (typeof b.day_score === "number") return Math.round(b.day_score);
  var vals=(b.achievements||[]).map(function(a){return a.delivered?100:num(a.percent_to);}).filter(function(v){return v!=null;});
  if(!vals.length) return null;
  return Math.round(vals.reduce(function(s,v){return s+v;},0)/vals.length);
}

function achievementsHtml(b){
  var ach=b.achievements||[];
  var delivered=ach.filter(function(a){return a.delivered;});
  var partial=ach.filter(function(a){return !a.delivered;});
  var score=dayScore(b);
  var chips=delivered.concat(partial).map(function(a){
    var p=achPct(a);
    return '<span class="chip '+(a.delivered?"done":"part")+'" title="'+esc(a.title)+(a.note?" — "+esc(a.note):"")+'"><span class="dot '+esc(a.compartment)+'"></span><span class="t">'+esc(a.title)+'</span><span class="pc">'+esc(p.text)+'</span></span>';
  }).join("");
  return '<section class="ach" aria-label="Today\'s achievements"><div class="ach-head"><h2>Today\'s Achievements</h2>'+
    '<div class="score"><div class="ring" style="--p:'+(score==null?0:score)+'"><span>'+(score==null?"–":score+"%")+'</span></div><small>Day score</small></div></div>'+
    '<div class="ach-stats"><span class="stat"><b>'+delivered.length+'</b> delivered</span><span class="stat"><b>'+partial.length+'</b> in progress</span><span class="stat"><b>'+ach.length+'</b> tracked today</span></div>'+
    '<div class="chips">'+chips+'</div></section>';
}

function winHtml(b){
  var w=b.win_of_the_day; if(!w) return "";
  var text = typeof w==="string"? w : w.text; var from = (w && w.from) || "GRU";
  return '<section class="win"><span class="k">★ '+esc(from)+'\'s Win of the Day</span><p>'+esc(text)+'</p></section>';
}

function progressHtml(p){
  p=num(p);
  if(p==null) return '<div class="prog na"><div class="bar"></div><span class="pv">—</span></div>';
  return '<div class="prog"><div class="bar"><i style="width:'+p+'%"></i></div><span class="pv">'+p+'%</span></div>';
}

function dueHtml(it, boardDate){
  if(!it.due) return "";
  var d=parseDate(it.due), base=parseDate(boardDate)||new Date();
  var soon = d && daysBetween(base,d)<=7 && it.status!=="done";
  return '<span class="due'+(soon?" soon":"")+'">Due '+esc(fmtShort(it.due))+'</span>';
}

var PROMPTS = {};
function tileHtml(it, comp, rank, boardDate){
  PROMPTS[it.id]=it.next_step_prompt||it.next_step_preview||"";
  var st=it.status||"active";
  return '<article class="tile '+esc(comp)+'" data-id="'+esc(it.id)+'">'+
    '<div class="tile-top"><h3>'+esc(it.title)+'</h3>'+(rank?'<span class="rank">'+rank+'</span>':'')+'</div>'+
    '<div class="meta"><span class="pill '+esc(st)+'">'+esc(STATUS[st]||st)+'</span>'+dueHtml(it,boardDate)+
      (it.owner?'<span class="owner">'+esc(it.owner)+'</span>':'')+'</div>'+
    progressHtml(it.percent)+
    '<div class="next"><div class="body"><span class="lbl">Next step</span><div class="txt">'+esc(it.next_step_preview||"")+'</div></div>'+
      '<button class="copy" type="button" data-copy="'+esc(it.id)+'" aria-label="Copy next-step prompt">⧉ Copy</button></div>'+
    (it.link?'<a class="link" href="'+esc(it.link)+'" target="_blank" rel="noopener noreferrer">Open link ↗</a>':'')+
    '</article>';
}

function itemsFor(b, comp){ return (b.items||[]).filter(function(i){return i.compartment===comp;}); }
function topItems(b, comp){
  var list=itemsFor(b,comp).filter(function(i){return i.status!=="parked" && i.status!=="done";});
  list.sort(function(a,b2){ var pa=a.priority==null?999:a.priority, pb=b2.priority==null?999:b2.priority; return pa-pb; });
  return list.slice(0,3);
}

function compHead(c, b, linkAll){
  var all=itemsFor(b,c.id), open=all.filter(function(i){return i.status!=="done"&&i.status!=="parked";}).length;
  return '<header class="comp-head"><div><h2>'+esc(c.label)+'</h2>'+(c.tagline?'<div class="tag">'+esc(c.tagline)+'</div>':'')+'</div><span class="cnt">'+open+' open · '+all.length+' total</span></header>';
}

function topbar(active){
  return '<div class="topbar"><a class="brand" href="index.html"><img src="icons/icon-192.png" alt=""><span><span class="bt">Bobby\'s Daily Storyboard</span><span class="bs">Personal · Professional · Business</span></span></a>'+
    '<nav class="nav"><a href="index.html"'+(active==="home"?' aria-current="page"':'')+'>Today</a><a href="history.html"'+(active==="history"?' aria-current="page"':'')+'>History</a></nav></div>';
}
function footer(b){
  return '<footer>Updated '+esc(b.updated||b.date||"")+' · Private to Bobby · Works offline once opened</footer><div class="toast" id="toast" role="status"></div>';
}

function renderHome(b){
  var cols=COMPS.map(function(c){
    var top=topItems(b,c.id);
    var all=itemsFor(b,c.id).length;
    return '<section class="comp '+esc(c.id)+'">'+compHead(c,b)+
      (top.length? top.map(function(it,i){return tileHtml(it,c.id,i+1,b.date);}).join("") : '<p class="empty">Nothing open here today.</p>')+
      '<a class="seeall" href="'+esc(c.id)+'.html">See all '+all+' '+esc(c.label)+' items →</a></section>';
  }).join("");
  return '<div class="wrap">'+topbar("home")+
    '<div class="hero"><div class="hello"><div class="date">'+esc(fmtDate(b.date,true))+'</div><h1>'+esc(greeting())+'</h1><p>Here\'s where everything stands today, what we got done, and the next step for each one.</p></div>'+
    achievementsHtml(b)+'</div>'+ winHtml(b)+
    '<div class="cols">'+cols+'</div>'+footer(b)+'</div>';
}

function group(title, list, comp, b){
  return '<section class="group"><h2>'+esc(title)+' <span class="n">'+list.length+'</span></h2>'+
    (list.length?'<div class="grid">'+list.map(function(it){return tileHtml(it,comp,null,b.date);}).join("")+'</div>':'<p class="empty">None.</p>')+'</section>';
}

function renderComp(b, comp){
  var c=COMPS.filter(function(x){return x.id===comp;})[0]||{id:comp,label:comp};
  var all=itemsFor(b,comp);
  var by=function(s){return all.filter(function(i){return (i.status||"active")===s;}).sort(function(a,b2){var pa=a.priority==null?999:a.priority, pb=b2.priority==null?999:b2.priority; return pa-pb;});};
  var doneAch=(b.achievements||[]).filter(function(a){return a.compartment===comp;});
  var doneRows=doneAch.map(function(a){var p=achPct(a);return '<div class="done-row"><span class="chk">'+(a.delivered?"✓":"…")+'</span><span class="t">'+esc(a.title)+(a.note?'<br><span class="note">'+esc(a.note)+'</span>':'')+'</span><span class="pc" style="'+(a.delivered?"":"color:#8A5A00")+'">'+esc(a.delivered?"Delivered":(num(a.percent_from)!=null&&num(a.percent_to)!=null? a.percent_from+"% → "+a.percent_to+"%":p.text))+'</span></div>';}).join("");
  var tabs=COMPS.map(function(x){return '<a href="'+esc(x.id)+'.html"'+(x.id===comp?' aria-current="page"':'')+'>'+esc(x.label)+'</a>';}).join("");
  return '<div class="wrap '+esc(comp)+'"><div class="topbar"><a class="brand" href="index.html"><img src="icons/icon-192.png" alt=""><span><span class="bt">Bobby\'s Daily Storyboard</span><span class="bs">'+esc(fmtDate(b.date,true))+'</span></span></a><nav class="nav"><a href="index.html">Today</a><a href="history.html">History</a></nav></div>'+
    '<header class="page-head '+esc(comp)+'"><div><a class="back" href="index.html">← Back to today</a><h1>'+esc(c.label)+'</h1>'+(c.tagline?'<div>'+esc(c.tagline)+'</div>':'')+'</div><div class="tabs">'+tabs+'</div></header>'+
    group("Active", by("active"), comp, b)+ group("Waiting on someone", by("waiting"), comp, b)+
    group("Parked", by("parked"), comp, b)+ group("Done items", by("done"), comp, b)+
    '<section class="group"><h2>Today\'s achievements <span class="n">'+doneAch.length+'</span></h2>'+(doneAch.length?'<div class="done-list">'+doneRows+'</div>':'<p class="empty">None recorded yet.</p>')+'</section>'+
    footer(b)+'</div>';
}

function renderHistory(b, hist){
  var days=(hist||[]).slice().sort(function(a,c){return String(c.date).localeCompare(String(a.date));});
  var html=days.map(function(d,i){
    var ach=d.achievements||[], del=ach.filter(function(a){return a.delivered;}).length, score=dayScore(d);
    var w=d.win_of_the_day; var wt=w? (typeof w==="string"?w:w.text):"";
    return '<details class="hday"'+(i===0?" open":"")+'><summary><span class="d">'+esc(fmtDate(d.date,true))+'</span><span class="stat" style="background:#F4F5F7;color:#111;border-color:#E6E8EC"><b style="color:#8F6014">'+del+'</b> delivered · '+(ach.length-del)+' in progress</span><span class="s">Day score '+(score==null?"–":score+"%")+'</span></summary>'+
      '<div class="hb">'+(wt?'<p class="hw">Win of the day: '+esc(wt)+'</p>':'')+
      '<ul>'+ach.map(function(a){var p=achPct(a);return '<li><b>'+esc(compLabel(a.compartment))+':</b> '+esc(a.title)+' <span style="color:#56616E">('+esc(p.text)+(num(a.percent_from)!=null&&num(a.percent_to)!=null&&!a.delivered?", "+a.percent_from+"% → "+a.percent_to+"%":"")+')</span></li>';}).join("")+'</ul></div></details>';
  }).join("");
  return '<div class="wrap">'+topbar("history")+'<h1 class="section-title">History</h1>'+
    (days.length?'<div class="hist">'+html+'</div>':'<p class="empty">No days archived yet.</p>')+footer(b)+'</div>';
}

function toast(msg){ var t=document.getElementById("toast"); if(!t) return; t.textContent=msg; t.classList.add("show"); clearTimeout(toast._t); toast._t=setTimeout(function(){t.classList.remove("show");},1800); }
function fallbackCopy(text){ var ta=document.createElement("textarea"); ta.value=text; ta.setAttribute("readonly",""); ta.style.position="fixed"; ta.style.opacity="0"; document.body.appendChild(ta); ta.select(); var ok=false; try{ok=document.execCommand("copy");}catch(e){} document.body.removeChild(ta); return ok; }
function copyText(text, btn){
  function done(ok){ if(ok){ btn.classList.add("ok"); btn.textContent="✓ Copied"; toast("Prompt copied. Paste it to GRU."); setTimeout(function(){btn.classList.remove("ok"); btn.textContent="⧉ Copy";},1800);} else { toast("Couldn't copy. Long-press to copy."); } }
  if(navigator.clipboard && window.isSecureContext){ navigator.clipboard.writeText(text).then(function(){done(true);},function(){done(fallbackCopy(text));}); }
  else done(fallbackCopy(text));
}
document.addEventListener("click", function(e){
  var btn=e.target.closest && e.target.closest("[data-copy]"); if(!btn) return;
  copyText(PROMPTS[btn.getAttribute("data-copy")]||"", btn);
});

window.StoryboardRender = function(){
  D = window.STORYBOARD || {board:{}, history:[]};
  B = D.board || {};
  COMPS = (B.compartments && B.compartments.length) ? B.compartments : [
    {id:"personal",label:"Personal"},{id:"professional",label:"Professional"},{id:"business",label:"Business"}];
  PROMPTS = {};
  var page=document.body.getAttribute("data-page")||"home";
  var app=document.getElementById("app");
  if(page==="history") app.innerHTML=renderHistory(B, D.history);
  else if(page==="personal"||page==="professional"||page==="business") app.innerHTML=renderComp(B,page);
  else app.innerHTML=renderHome(B);
  document.title = (page==="home"?"Bobby's Daily Storyboard":page==="history"?"History · Storyboard":compLabel(page)+" · Storyboard");
};
if(!window.STORYBOARD_DEFER) window.StoryboardRender();
})();
