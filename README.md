# grupaje-panel

Panel web para los pedidos de grupaje que llegan por email:

1. **Entra el email** (pegándolo en el panel o por el webhook `/api/inbound`).
2. **Claude lo lee** y saca recogida, entrega, palés, medidas, peso y horarios. Lo que falte sale en rojo.
3. **Cálculo de cubicaje**: si un palé no cabe en 120×80×60, se cobra el mayor entre su peso real y m³ × factor.
4. **Orden para la colaboradora** ya redactada. La revisas, la editas si hace falta, eliges colaboradora y le das a **Aprobar y enviar**. Nada se envía sin ese botón.
5. **Historial** de todos los pedidos con su estado y lo que se envió.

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
   Antes de llamar a Claude, cada email del buzón pasa un **filtro sin coste** (`src/lib/filtro.ts`): descarta direcciones no-reply, respuestas automáticas, boletines con enlace de baja y emails que no hablan de palés, recogida, entrega, peso o medidas. Lo descartado queda en "Descartados" con el motivo y un botón para leerlo igualmente. Con `REMITENTES_CONOCIDOS` (siempre pasan) y `REMITENTES_BLOQUEADOS` (siempre fuera) ajustas por email o dominio. Lo que pegas a mano en el panel no se filtra.
   Si tu base de datos ya existía, ejecuta una vez `supabase/migraciones/002_descartado.sql` en el SQL Editor.
6. **Buzón de Outlook** (opcional, en vez del webhook): registra la app en Microsoft Entra con la URI `https://TU-WEB/api/outlook/callback`, pon `OUTLOOK_CLIENT_ID`, `OUTLOOK_CLIENT_SECRET` y `PUBLIC_URL` en Vercel, ejecuta `supabase/migraciones/003_outlook.sql` y pulsa "Conectar Outlook" en el panel. Solo pide permiso de **leer** el correo. Microsoft avisa a la web en cuanto entra un email; el cron diario renueva ese aviso y revisa el buzón por si se perdió alguno. Hay un botón "Revisar ahora".

## Desarrollo

```bash
npm test          # tests del cálculo de cubicaje y de la orden
npm run typecheck
```

El código importante está en `src/lib/`: `cubicaje.ts` (cálculo), `orden.ts` (texto de la orden y datos que faltan), `extraer.ts` (lectura con Claude), `pedidos.ts` (flujo) y `mailer.ts` (envío).
