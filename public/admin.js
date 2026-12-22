const $=id=>document.getElementById(id);
async function api(url,opts={}){const r=await fetch(url,{credentials:"same-origin",...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Request failed");return d;}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function money(v){return "$"+Number(v||0).toFixed(2);}
async function check(){
 try{
  await api("/api/admin/me");
  $("loginView").hidden=true;
  $("dashboardView").hidden=false;
  $("dashboardError").textContent="";
  try{await refresh();await loadSettings();}
  catch(err){$("dashboardError").textContent=`Signed in, but the dashboard could not load: ${err.message}`;}
 }catch{
  $("loginView").hidden=false;
  $("dashboardView").hidden=true;
 }
}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.target);try{await api("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(f))});$("loginError").textContent="";await check();}catch(err){$("loginError").textContent=err.message;}});
$("logoutBtn").addEventListener("click",async()=>{await api("/api/admin/logout",{method:"POST"});location.reload();});
$("refreshBtn").addEventListener("click",refresh);
async function refresh(){
 const d=await api("/api/admin/dashboard"),c=d.counts;
 $("statTotal").textContent=c.total||0;$("statReview").textContent=c.review||0;$("statPending").textContent=c.pending||0;$("statRevenue").textContent=money(c.revenue);
 $("ordersBody").innerHTML=d.orders.map(o=>`<tr><td><b>${esc(o.order_code)}</b><small>${new Date(o.created_at).toLocaleString()}</small></td><td>${esc(o.roblox_username)}</td><td>${Number(o.robux_amount).toLocaleString()}</td><td>${money(o.total_usd)}<small>${Number(o.total_khr).toLocaleString()} KHR</small></td><td>${esc(o.payment_method)}<small>${esc(o.payment_reference||"No reference")}</small></td><td>${o.proof_file?`<a target="_blank" rel="noopener" href="/api/admin/proofs/${encodeURIComponent(o.proof_file)}">View proof ↗</a>`:"—"}</td><td><select class="status-select" data-status="${o.id}">${["pending_payment","payment_review","paid","processing","completed","cancelled","refunded"].map(s=>`<option ${s===o.status?"selected":""} value="${s}">${s.replaceAll("_"," ")}</option>`).join("")}</select><input class="note-input" data-note="${o.id}" placeholder="Admin note" value="${esc(o.admin_note||"")}"></td><td><button class="mini-save" data-save="${o.id}">Save</button></td></tr>`).join("");
 document.querySelectorAll("[data-save]").forEach(b=>b.onclick=async()=>{const id=b.dataset.save;try{await api(`/api/admin/orders/${id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:document.querySelector(`[data-status="${id}"]`).value,note:document.querySelector(`[data-note="${id}"]`).value})});b.textContent="Saved";setTimeout(()=>b.textContent="Save",1200);await refresh();}catch(e){alert(e.message);}});
}
async function loadSettings(){
 const s=await api("/api/store"),f=$("settingsForm");
 for(const [k,v] of Object.entries({store_name:s.storeName,unit_price_usd:s.unitPriceUsd,usd_to_khr:s.usdToKhr,currency_default:"USD",store_notice:s.notice,support_telegram:s.supportTelegram})) if(f.elements[k]) f.elements[k].value=v;
 s.paymentMethods.forEach(m=>{const id=m.name.startsWith("ABA")?"aba":m.name.startsWith("ACLEDA")?"acleda":"wing";if(m.qr){$(id+"Preview").src=m.qr;$(id+"Preview").hidden=false;}});
}
$("settingsForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.target);const data=Object.fromEntries(f);try{await api("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});$("settingsMessage").textContent="Settings saved.";setTimeout(()=>$("settingsMessage").textContent="",2500);}catch(err){$("settingsMessage").textContent=err.message;}});
document.querySelectorAll(".qr-admin-grid form").forEach(form=>form.addEventListener("submit",async e=>{e.preventDefault();const method=form.dataset.method;try{const d=await api(`/api/admin/qr/${method}`,{method:"POST",body:new FormData(form)});$(method+"Preview").src=d.path;$(method+"Preview").hidden=false;alert("QR image uploaded.");}catch(err){alert(err.message);}}));
check();
