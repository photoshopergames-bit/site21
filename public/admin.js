const $ = id => document.getElementById(id);
const loginPanel = $("loginPanel"), dashboard = $("dashboard");
async function api(url, options = {}) {
  const r = await fetch(url, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...options });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Ошибка запроса");
  return data;
}
async function loadStats() {
  const s = await api("/api/admin/stats");
  $("total").textContent = s.total.toLocaleString("ru-RU");
  $("today").textContent = s.today.toLocaleString("ru-RU");
  $("last7").textContent = s.last7.toLocaleString("ru-RU");
  $("updated").textContent = "Последнее обновление: " + s.updatedAt;
}
function showDashboard() { loginPanel.hidden = true; dashboard.hidden = false; loadStats().catch(showLogin); }
function showLogin() { dashboard.hidden = true; loginPanel.hidden = false; }
function message(id, text) { $(id).textContent = text; }
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault(); message("loginMessage", "Проверяем…");
  try { await api("/api/admin/login", { method: "POST", body: JSON.stringify({ password: $("password").value }) }); $("password").value = ""; showDashboard(); }
  catch (err) { message("loginMessage", err.message); }
});
$("refresh").addEventListener("click", () => loadStats().then(() => message("adminMessage", "Данные обновлены.")).catch(e => message("adminMessage", e.message)));
$("reset").addEventListener("click", async () => {
  if (!confirm("Точно сбросить все голоса? Это действие нельзя отменить.")) return;
  try { await api("/api/admin/reset", { method: "POST", body: "{}" }); await loadStats(); message("adminMessage", "Счётчик сброшен."); }
  catch (e) { message("adminMessage", e.message); }
});
$("logout").addEventListener("click", async () => { try { await api("/api/admin/logout", { method: "POST", body: "{}" }); showLogin(); } catch (e) { message("adminMessage", e.message); } });
api("/api/admin/stats").then(showDashboard).catch(showLogin);
