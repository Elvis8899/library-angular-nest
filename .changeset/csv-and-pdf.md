---
"@elvis8899/kit-server": minor
---

Files an API makes (the README's "CSV and PDF"):

- `csvFile(rows)` and `csvDay(day)`: a CSV that Excel in Portuguese opens as it is. What people typed never runs as a formula in it;
- `@elvis8899/kit-server/pdf`, with the optional peer `pdfmake` (`^0.3.15`, and `@types/pdfmake` for its types): `PdfRenderer`, a document's definition as a PDF's bytes, which reads nothing but its fonts.
