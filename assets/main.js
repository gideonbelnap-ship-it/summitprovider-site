// FormSubmit inbox. Not shown on the site.
// After the inbox exists, submit the form once and click the FormSubmit activation email.
const FORM_EMAIL = "gideon@summitproviderstaffing.com";

const site = JSON.parse(document.getElementById("site-config")?.textContent || "{}");

const toggle = document.querySelector("[data-nav-toggle]");
const nav = document.querySelector("[data-nav]");

if (toggle && nav) {
  const setOpen = (open) => {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Close" : "Menu";
  };
  toggle.addEventListener("click", () => {
    const open = !nav.classList.contains("is-open");
    setOpen(open);
    if (open) nav.querySelector("a")?.focus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setOpen(false));
  });
}

const params = new URLSearchParams(location.search);

document.querySelectorAll("form[data-form]").forEach((form) => {
  const specialty = params.get("specialty");
  const select = form.querySelector('[name="specialty"]');
  if (specialty && select && [...select.options].some((option) => option.value === specialty)) {
    select.value = specialty;
  }
  form.addEventListener("submit", (event) => onSubmit(event, form));
});

function formSubmitUrl(ajax) {
  const email = encodeURIComponent(FORM_EMAIL);
  return ajax ? `https://formsubmit.co/ajax/${email}` : `https://formsubmit.co/${email}`;
}

document.querySelectorAll("form[data-form]").forEach((form) => {
  form.action = formSubmitUrl(false);
});

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function validate(form) {
  const errors = [];
  form.querySelectorAll("[required]").forEach((field) => {
    field.removeAttribute("aria-invalid");
    if (!String(field.value || "").trim()) {
      field.setAttribute("aria-invalid", "true");
      errors.push(`${labelFor(field)} is required.`);
    }
  });
  const email = form.querySelector('[type="email"]');
  if (email && email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
    email.setAttribute("aria-invalid", "true");
    errors.push("Enter a valid email address.");
  }
  const headcount = form.querySelector('[name="headcount"]');
  if (headcount && headcount.value && Number(headcount.value) < 1) {
    headcount.setAttribute("aria-invalid", "true");
    errors.push("Number of positions should be at least 1.");
  }
  return errors;
}

function labelFor(field) {
  const label = field.closest("label");
  if (!label) return field.name || "This field";
  const clone = label.cloneNode(true);
  clone.querySelectorAll("input, select, textarea, .req, .hint").forEach((node) => node.remove());
  return clone.textContent.replace(/\s+/g, " ").trim() || field.name;
}

function collect(form) {
  const data = {};
  [...form.elements].forEach((field) => {
    if (!field.name || field.type === "submit" || field.name === "_honey") return;
    data[field.name] = String(field.value || "").trim();
  });
  return data;
}

function messageBody(form) {
  const lines = [];
  [...form.elements].forEach((field) => {
    if (!field.name || field.type === "submit" || field.name.startsWith("_")) return;
    const value = String(field.value || "").trim();
    if (!value) return;
    lines.push(`${labelFor(field)}: ${value}`);
  });
  return lines.join("\n");
}


function showStatus(form, html) {
  const status = form.querySelector("[data-status]");
  if (status) status.innerHTML = html;
}

async function onSubmit(event, form) {
  event.preventDefault();
  const errors = validate(form);
  if (errors.length) {
    showStatus(form, `<p class="form-error">${errors.map(esc).join("<br>")}</p>`);
    form.querySelector("[aria-invalid='true']")?.focus();
    return;
  }
  const honeypot = form.elements._honey;
  if (honeypot && String(honeypot.value || "").trim()) {
    window.location.assign("/thanks/");
    return;
  }

  const data = collect(form);
  const subject = data._subject || `${site.name} — ${form.getAttribute("data-form") || "contact"}`;
  const body = messageBody(form);
  const submit = form.querySelector('[type="submit"]');
  if (submit) submit.disabled = true;

  try {
    const response = await fetch(formSubmitUrl(true), {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.success === false || payload.success === "false") {
      throw new Error(payload.message || String(response.status));
    }
    const next = data._next || "/thanks/";
    const local = location.hostname === "127.0.0.1" || location.hostname === "localhost";
    window.location.assign(local ? "/thanks/" : next);
  } catch {
    if (submit) submit.disabled = false;
    openMailto({ subject, body, fallback: true });
  }

  function openMailto({ subject, body, fallback }) {
    const href = `mailto:${FORM_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const lead = fallback
      ? "The form service did not accept the request. Your email app should open with this message."
      : "Your email app should open with this message.";
    showStatus(
      form,
      `<div class="form-ok"><p>${lead} If nothing opens, copy the message and send it yourself.</p><pre class="form-copy">${esc(`${subject}\n\n${body}`)}</pre><button type="button" class="btn btn-secondary" data-copy>Copy message</button></div>`,
    );
    form.querySelector("[data-copy]")?.addEventListener("click", async (click) => {
      const button = click.currentTarget;
      try {
        await navigator.clipboard.writeText(`${subject}\n\n${body}`);
        button.textContent = "Copied";
      } catch {
        button.textContent = "Select the message above and copy it";
      }
    });
    window.location.href = href;
  }
}
