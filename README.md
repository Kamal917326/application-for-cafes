# MenuAR

AR-powered QR digital restaurant menu SaaS.

## Run locally

```bash
npm install
npm run dev
```

Open:

- Customer menu: `http://localhost:3000/menu?restaurant=la-cucina-verde&table=1`
- Owner dashboard: `http://localhost:3000/dashboard`

## Make QR codes work on phones

Set `PUBLIC_BASE_URL` to your public Antigravity/preview/deployment URL before starting the server:

```bash
PUBLIC_BASE_URL=https://your-public-preview-url npm run dev
```

Then generate QR codes from the dashboard. Scanning a table QR will open:

```text
https://your-public-preview-url/menu?restaurant=la-cucina-verde&table=TABLE_NUMBER
```
