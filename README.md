# Takt

En musikstudio i webbläsaren där flera personer gör beats tillsammans i realtid. Trummor, bas, melodi och mattor syntetiseras direkt i webbläsaren. Låtar kan delas med inbjudningslänkar, publiceras i ett flöde, remixas av andra och exporteras till WAV.

Allt gränssnitt är på svenska.

## Funktioner

- **Studio**
  - Sex syntetiserade trumspår i ett stegrutnät. Klicka eller dra för att måla, Skift-klick för svagare slag.
  - Tre melodispår (bas, melodi, matta) i en pianorulle med skallås.
  - Oscillator, filter, ADSR, distorsion, panorering, rumklang och eko per spår.
  - Tempo, swing, 1/2/4 takter, tonart och skala.
- **Realtid**
  - Flera redigerar samma låt samtidigt utan konflikter (Yjs CRDT).
  - Man ser varandras pekare och vilken flik var och en är på, och det finns en chatt.
  - Ångra (Ctrl+Z) ångrar bara ens egna ändringar.
- **Roller och delning**
  - Roller: ägare, redaktör och lyssnare. En lyssnare ser allt live men kan inte ändra.
  - Inbjudningslänkar som gäller i sju dagar.
- **Historik**
  - En version sparas automatiskt var femte minut medan någon redigerar, och man kan spara egna versioner med namn.
  - När man återställer en version får alla i rummet den direkt, och återställningen går att ångra.
- **Socialt**
  - Publicering till ett flöde, gilla, följ och profiler på `/@namn`.
  - "Gör en egen remix" kopierar en publicerad låt. Låtsidan visar hela remixträdet.
- **Export**
  - WAV-filer renderas på servern via en kö. Filen laddas upp till S3-lagring och användaren får ett mejl när den är klar.
  - Delningsbilden (Open Graph) visar låtens riktiga vågform.
- **Tillgänglighet**
  - Rutnät och pianorulle går att använda med tangentbord och har skärmläsartexter.
  - Kontrasterna klarar WCAG AA, vilket axe kontrollerar i testerna.

## Arkitektur

```
apps/
  web/        Next.js 16 (App Router, Cache Components), React 19, Tailwind 4
  realtime/   Hocuspocus-server (Yjs över WebSocket), sparar dokumenten i Postgres
  worker/     BullMQ-worker som renderar WAV, laddar upp till S3 och mejlar
packages/
  engine/     Ljudmotorn i ren TypeScript: DSP, röster, sequencer, WAV-kodning, Yjs-modell
  db/         Prisma-schema och klient, lösenord, realtidsbiljetter, kö och lagring
```

**Samma ljudmotor överallt.** `packages/engine` saknar beroenden till webbläsaren och används på två ställen:

- I webbläsaren buntas den med esbuild till en AudioWorklet (`public/engine-worklet.js`).
- I workern renderar den exporter.

Det man hör i studion och WAV-filen man laddar ner är därför samma ljud. Brusgeneratorn är deterministisk, så samma låt ger alltid exakt samma fil.

**Låten som CRDT.** Varje trumsteg och varje ton är en egen nyckel i Yjs-dokumentet. Två personer som klickar på olika steg samtidigt behåller därför båda sina ändringar. Dokumentet skapas på servern när låten skapas, så klienter behöver aldrig initiera det.

**Behörighet till realtidsservern.**

1. Webbappen vet vem som är inloggad och vilken roll personen har. Den signerar en kortlivad biljett med HMAC.
2. Realtidsservern kontrollerar bara signaturen. Den behöver varken läsa cookies eller fråga databasen vid varje anslutning.
3. Lyssnare kopplas upp i läsläge.

**Sparande.** Realtidsservern skriver dokumentet till Postgres när det varit tyst i två sekunder, eller senast var tionde sekund. Samtidigt sparas låten som vanlig JSON. Den används av flödet, remixer och exporten.

## Kom igång

Kräver Node 22+ och Docker.

```bash
npm install
cp .env.example .env
npm run setup     # startar Postgres, Redis, S3 (SeaweedFS) och Mailpit, migrerar och seedar
npm run dev       # webb på :3000, realtid på :1234 och exportworkern
```

Seed-skriptet skapar två testkonton och några publicerade låtar, varav en remix. Kontona och lösenordet står i [`packages/db/src/seed.ts`](packages/db/src/seed.ts).

Exportmejlen hamnar i Mailpit på http://localhost:8025.

Prova att logga in med olika konton i två webbläsare, bjuda in det ena kontot från det andra och redigera samtidigt.

## Tester

```bash
npm test          # Vitest: ljudmotor, Yjs-sammanslagning, biljetter och lösenord
npm run test:e2e  # Playwright: två webbläsare i samma låt, roller, remix, axe
npm run lint
npm run typecheck
```

End-to-end-testerna kräver att tjänsterna kör (`npm run setup`). Playwright startar webbappen och realtidsservern själv om de inte redan kör.

GitHub Actions kör allt ovan, inklusive produktionsbygget, med samma Docker-tjänster som lokalt.

## Drift

Takt består av fem delar:

| Del | Förslag |
| --- | --- |
| Webbapp | Node-värd, t.ex. en Render Web Service (`npm run build -w @takt/web`, `npm run start -w @takt/web`) |
| Realtidsserver | Egen Web Service med WebSocket-stöd (`npm run start -w @takt/realtime`) |
| Exportworker | Background Worker (`npm run start -w @takt/worker`) |
| Postgres och Redis | Hanterade tjänster, t.ex. Render Postgres och Render Key Value |
| Fillagring och mejl | Valfri S3-kompatibel lagring (t.ex. Cloudflare R2) och en SMTP-tjänst |

Sätt samma `DATABASE_URL`, `REDIS_URL`, `S3_*` och `REALTIME_SECRET` på alla tre tjänsterna. Webbappen behöver dessutom:

- `APP_URL`
- `NEXT_PUBLIC_REALTIME_URL`, till exempel `wss://takt-realtime.onrender.com`. Den bakas in vid bygget.

## Begränsningar

- En borttagen medlem behåller sin pågående realtidsanslutning tills den bryts eller sidan laddas om. Biljetterna gäller i fem minuter.
- Okända låtar och profiler visar 404-sidan med `noindex`, men HTTP-statusen är 200. Med Cache Components har sidans skal redan skickats när databasen visar att sidan inte finns.
- Exporten renderar den senast sparade versionen, som kan ligga upp till tio sekunder efter det man ser i studion.
