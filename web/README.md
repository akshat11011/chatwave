# ChatWave Web (Next.js)

The browser client for ChatWave. See the [main README](../README.md) and [HOW_IT_WORKS.md](../HOW_IT_WORKS.md).

```bash
npm install
npm run dev        # http://localhost:3000 (expects the API on http://localhost:4100)
npm test           # Vitest + React Testing Library
npm run build      # production build
```

Environment: `NEXT_PUBLIC_API_URL` = the API's URL (default `http://localhost:4100`).
