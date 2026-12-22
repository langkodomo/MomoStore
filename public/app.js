let store = null, activeOrder = null;
const $ = id => document.getElementById(id);
async function api(url, options={}) {
  const r = await fetch(url, options); const data = await r.json().catch(()=>({}));
  if (!r.ok) throw new Error(data.error || "Request failed."); return data;
}
function fmt(usd, khr, currency) { return currency === "KHR" ? `${Number(khr).toLocaleString()} ៛` : `$${Number(usd).toFixed(2)}`; }
async function loadStore() {
  store = await api("/api/store");
  document.querySelector(".brand").innerHTML = `<span class="brand-mark">M</span><span>${escapeHtml(store.storeName.toUpperCase())}<small>DIGITAL GOODS</small></span>`;
  $("storeNotice").textContent = store.notice || "Payments are reviewed manually by our admin team.";
  updateTotal();
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function updateTotal() {
  if (!store) return;
  const amount = Math.max(0, Number($("amount").value || 0));
  const usd = amount * store.unitPriceUsd, khr = Math.round(usd * store.usdToKhr);
  $("total").textContent = fmt(usd, khr, $("currency").value);
  $("rateHint").textContent = `${store.unitPriceUsd} USD per Robux · rate ${store.usdToKhr.toLocaleString()} KHR/USD`;
}
document.querySelectorAll("[data-amount]").forEach(b => b.addEventListener("click",()=>{$("amount").value=b.dataset.amount;updateTotal();}));
$("amount").addEventListener("input", updateTotal); $("currency").addEventListener("change", updateTotal);
$("orderForm").addEventListener("submit", async e => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true; btn.textContent = "Creating…";
  try {
    const data = await api("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      username:$("username").value, amount:Number($("amount").value), currency:$("currency").value, paymentMethod:$("paymentMethod").value
    })});
    activeOrder = data.orderCode;
    $("newOrderCode").textContent = activeOrder;
    $("modalTotal").textContent = fmt(data.totalUsd,data.totalKhr,data.currency);
    const method = $("paymentMethod").value, item = store.paymentMethods.find(x=>x.name===method);
    $("qrWrap").innerHTML = item && item.qr ? `<img src="${item.qr}" alt="${escapeHtml(method)} QR"><small>${escapeHtml(method)} · Scan with your banking app</small>` : `<div class="qr-placeholder">QR NOT CONFIGURED</div><small>Admin has not uploaded the ${escapeHtml(method)} QR yet. Contact store support before paying.</small>`;
    $("proofMessage").textContent = ""; $("paymentModal").hidden = false;
  } catch(err) { alert(err.message); }
  finally { btn.disabled = false; btn.innerHTML = 'Continue to payment <b>→</b>'; }
});
$("closeModal").addEventListener("click",()=>$("paymentModal").hidden=true);
$("paymentModal").addEventListener("click",e=>{if(e.target===$("paymentModal")) $("paymentModal").hidden=true;});
$("proofForm").addEventListener("submit",async e=>{
  e.preventDefault(); if(!activeOrder) return;
  const fd = new FormData(e.target);
  try { const d=await api(`/api/orders/${activeOrder}/proof`,{method:"POST",body:fd}); $("proofMessage").textContent=d.message; $("proofMessage").className="success"; }
  catch(err){$("proofMessage").textContent=err.message;$("proofMessage").className="error";}
});
$("trackForm").addEventListener("submit",async e=>{
  e.preventDefault(); const code=$("trackCode").value.trim().toUpperCase();
  try { const o=await api(`/api/orders/${encodeURIComponent(code)}`); $("trackResult").innerHTML=`<div class="track-card"><div><small>ORDER ID</small><b>${escapeHtml(o.order_code)}</b></div><div><small>ROBLOX USERNAME</small><b>${escapeHtml(o.roblox_username)}</b></div><div><small>QUANTITY</small><b>${Number(o.robux_amount).toLocaleString()} R$</b></div><div><small>STATUS</small><b class="status status-${o.status}">${o.status.replaceAll("_"," ")}</b></div><div><small>TOTAL</small><b>${fmt(o.total_usd,o.total_khr,o.currency)}</b></div></div>`; }
  catch(err){$("trackResult").textContent=err.message;}
});
$("year").textContent=new Date().getFullYear();
loadStore().catch(()=>{$("storeNotice").textContent="Store is temporarily unavailable.";});