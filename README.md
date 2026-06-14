# ReachIQ — Backend

Standalone Node.js + Express + TypeScript API server for the ReachIQ AI-native marketing CRM.

## Stack

- Node.js 20+, TypeScript 5, Express 5
- PostgreSQL + Drizzle ORM
- Groq SDK (`llama-3.3-70b-versatile`) for AI features
- Pino for structured logging
- esbuild for fast bundling

## Setup

```bash
npm install
```

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

Then run the dev server:

```bash
npm run build && npm start
# or for watch mode:
npm run dev:build
```

The server starts at `http://localhost:8080`.

## Environment Variables

| Variable | Description | Required |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | ✅ |
| `GROQ_API_KEY` | Groq API key for AI features | ✅ |
| `PORT` | Port to listen on | Default: 8080 |
| `NODE_ENV` | `development` or `production` | Default: development |

## Scripts

| Command | Description |
|---|---|
| `npm run build` | Bundle with esbuild → `dist/` |
| `npm start` | Run the bundled server |
| `npm run dev:build` | Build then start (simple dev workflow) |

## API Routes

All routes are prefixed with `/api`:

| Route | Description |
|---|---|
| `GET /api/healthz` | Health check |
| `GET /api/dashboard/stats` | KPI dashboard stats |
| `GET /api/dashboard/recent-activity` | Recent activity feed |
| `GET/POST /api/customers` | List / create customers |
| `GET/PATCH/DELETE /api/customers/:id` | Get / update / delete customer |
| `GET /api/customers/stats/summary` | Customer statistics |
| `GET/POST /api/orders` | List / create orders |
| `GET /api/orders/:id` | Get order |
| `GET /api/orders/stats/summary` | Order statistics |
| `GET/POST /api/segments` | List / create segments |
| `GET/DELETE /api/segments/:id` | Get / delete segment |
| `POST /api/segments/ai/suggest` | AI segment suggestion |
| `GET/POST /api/campaigns` | List / create campaigns |
| `GET/DELETE /api/campaigns/:id` | Get / delete campaign |
| `POST /api/campaigns/:id/send` | Simulate campaign delivery |
| `GET /api/campaigns/:id/logs` | Campaign delivery logs |
| `POST /api/campaigns/ai/generate-message` | AI message generation |
| `GET /api/analytics/overview` | Analytics overview |
| `GET /api/analytics/campaigns` | Per-campaign analytics |
| `GET /api/analytics/channels` | Channel analytics |
| `POST /api/ai/chat` | AI marketing assistant chat |
| `POST /api/channels/callback` | Delivery receipt callback |

## Deploy to Render

1. Push this `backend/` folder to a GitHub repo
2. Create a new **Web Service** on [Render](https://render.com)
3. Configure:
   - **Environment**: Node
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
4. Add environment variables in the Render dashboard:
   - `DATABASE_URL` — your PostgreSQL connection string
   - `GROQ_API_KEY` — your Groq API key
   - `NODE_ENV` → `production`
5. Add a PostgreSQL database in Render (or use Neon/Supabase) and run the schema:

```sql
CREATE TABLE customers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  total_spend NUMERIC(12,2) NOT NULL DEFAULT 0,
  last_purchase_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  order_value NUMERIC(12,2) NOT NULL,
  order_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE segments (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  criteria JSONB NOT NULL DEFAULT '{}',
  customer_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE campaigns (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  objective TEXT NOT NULL,
  channel TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  segment_id INTEGER,
  message TEXT NOT NULL DEFAULT '',
  sent_count INTEGER NOT NULL DEFAULT 0,
  delivered_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  opened_count INTEGER NOT NULL DEFAULT 0,
  read_count INTEGER NOT NULL DEFAULT 0,
  clicked_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE campaign_logs (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER NOT NULL,
  customer_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  channel TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

6. Deploy — Render handles the rest.

## CORS

In production, update `src/app.ts` to restrict CORS to your Vercel frontend URL:

```ts
app.use(cors({ origin: "https://your-app.vercel.app" }));
```
