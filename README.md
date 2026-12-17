# grupaje-panel

Panel web para los pedidos de grupaje que llegan por email:

1. **Entra el email** por el webhook `/api/inbound` (desde Gmail, con `scripts/gmail-a-panel.gs`).
2. Pulsas **Editar con IA** y **Claude lo lee**: saca recogida, entrega, palés, medidas, peso y horarios. Lo que falte sale en rojo.
3. **Cálculo de cubicaje**: si un palé no cabe en 120×80×60, se cobra el mayor entre su peso real y m³ × factor.
4. **Orden para la colaboradora** ya redactada. La revisas, la editas si hace falta, eliges colaboradora y le das a **Aprobar y enviar**. Nada se envía sin ese botón.
5. **Historial** de todos los pedidos con su estado y lo que se envió.

## Facturas

Pestaña **Facturas** (arriba a la derecha):

- **Crear factura** desde un pedido enviado: sale rellena con el cliente y la ruta; tú pones el precio. Si ya facturaste antes a ese cliente, el NIF y la dirección se rellenan solos.
- **Emitir factura** le da el siguiente número correlativo (`F2026-0001`, `F2026-0002`…) y la fecha de hoy. Una factura emitida ya no se puede cambiar ni borrar; se corrige con **Corregir (rectificativa)** (serie `R2026-…`).
- **Imprimir o guardar PDF** usa el diálogo de impresión del navegador.
- **Seguimiento para Hacienda**: base, IVA repercutido y total por trimestre o año, lo que queda por cobrar y **Descargar libro** (CSV que abre Excel) para la gestoría y el modelo 303.
- **No se envían a TicketBAI.** En Gipuzkoa las facturas oficiales tienen que salir de un software TicketBAI.

Para activarlo: ejecuta `supabase/migraciones/007_facturas.sql` en el SQL Editor y pon en Vercel `EMISOR_NOMBRE`, `EMISOR_NIF` y `EMISOR_DIRECCION` (ver `.env.example`).

## Probarlo en tu ordenador

```bash
npm install
npm run dev
```

Abre http://localhost:3000. Sin configurar nada arranca en **modo demo**: trae 3 pedidos de ejemplo, los pedidos se borran al reiniciar y "Aprobar y enviar" no envía ningún email.

## Ponerlo en marcha de verdad

Todas las variables están explicadas en [`.env.example`](.env.example).

1. **Supabase** (base de datos, gratis): crea un proyecto, abre *SQL Editor* y ejecuta [`supabase/schema.sql`](supabase/schema.sql). Copia `SUPABASE_URL` y la *service role key*.
2. **Claude**: crea una API key en https://platform.claude.com y ponla en `ANTHROPIC_API_KEY`.
3. **Email de salida**: datos SMTP de la cuenta desde la que mandas las órdenes (con Gmail, una contraseña de aplicación).
4. **Vercel**: importa este repositorio, pega las variables y despliega. Pon siempre `APP_PASSWORD`.
5. **Entrada de emails**: configura tu buzón para reenviar los pedidos a `https://TU-WEB/api/inbound?clave=INBOUND_SECRET` con un JSON `{ "de", "asunto", "texto" }` (Cloudflare Email Routing, Postmark inbound, un script de Gmail…).
   Todos los emails entran en el panel tal cual, **sin filtros y sin gastar Claude**. Claude solo lee un email cuando pulsas **Editar con IA** en ese email.
   Si tu base de datos ya existía, ejecuta una vez `supabase/migraciones/005_sin_leer.sql` en el SQL Editor.
   Al pulsar **Borrar email** en el panel, el script mueve ese email a la papelera de Gmail en su siguiente vuelta (necesita la migración `supabase/migraciones/006_papelera_gmail.sql` y la versión nueva del script).
   **Adjuntos**: el script manda también los adjuntos del email (hasta unos 3 MB en total; los que no caben se apuntan para abrirlos en Gmail). Se ven en el email del panel y **Editar con IA** lee los PDF y las fotos, así un pedido que venga en un adjunto se rellena igual. Necesita la migración `supabase/migraciones/008_adjuntos.sql` y volver a pegar `scripts/gmail-a-panel.gs` en Apps Script.
   **Con Gmail** no hace falta ningún servicio extra: `scripts/gmail-a-panel.gs` es un Google Apps Script que se ejecuta en tu cuenta cada 5 minutos y manda los emails nuevos de la bandeja de entrada a `/api/inbound`. Las instrucciones están al principio del archivo.

## Desarrollo

```bash
npm test          # tests del cálculo de cubicaje y de la orden
npm run typecheck
```

El código importante está en `src/lib/`: `cubicaje.ts` (cálculo), `orden.ts` (texto de la orden y datos que faltan), `extraer.ts` (lectura con Claude), `pedidos.ts` (flujo) y `mailer.ts` (envío).
