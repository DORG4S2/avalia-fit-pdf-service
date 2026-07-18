# Avalia FIT — PDF Service (Vercel)

Serverless function que renderiza a rota pública do relatório (`/pdf/:token`)
num Chromium headless e retorna o PDF, idêntico ao "Salvar como PDF" do navegador.

## Como confirmar que a versão certa subiu

Abra no navegador:

`https://SEU-PROJETO.vercel.app/api/pdf`

A resposta correta precisa mostrar:

```json
{
  "ok": true,
  "renderer": "puppeteer-sparticuz-v2",
  "engine": "puppeteer-core + @sparticuz/chromium"
}
```

Se aparecer `Method not allowed` ou qualquer texto citando `Playwright`, o deploy ainda está com a versão antiga.

## Deploy (uma vez)

1. Crie um repositório novo no GitHub e faça upload desta pasta (`pdf-service/`) como raiz do repo.
2. Acesse https://vercel.com e faça login com GitHub.
3. Clique **Add New → Project** e selecione o repositório.
4. Framework Preset: **Other**. Root Directory: **./**.
5. Em **Environment Variables**, adicione:
   - `PDF_SERVICE_SECRET` = (o mesmo valor que você vai salvar no lado Lovable)
6. Clique **Deploy**.
7. Quando terminar, copie a URL final (algo como `https://seu-projeto.vercel.app`) e envie para o assistente.

## Endpoint

`POST /api/pdf`

Headers:
- `Authorization: Bearer <PDF_SERVICE_SECRET>`
- `Content-Type: application/json`

Body:
```json
{ "url": "https://sculpt-report-tool.lovable.app/pdf/<token>" }
```

Retorna: `application/pdf` (bytes).

## Local (opcional)

```bash
npm install
npx vercel dev
```