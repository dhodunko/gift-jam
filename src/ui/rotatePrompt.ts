import { onLocaleChange, SYSTEM_FONT, t } from "../i18n";
export function showRotatePrompt(): HTMLElement {
  const overlay = document.createElement("div");
  overlay.setAttribute("role", "status");
  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    zIndex: "1000",
    display: "grid",
    placeContent: "center",
    justifyItems: "center",
    gap: "16px",
    padding: "16px",
    background: "#152534",
    color: "#fff3db",
    textAlign: "center",
    font: `bold 22px ${SYSTEM_FONT}`,
    touchAction: "none",
  });

  const icon = document.createElement("span");
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "↻";
  Object.assign(icon.style, {
    display: "grid",
    placeItems: "center",
    width: "30px",
    height: "48px",
    border: "3px solid currentColor",
    borderRadius: "7px",
    color: "#f0ce99",
    fontSize: "24px",
  });
  const message = document.createElement("div");
  const update = () => { message.textContent = t("orientation.portrait"); };
  update();
  const unsubscribe = onLocaleChange(update);
  const observer = new MutationObserver(() => {
    if (overlay.isConnected) return;
    unsubscribe();
    observer.disconnect();
  });
  observer.observe(document.body, { childList: true });
  overlay.append(icon, message);
  document.body.append(overlay);
  return overlay;
}
