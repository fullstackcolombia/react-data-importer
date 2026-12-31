# react-data-importer

**Importa archivos de Excel y CSV en React: relaciona columnas, valida y corrige en pantalla. Sin dependencias.**

[English](./README.md)

![Paso de revisión con las celdas erradas marcadas](https://unpkg.com/@fullstackcolombia/react-data-importer@0.1.0/docs/preview.png)

- Lee `.xlsx`, CSV y TSV en el navegador; la librería no envía el archivo a ningún lado.
- Sugiere la relación de columnas y avisa cuando un número o una fecha son ambiguos.
- Valida por campo y entre columnas, y muestra en su celda los errores que devuelva tu servidor.
- Descarga plantilla en Excel y las filas con error para corregirlas y volver a importarlas.

## DEMO

Pruébalo en tu navegador: **[probar-plugins.vercel.app/react-data-importer](https://probar-plugins.vercel.app/react-data-importer)**

## Instalación

```bash
npm install @fullstackcolombia/react-data-importer
```

## Inicio rápido

```tsx
import { DataImporter, type ImportField } from '@fullstackcolombia/react-data-importer';
import '@fullstackcolombia/react-data-importer/styles.css';

const campos: ImportField[] = [
  { key: 'nit', label: 'NIT', required: true, unique: true, example: '900123456-8' },
  { key: 'razon', label: 'Razón social', required: true },
  { key: 'cupo', label: 'Cupo', type: 'number', min: 0 },
  { key: 'fecha', label: 'Fecha de ingreso', type: 'date' },
];

export function ImportarClientes() {
  return (
    <DataImporter
      locale="es"
      fields={campos}
      onComplete={({ rows }) => console.log(rows)}
    />
  );
}
```

Define `fields` y `labels` fuera del componente.

## Usos frecuentes

- **Errores del servidor:** devuelve `{ issues }` desde `onComplete`; `rowNumbers[i]` es la fila del archivo de `rows[i]`.
- **Omitir las filas erradas:** `invalidRows="skip"`; quedan en `result.skipped`.
- **Validar en el servidor:** importa `validateRows` desde `@fullstackcolombia/react-data-importer/server`.

## Importante

- Valida siempre de nuevo en el servidor y toma la empresa de la sesión, nunca del cliente.
- Se ha probado solo en Chrome.

La referencia completa, el ejemplo de Next.js con Supabase y más ejemplos están en el [README en inglés](./README.md).

## Licencia

MIT © [FullStack Colombia](https://fullstackcolombia.com)
