const form = document.querySelector("#text-updates");
const status = document.querySelector("#signup-status");
const api = window.LOLA_CONFIG?.apiBase || window.LOLA_API_BASE;
if (api) {
  const url = new URL("/api/public/gallery/text-updates", api);
  fetch(url, { cache: "no-store" })
    .then(response => {
      if (!response.ok) throw new Error();
      form.hidden = false;
      status.textContent = "";
    })
    .catch(() => { status.textContent = "Text signup is temporarily unavailable."; });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    status.textContent = "Saving your signup…";
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: form.elements.mobile.value, consent: form.elements.consent.checked })
      });
      if (!response.ok) {
        status.textContent = response.status === 422
          ? "Enter a valid U.S. mobile number and confirm your consent."
          : "We couldn’t save your signup. Please try again later.";
        return;
      }
      form.reset();
      status.textContent = "Thanks. Your signup was recorded.";
    } catch {
      status.textContent = "We couldn’t save your signup. Please try again later.";
    } finally {
      button.disabled = false;
    }
  });
} else {
  status.textContent = "Text signup is temporarily unavailable.";
}
