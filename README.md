# JSON → CSV / Excel Converter

A lightweight, fully client-side tool to convert JSON files into CSV or Excel (`.xlsx`) format — no server, no uploads, no dependencies to install.

## Features

- **100% offline** — all processing happens in the browser, nothing is sent anywhere
- **Drag & drop** or file picker to load `.json` files
- **Auto-flattening** of nested objects (configurable depth: 1, 2, 3, or unlimited)
- **CSV export** with configurable separator (comma, semicolon, tab, pipe) and optional UTF-8 BOM for Excel compatibility
- **Excel export** via [SheetJS](https://sheetjs.com/) with auto column widths
- **Live data preview** (first 200 rows) with type-aware cell styling
- **File stats** — row count, column count, file size

## Usage

Just open `index.html` in any modern browser. No build step, no server required.

```bash
# Clone and open
git clone https://github.com/kevinfr95/json-to-csv.git
cd json-converter
open index.html   # macOS
xdg-open index.html  # Linux
```

### Supported JSON shapes

| Input shape | Behaviour |
|---|---|
| `[{...}, {...}]` | Each object becomes a row |
| `{ "data": [{...}] }` | Unwraps single-key wrapper, each object becomes a row |
| `{ "key": [{...}], ... }` | Detects first array-valued key (up to 4 top-level keys) |
| `{ "a": 1, "b": 2 }` | Treated as a single row |
| Nested objects | Flattened with dot notation — `user.address.city` |
| Arrays within objects | Serialized as a JSON string in the cell |

## Project structure

```
json-converter/
├── index.html   # HTML structure
├── style.css    # Styles
└── app.js       # All logic (parsing, flattening, export)
```

## Browser support

Any modern browser (Chrome, Firefox, Safari, Edge). No IE support.

## License

> This project was AI-generated with [Claude](https://claude.ai/) by Anthropic. 
