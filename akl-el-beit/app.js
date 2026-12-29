/* أكل البيت — كل الحسابات في المتصفح، مفيش سيرفر */
(function(){
"use strict";
var ING = {}; window.INGREDIENTS.forEach(function(i){ ING[i.id] = i; });
var R = window.RECIPES, SUBS = window.SUBS, LEFT = window.LEFTOVERS, TIPS = window.TIPS;
var KEY = "akl.v1";

var DIETS = [
  {k:"veg", n:"نباتي"},
  {k:"low", n:"قليل السعرات"},
  {k:"healthy", n:"صحي"},
  {k:"gf", n:"من غير جلوتين"},
  {k:"nodairy", n:"من غير ألبان"},
  {k:"noegg", n:"من غير بيض"},
  {k:"nonut", n:"من غير مكسرات"},
  {k:"nofish", n:"من غير سمك"}
];
var TOOLS = [{k:"oven", n:"فرن"}, {k:"airfryer", n:"قلاية هوائية"}];
var CATS = ["الكل","خضار","بروتين","ألبان","نشويات","بقالة"];
var DAYS = ["النهاردة","بكرة","بعد بكرة","اليوم الرابع","اليوم الخامس","اليوم السادس","اليوم السابع"];
var SLOTS = [["l","غدا"],["d","عشا"]];

var S = {
  have: ["salt","water","oil"],
  persons: 4,
  time: 0,
  diets: [],
  tools: ["oven","airfryer"],
  onepot: false,
  econ: false,
  q: "",
  cat: "الكل",
  sort: "match",
  favs: {},
  lists: ["سريعة","للأسبوع"],
  plan: {},
  view: "home",
  open: null,
  removed: []
};

function load(){
  try{
    var raw = localStorage.getItem(KEY);
    if(!raw) return;
    var o = JSON.parse(raw);
    ["have","persons","time","diets","tools","onepot","econ","favs","lists","plan"].forEach(function(k){
      if(o[k] !== undefined) S[k] = o[k];
    });
  }catch(e){}
}
function save(){
  try{
    localStorage.setItem(KEY, JSON.stringify({
      have:S.have, persons:S.persons, time:S.time, diets:S.diets, tools:S.tools,
      onepot:S.onepot, econ:S.econ, favs:S.favs, lists:S.lists, plan:S.plan
    }));
  }catch(e){}
}

/* ---------- أرقام ومقادير ---------- */
function num(v){
  if(v === Math.round(v)) return String(v);
  var f = {0.25:"¼",0.5:"½",0.75:"¾",1.5:"½",2.5:"½",3.5:"½",1.25:"¼",1.75:"¾",2.25:"¼",2.75:"¾"};
  var whole = Math.floor(v), frac = v - whole;
  var s = f[frac] || "";
  if(!s) return String(Math.round(v*100)/100);
  return whole ? whole + s : s;
}
function fmtQty(q, u){
  if(u === "جم" || u === "مل"){
    var v = q < 25 ? Math.max(5, Math.round(q/5)*5) : q < 200 ? Math.round(q/10)*10 : Math.round(q/25)*25;
    if(u === "جم" && v >= 1000) return num(Math.round(v/100)/10) + " كجم";
    if(u === "مل" && v >= 1000) return num(Math.round(v/100)/10) + " لتر";
    return v + " " + u;
  }
  if(u === "لتر") return num(Math.round(q*10)/10) + " لتر";
  if(u === "كوب" || u === "ملعقة كبيرة" || u === "ملعقة صغيرة"){
    var k = Math.max(0.25, Math.round(q*4)/4);
    return num(k) + " " + u;
  }
  if(u === "رشة") return q > 1 ? Math.round(q) + " رشة" : "رشة";
  var c = Math.max(0.5, Math.round(q*2)/2);
  if(c === 0.5) return "نصف " + u;
  if(c === 1.5) return u + " ونصف";
  if(c % 1 === 0.5) return Math.floor(c) + " و" + "نصف " + u;
  return c + " " + u;
}
function grams(ing, q, u){
  var per = { "جم":1, "كجم":1000, "كوب":ing.gPerCup || 200, "ملعقة كبيرة":ing.gPerTbsp || 12, "ملعقة صغيرة":ing.gPerTsp || 4, "رشة":1, "حبة":ing.gPerPc || 100 };
  if(per[u] !== undefined) return q * per[u];
  return q;
}
function mls(q, u){
  var per = { "مل":1, "لتر":1000, "كوب":240, "ملعقة كبيرة":15, "ملعقة صغيرة":5, "رشة":1 };
  return per[u] !== undefined ? q * per[u] : q;
}
function ingCost(ing, q, u){
  if(!ing || !ing.p) return 0;
  if(ing.pu === "kg") return grams(ing, q, u) / 1000 * ing.p;
  if(ing.pu === "L") return mls(q, u) / 1000 * ing.p;
  var qq = (u === "رشة") ? q * 0.25 : q;
  return qq * ing.p;
}
function egp(v){ var n = Math.round(v); if(v > 0.02 && n < 1) n = 1; return "≈ " + n + " ج"; }

/* ---------- الحسابات ---------- */
function has(id){ return S.have.indexOf(id) > -1; }
function scaledQty(it){ return it.q * S.persons / S.recipeSrv; }
function recipeCost(r){
  var c = 0, k = S.persons / r.srv;
  r.ing.forEach(function(it){
    if(it.opt && !has(it.id)) return;
    c += ingCost(ING[it.id], it.q * k, it.u);
  });
  return c;
}
function needList(r){ return r.ing.filter(function(it){ return !it.opt; }); }
function missingOf(r){
  return needList(r).filter(function(it){ return !has(it.id); });
}
function passes(r){
  if(S.time && r.t > S.time) return false;
  if(S.onepot && r.eq.length) return false;
  if(r.eq.length && !r.eq.some(function(t){ return S.tools.indexOf(t) > -1; })) return false;
  if(S.econ && !(r.f.econ || recipeCost(r) / S.persons <= 40)) return false;
  for(var i = 0; i < S.diets.length; i++){
    var d = S.diets[i];
    if(d === "veg" && !r.f.veg) return false;
    if(d === "gf" && !r.f.gf) return false;
    if(d === "nodairy" && r.f.dairy) return false;
    if(d === "noegg" && r.f.egg) return false;
    if(d === "nonut" && r.f.nut) return false;
    if(d === "nofish" && r.f.fish) return false;
    if(d === "low" && r.kcal > 300) return false;
    if(d === "healthy" && r.kcal > 450) return false;
  }
  if(S.q){
    var q = S.q.trim();
    if(q){
      var names = r.n + " " + r.d + " " + r.ing.map(function(it){ return ING[it.id] ? ING[it.id].n : ""; }).join(" ");
      if(names.indexOf(q) === -1) return false;
    }
  }
  return true;
}
function results(){
  var list = R.filter(passes).map(function(r){
    var miss = missingOf(r);
  var cheap = cheapestSwap(r);
    return { r:r, miss:miss, have:needList(r).length - miss.length, need:needList(r).length, cost:recipeCost(r) };
  });
  list.sort(function(a,b){
    if(S.sort === "cheap") return a.cost/a.need - b.cost/b.need;
    if(S.sort === "fast") return a.r.t - b.r.t;
    if(a.miss.length !== b.miss.length) return a.miss.length - b.miss.length;
    if(a.have !== b.have) return b.have - a.have;
    return a.r.t - b.r.t;
  });
  return list;
}
function dailyPick(){
  var ok = results().filter(function(x){ return x.miss.length <= 2; });
  if(!ok.length) ok = results();
  if(!ok.length) return null;
  var d = new Date(), seed = d.getFullYear()*372 + d.getMonth()*31 + d.getDate();
  return ok[seed % ok.length];
}

/* ---------- أدوات واجهة ---------- */
function el(html){ var t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function $(s){ return document.querySelector(s); }
function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]; }); }
var toastT;
function toast(msg){
  var t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(function(){ t.classList.remove("show"); }, 2200);
}
function chip(label, on, data){
  var a = Object.keys(data || {}).map(function(k){ return " data-" + k + '="' + esc(data[k]) + '"'; }).join("");
  return '<button class="chip' + (on ? " on" : "") + '"' + a + ">" + esc(label) + "</button>";
}
function costBand(r){
  var c = recipeCost(r) / S.persons;
  if(c <= 25) return ["رخيص","b-green"];
  if(c <= 60) return ["متوسط","b-amber"];
  return ["غالي","b-red"];
}
function tagHtml(r){
  var t = [];
  if(r.f.veg) t.push("نباتي");
  if(r.f.gf) t.push("من غير جلوتين");
  if(r.f.econ) t.push("اقتصادي");
  if(r.kcal <= 300) t.push("قليل السعرات");
  if(r.eq.length) t.push(r.eq.map(function(x){ return x === "oven" ? "فرن" : "قلاية هوائية"; }).join(" / "));
  return t.slice(0,4).map(function(x){ return '<span class="tag">' + esc(x) + "</span>"; }).join("");
}

/* ---------- الرئيسية ---------- */
function ingChips(){
  var q = S.q.trim();
  return window.INGREDIENTS.filter(function(i){
    if(S.cat !== "الكل" && i.c !== S.cat) return false;
    if(q && i.n.indexOf(q) === -1) return false;
    return true;
  }).map(function(i){
    return '<button class="ing' + (has(i.id) ? " on" : "") + '" data-ing="' + i.id + '">' +
      '<span class="e">' + i.e + "</span><span>" + esc(i.n) + "</span>" +
      (has(i.id) ? '<span class="tick">✓</span>' : "") + "</button>";
  }).join("") || '<p class="empty">مفيش مكوّن بالاسم ده. جرّب كلمة تانية.</p>';
}
function pickedBar(){
  if(!S.have.length) return '<span class="muted">لسه مختارتش حاجة — اضغط على المكونات اللي عندك.</span>';
  return S.have.map(function(id){
    return '<button class="pill" data-ing="' + id + '">' + (ING[id] ? ING[id].e + " " + esc(ING[id].n) : id) + " ×</button>";
  }).join("");
}
function filtersHtml(){
  var active = (S.diets.length) + (S.time ? 1 : 0) + (S.onepot ? 1 : 0) + (S.econ ? 1 : 0) + (S.tools.length < 2 ? 1 : 0);
  return '<details class="card filters"' + (active ? " open" : "") + ">" +
    '<summary><span>⚙️ فلتر الوقت والتفضيلات</span>' + (active ? '<b class="badge">' + active + "</b>" : "") + "</summary>" +
    '<div class="fgroup"><label>عدد الأفراد</label><div class="stepper">' +
      '<button data-pstep="-1" aria-label="أقل">−</button><span id="pcount">' + S.persons + '</span><button data-pstep="1" aria-label="أكتر">+</button></div></div>' +
    '<div class="fgroup"><label>جاهزة في</label><div class="chips">' +
      chip("أي وقت", !S.time, {time:0}) + chip("١٠ دقايق", S.time === 10, {time:10}) +
      chip("٢٠ دقيقة", S.time === 20, {time:20}) + chip("٤٠ دقيقة", S.time === 40, {time:40}) + "</div></div>" +
    '<div class="fgroup"><label>تفضيلات وحساسية</label><div class="chips">' +
      DIETS.map(function(d){ return chip(d.n, S.diets.indexOf(d.k) > -1, {diet:d.k}); }).join("") + "</div></div>" +
    '<div class="fgroup"><label>الأدوات اللي عندك</label><div class="chips">' +
      TOOLS.map(function(t){ return chip(t.n, S.tools.indexOf(t.k) > -1, {tool:t.k}); }).join("") +
      chip("حلة واحدة بس", S.onepot, {onepot:1}) + "</div></div>" +
    '<div class="fgroup"><label>الميزانية</label><div class="chips">' +
      chip("💰 وضع اقتصادي", S.econ, {econ:1}) + "</div></div>" +
    "</details>";
}
function dailyHtml(p){
  if(!p) return "";
  var r = p.r, band = costBand(r);
  return '<section class="daily" id="daily" data-open="' + r.id + '">' +
    '<div class="daily-lab">✨ وصفة النهاردة</div>' +
    '<div class="daily-body"><div class="tile big">' + r.e + "</div><div>" +
      "<h3>" + esc(r.n) + "</h3><p>" + esc(r.d) + "</p>" +
      '<p class="meta">⏱ ' + r.t + " دقيقة · 👥 " + S.persons + " أفراد · " + band[0] + " " + egp(p.cost / S.persons) + "/فرد</p>" +
      (p.miss.length ? '<p class="miss">ناقصك: ' + p.miss.map(function(m){ return ING[m.id] ? ING[m.id].n : m.id; }).join("، ") + "</p>"
                     : '<p class="ready">✓ كل حاجة عندك</p>') +
    "</div></div></section>";
}
function cardHtml(x){
  var r = x.r, band = costBand(r);
  return '<article class="card rec" data-open="' + r.id + '">' +
    '<div class="rec-head"><div class="tile">' + r.e + "</div><div class=\"rec-t\">" +
      "<h3>" + esc(r.n) + "</h3>" +
      '<p class="meta">⏱ ' + r.t + " دقيقة · 👥 " + S.persons + " أفراد · " + band[0] + " " + egp(x.cost / S.persons) + "/فرد</p>" +
    "</div><button class=\"fav\" data-fav=\"" + r.id + "\" aria-label=\"حفظ\">" + (isFav(r.id) ? "♥" : "♡") + "</button></div>" +
    '<div class="tags">' + tagHtml(r) + "</div>" +
    (x.miss.length
      ? '<p class="miss">ناقصك ' + x.miss.length + ": " + x.miss.map(function(m){ return ING[m.id] ? ING[m.id].n : m.id; }).join("، ") + "</p>"
      : '<p class="ready">✓ كل المكونات عندك — جاهزة للطبخ</p>') +
    "</article>";
}
function renderHome(){
  var res = results(), p = dailyPick();
  $("#view").innerHTML =
    '<section class="hero"><h2>عندك إيه في البيت؟</h2>' +
    '<p>اختار اللي موجود عندك، والموقع يقترحلك أكل بيت مصري بمقادير على عددكم وتكلفة تقريبية بالجنيه.</p>' +
    '<div class="search"><input id="q" type="search" inputmode="search" placeholder="دوّر على مكوّن… طماطم، بيض، رز" value="' + esc(S.q) + '"><span>🔍</span></div></section>' +
    '<section class="card picker"><div class="picked" id="picked">' + pickedBar() + "</div>" +
    '<div class="cats">' + CATS.map(function(c){ return chip(c, S.cat === c, {cat:c}); }).join("") + "</div>" +
    '<div class="grid">' + ingChips() + "</div></section>" +
    filtersHtml() +
    dailyHtml(p) +
    '<section class="resbar"><h2>' + res.length + " وصفة تنفع</h2>" +
    '<div class="chips small">' + chip("الأقرب للي عندك", S.sort === "match", {sort:"match"}) +
    chip("الأرخص", S.sort === "cheap", {sort:"cheap"}) + chip("الأسرع", S.sort === "fast", {sort:"fast"}) + "</div></section>" +
    '<div class="list">' + (res.length ? res.map(cardHtml).join("") : '<p class="empty">مفيش وصفة بالفلتر ده. جرّب تشيل فلتر أو تضيف مكوّن.</p>') + "</div>" +
    '<p class="price-note">التكلفة تقديرية على أسعار السوق المعلنة ' + window.PRICES_ASOF + " — بتتغير من سوق لسوق. المقادير على " + S.persons + " أفراد.</p>";
}

/* ---------- تفاصيل الوصفة ---------- */
function isFav(id){
  return Object.keys(S.favs).some(function(k){ return S.favs[k].indexOf(id) > -1; });
}
function toggleRemoved(id){
  var i = S.removed.indexOf(id);
  if(i > -1) S.removed.splice(i, 1); else S.removed.push(id);
}
function subsFor(id){
  var list = SUBS[id] || [];
  return list.filter(function(s){ return ING[s[0]]; });
}
function renderRecipe(id){
  var r = R.filter(function(x){ return x.id === id; })[0];
  if(!r) return;
  S.open = id; S.recipeSrv = r.srv;
  var k = S.persons / r.srv, total = recipeCost(r);
  var ingRows = r.ing.map(function(it){
    var ing = ING[it.id]; if(!ing) return "";
    var off = S.removed.indexOf(it.id) > -1;
    var avail = has(it.id);
    var subs = subsFor(it.id).slice().sort(function(a,b){ return (has(b[0])?1:0) - (has(a[0])?1:0); });
    return '<li class="irow' + (off ? " off" : "") + (avail || it.opt ? "" : " miss") + '">' +
      '<div class="irow-main"><span class="ie">' + ing.e + '</span><span class="iname">' + esc(ing.n) +
        (it.opt ? ' <em class="opt">اختياري</em>' : "") + (it.note ? ' <em class="note">' + esc(it.note) + "</em>" : "") + "</span>" +
        '<span class="iqty">' + fmtQty(it.q * k, it.u) + "</span>" +
        '<button class="x" data-remove="' + it.id + '" aria-label="شيل">' + (off ? "↺" : "✕") + "</button></div>" +
      ((off || (!avail && !it.opt)) && subs.length ? '<div class="subs">بدّلها بـ: ' + subs.slice(0,2).map(function(s){ return esc(ING[s[0]].n) + (has(s[0]) ? " ✓ عندك" : ""); }).join(" · ") + "</div>" : "") +
      "</li>";
  }).join("");
  var steps = r.steps.map(function(st, i){
    return '<li class="step"><span class="sn">' + (i+1) + "</span><div><p>" + esc(st.t) + "</p>" +
      (st.timer ? '<button class="timer-btn" data-timer="' + st.timer + '" data-label="خطوة ' + (i+1) + '">⏱ ابدأ ' + Math.round(st.timer/60) + " دقيقة</button>" : "") +
      (st.tip ? '<p class="tip">💡 ' + esc(st.tip) + "</p>" : "") + "</div></li>";
  }).join("");
  var miss = missingOf(r);
  var cheap = cheapestSwap(r);
  $("#sheet").innerHTML =
    '<div class="sheet-head"><button class="xbtn" data-close="1" aria-label="اقفل">✕</button>' +
      '<div class="tile big">' + r.e + "</div><div><h2>" + esc(r.n) + "</h2>" +
      '<p class="meta">⏱ ' + r.t + " دقيقة · صعوبة " + (r.diff === 1 ? "سهلة" : r.diff === 2 ? "متوسطة" : "محتاجة صبر") +
      " · " + r.kcal + " كالوري/فرد</p></div></div>" +
    '<div class="sheet-body">' +
      '<p class="lead">' + esc(r.d) + "</p>" +
      '<div class="stepper-row"><span>المقادير لـ</span><div class="stepper"><button data-pstep="-1">−</button><span>' + S.persons + '</span><button data-pstep="1">+</button></div><span>أفراد</span></div>' +
      (miss.length ? '<div class="warn">مش عندك: ' + miss.map(function(m){ return esc(ING[m.id].n); }).join("، ") + " — اضغط ✕ جنب أي مكوّن تشيله، وهنقولك بديله.</div>"
                   : '<div class="ok">✓ كل المكونات عندك</div>') +
      '<h3 class="sec">المقادير</h3><ul class="ings">' + ingRows + "</ul>" +
      '<h3 class="sec">الخطوات</h3><ol class="steps">' + steps + "</ol>" +
      (r.tips && r.tips.length ? '<h3 class="sec">نصايح</h3><ul class="tips">' + r.tips.map(function(t){ return "<li>💡 " + esc(t) + "</li>"; }).join("") + "</ul>" : "") +
      (cheap ? '<div class="swapbox">💡 أرخص: بدّل ' + esc(cheap.name) + " بـ " + esc(cheap.sub) + " وتوفر " + egp(cheap.save) + "</div>" : "") +
      '<div class="costbox"><div><span>تكلفة الوجبة كاملة</span><b>' + egp(total) + "</b></div>" +
        "<div><span>للفرد</span><b>" + egp(total / S.persons) + "</b></div></div>" +
      '<div class="sheet-actions"><button class="btn primary" data-plan-add="' + r.id + '">ضيف للخطة الأسبوعية</button>' +
        '<button class="btn" data-fav="' + r.id + '">' + (isFav(r.id) ? "♥ محفوظة" : "♡ احفظ الوصفة") + "</button></div>" +
    "</div>";
  $("#sheet").classList.add("open");
  document.body.classList.add("locked");
}
function cheapestSwap(r){
  var k = S.persons / r.srv, best = null;
  r.ing.forEach(function(it){
    if(it.opt) return;
    var ing = ING[it.id]; if(!ing) return;
    var c = ingCost(ing, it.q * k, it.u);
    var subs = subsFor(it.id);
    if(!subs.length) return;
    var sub = ING[subs[0][0]];
    if(!sub || sub.p >= ing.p) return;
    var sc = ingCost(sub, it.q * k, it.u === "حبة" ? (sub.gPerPc ? "جم" : it.u) : it.u);
    var save = c - sc;
    if(save > 3 && (!best || save > best.save)) best = {name:ing.n, sub:sub.n, save:save};
  });
  return best;
}
function closeSheet(){
  $("#sheet").classList.remove("open");
  document.body.classList.remove("locked");
  S.open = null;
}

/* ---------- المفضلة ---------- */
function renderFav(){
  var lists = S.lists;
  var html = '<section class="hero small"><h2>المفضلة</h2><p>احفظ وصفاتك في قوائم: «سريعة» للأيام المزنوقة، «للأسبوع» للتخطيط.</p>' +
    '<button class="btn" data-listadd="1">＋ قائمة جديدة</button></section>';
  if(!lists.length) html += '<p class="empty">لسه مفيش قوائم. اضغط «قائمة جديدة».</p>';
  lists.forEach(function(name){
    var ids = S.favs[name] || [];
    html += '<section class="card favlist"><div class="fl-head"><h3>' + esc(name) + '</h3><span class="badge">' + ids.length + '</span></div>' +
      (ids.length ? '<div class="list">' + ids.map(function(id){
        var r = R.filter(function(x){ return x.id === id; })[0];
        if(!r) return "";
        return '<div class="row" data-open="' + r.id + '"><span class="tile sm">' + r.e + "</span><span class=\"grow\">" + esc(r.n) + '</span><span class="muted">' + r.t + ' د</span><button class="x" data-unfav="' + name + "|" + r.id + '">✕</button></div>';
      }).join("") + "</div>" : '<p class="muted pad">فاضية — دوس ♡ على أي وصفة.</p>') + "</section>";
  });
  $("#view").innerHTML = html;
}

/* ---------- الخطة الأسبوعية + المشتريات ---------- */
function planKey(d, s){ return d + s; }
function renderPlan(){
  var total = 0;
  var days = DAYS.map(function(dn, d){
    var slots = SLOTS.map(function(sl){
      var id = S.plan[planKey(d, sl[0])];
      var r = id ? R.filter(function(x){ return x.id === id; })[0] : null;
      if(r) total += recipeCost(r);
      return '<div class="slot' + (r ? " filled" : "") + '" data-slot="' + planKey(d, sl[0]) + '">' +
        '<span class="slotlab">' + sl[1] + "</span>" +
        (r ? '<span class="slotname">' + r.e + " " + esc(r.n) + "</span>"
           : '<span class="slotempty">＋ اختار وصفة</span>') + "</div>";
    }).join("");
    return '<div class="day"><h4>' + dn + "</h4>" + slots + "</div>";
  }).join("");
  var items = planItems(), keys = Object.keys(items).filter(function(k){ return !has(k); });
  var shopTotal = 0;
  var byCat = {};
  keys.forEach(function(k){
    var ing = ING[k]; if(!ing) return;
    shopTotal += items[k].cost;
    (byCat[ing.c] = byCat[ing.c] || []).push(k);
  });
  var shop = Object.keys(byCat).map(function(c){
    return '<div class="shopcat"><h4>' + esc(c) + "</h4>" + byCat[c].map(function(k){
      var ing = ING[k], it = items[k];
      var q = it.fam === "g" ? (it.base >= 1000 ? num(Math.round(it.base/100)/10) + " كجم" : Math.round(it.base/10)*10 + " جم")
            : it.fam === "ml" ? (it.base >= 1000 ? num(Math.round(it.base/100)/10) + " لتر" : Math.round(it.base) + " مل")
            : fmtQty(it.base, ing.pu);
      return '<div class="shoprow"><span>' + ing.e + " " + esc(ing.n) + '</span><span class="q">' + q + '</span><span class="c">' + egp(it.cost) + "</span></div>";
    }).join("") + "</div>";
  }).join("");
  $("#view").innerHTML =
    '<section class="hero small"><h2>خطة الأسبوع</h2><p>اختار وجباتك مرة واحدة، والموقع يجهزلك قائمة المشتريات من غير تكرار.</p>' +
    '<div class="chips">' + '<button class="btn primary" data-fill="1">✨ املأ الأسبوع تلقائيًا</button>' +
    '<button class="btn" data-clearplan="1">امسح الخطة</button></div></section>' +
    '<div class="days">' + days + "</div>" +
    '<section class="card shop"><div class="fl-head"><h3>🛒 قائمة المشتريات</h3><span class="badge">' + keys.length + "</span></div>" +
    (keys.length ? shop + '<div class="shoptotal"><span>إجمالي المشتريات</span><b>' + egp(shopTotal) + "</b></div>" +
      '<button class="btn" data-copy="1">انسخ القائمة</button>'
      : '<p class="muted pad">اختار وجبات في الخطة الأول، وهنجهزلك المشتريات.</p>') +
    '<p class="price-note">المشتريات محسوبة على ' + S.persons + ' أفراد، وناقصة منها اللي انت قلت إنه عندك. الأسعار تقديرية ' + window.PRICES_ASOF + ".</p></section>";
}
function planItems(){
  var items = {};
  Object.keys(S.plan).forEach(function(slot){
    var id = S.plan[slot];
    var r = R.filter(function(x){ return x.id === id; })[0];
    if(!r) return;
    var k = S.persons / r.srv;
    r.ing.forEach(function(it){
      var ing = ING[it.id]; if(!ing) return;
      var base, fam;
      if(ing.pu === "kg"){ base = grams(ing, it.q*k, it.u); fam = "g"; }
      else if(ing.pu === "L"){ base = mls(it.q*k, it.u); fam = "ml"; }
      else { base = (it.u === "رشة" ? it.q*k*0.25 : it.q*k); fam = "pc"; }
      if(!items[it.id]) items[it.id] = {base:0, fam:fam, cost:0};
      items[it.id].base += base;
      items[it.id].cost += ingCost(ing, it.q*k, it.u);
    });
  });
  return items;
}
function autoFill(){
  var all = results().filter(function(x){ return x.miss.length <= 2; });
  if(all.length < 6) all = results();
  if(!all.length) return toast("مفيش وصفات بالفلتر الحالي");
  var used = {}, pick = 0;
  function choose(slot){
    var want = slot === "l" ? ["غدا"] : ["عشا","فطار","جانبي"];
    for(var pass = 0; pass < 3; pass++){
      for(var i = 0; i < all.length; i++){
        var c = all[(pick + i) % all.length];
        if(used[c.r.id]) continue;
        if(pass < 2 && want.indexOf(c.r.cat) === -1) continue;
        return c.r;
      }
    }
    return all[pick % all.length].r;
  }
  for(var d = 0; d < 7; d++){
    SLOTS.forEach(function(sl){
      var r = choose(sl[0]);
      used[r.id] = 1; pick++;
      S.plan[planKey(d, sl[0])] = r.id;
    });
  }
  save(); renderPlan(); toast("الخطة اتملت — راجع المشتريات تحت");
}

/* ---------- البواقي ---------- */
function renderLeft(){
  $("#view").innerHTML =
    '<section class="hero small"><h2>استغلال البواقي</h2><p>بقايا أمس تتحول لأكلة النهاردة بدل ما تترمي. اختار اللي عندك من البواقي.</p></section>' +
    LEFT.map(function(l){
      return '<section class="card left"><div class="fl-head"><h3>' + l.e + " " + esc(l.i) + "</h3></div>" +
        '<p class="muted">' + esc(l.note) + "</p>" +
        '<div class="chips">' + l.ideas.map(function(i){
          var r = R.filter(function(x){ return x.id === i[1]; })[0];
          return r ? '<button class="chip" data-open="' + r.id + '">' + r.e + " " + esc(i[0]) + "</button>" : "";
        }).join("") + "</div></section>";
    }).join("") +
    '<section class="card"><h3>وصفات مبنية على البواقي</h3><div class="list">' +
      R.filter(function(r){ return r.lo; }).map(function(r){
        return '<div class="row" data-open="' + r.id + '"><span class="tile sm">' + r.e + '</span><span class="grow">' + esc(r.n) + '</span><span class="muted">' + r.t + " د</span></div>";
      }).join("") + "</div></section>";
}

/* ---------- اختيار وصفة لخانة في الخطة ---------- */
function openPicker(slot){
  var list = results();
  $("#sheet").innerHTML = '<div class="sheet-head"><button class="xbtn" data-close="1">✕</button><div><h2>اختار وجبة</h2><p class="meta">' +
    DAYS[+slot[0]] + " — " + (slot[1] === "l" ? "غدا" : "عشا") + " · " + S.persons + " أفراد</p></div></div>" +
    '<div class="sheet-body"><div class="list">' + list.map(function(x){
      return '<div class="row" data-pick="' + slot + "|" + x.r.id + '"><span class="tile sm">' + x.r.e + '</span><span class="grow">' + esc(x.r.n) +
        '</span><span class="muted">' + egp(x.cost / S.persons) + "/فرد</span></div>";
    }).join("") + "</div></div>";
  $("#sheet").classList.add("open"); document.body.classList.add("locked");
}
function openFavSheet(id){
  $("#sheet").innerHTML = '<div class="sheet-head"><button class="xbtn" data-close="1">✕</button><div><h2>احفظ في</h2></div></div>' +
    '<div class="sheet-body"><div class="chips">' +
      S.lists.map(function(l){ return '<button class="chip" data-favlist="' + esc(l) + "|" + id + '">' + esc(l) + "</button>"; }).join("") +
      '<button class="chip" data-newlistfav="' + id + '">＋ قائمة جديدة</button></div></div>';
  $("#sheet").classList.add("open"); document.body.classList.add("locked");
}
function addFav(list, id){
  S.favs[list] = S.favs[list] || [];
  var i = S.favs[list].indexOf(id);
  if(i > -1) S.favs[list].splice(i,1); else S.favs[list].push(id);
  save();
  toast(i > -1 ? "اتشالت من " + list : "اتحفظت في " + list);
  closeSheet(); render();
}

/* ---------- مؤقت الطبخ ---------- */
var tInt = null, tEnd = 0, tLabel = "";
function startTimer(sec, label){
  clearInterval(tInt);
  tEnd = Date.now() + sec*1000; tLabel = label;
  var bar = $("#timerbar"); bar.hidden = false; bar.classList.remove("done");
  tick(); tInt = setInterval(tick, 1000);
}
function tick(){
  var left = Math.max(0, Math.round((tEnd - Date.now())/1000));
  var m = Math.floor(left/60), s = left % 60;
  $("#timerbar .time").textContent = (m<10?"0":"") + m + ":" + (s<10?"0":"") + s;
  $("#timerbar .lab").textContent = tLabel;
  if(left <= 0){
    clearInterval(tInt);
    $("#timerbar").classList.add("done");
    $("#timerbar .time").textContent = "خلص الوقت";
    try{ if(navigator.vibrate) navigator.vibrate([200,100,200]); }catch(e){}
    try{
      var C = window.AudioContext || window.webkitAudioContext;
      if(C){ var a = new C(), o = a.createOscillator(), g = a.createGain();
        o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = .2;
        o.start(); setTimeout(function(){ o.stop(); a.close(); }, 900); }
    }catch(e){}
  }
}
function stopTimer(){ clearInterval(tInt); $("#timerbar").hidden = true; }

/* ---------- الأحداث ---------- */
function updateResults(){
  var res = results();
  var c = document.querySelector(".resbar h2");
  if(c) c.textContent = res.length + " وصفة تنفع";
  var l = document.querySelector(".list");
  if(l) l.innerHTML = res.length ? res.map(cardHtml).join("") : '<p class="empty">مفيش وصفة بالفلتر ده.</p>';
  var d = document.getElementById("daily");
  if(d) d.outerHTML = dailyHtml(dailyPick());
}
function updateJump(){
  var b = document.getElementById("jump");
  if(!b) return;
  var show = S.view === "home" && S.have.length > 1;
  b.hidden = !show;
  if(show) b.textContent = "شوف " + results().length + " وصفة ↓";
}
function render(){
  var y = window.scrollY;
  document.querySelectorAll(".tabs button").forEach(function(b){
    b.classList.toggle("on", b.getAttribute("data-view") === S.view);
  });
  if(S.view === "home") renderHome();
  else if(S.view === "fav") renderFav();
  else if(S.view === "plan") renderPlan();
  else renderLeft();
  window.scrollTo(0, y);
  updateJump();
  save();
}
function refreshPicker(){
  var p = document.getElementById("picked"); if(p) p.innerHTML = pickedBar();
  var g = document.querySelector(".grid"); if(g) g.innerHTML = ingChips();
  updateResults(); updateJump();
}

document.addEventListener("click", function(e){
  var n;
  if((n = e.target.closest("[data-ing]"))){
    var id = n.getAttribute("data-ing");
    var i = S.have.indexOf(id);
    if(i > -1) S.have.splice(i,1); else S.have.push(id);
    save(); refreshPicker(); return;
  }
  if((n = e.target.closest("[data-cat]"))){ S.cat = n.getAttribute("data-cat"); render(); return; }
  if((n = e.target.closest("[data-time]"))){ S.time = +n.getAttribute("data-time"); render(); return; }
  if((n = e.target.closest("[data-diet]"))){
    var d = n.getAttribute("data-diet"), j = S.diets.indexOf(d);
    if(j > -1) S.diets.splice(j,1); else S.diets.push(d);
    render(); return;
  }
  if((n = e.target.closest("[data-tool]"))){
    var t = n.getAttribute("data-tool"), k = S.tools.indexOf(t);
    if(k > -1) S.tools.splice(k,1); else S.tools.push(t);
    render(); return;
  }
  if((n = e.target.closest("[data-onepot]"))){ S.onepot = !S.onepot; render(); return; }
  if((n = e.target.closest("[data-econ]"))){ S.econ = !S.econ; render(); return; }
  if((n = e.target.closest("[data-sort]"))){ S.sort = n.getAttribute("data-sort"); render(); return; }
  if((n = e.target.closest("[data-pstep]"))){
    S.persons = Math.min(12, Math.max(1, S.persons + (+n.getAttribute("data-pstep"))));
    save();
    if(S.open) renderRecipe(S.open); else render();
    return;
  }
  if((n = e.target.closest("[data-remove]"))){
    toggleRemoved(n.getAttribute("data-remove"));
    if(S.open) renderRecipe(S.open);
    return;
  }
  if((n = e.target.closest("[data-timer]"))){ startTimer(+n.getAttribute("data-timer"), n.getAttribute("data-label")); return; }
  if((n = e.target.closest("[data-fav]"))){
    var fid = n.getAttribute("data-fav");
    if(isFav(fid) && !n.closest(".sheet")){ /* في الكارت: احذف من كل القوائم */ }
    openFavSheet(fid); return;
  }
  if((n = e.target.closest("[data-favlist]"))){
    var parts = n.getAttribute("data-favlist").split("|"); addFav(parts[0], parts[1]); return;
  }
  if((n = e.target.closest("[data-newlistfav]"))){
    var nm = prompt("اسم القائمة الجديدة");
    if(nm && nm.trim()){ S.lists.push(nm.trim()); S.favs[nm.trim()] = []; save(); addFav(nm.trim(), n.getAttribute("data-newlistfav")); }
    return;
  }
  if((n = e.target.closest("[data-unfav]"))){
    var pr = n.getAttribute("data-unfav").split("|");
    var arr = S.favs[pr[0]] || [], ix = arr.indexOf(pr[1]);
    if(ix > -1) arr.splice(ix,1);
    save(); render(); return;
  }
  if((n = e.target.closest("[data-listadd]"))){
    var name = prompt("اسم القائمة (مثال: رمضان، سريع، للأسبوع)");
    if(name && name.trim() && S.lists.indexOf(name.trim()) === -1){ S.lists.push(name.trim()); S.favs[name.trim()] = []; save(); render(); }
    return;
  }
  if((n = e.target.closest("[data-slot]"))){ openPicker(n.getAttribute("data-slot")); return; }
  if((n = e.target.closest("[data-pick]"))){
    var pp = n.getAttribute("data-pick").split("|");
    S.plan[pp[0]] = pp[1]; save(); closeSheet(); render(); return;
  }
  if((n = e.target.closest("[data-plan-add]"))){
    var pid = n.getAttribute("data-plan-add");
    var free = null;
    for(var dd = 0; dd < 7 && !free; dd++){ for(var si = 0; si < 2; si++){ if(!S.plan[planKey(dd, SLOTS[si][0])]){ free = planKey(dd, SLOTS[si][0]); break; } } }
    if(!free){ toast("الخطة مليانة — اختار خانة من تبويب الخطة"); return; }
    S.plan[free] = pid; save(); toast("اتضافت في الخطة"); return;
  }
  if((n = e.target.closest("[data-fill]"))){ autoFill(); return; }
  if((n = e.target.closest("[data-clearplan]"))){ S.plan = {}; save(); render(); return; }
  if((n = e.target.closest("[data-copy]"))){
    var items = planItems(), lines = ["مشتريات أكل البيت — " + S.persons + " أفراد"];
    Object.keys(items).forEach(function(k){
      if(has(k) || !ING[k]) return;
      var ing = ING[k], it = items[k];
      var q = it.fam === "g" ? Math.round(it.base/10)*10 + " جم" : it.fam === "ml" ? Math.round(it.base) + " مل" : fmtQty(it.base, ing.pu);
      lines.push("• " + ing.n + " — " + q);
    });
    var txt = lines.join("\n");
    if(navigator.clipboard){ navigator.clipboard.writeText(txt).then(function(){ toast("اتنسخت"); }, function(){ toast("مش قادر أنسخ"); }); }
    else toast("النسخ مش متاح");
    return;
  }
  if((n = e.target.closest("[data-view]"))){ S.view = n.getAttribute("data-view"); window.scrollTo(0,0); render(); return; }
  if((n = e.target.closest("[data-open]"))){ renderRecipe(n.getAttribute("data-open")); return; }
  if((n = e.target.closest("[data-close]"))){ closeSheet(); return; }
});
document.addEventListener("input", function(e){
  if(e.target.id === "q"){ S.q = e.target.value; var g = document.querySelector(".grid"); if(g) g.innerHTML = ingChips(); updateResults(); }
});
document.addEventListener("keydown", function(e){ if(e.key === "Escape") closeSheet(); });
document.getElementById("jump").addEventListener("click", function(){
  var rb = document.querySelector(".resbar");
  if(rb) rb.scrollIntoView({behavior:"smooth", block:"start"});
});
$("#resetBtn").addEventListener("click", function(){
  S.have = ["salt","water","oil"]; S.time = 0; S.diets = []; S.onepot = false; S.econ = false; S.q = "";
  save(); render(); toast("اتمسح — ابدأ من الأول");
});
$("#sheet").addEventListener("click", function(e){ if(e.target.id === "sheet") closeSheet(); });
$("#timerbar").addEventListener("click", function(e){
  if(e.target.closest("[data-stoptimer]")) stopTimer();
});

load(); S.recipeSrv = 4; render();
})();
