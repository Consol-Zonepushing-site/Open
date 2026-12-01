const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
$("#year").textContent = new Date().getFullYear();

$("#menuToggle").addEventListener("click", () => $("#mainNav").classList.toggle("open"));
$$('#mainNav a').forEach(a => a.addEventListener("click", () => $("#mainNav").classList.remove("open")));

const modal = $("#adminModal");
$("#adminOpen").addEventListener("click", () => { modal.classList.add("open"); modal.setAttribute("aria-hidden","false"); });
$("#modalClose").addEventListener("click", closeModal);
modal.addEventListener("click", e => { if(e.target === modal) closeModal(); });
function closeModal(){ modal.classList.remove("open"); modal.setAttribute("aria-hidden","true"); }

let players = [
  {id:"FF-1001",name:"Player One",status:"Active"},
  {id:"FF-1002",name:"Player Two",status:"Active"},
  {id:"FF-1003",name:"Player Three",status:"Timed ban"}
];
let orders = [
  {id:"ORD-001",customer:"Sample Player",item:"Starter Pack",amount:"₹99",status:"Pending"},
  {id:"ORD-002",customer:"Demo User",item:"Pro Pack",amount:"₹199",status:"Confirmed"},
  {id:"ORD-003",customer:"Player Three",item:"Custom Pack",amount:"₹149",status:"Cancelled"}
];
let products = [{name:"Starter Pack",price:"99",stock:"Available"},{name:"Pro Pack",price:"199",stock:"Available"}];
let qrs = [{name:"Demo UPI QR",note:"Replace only after secure backend setup"}];
let activeTab = "overview";

$("#demoAdmin").addEventListener("click", () => {
  closeModal();
  $("#adminShell").hidden = false;
  renderAdmin();
});
$("#closeAdmin").addEventListener("click", () => $("#adminShell").hidden = true);
$$(".side-link").forEach(btn => btn.addEventListener("click", () => {
  activeTab = btn.dataset.tab;
  $$(".side-link").forEach(x => x.classList.toggle("active", x === btn));
  renderAdmin();
}));

function renderAdmin(){
  const title = {overview:"Overview",players:"Players",orders:"Orders",products:"Products",qrs:"QR Codes"}[activeTab];
  $("#tabTitle").textContent = title;
  const target = $("#adminContent");
  if(activeTab === "overview"){
    target.innerHTML = `<div class="admin-cards">
      <div class="metric"><span>TOTAL PLAYERS</span><strong>${players.length}</strong></div>
      <div class="metric"><span>TOTAL ORDERS</span><strong>${orders.length}</strong></div>
      <div class="metric"><span>PRODUCTS</span><strong>${products.length}</strong></div>
      <div class="metric"><span>QR ENTRIES</span><strong>${qrs.length}</strong></div></div>
      <div class="admin-box"><h3>Recent orders</h3>${orderTable()}</div>
      <div class="admin-box"><h3>Before going live</h3><p class="muted">Connect a protected API, verify admin identity on the server, and store the NocoDB token only in backend secrets. This preview is not an authentication system.</p></div>`;
  } else if(activeTab === "players"){
    target.innerHTML = `<div class="admin-box"><h3>Add player (local preview)</h3><form class="admin-form" id="playerForm"><input name="id" placeholder="Player / Game ID" required><input name="name" placeholder="Player name" required><button class="admin-btn">Add player</button></form>${playerTable()}</div>`;
    $("#playerForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.target);players.push({id:f.get("id"),name:f.get("name"),status:"Active"});renderAdmin();});
    bindPlayerActions();
  } else if(activeTab === "orders"){
    target.innerHTML = `<div class="admin-box"><h3>Add order (local preview)</h3><form class="admin-form" id="orderForm"><input name="customer" placeholder="Customer" required><input name="item" placeholder="Product" required><input name="amount" placeholder="Amount e.g. ₹99" required><button class="admin-btn">Add order</button></form>${orderTable(true)}</div>`;
    $("#orderForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.target);orders.unshift({id:"ORD-"+String(Date.now()).slice(-5),customer:f.get("customer"),item:f.get("item"),amount:f.get("amount"),status:"Pending"});renderAdmin();});
    bindOrderActions();
  } else if(activeTab === "products"){
    target.innerHTML = `<div class="admin-box"><h3>Add product (local preview)</h3><form class="admin-form" id="productForm"><input name="name" placeholder="Product name" required><input name="price" placeholder="Price ₹" required><button class="admin-btn">Add product</button></form>${productTable()}</div>`;
    $("#productForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.target);products.push({name:f.get("name"),price:f.get("price"),stock:"Available"});renderAdmin();});
    $$(".delete-product").forEach(b=>b.addEventListener("click",()=>{products.splice(+b.dataset.index,1);renderAdmin();}));
  } else {
    target.innerHTML = `<div class="admin-box"><h3>QR entries (local preview)</h3><p class="muted">Do not collect or display payment QR codes until you have a secure, verified payment workflow.</p><form class="admin-form" id="qrForm"><input name="name" placeholder="QR label" required><input name="note" placeholder="Description" required><button class="admin-btn">Add label</button></form>${qrs.map(q=>`<div class="status-row"><span>${escapeHTML(q.name)}</span><b>${escapeHTML(q.note)}</b></div>`).join("")}</div>`;
    $("#qrForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.target);qrs.push({name:f.get("name"),note:f.get("note")});renderAdmin();});
  }
}
function badge(status){let c=status==="Confirmed"||status==="Active"?"":" "+(status==="Pending"?"pending":"cancelled");return `<span class="tag${c}">${escapeHTML(status)}</span>`;}
function playerTable(){return `<table class="admin-table"><thead><tr><th>PLAYER ID</th><th>NAME</th><th>STATUS</th><th>PREVIEW ACTIONS</th></tr></thead><tbody>${players.map((p,i)=>`<tr><td>${escapeHTML(p.id)}</td><td>${escapeHTML(p.name)}</td><td>${badge(p.status)}</td><td><button class="admin-btn" data-player="${i}" data-action="toggle">Toggle status</button><button class="admin-btn danger" data-player="${i}" data-action="delete">Delete</button></td></tr>`).join("")}</tbody></table>`;}
function orderTable(actions=false){return `<table class="admin-table"><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>ITEM</th><th>AMOUNT</th><th>STATUS</th>${actions?"<th>ACTIONS</th>":""}</tr></thead><tbody>${orders.map((o,i)=>`<tr><td>${escapeHTML(o.id)}</td><td>${escapeHTML(o.customer)}</td><td>${escapeHTML(o.item)}</td><td>${escapeHTML(o.amount)}</td><td>${badge(o.status)}</td>${actions?`<td><button class="admin-btn" data-order="${i}" data-action="confirm">Confirm</button><button class="admin-btn danger" data-order="${i}" data-action="cancel">Cancel</button></td>`:""}</tr>`).join("")}</tbody></table>`;}
function productTable(){return `<table class="admin-table"><thead><tr><th>PRODUCT</th><th>PRICE (₹)</th><th>AVAILABILITY</th><th></th></tr></thead><tbody>${products.map((p,i)=>`<tr><td>${escapeHTML(p.name)}</td><td>${escapeHTML(p.price)}</td><td>${escapeHTML(p.stock)}</td><td><button class="admin-btn danger delete-product" data-index="${i}">Delete</button></td></tr>`).join("")}</tbody></table>`;}
function bindPlayerActions(){$$("[data-player]").forEach(b=>b.addEventListener("click",()=>{const i=+b.dataset.player;if(b.dataset.action==="delete")players.splice(i,1);else players[i].status=players[i].status==="Active"?"Timed ban":"Active";renderAdmin();}));}
function bindOrderActions(){$$("[data-order]").forEach(b=>b.addEventListener("click",()=>{const o=orders[+b.dataset.order];o.status=b.dataset.action==="confirm"?"Confirmed":"Cancelled";renderAdmin();}));}
function escapeHTML(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
renderAdmin();
