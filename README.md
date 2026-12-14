# BME Handover Register

Online BME (Biomedical Engineering) equipment handover register for Mediversal hospitals, with digital signatures, cloud storage, and printable / downloadable records.

It replaces the paper / Excel handover receipt used when BME hands equipment to a user department.

## Features

- **Unit selection** – Mediversal Maatri Hospital (MMH), Mediversal Multi Super Specialty Hospital (MH) and Mediversal Simran Hospital (MSH). Simran uses the Multi Super Specialty logo.
- **Handover form** – S.No., equipment / accessories details, quantity, serial number and remarks per item, plus overall remarks.
- **Sign-off** – User Department and BME Department: name, employee ID, date and an on-screen drawn signature.
- **Cloud storage** – every handover is saved to a Neon Postgres database with a unique reference number (e.g. `MSH-261111-164112-VCT3`).
- **Previous records** – filter by unit, date range or free text (name, department, item, serial, ref); open any record as the signed form, **print** it, **download it as PDF**, or export the list as **CSV**. A "Print blank form" button prints an empty copy.
- **Access code** – the app is gated by a shared access code.

## Stack

- Static front end: `public/index.html` (vanilla JS, no build step)
- Vercel Functions (Node.js): `api/*.js`
- Storage: [Neon](https://neon.com) Postgres (`handover_records` table)
- PDF export: [html2pdf.js](https://github.com/eKoopmans/html2pdf.js) loaded from cdnjs

## Project layout

```
api/_lib.js      shared helpers (units, access-code check, validation)
api/auth.js      verifies the access code (used by the login screen)
api/records.js   GET list of records, POST new record
api/record.js    GET one full record, DELETE a record
public/          index.html and unit logos
vercel.json      response headers
```

Each record is one row in `handover_records`: `meta` (the summary shown in the list) and `record` (the full form including signature images). The `CREATE TABLE` statement is at the top of `api/_lib.js`.

Tests (against a throwaway Neon branch): `TEST_DATABASE_URL=postgresql://... npm test`

## Deploying

1. Import this repo as a project on Vercel (Framework preset: **Other**, Output directory: `public`).
2. Create a Neon Postgres database, run the `CREATE TABLE` / `CREATE INDEX` statements from `api/_lib.js`, and set its connection string as `DATABASE_URL` (Production and Preview).
3. Add an environment variable `ACCESS_CODE` (the shared code users type to unlock the app). Use type *Sensitive*.
4. Deploy. After changing `ACCESS_CODE`, redeploy so the new value takes effect.

## Notes

- Everyone with the access code can view, print and delete records; there are no individual logins.
- Deleting a record removes it permanently from the database.
- Records moved from Vercel Blob to Neon in December 2026: Blob's Hobby plan allows only 2,000 writes a month for the whole Vercel team.
