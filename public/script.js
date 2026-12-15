const menuButton = document.querySelector(".menu-toggle");
const nav = document.querySelector(".nav");
menuButton?.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(open));
});
nav?.querySelectorAll("a").forEach(a => a.addEventListener("click", () => {
  nav.classList.remove("open");
  menuButton?.setAttribute("aria-expanded", "false");
}));

const voteButton = document.getElementById("voteButton");
const voteMessage = document.getElementById("voteMessage");
voteButton?.addEventListener("click", async () => {
  voteButton.disabled = true;
  voteMessage.textContent = "Засчитываем голос…";
  try {
    const response = await fetch("/api/vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Не удалось учесть голос.");
    voteMessage.textContent = data.message;
  } catch (error) {
    voteMessage.textContent = error.message || "Ошибка соединения. Попробуйте ещё раз.";
  } finally {
    voteButton.disabled = false;
  }
});
