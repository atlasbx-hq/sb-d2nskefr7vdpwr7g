/* Passcode gate: decrypts the AES-256-GCM payload in the browser. */
(function(){
"use strict";
var KEY_STORE = "sb_key_v1";
function b64d(s){ var b=atob(s), a=new Uint8Array(b.length); for(var i=0;i<b.length;i++) a[i]=b.charCodeAt(i); return a; }
function b64e(buf){ var a=new Uint8Array(buf), s=""; for(var i=0;i<a.length;i++) s+=String.fromCharCode(a[i]); return btoa(s); }
function deriveBits(pw, salt, iter){
  return crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"])
    .then(function(k){ return crypto.subtle.deriveBits({name:"PBKDF2", salt:salt, iterations:iter, hash:"SHA-256"}, k, 256); });
}
function decryptWith(rawKey, p){
  return crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["decrypt"])
    .then(function(k){ return crypto.subtle.decrypt({name:"AES-GCM", iv:b64d(p.iv), additionalData:new TextEncoder().encode("storyboard")}, k, b64d(p.ct)); })
    .then(function(pt){ return JSON.parse(new TextDecoder().decode(pt)); });
}
function show(data){
  window.STORYBOARD = data;
  document.getElementById("gateForm").parentNode.hidden = true;
  document.getElementById("app").hidden = false;
  document.body.setAttribute("data-page", window.SB_PAGE || "home");
  window.StoryboardRender();
  addLock();
}
function addLock(){
  var nav = document.querySelector(".nav"); if(!nav || !localStorage.getItem(KEY_STORE)) return;
  var a = document.createElement("a"); a.href = "#"; a.textContent = "Lock";
  a.addEventListener("click", function(e){ e.preventDefault(); localStorage.removeItem(KEY_STORE); location.reload(); });
  nav.appendChild(a);
}
function start(){
  var p = window.SB_PAYLOAD;
  if(!(window.crypto && crypto.subtle)){ document.getElementById("gateErr").textContent = "This browser can't unlock the board. Open it over https."; return; }
  var saved = null; try { saved = localStorage.getItem(KEY_STORE); } catch(e){}
  if (saved){
    try { var s = JSON.parse(saved);
      if (s.salt === p.salt){ decryptWith(b64d(s.key), p).then(show, function(){ localStorage.removeItem(KEY_STORE); }); }
      else { localStorage.removeItem(KEY_STORE); }
    } catch(e){ localStorage.removeItem(KEY_STORE); }
  }
  var form = document.getElementById("gateForm");
  form.addEventListener("submit", function(e){
    e.preventDefault();
    var pw = document.getElementById("pw").value, err = document.getElementById("gateErr"), btn = document.getElementById("unlockBtn");
    err.textContent = ""; btn.disabled = true; btn.textContent = "Unlocking…";
    deriveBits(pw, b64d(p.salt), p.iter).then(function(raw){
      return decryptWith(raw, p).then(function(data){
        if (document.getElementById("rem").checked){ try { localStorage.setItem(KEY_STORE, JSON.stringify({salt:p.salt, key:b64e(raw)})); } catch(e){} }
        document.getElementById("pw").value = "";
        show(data);
      });
    }).catch(function(){ err.textContent = "That passcode didn't work. Try again."; })
      .then(function(){ btn.disabled = false; btn.textContent = "Unlock"; });
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
