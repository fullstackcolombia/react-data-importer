# react-data-importer

**Import Excel and CSV files in React: column mapping, validation and inline fixes. Zero dependencies.**

[![npm version](https://img.shields.io/npm/v/@fullstackcolombia/react-data-importer)](https://www.npmjs.com/package/@fullstackcolombia/react-data-importer)
[![license](https://img.shields.io/npm/l/@fullstackcolombia/react-data-importer)](https://www.npmjs.com/package/@fullstackcolombia/react-data-importer)
![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue)
![React](https://img.shields.io/badge/React-18%2B-61dafb)
![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)

![Review step: a table of imported customers with the wrong cells marked](https://unpkg.com/@fullstackcolombia/react-data-importer@0.1.0/docs/preview.png)

Documentación en español: [README.es.md](https://github.com/fullstackcolombia/react-data-importer/blob/main/README.es.md)

## 🎮 DEMO

Try it in your browser: **[probar-plugins.vercel.app/react-data-importer](https://probar-plugins.vercel.app/react-data-importer)**

## 📚 Contents

- [DEMO](#-demo)
- [Features](#-features)
- [Installation](#-installation)
- [Quick start](#-quick-start)
- [Usage examples](#-usage-examples)
- [Next.js](#-nextjs-app-router)
- [API reference](#-api-reference)
- [Numbers and dates](#-numbers-and-dates)
- [Files and limits](#-files-and-limits)
- [Security](#-security)
- [Performance](#-performance)
- [Browser support](#-browser-support)
- [Theming](#-theming)
- [Languages](#-languages)
- [Keyboard and accessibility](#-keyboard-and-accessibility)
- [Troubleshooting](#-troubleshooting)
- [Migrating from react-spreadsheet-import](#-migrating-from-react-spreadsheet-import)

## ✨ Features

- A complete wizard: upload, drag and drop or paste; choose sheet and header row; match columns; fix errors; import.
- Reads `.xlsx`, CSV and TSV in the browser. No file is uploaded anywhere by the library.
- Columns are matched by name, label and aliases, ignoring case, accents and small typos.
- Numbers and dates written in different regional styles, with a warning when a column is ambiguous.
- Rules per field (required, unique, range, pattern, choices), your own rules across columns, and errors returned by your server shown on their cells.
- A virtualised, editable table with keyboard support.
- Excel template to download, and the rows with errors as a file that can be fixed and imported again.
- The same reading and validation engine without any interface, also for the server.
- Light and dark themes, English and Spanish, every text replaceable. No runtime dependencies.

![Column matching step warning that a number and a date are ambiguous](https://unpkg.com/@fullstackcolombia/react-data-importer@0.1.0/docs/mapping.png)

Common uses: customers, products, price lists, opening balances, employees.

## 📦 Installation

```bash
npm install @fullstackcolombia/react-data-importer
```

```bash
yarn add @fullstackcolombia/react-data-importer
```

```bash
pnpm add @fullstackcolombia/react-data-importer
```

React and React DOM 18 or newer are peer dependencies (the tests pass with 18.3 and 19). Import the stylesheet **once** in your app, for example in `main.tsx` or `app/layout.tsx`:

```tsx
import '@fullstackcolombia/react-data-importer/styles.css';
```

## 🚀 Quick start

```tsx
import { DataImporter, type ImportField } from '@fullstackcolombia/react-data-importer';
import '@fullstackcolombia/react-data-importer/styles.css';

const fields: ImportField[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'email', label: 'Email', type: 'email' },
];

export function QuickStart() {
  return <DataImporter fields={fields} onComplete={(result) => console.log(result.rows)} />;
}
```

Define `fields` (and `labels`) **outside** the component, or memoise them. They describe the whole import and must not change while a file is being worked on.

## 📖 Usage examples

### 1. Customers with validations

```tsx
import { DataImporter, type ImportField } from '@fullstackcolombia/react-data-importer';

type Customer = {
  nit: string;
  name: string;
  email: string | null;
  regime: string | null;
  active: boolean | null;
  credit: number | null;
  since: string | null; // YYYY-MM-DD
};

const fields: ImportField[] = [
  { key: 'nit', label: 'NIT', required: true, unique: true, pattern: /^\d{9}-\d$/, example: '900123456-8' },
  { key: 'name', label: 'Company name', required: true, min: 3, aliases: ['razón social'] },
  { key: 'email', label: 'Email', type: 'email', aliases: ['correo'] },
  {
    key: 'regime',
    label: 'Tax regime',
    type: 'select',
    options: [
      { value: 'vat', label: 'VAT registered' },
      { value: 'none', label: 'Not registered' },
    ],
  },
  { key: 'active', label: 'Active', type: 'boolean' },
  { key: 'credit', label: 'Credit limit', type: 'number', min: 0, example: '1500000' },
  { key: 'since', label: 'Customer since', type: 'date' },
];

export function CustomerImport() {
  return (
    <DataImporter<Customer>
      fields={fields}
      onComplete={async ({ rows }) => {
        await fetch('/api/customers/import', { method: 'POST', body: JSON.stringify(rows) });
      }}
    />
  );
}
```

`fetch` only rejects on network failures: throw on `!response.ok` if you want the importer to show that sending failed.

### 2. Rules across columns

`validate` receives the converted value and the converted row. Return the message, or `null`.

```tsx
import { DataImporter, type ImportField } from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [
  { key: 'product', label: 'Product', required: true },
  { key: 'cost', label: 'Cost', type: 'number', required: true },
  {
    key: 'price',
    label: 'Price',
    type: 'number',
    required: true,
    validate: (price, row) =>
      Number(price) < Number(row.cost) ? 'Price is lower than the cost.' : null,
  },
];

export function ProductImport() {
  return <DataImporter fields={fields} onComplete={({ rows }) => console.log(rows)} />;
}
```

### 3. Errors from your server

Return `{ issues }` and the importer goes back to the table with each message on its cell. `rowNumbers[i]` is the file row of `rows[i]`.

```tsx
import { DataImporter, type CellIssue, type ImportField } from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [{ key: 'sku', label: 'SKU', required: true, unique: true }];

export function SkuImport({ existing }: { existing: string[] }) {
  return (
    <DataImporter<{ sku: string }>
      fields={fields}
      onComplete={({ rows, rowNumbers }) => {
        const issues: CellIssue[] = rows.flatMap((row, i) =>
          existing.includes(row.sku)
            ? [{ row: rowNumbers[i]!, key: 'sku', code: 'server', message: 'SKU already exists.' }]
            : [],
        );
        if (issues.length) return { issues };
      }}
    />
  );
}
```

### 4. Remember the column matching

```tsx
import { useState } from 'react';
import { DataImporter, type ColumnMapping, type ImportField } from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [
  { key: 'name', label: 'Name' },
  { key: 'phone', label: 'Phone' },
];
const KEY = 'import-mapping';

function saved(): ColumnMapping | undefined {
  if (typeof window === 'undefined') return undefined;
  const text = window.localStorage.getItem(KEY);
  return text ? (JSON.parse(text) as ColumnMapping) : undefined;
}

export function RememberedImport() {
  const [mapping, setMapping] = useState(saved);
  return (
    <DataImporter
      fields={fields}
      mapping={mapping}
      onMappingChange={(next) => {
        setMapping(next);
        window.localStorage.setItem(KEY, JSON.stringify(next));
      }}
      onComplete={({ rows }) => console.log(rows)}
    />
  );
}
```

The mapping stores column **positions** (`{ name: 0, phone: 2 }`), so it suits files that keep the same layout. While `mapping` is `undefined` the importer suggests one itself. Use `defaultMapping` to only set the starting choice.

### 5. Skip invalid rows

```tsx
import { useState } from 'react';
import { DataImporter, type ImportField } from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [{ key: 'email', label: 'Email', type: 'email', required: true }];

export function LenientImport() {
  const [skipped, setSkipped] = useState<number[]>([]);
  return (
    <>
      <DataImporter
        fields={fields}
        invalidRows="skip"
        onComplete={(result) => setSkipped(result.skipped.map((row) => row.row))}
      />
      {skipped.length > 0 && <p>Skipped file rows: {skipped.join(', ')}</p>}
    </>
  );
}
```

### 6. Start with a file you already have

```tsx
import { useState } from 'react';
import { DataImporter, type ImportField } from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [{ key: 'name', label: 'Name' }];

export function FromAttachment() {
  const [file, setFile] = useState<File>();
  return (
    <>
      <input type="file" onChange={(event) => setFile(event.target.files?.[0])} />
      {file && <DataImporter fields={fields} file={file} onComplete={({ rows }) => console.log(rows)} />}
    </>
  );
}
```

### 7. Inside a `<dialog>`

```tsx
import { useRef } from 'react';
import { DataImporter, type ImportField } from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [{ key: 'name', label: 'Name' }];

export function ImportDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()}>
        Import
      </button>
      <dialog ref={dialog} style={{ width: 'min(960px, 95vw)', padding: 0 }}>
        <DataImporter
          fields={fields}
          onCancel={() => dialog.current?.close()}
          onComplete={({ rows }) => console.log(rows)}
        />
      </dialog>
    </>
  );
}
```

### 8. Control it with a ref

```tsx
import { useRef } from 'react';
import { DataImporter, type DataImporterHandle, type ImportField } from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [{ key: 'name', label: 'Name' }];

export function WithToolbar() {
  const importer = useRef<DataImporterHandle>(null);
  return (
    <>
      <button type="button" onClick={() => importer.current?.openFileDialog()}>
        Open file
      </button>
      <button type="button" onClick={() => importer.current?.reset()}>
        Start over
      </button>
      <DataImporter
        ref={importer}
        fields={fields}
        onStepChange={(step) => console.log(step)}
        onError={(error) => console.log(error.code)}
        onComplete={({ rows }) => console.log(rows)}
      />
    </>
  );
}
```

### 9. Without any interface

```tsx
import {
  parseFile,
  suggestMapping,
  validateRows,
  type ImportField,
} from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [{ key: 'total', label: 'Total', type: 'number' }];

export async function readTotals(file: File) {
  const workbook = await parseFile(file, { maxRows: 5_000 });
  const [header = [], ...rows] = workbook.sheets[0]?.rows ?? [];
  const mapping = suggestMapping(header.map((cell) => String(cell ?? '')), fields);
  const { rows: validated, issues } = validateRows(rows, fields, mapping);
  return { totals: validated.map((row) => row.values.total), issues };
}
```

`parseFile` returns every visible sheet with all its rows, the header included. Here the header is taken to be the first row.

### 10. Write a CSV that Excel opens

```tsx
import { toCsv } from '@fullstackcolombia/react-data-importer';

export function downloadReport() {
  const content = toCsv(
    [
      ['Name', 'Total'],
      ['Peñalosa; S.A.S.', 1500],
    ],
    { delimiter: ';' },
  );
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: 'report.csv' }).click();
  URL.revokeObjectURL(url);
}
```

Use the list separator of your users' regional settings: `;` in Colombia and much of Latin America and Europe, `,` in the United States.

### 11. Spanish, with your own texts

```tsx
import { DataImporter, type ImportField, type Labels } from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [{ key: 'nombre', label: 'Nombre', required: true }];
const labels: Partial<Labels> = {
  uploadTitle: 'Carga tus clientes',
  importRowsOne: 'Guardar {count} cliente',
  importRowsOther: 'Guardar {count} clientes',
};

export function Importador() {
  return (
    <DataImporter
      locale="es"
      labels={labels}
      fields={fields}
      onComplete={({ rows }) => console.log(rows)}
    />
  );
}
```

### 12. Clean values before validating

```tsx
import { DataImporter, type ImportField } from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [
  {
    key: 'phone',
    label: 'Phone',
    transform: (value) => String(value).replace(/[\s()-]/g, ''),
    pattern: /^\+?\d{7,15}$/,
  },
];

export function PhoneImport() {
  return <DataImporter fields={fields} onComplete={({ rows }) => console.log(rows)} />;
}
```

## ▲ Next.js (App Router)

The component is already marked `"use client"`. A server must import from **`@fullstackcolombia/react-data-importer/server`**: the same engine, without that directive and without React.

Validate again in the Server Action, and take the company from the session, never from the client. The example needs `next`, `@supabase/ssr` and `@supabase/supabase-js`.

```sql
create table clients (
  company_id uuid not null,
  nit text not null,
  name text not null,
  credit numeric,
  unique (company_id, nit)
);
create table profiles (id uuid primary key references auth.users, company_id uuid not null);

alter table clients enable row level security;
alter table profiles enable row level security;
create policy own_profile on profiles for select using (id = auth.uid());
create policy company_clients on clients for all
  using (company_id = (select company_id from profiles where id = auth.uid()))
  with check (company_id = (select company_id from profiles where id = auth.uid()));
```

```ts
// app/clients/actions.ts
/// <reference types="node" />
'use server';

import {
  validateRows,
  type CellIssue,
  type CellValue,
  type ImportField,
} from '@fullstackcolombia/react-data-importer/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

// Keep this list in a file shared with the client component.
const fields: ImportField[] = [
  { key: 'nit', label: 'NIT', required: true, unique: true },
  { key: 'name', label: 'Name', required: true },
  { key: 'credit', label: 'Credit limit', type: 'number', min: 0 },
];
const MAX_ROWS = 10_000;
const BATCH = 500;

const isCell = (value: unknown): value is CellValue =>
  value === null || ['string', 'number', 'boolean'].includes(typeof value);

async function createClient() {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (all) => all.forEach(({ name, value, options }) => store.set(name, value, options)),
      },
    },
  );
}

export async function importClients(
  rows: Record<string, unknown>[],
  rowNumbers: number[],
): Promise<void | { issues: CellIssue[] }> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Not signed in');
  const { data: profile } = await supabase
    .from('profiles')
    .select('company_id')
    .eq('id', auth.user.id)
    .single();
  if (!profile) throw new Error('No company');
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) throw new Error('Invalid request');

  // Never trust what arrives: take only the known fields and validate them again.
  const table = rows.map((row) =>
    fields.map(({ key }) => {
      const value = row[key];
      return isCell(value) ? value : null;
    }),
  );
  const mapping = Object.fromEntries(fields.map((field, column) => [field.key, column]));
  const result = validateRows(table, fields, mapping);
  if (result.issues.length) {
    // `validateRows` numbers from 2, as if there were a header row.
    return {
      issues: result.issues.map((issue) => ({ ...issue, row: rowNumbers[issue.row - 2] ?? 0 })),
    };
  }

  const records = result.rows.map(({ values }) => ({ ...values, company_id: profile.company_id }));
  for (let start = 0; start < records.length; start += BATCH) {
    // `upsert` makes a retry after a failed batch safe.
    const { error } = await supabase
      .from('clients')
      .upsert(records.slice(start, start + BATCH), { onConflict: 'company_id,nit' });
    if (error) throw new Error('The clients could not be saved');
  }
}
```

```tsx
// app/clients/client-importer.tsx
'use client';

import {
  DataImporter,
  type CellIssue,
  type CellValue,
  type ImportField,
} from '@fullstackcolombia/react-data-importer';

const fields: ImportField[] = [
  { key: 'nit', label: 'NIT', required: true, unique: true },
  { key: 'name', label: 'Name', required: true },
  { key: 'credit', label: 'Credit limit', type: 'number', min: 0 },
];

type Props = {
  action: (
    rows: Record<string, CellValue>[],
    rowNumbers: number[],
  ) => Promise<void | { issues: CellIssue[] }>;
};

export function ClientImporter({ action }: Props) {
  return (
    <DataImporter
      fields={fields}
      maxRows={10_000}
      onComplete={({ rows, rowNumbers }) => action(rows, rowNumbers)}
    />
  );
}
```

In `app/clients/page.tsx`, render `<ClientImporter action={importClients} />`. Server Actions accept 1 MB per request by default, so raise the limit to fit your largest import (your host may impose its own):

```ts
// next.config.ts
import type { NextConfig } from 'next';

const config: NextConfig = { experimental: { serverActions: { bodySizeLimit: '8mb' } } };

export default config;
```

## 📋 API reference

### `<DataImporter>` props

`<DataImporter<T>>` types `result.rows` as `T[]`. It does not check that `T` matches your fields.

| Prop | Type | Default | Description |
|---|---|---|---|
| `fields` | `ImportField[]` | required | What to import |
| `onComplete` | `(result: ImportResult<T>) => void \| { issues: CellIssue[] } \| Promise<…>` | required | Called on import. Return `issues` to show them in the table; throw to keep the data and let the user retry |
| `file` | `File \| Blob` | – | Start with this file; a new value starts over |
| `mapping` | `ColumnMapping` | – | Controlled column matching |
| `defaultMapping` | `ColumnMapping` | – | Starting choice, over the suggestion |
| `onMappingChange` | `(mapping) => void` | – | The user changed a column |
| `onStepChange` | `(step: ImportStep) => void` | – | `'upload' \| 'sheet' \| 'mapping' \| 'review' \| 'done'` |
| `onCancel` | `() => void` | – | Adds a Cancel button |
| `onError` | `(error: DataImporterError) => void` | – | A file could not be read, or `onComplete` failed |
| `accept` | `('csv' \| 'tsv' \| 'xlsx')[]` | all three | Accepted files. Without `'xlsx'` the downloads are CSV |
| `maxFileSize` | `number` | `10485760` (10 MB) | In bytes |
| `maxRows` | `number` | `50000` | Per sheet, not counting the header |
| `invalidRows` | `'block' \| 'skip'` | `'block'` | Whether rows with errors stop the import or are left out |
| `numberFormat` | `'auto' \| 'dot' \| 'comma'` | `'auto'` | Decimal separator |
| `dateFormat` | `'auto' \| 'dmy' \| 'mdy' \| 'ymd'` | `'auto'` | Date order |
| `template` | `boolean` | `true` | Show the "download template" button |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'auto'` | `auto` follows the system |
| `locale` | `'en' \| 'es'` | `'en'` | Texts and number formatting |
| `labels` | `Partial<Labels>` | – | Replaces any text |
| `disabled` | `boolean` | `false` | |
| `className` | `string` | – | Added to the root element |
| `style` | `CSSProperties` | – | Applied to the root element |

The template is an `.xlsx` with a fixed bold header, text columns formatted as text (leading zeros survive), a sample row from `example`, and drop-down lists for `select` and `boolean` fields. A list is left out when its choices contain a comma or a quote, or exceed 255 characters.

### `ImportField`

| Property | Type | Description |
|---|---|---|
| `key` | `string` | Name in the result |
| `label` | `string` | Name on screen and in the template |
| `type` | `'text' \| 'number' \| 'integer' \| 'boolean' \| 'date' \| 'email' \| 'select'` | Default `'text'` |
| `required` | `boolean` | |
| `unique` | `boolean` | No repeats inside the file, ignoring case and surrounding spaces |
| `aliases` | `string[]` | Other header names to recognise |
| `options` | `{ value: string; label: string }[]` | Choices of `select`; a cell may hold the value or the label |
| `min`, `max` | `number` | Value of numbers; length of text and email |
| `pattern` | `RegExp` | Tested on the converted value as text; anchor it with `^…$` |
| `description` | `string` | Help text shown under the field in the matching step |
| `example` | `string` | Sample row of the template |
| `transform` | `(value) => value` | Runs after conversion, before the rules; not on blank cells |
| `validate` | `(value, row) => string \| null` | Runs when the other rules of the cell pass |

Order of checks: type conversion, `transform`, `required`, `min`/`max`, `pattern`, `options`, `validate`; a repeated `unique` value is reported before a `validate` message.

`boolean` understands `sí`, `si`, `yes`, `true`, `verdadero`, `1`, `x` and `no`, `false`, `falso`, `0`.

### `ImportResult<T>`

| Property | Type | Description |
|---|---|---|
| `rows` | `T[]` | Valid rows: numbers, booleans, dates as `YYYY-MM-DD`, `select` values; `null` when empty or not imported |
| `rowNumbers` | `number[]` | File row of each entry of `rows` |
| `skipped` | `{ row, values, issues }[]` | Rows left out (`invalidRows="skip"`) |
| `file` | `{ name: string; size: number; sheet: string \| null }` | |
| `mapping` | `ColumnMapping` | `Record<fieldKey, columnIndex \| null>` |

Completely blank rows are ignored.

### Ref methods

| Method | Description |
|---|---|
| `reset()` | Back to the upload step |
| `openFileDialog()` | Opens the file picker |
| `getStep()` | Current `ImportStep` |

### Functions

Exported by the package and by `/server`:

| Function | Description |
|---|---|
| `parseFile(file: Blob, options?: ParseOptions): Promise<ParsedWorkbook>` | Reads `.xlsx`, CSV or TSV. Options: `accept`, `maxFileSize`, `maxRows`, `signal`, `onProgress` |
| `suggestMapping(headers: string[], fields): ColumnMapping` | Matches headers to fields |
| `validateRows(rows, fields, mapping, options?): ValidationResult` | `rows` without the header. Options: `numberFormat`, `dateFormat`, `firstRowNumber` (2), `messages` |
| `toCsv(rows, options?): string` | CSV with BOM and CRLF. Option: `delimiter` `,` (default), `;` or tab |

`parseFile` rejects with `DataImporterError`, or with an `AbortError` when `signal` is aborted. `validateRows` is synchronous.

### Types

`DataImporterProps`, `DataImporterHandle`, `ImportStep`, `Labels` (main entry only), and `ImportField`, `FieldType`, `CellValue`, `CellIssue`, `IssueCode`, `IssueParams`, `MessageProvider`, `ColumnMapping`, `ImportResult`, `ParsedWorkbook`, `ParsedSheet`, `ParseOptions`, `FileKind`, `NumberFormat`, `DateFormat`, `ValidateOptions`, `ValidationResult`, `ValidatedRow`, `ColumnFormats`, `CsvOptions`, `ErrorCode`.

### Error codes

`DataImporterError.code` (branch on the code, not on the message or on `instanceof` across the two entries):

| Code | Meaning |
|---|---|
| `UNSUPPORTED_FILE` | Not an accepted type, legacy `.xls`, or not a spreadsheet |
| `UNSUPPORTED_BROWSER` | The browser cannot decompress `.xlsx` |
| `FILE_TOO_LARGE` | Over `maxFileSize`, or too many cells once opened |
| `TOO_MANY_ROWS` | Over `maxRows` |
| `EMPTY_FILE` | No data |
| `CORRUPT_FILE` | Damaged file |
| `ENCRYPTED_FILE` | Password protected |
| `SUBMIT_FAILED` | `onComplete` threw; the original error is in `cause` |

### Issue codes

`CellIssue` is `{ row, key, message, code, params? }` with `code`: `required`, `type`, `min`, `max`, `pattern`, `option`, `unique`, `custom` (your `validate` or a `transform` that threw) or `server`.

## 🔢 Numbers and dates

The format is decided **per column**, from all its values.

- Numbers accept currency signs (`$`, `US$`, `COL$`, `COP`, `USD`, `EUR`, `€`, `£`, `¥`), spaces, a minus sign or parentheses, and thousands grouped in threes. `19%` becomes `0.19`.
- A value such as `1.234,5` proves the column uses a decimal comma. If every value is ambiguous (`1,234`), a single separator is read as thousands (`1234`) and the user is warned. With nothing to go on, the decimal separator is the comma.
- Dates accept `/`, `.` and `-`; a time of day after the date is ignored. If nothing settles day against month, the day comes first and the user is warned.
- Two-digit years: `00`–`69` are 2000–2069, `70`–`99` are 1970–1999.
- Real number and date cells of `.xlsx` files need no guessing. A plain number (without a date format) in a date column is an error.

Set `numberFormat` or `dateFormat` when you know the source.

## 📁 Files and limits

- `.xlsx`: visible sheets only; formulas give their stored result; error cells are empty; numbers with a format such as `000000` keep their zeros as text. `.xls`, `.xlsb` and `.ods` are not supported.
- CSV and TSV: UTF-8, UTF-16 with BOM or Windows-1252; delimiter `,`, `;`, tab or `|`, detected or declared with a `sep=` line.
- The file type is detected from its content, not its name.
- Default limits: 10 MB and 50,000 rows. Fixed limits: 5,000,000 cells per sheet and 200 MB once decompressed.

## 🔒 Security

- **Validate again on your server.** Validation in the browser helps the user; anyone can send anything to your API.
- The library sends nothing anywhere. Data leaves the browser only through your `onComplete`.
- In CSV files, text starting with `=`, `+`, `-`, `@`, tab or carriage return is prefixed with an apostrophe, so a spreadsheet does not run it as a formula. Plain numbers are left alone. In `.xlsx` downloads the text is stored as text and needs no prefix.

## ⚡ Performance

Measured on one laptop (Intel Core i3-1215U, 12 GB, Windows 11, Chromium-based browser, production build). Treat them as a reference, not a guarantee.

| Operation | Result |
|---|---|
| Read `.xlsx`, 50,000 rows × 10 columns | 2.5 s, no long tasks |
| Enter the matching step, 50,000 rows × 7 columns | longest task 61 ms |
| Scroll the review table, 50,000 rows | frame time: median 16.7 ms, p95 16.8 ms |
| Build the `.xlsx` of 50,000 rows with errors (Node 22, same laptop) | 1.8 s, blocking |

Downloaded `.xlsx` files are not compressed. A very large one can exceed `maxFileSize` until it is saved again by a spreadsheet program, which compresses it.

## 🌐 Browser support

Aimed at Chrome and Edge 103+, Safari 16.4+ and Firefox 113+ (needed to decompress `.xlsx`). **It has only been tested in Chrome.** Server rendering is safe.

## 🎨 Theming

![The review step in the dark theme](https://unpkg.com/@fullstackcolombia/react-data-importer@0.1.0/docs/dark.png)

Override these variables on `.rdi-root` or your own class:

| Variable | Light | Dark | Used for |
|---|---|---|---|
| `--rdi-bg` | `#ffffff` | `#15181d` | Background |
| `--rdi-surface` | `#f6f8fa` | `#1c2027` | Headers and boxes |
| `--rdi-fg` | `#1f2328` | `#e6edf3` | Text |
| `--rdi-muted` | `#59636e` | `#9aa4b2` | Secondary text |
| `--rdi-border` | `#d8dee4` | `#30363d` | Lines |
| `--rdi-control-border` | `#818b98` | `#6e7781` | Inputs and buttons |
| `--rdi-hover` | `#eaeef2` | `#2a3038` | Hover |
| `--rdi-accent` | `#2563eb` | `#4c8dff` | Primary button and focus |
| `--rdi-accent-fg` | `#ffffff` | `#0b1220` | Text on the accent |
| `--rdi-danger` | `#b42318` | `#ff9a9e` | Errors |
| `--rdi-danger-bg` | `#fdecec` | `#3a1d21` | Cells with errors |
| `--rdi-warning` | `#7a4d00` | `#f2cc60` | Warnings |
| `--rdi-warning-bg` | `#fff4d6` | `#332a12` | Warning boxes |
| `--rdi-radius` | `10px` | `10px` | Corners |

```css
.rdi-root.brand {
  --rdi-accent: #0f766e;
  --rdi-radius: 4px;
}
```

A theme chosen with `theme="dark"` has higher specificity than the light values: put your dark overrides on `.rdi-root.brand[data-theme='dark']`.

## 🌍 Languages

`locale` is `'en'` (default) or `'es'`. `labels` replaces any text; the `Labels` type lists every key. Keep the `{placeholders}`. Texts that depend on a count have two keys, `…One` and `…Other`. Messages of the cells are the `issue…` keys. Messages returned by your `validate` or your server are shown as they are.

## ⌨ Keyboard and accessibility

| Key | In the review table |
|---|---|
| Arrows | Move between cells |
| `Home` / `End` | First / last cell of the row |
| `Ctrl` + `Home` / `End` | First / last cell of the table |
| `Page Up` / `Page Down` | Move one screen |
| `Enter` or `F2` | Edit the cell |
| `Enter` / `Esc` while editing | Save / discard |
| `Space` on the first column | Select the row |
| `Tab` | Leave the table |

The table is an ARIA grid, errors are announced with their text, not only by colour, and the focus moves to the title of each step. On the upload step, `Ctrl` + `V` imports cells copied from a spreadsheet.

## 🛠 Troubleshooting

**The component has no styles.** Import `@fullstackcolombia/react-data-importer/styles.css` once.

**"Attempted to call validateRows() from the server".** Import from `@fullstackcolombia/react-data-importer/server`.

**A CSV opens in one column in Excel.** Excel splits CSV files with the list separator of the computer. Spanish downloads use `;` and English ones `,` when `accept` leaves out `'xlsx'`; keep `'xlsx'` accepted to download Excel files instead.

**The review table forgets a new rule.** `fields` are read when the table is built. Change them before the user chooses a file, or call `reset()`.

**Server Action fails with large files.** Raise `serverActions.bodySizeLimit`, or send the rows in several requests.

**`UNSUPPORTED_BROWSER`.** The browser is too old for `.xlsx`; CSV still works.

## 🔁 Migrating from react-spreadsheet-import

Based on the README of version 4.7.1.

| react-spreadsheet-import | react-data-importer |
|---|---|
| `isOpen`, `onClose` | Render it where you want (your own `<dialog>`), `onCancel` |
| `onSubmit(data, file)` | `onComplete(result)` |
| `fields[].label`, `key`, `example` | Same names |
| `alternateMatches` | `aliases` |
| `fieldType` `input` / `checkbox` / `select` | `type` `text` / `boolean` / `select` with `options` |
| `validations` `required`, `unique`, `regex` | `required`, `unique`, `pattern` |
| `level: 'info' \| 'warning'` | No equivalent: every issue is an error |
| `rowHook` | `transform` for one cell, `validate(value, row)` for checks |
| `tableHook`, step hooks, `initialStepState` | No equivalent; `file` and `defaultMapping` cover some cases |
| `allowInvalidSubmit` (default `true`) | `invalidRows` (default `'block'`; `'skip'` leaves invalid rows out of `rows`) |
| `maxRecords`, `maxFileSize` | `maxRows`, `maxFileSize` |
| `autoMapHeaders`, `autoMapSelectValues`, `autoMapDistance` | Headers and choices are always matched; no distance setting |
| `translations` | `locale` and `labels` |
| `customTheme` | CSS variables |
| XLS files | Not supported |

## 🤝 Contributing

Report bugs and suggest ideas in [GitHub issues](https://github.com/fullstackcolombia/react-data-importer/issues).
To work on the code:

```bash
npm install
npm test
npm run build
```

## 📄 License

MIT © [FullStack Colombia](https://fullstackcolombia.com)

---

<div align="center">
  <p>Made with ❤️ by <a href="https://fullstackcolombia.com">FullStack Colombia</a></p>
  <p>Also by us: <a href="https://www.npmjs.com/package/@fullstackcolombia/react-image-markup">react-image-markup</a>, an image annotation editor for React · <a href="https://www.npmjs.com/package/@fullstackcolombia/roseselect">RoseSelector</a>, an azimuth and compass selector</p>
</div>
