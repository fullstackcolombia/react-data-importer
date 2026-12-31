# Changelog

This project follows [Semantic Versioning](https://semver.org).

## 0.1.0

First release.

- `<DataImporter>`: upload, drop or paste; sheet and header row; column matching; editable and virtualised review table; import with server issues shown on their cells.
- Reading of `.xlsx`, CSV and TSV without dependencies, with limits and cancellation.
- Field types `text`, `number`, `integer`, `boolean`, `date`, `email` and `select`, with per-column number and date detection.
- Excel template and rows with errors (CSV when `.xlsx` is not accepted).
- `parseFile`, `suggestMapping`, `validateRows` and `toCsv`, also from the `/server` entry.
- English and Spanish texts, light and dark themes.
