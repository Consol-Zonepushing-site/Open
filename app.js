const $ = (id) => document.getElementById(id);
let admin = null;
let cache = { players: [], orders: [], products: [] };
let orderFilter = "All";
let modalMode = null;
let modalRecord = null;

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2800);
}
async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function showLogin(message = "") {
  $("loginView").classList.remove("hidden"); $("appView").classList.add("hidden");
  $("loginMessage").textContent = message;
}
function showApp() {
  $("loginView").classList.add("hidden"); $("appView").classList.remove("hidden");
  $("adminIdentity").textContent = `${admin?.name || "Admin"} • ${admin?.email || ""}`;
  loadAll();
}
async function initGoogle() {
  const config = await api("/api/config");
  if (!config.googleClientId) { $("loginMessage").textContent = "Google login is not configured yet. Follow the setup guide."; return; }
  const waitForGoogle = setInterval(() => {
    if (window.google?.accounts?.id) {
      clearInterval(waitForGoogle);
      google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: async (response) => {
          try {
            $("loginMessage").textContent = "Checking Google account and sending OTP…";
            await api("/api/auth/google", { method: "POST", body: JSON.stringify({ credential: response.credential }) });
            $("otpBox").classList.remove("hidden");
            $("loginMessage").textContent = "OTP sent to your approved email. Check Inbox / Spam.";
          } catch (e) { $("loginMessage").textContent = e.message; }
        }
      });
      google.accounts.id.renderButton($("googleButton"), { theme: "filled_black", size: "large", shape: "pill", text: "signin_with", width: 260 });
    }
  }, 150);
  setTimeout(() => clearInterval(waitForGoogle), 10000);
}
$("verifyOtpBtn").addEventListener("click", async () => {
  try {
    const otp = $("otpInput").value.trim();
    const result = await api("/api/auth/verify-otp", { method: "POST", body: JSON.stringify({ otp }) });
    admin = result.admin; showApp();
  } catch (e) { $("loginMessage").textContent = e.message; }
});
async function checkSession() {
  try {
    const result = await api("/api/auth/me");
    if (result.admin) { admin = result.admin; showApp(); }
    else showLogin();
  } catch { showLogin(); }
}
async function loadAll() {
  try {
    const [p, o, pr] = await Promise.all([api("/api/players"), api("/api/orders"), api("/api/products")]);
    cache.players = p.list || []; cache.orders = o.list || []; cache.products = pr.list || [];
    renderAll();
  } catch (e) { toast(e.message); }
}
function recordId(r) { return r.Id ?? r.id ?? r.ID; }
function statusClass(s) { return String(s || "Pending").replace(/\s/g, "-"); }
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }
function renderAll() {
  $("statPlayers").textContent = cache.players.length;
  $("statPending").textContent = cache.orders.filter(x => x.Status === "Pending").length;
  $("statProducts").textContent = cache.products.length;
  $("statConfirmed").textContent = cache.orders.filter(x => x.Status === "Confirmed").length;
  $("playersRows").innerHTML = cache.players.map(r => `<tr>
    <td>${esc(recordId(r))}</td><td>${esc(r.PlayerName)}</td><td>${esc(r.UID)}</td><td>${esc(r.Email)}</td>
    <td><span class="status ${statusClass(r.Status)}">${esc(r.Status || "Pending")}</span></td><td>${esc(r.BanUntil || "—")}</td>
    <td class="actions"><button class="btn mini warn" data-player-action="temp" data-id="${recordId(r)}">Temp ban</button><button class="btn mini danger" data-player-action="perm" data-id="${recordId(r)}">Permanent</button><button class="btn mini good" data-player-action="restore" data-id="${recordId(r)}">Restore</button><button class="btn mini danger" data-player-action="delete" data-id="${recordId(r)}">Delete</button></td>
  </tr>`).join("") || `<tr><td colspan="7">No players yet.</td></tr>`;
  const orders = cache.orders.filter(r => orderFilter === "All" || r.Status === orderFilter);
  $("ordersRows").innerHTML = orders.map(r => `<tr>
    <td>${esc(recordId(r))}</td><td>${esc(r.OrderCode)}</td><td>${esc(r.PlayerName)}</td><td>${esc(r.Product)}</td><td>${esc(r.Amount)}</td>
    <td><span class="status ${statusClass(r.Status)}">${esc(r.Status || "Pending")}</span></td>
    <td class="actions"><button class="btn mini good" data-order-action="Confirmed" data-id="${recordId(r)}">Confirm</button><button class="btn mini danger" data-order-action="Cancelled" data-id="${recordId(r)}">Cancel</button></td>
  </tr>`).join("") || `<tr><td colspan="7">No orders in this view.</td></tr>`;
  $("productsGrid").innerHTML = cache.products.map(r => `<article class="product-card">
    ${r.ImageURL ? `<img src="${esc(r.ImageURL)}" alt="">` : `<div class="product-placeholder"></div>`}
    <div class="pbody"><h4>${esc(r.Name)}</h4><p>${esc(r.Description)}</p><b>₹${esc(r.Price)} • Stock: ${esc(r.Stock)}</b>
    <div class="actions" style="margin-top:12px"><button class="btn mini" data-product-edit="${recordId(r)}">Edit</button><button class="btn mini danger" data-product-delete="${recordId(r)}">Delete</button></div></div>
  </article>`).join("") || `<div class="panel">No products yet. Use Add Product.</div>`;
}
function switchSection(name) {
  document.querySelectorAll(".content-section").forEach(x => x.classList.add("hidden"));
  $(`section-${name}`).classList.remove("hidden");
  document.querySelectorAll(".nav-btn").forEach(x => x.classList.toggle("active", x.dataset.section === name));
  $("pageTitle").textContent = name.charAt(0).toUpperCase() + name.slice(1);
  if (name === "qr") makeQr();
}
document.querySelectorAll(".nav-btn").forEach(b => b.addEventListener("click", () => switchSection(b.dataset.section)));
document.querySelectorAll("[data-jump]").forEach(b => b.addEventListener("click", () => switchSection(b.dataset.jump)));
$("refreshBtn").addEventListener("click", loadAll);
$("logoutBtn").addEventListener("click", async () => { await api("/api/auth/logout", { method: "POST" }); admin = null; showLogin("You have logged out."); });
document.querySelectorAll("[data-order-filter]").forEach(b => b.addEventListener("click", () => {
  orderFilter = b.dataset.orderFilter;
  document.querySelectorAll("[data-order-filter]").forEach(x => x.classList.toggle("active", x === b));
  renderAll();
}));

function openModal(title, fields, mode, record = null) {
  modalMode = mode; modalRecord = record;
  $("modalTitle").textContent = title;
  $("modalFields").innerHTML = fields.map(f => {
    const value = record?.[f.name] ?? f.value ?? "";
    const input = f.options
      ? `<select name="${f.name}">${f.options.map(o => `<option ${String(value) === o ? "selected" : ""}>${o}</option>`).join("")}</select>`
      : `<input name="${f.name}" type="${f.type || "text"}" value="${esc(value)}" ${f.required ? "required" : ""} ${f.wide ? 'class="wide"' : ""}>`;
    return `<label class="${f.wide ? "wide" : ""}">${f.label}${input}</label>`;
  }).join("");
  $("recordDialog").showModal();
}
function closeModal() { $("recordDialog").close(); }
$("closeModal").onclick = closeModal; $("cancelModal").onclick = closeModal;
$("addPlayerBtn").onclick = () => openModal("Add Player", [
  {name:"PlayerName",label:"Player Name",required:true},{name:"UID",label:"Free Fire UID",required:true},
  {name:"Email",label:"Email",type:"email"},{name:"Status",label:"Status",options:["Pending","Active","Temporary Ban","Permanent Ban"]}
], {table:"players", action:"create"});
$("addOrderBtn").onclick = () => openModal("Add Order", [
  {name:"OrderCode",label:"Order Code",required:true},{name:"PlayerName",label:"Player Name",required:true},
  {name:"UID",label:"Player UID"},{name:"Product",label:"Product",required:true},
  {name:"Amount",label:"Amount",type:"number"},{name:"Status",label:"Status",options:["Pending","Confirmed","Cancelled"]}
], {table:"orders", action:"create"});
$("addProductBtn").onclick = () => openModal("Add Product", [
  {name:"Name",label:"Product Name",required:true},{name:"Price",label:"Price",type:"number"},
  {name:"Stock",label:"Stock",type:"number"},{name:"ImageURL",label:"Image URL"},
  {name:"Description",label:"Description",wide:true},{name:"Active",label:"Active",options:["Yes","No"]}
], {table:"products", action:"create"});
$("recordForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const values = Object.fromEntries(new FormData(e.currentTarget).entries());
  if (values.Amount !== undefined) values.Amount = Number(values.Amount || 0);
  if (values.Price !== undefined) values.Price = Number(values.Price || 0);
  if (values.Stock !== undefined) values.Stock = Number(values.Stock || 0);
  try {
    if (modalMode.action === "create") await api(`/api/${modalMode.table}`, { method:"POST", body:JSON.stringify(values) });
    else await api(`/api/${modalMode.table}/${recordId(modalRecord)}`, { method:"PATCH", body:JSON.stringify(values) });
    closeModal(); toast("Saved successfully."); await loadAll();
  } catch (err) { toast(err.message); }
});
document.addEventListener("click", async (e) => {
  const order = e.target.closest("[data-order-action]");
  const player = e.target.closest("[data-player-action]");
  const edit = e.target.closest("[data-product-edit]");
  const del = e.target.closest("[data-product-delete]");
  try {
    if (order) {
      await api(`/api/orders/${order.dataset.id}`, { method:"PATCH", body:JSON.stringify({ Status:order.dataset.orderAction }) });
      toast(`Order ${order.dataset.orderAction.toLowerCase()}.`); await loadAll();
    }
    if (player) {
      const id = player.dataset.id, action = player.dataset.playerAction;
      if (action === "delete") {
        if (!confirm("Permanently delete this website player record?")) return;
        await api(`/api/players/${id}`, { method:"DELETE" });
      } else if (action === "temp") {
        const days = Number(prompt("Temporary ban duration in days (1–365):", "7"));
        if (!Number.isInteger(days) || days < 1 || days > 365) return toast("Enter a number from 1 to 365.");
        const until = new Date(Date.now() + days * 86400000).toISOString();
        await api(`/api/players/${id}`, { method:"PATCH", body:JSON.stringify({ Status:"Temporary Ban", BanUntil:until }) });
      } else if (action === "perm") {
        if (!confirm("Permanently suspend this website account?")) return;
        await api(`/api/players/${id}`, { method:"PATCH", body:JSON.stringify({ Status:"Permanent Ban", BanUntil:"" }) });
      } else {
        await api(`/api/players/${id}`, { method:"PATCH", body:JSON.stringify({ Status:"Active", BanUntil:"" }) });
      }
      toast("Player updated."); await loadAll();
    }
    if (edit) {
      const r = cache.products.find(x => String(recordId(x)) === edit.dataset.productEdit);
      if (r) openModal("Edit Product", [
        {name:"Name",label:"Product Name",required:true},{name:"Price",label:"Price",type:"number"},
        {name:"Stock",label:"Stock",type:"number"},{name:"ImageURL",label:"Image URL"},
        {name:"Description",label:"Description",wide:true},{name:"Active",label:"Active",options:["Yes","No"]}
      ], {table:"products", action:"edit"}, r);
    }
    if (del) {
      if (!confirm("Delete this product?")) return;
      await api(`/api/products/${del.dataset.productDelete}`, {method:"DELETE"}); toast("Product deleted."); await loadAll();
    }
  } catch (err) { toast(err.message); }
});
function makeQr() {
  const url = `${location.origin}/register`;
  $("registerUrl").textContent = url;
  $("qrCanvas").innerHTML = "";
  if (window.QRCode) new QRCode($("qrCanvas"), { text:url, width:150, height:150, correctLevel:QRCode.CorrectLevel.M });
}
$("copyRegisterUrl").onclick = async () => { await navigator.clipboard.writeText($("registerUrl").textContent); toast("Registration link copied."); };
$("publicRegisterForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.currentTarget).entries());
  try {
    const result = await api("/api/public/register", {method:"POST", body:JSON.stringify(data)});
    $("registerMessage").textContent = result.message; e.currentTarget.reset();
  } catch (err) { $("registerMessage").textContent = err.message; }
});

async function start() {
  if (location.pathname === "/register") {
    $("registerView").classList.remove("hidden"); $("loginView").classList.add("hidden"); $("appView").classList.add("hidden"); return;
  }
  await initGoogle();
  await checkSession();
}
start().catch(e => showLogin(e.message));
