/**
 * Gmail → panel de grupaje.
 *
 * Google Apps Script que se ejecuta en TU cuenta de Gmail cada 5 minutos, coge los
 * emails nuevos de la bandeja de entrada y los manda al panel (/api/inbound).
 * El panel los pasa por el filtro de spam y, si parecen pedidos, los lee Claude.
 * El script solo LEE tu correo y le pone la etiqueta "Panel grupaje"; no envía nada.
 *
 * Instalación (una vez):
 *  1. https://script.google.com → Nuevo proyecto → pega este archivo.
 *  2. Configuración del proyecto (rueda) → Propiedades del script → añade:
 *       PANEL_URL     = https://grupaje-panel.vercel.app
 *       INBOUND_SECRET = (el mismo valor que en Vercel)
 *  3. Elige la función "instalar" y pulsa Ejecutar. Google te pedirá permiso.
 *     Desde ese momento se ejecuta solo cada 5 minutos.
 */

const ETIQUETA = "Panel grupaje";

function instalar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("revisar").timeBased().everyMinutes(5).create();
  const props = PropertiesService.getScriptProperties();
  // Solo los emails que lleguen a partir de ahora (no importa el correo antiguo).
  if (!props.getProperty("ULTIMO")) props.setProperty("ULTIMO", String(Date.now()));
  GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  revisar();
}

function revisar() {
  const props = PropertiesService.getScriptProperties();
  const url = (props.getProperty("PANEL_URL") || "").replace(/\/$/, "");
  const clave = props.getProperty("INBOUND_SECRET");
  if (!url || !clave) throw new Error("Faltan PANEL_URL o INBOUND_SECRET en las propiedades del script.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // ya hay otra ejecución en marcha
  try {
    const ultimo = Number(props.getProperty("ULTIMO") || Date.now());
    const yo = Session.getActiveUser().getEmail().toLowerCase();
    const etiqueta = GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
    const desde = Math.floor(ultimo / 1000) - 60;
    const hilos = GmailApp.search(`in:inbox after:${desde}`, 0, 50);

    const mensajes = [];
    hilos.forEach((h) => h.getMessages().forEach((m) => {
      if (m.getDate().getTime() > ultimo && !m.getFrom().toLowerCase().includes(yo)) mensajes.push({ m, h });
    }));
    mensajes.sort((a, b) => a.m.getDate() - b.m.getDate());

    for (const { m, h } of mensajes) {
      const r = UrlFetchApp.fetch(`${url}/api/inbound?clave=${encodeURIComponent(clave)}`, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          de: m.getFrom(),
          asunto: m.getSubject(),
          texto: (m.getPlainBody() || "").slice(0, 20000) || "(email sin texto)",
        }),
        muteHttpExceptions: true,
      });
      if (r.getResponseCode() >= 300) {
        // Se reintenta en la próxima ejecución.
        console.error(`Panel respondió ${r.getResponseCode()}: ${r.getContentText().slice(0, 200)}`);
        return;
      }
      const res = JSON.parse(r.getContentText());
      if (res.estado !== "descartado") h.addLabel(etiqueta);
      props.setProperty("ULTIMO", String(m.getDate().getTime()));
    }
  } finally {
    lock.releaseLock();
  }
}
