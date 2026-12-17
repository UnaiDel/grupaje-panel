/**
 * Gmail → panel de grupaje.
 *
 * Google Apps Script que se ejecuta en TU cuenta de Gmail cada 5 minutos, coge los
 * emails nuevos de la bandeja de entrada y los manda al panel (/api/inbound).
 * Entran todos en el panel, sin filtros. Claude solo los lee al pulsar "Editar con IA".
 * También manda los adjuntos (PDF, fotos...), así "Editar con IA" puede leer un pedido
 * que venga en un PDF o en una foto. Los que no caben (más de unos 3 MB en total) se
 * apuntan en el panel para abrirlos en Gmail.
 * El script lee tu correo, le pone la etiqueta "Panel grupaje" y, cuando borras un
 * email en el panel, lo mueve a la papelera de Gmail (no lo borra para siempre).
 * No envía nada.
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
const MAX_VISTOS = 1000;
// Vercel no acepta peticiones de más de 4,5 MB, y el base64 ocupa un tercio más.
const MAX_ADJUNTOS_BYTES = 3 * 1024 * 1024;
// Imágenes más pequeñas que esto suelen ser logos de la firma: no se mandan.
const MIN_IMAGEN_BYTES = 10 * 1024;

function instalar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("revisar").timeBased().everyMinutes(5).create();
  const props = PropertiesService.getScriptProperties();
  // Solo los emails que lleguen a partir de ahora (no importa el correo antiguo).
  if (!props.getProperty("DESDE")) props.setProperty("DESDE", props.getProperty("ULTIMO") || String(Date.now()));
  GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  revisar();
}

/**
 * Busca en la bandeja de los 2 últimos días los emails que aún no se han mandado
 * al panel. Se guarda la lista de los ya mandados (no una hora), así un email que
 * Gmail tarde en indexar no se pierde: entra en la siguiente vuelta.
 */
function revisar() {
  const props = PropertiesService.getScriptProperties();
  const url = (props.getProperty("PANEL_URL") || "").replace(/\/$/, "");
  const clave = props.getProperty("INBOUND_SECRET");
  if (!url || !clave) throw new Error("Faltan PANEL_URL o INBOUND_SECRET en las propiedades del script.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // ya hay otra ejecución en marcha
  try {
    const yo = Session.getActiveUser().getEmail().toLowerCase();
    const etiqueta = GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
    const hilos = GmailApp.search("in:inbox newer_than:2d", 0, 100);
    const todos = [];
    hilos.forEach((h) => h.getMessages().forEach((m) => todos.push({ m, h })));

    // Paso de la versión anterior (que guardaba ULTIMO): lo anterior a esa hora ya se mandó.
    if (!props.getProperty("DESDE")) props.setProperty("DESDE", props.getProperty("ULTIMO") || String(Date.now()));
    const desde = Number(props.getProperty("DESDE"));
    let vistos = JSON.parse(props.getProperty("VISTOS") || "null");
    if (!vistos) {
      const ultimo = Number(props.getProperty("ULTIMO") || desde);
      vistos = todos.filter(({ m }) => m.getDate().getTime() <= ultimo).map(({ m }) => m.getId());
    }
    const ya = new Set(vistos);
    const guardar = () => props.setProperty("VISTOS", JSON.stringify(vistos.slice(-MAX_VISTOS)));

    const pendientes = todos
      .filter(({ m }) => !ya.has(m.getId()) && m.getDate().getTime() > desde && !m.getFrom().toLowerCase().includes(yo))
      .sort((a, b) => a.m.getDate() - b.m.getDate());

    for (const { m, h } of pendientes) {
      const r = UrlFetchApp.fetch(`${url}/api/inbound?clave=${encodeURIComponent(clave)}`, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          de: m.getFrom(),
          asunto: m.getSubject(),
          texto: (m.getPlainBody() || "").slice(0, 20000) || "(email sin texto)",
          gmailId: m.getId(),
          adjuntos: adjuntosDe(m),
        }),
        muteHttpExceptions: true,
      });
      if (r.getResponseCode() >= 300) {
        // Se reintenta en la próxima ejecución.
        console.error(`Panel respondió ${r.getResponseCode()}: ${r.getContentText().slice(0, 200)}`);
        break;
      }
      const res = JSON.parse(r.getContentText());
      if (res.estado !== "descartado") h.addLabel(etiqueta);
      vistos.push(m.getId());
      ya.add(m.getId());
    }
    guardar();
    vaciarPapelera(url, clave);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Adjuntos del email en base64, hasta MAX_ADJUNTOS_BYTES en total. Los que no caben
 * van sin "datos": el panel los enseña y avisa de que hay que abrirlos en Gmail.
 */
function adjuntosDe(m) {
  let usados = 0;
  const lista = [];
  m.getAttachments({ includeInlineImages: false }).slice(0, 10).forEach((a) => {
    const tipo = (a.getContentType() || "application/octet-stream").toLowerCase();
    const tamano = a.getSize();
    if (tipo.startsWith("image/") && tamano < MIN_IMAGEN_BYTES) return;
    const cabe = usados + tamano <= MAX_ADJUNTOS_BYTES;
    if (cabe) usados += tamano;
    lista.push({
      nombre: a.getName() || "adjunto",
      tipo,
      tamano,
      datos: cabe ? Utilities.base64Encode(a.getBytes()) : null,
    });
  });
  return lista;
}

/**
 * Mueve a la papelera de Gmail los emails que se han borrado en el panel.
 * Solo el mensaje borrado, no el resto de la conversación. La papelera de Gmail
 * se vacía sola a los 30 días, así que hasta entonces se puede recuperar.
 */
function vaciarPapelera(url, clave) {
  const base = `${url}/api/papelera?clave=${encodeURIComponent(clave)}`;
  const r = UrlFetchApp.fetch(base, { muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) {
    console.error(`Papelera: el panel respondió ${r.getResponseCode()}`);
    return;
  }
  const ids = JSON.parse(r.getContentText()).ids || [];
  if (!ids.length) return;
  const hechos = [];
  for (const id of ids) {
    try {
      const m = GmailApp.getMessageById(id);
      if (m) m.moveToTrash();
      hechos.push(id); // si ya no existe en Gmail, también se quita de la cola
    } catch (e) {
      console.error(`No se pudo mover ${id} a la papelera: ${e}`);
      if (String(e).includes("Invalid argument") || String(e).includes("not found")) hechos.push(id);
    }
  }
  UrlFetchApp.fetch(base, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ ids: hechos }),
    muteHttpExceptions: true,
  });
}
