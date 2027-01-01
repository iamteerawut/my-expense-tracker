# Income and expense tracker

A Thai income and expense tracker. Amounts are in baht. Dates use Asia/Bangkok.

Add a sheet before recording entries. New entries are saved to the selected sheet.

Switch sheets from the sheet name in the top-right corner without leaving the current page.

## Connect Google

Set one value on the server:

- `GOOGLE_SERVICE_ACCOUNT_JSON`: the full JSON file for the service account

Do not set `GOOGLE_SHEET_ID` or `GOOGLE_SHEETS`. The app no longer reads either value.

1. In [Google Cloud Console](https://console.cloud.google.com/), enable **Google Sheets API** and **Google Drive API**.
2. Create a service account, open the **Keys** tab, and create a JSON key.
3. Put the JSON in the host environment variable. Do not paste it into chat or code.
4. Refresh the app.

The app keeps the sheet list in a hidden tab of one host file. It does not copy that list onto every shared file.

## Add a sheet

After deploy, open Settings and choose Add sheet.

1. Create a Google Sheet.
2. Copy the service account email from the Settings page.
3. Share the sheet with that email as an editor.
4. Paste the sheet link, set a name, and add the sheet.
5. If the file has more than one tab, choose the tab to use for records.

Repeat this for every file, including your sheet and your mother's sheet.

On the Settings page you can rename a sheet, change its tab, or remove it from the app. Removing a sheet does not delete the Google file.

## Deploy to Vercel

`npm run build` works directly.

Turn on Vercel Authentication and choose All Deployments.

## Run locally

```bash
npm install
npm run dev
```

If there is no Google key yet, the app will not record entries until Google is connected and a sheet is added.

Check amounts, dates, sheet links, and table headers with:

```bash
npm test
```

## Run Grok and Codex together

Grok is the project manager. Codex writes the code. This command runs on your machine. It is not part of the app UI.

```bash
npm run team -- --check
npm run team -- --plan-only -- "the task you want"
npm run team -- "the task you want"
```

Grok writes a plan first. After you approve it, Codex implements it, then Grok reviews the work. Use `--yes` to continue without asking, or `--plan-only` when you only want the plan.

You can also open Grok in this folder and run `/team` with the task. Trust this folder first so Grok can load the project skill.
