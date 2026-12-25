# RM Secret Santa

Students hang their name on a 3D tree. The organiser approves the list and starts the draw. Everyone then
unwraps a box with one name inside, and gifts are handed over in person.

## Run it

```bash
npm install
npm run build
npm start        # http://localhost:5210, organiser page at /admin
```

The organiser password is `ADMIN_PASSWORD` in `.env`. Names are saved in `data/state.json`; delete that file to start fresh.
While editing the design, run `npm run server` and `npm run dev` together and open http://localhost:5211.
`npm test` checks the draw and the whole join, approve and open flow.

## Put it online (Render)

`render.yaml` describes one web service that serves both the site and the API. Set `ADMIN_PASSWORD` and `MONGO_URI`
in Render. It uses its own database, `rm_secret_santa`. It refuses to start online without `MONGO_URI`, because
Render wipes files on restart and the names would be lost. Run one instance only: state is held in memory.

The site visits itself every 10 minutes so Render's free plan does not put it to sleep. This stops at `KEEPALIVE_UNTIL`.

## How the draw works

The names are shuffled into one loop and each person gifts the next. Nobody gets themselves, everyone gets exactly one
gift, and no two people get each other. Pairs stay on the server: a student's page only ever receives their own person.
