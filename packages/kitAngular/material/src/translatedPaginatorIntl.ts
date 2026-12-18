import { DestroyRef, inject, Injectable } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { MatPaginatorIntl } from "@angular/material/paginator";
import type { TextKey, TextParams } from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { TranslateService } from "@ngx-translate/core";
import { startWith } from "rxjs";

/** The paginators' labels in the selected language:
 * `{ provide: MatPaginatorIntl, useClass: TranslatedPaginatorIntl }`. */
@Injectable()
export class TranslatedPaginatorIntl extends MatPaginatorIntl {
  private readonly _translate = inject(TranslateService);
  private readonly _texts = injectKitTexts().paginator;

  constructor() {
    super();
    this._translate.onLangChange
      .pipe(startWith(null), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => {
        this.itemsPerPageLabel = this._text(this._texts.itemsPerPage);
        this.nextPageLabel = this._text(this._texts.nextPage);
        this.previousPageLabel = this._text(this._texts.previousPage);
        this.firstPageLabel = this._text(this._texts.firstPage);
        this.lastPageLabel = this._text(this._texts.lastPage);
        // Re-renders the paginators already on screen
        this.changes.next();
      });
  }

  override getRangeLabel = (page: number, pageSize: number, length: number) => {
    if (length === 0 || pageSize === 0) {
      return this._text(this._texts.empty, { length });
    }
    const start = page * pageSize + 1;
    const end = Math.min((page + 1) * pageSize, length);
    return this._text(this._texts.range, {
      start,
      end,
      length,
    });
  };

  private _text(key: TextKey, params?: TextParams): string {
    const text: unknown = this._translate.instant(key, params);
    return String(text);
  }
}
