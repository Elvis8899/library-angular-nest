import { Injectable } from "@angular/core";
import {
  InterpolationContext,
  InterpolationParameters,
  provideTranslateParser,
  provideTranslateService,
  TranslateDefaultParser,
} from "@ngx-translate/core";

/**
 * ngx-translate's parser, plus the word a count takes: `{{count|item|itens}}`
 * is "item" when `count` is 1 and "itens" otherwise (0 too, as Portuguese
 * says "0 itens"), so a text reads "1 item", "3 itens" instead of
 * "item(ns)". The words may hold spaces (`{{count|estava|estavam}}`); the
 * number itself stays its own `{{count}}`. A count that isn't given leaves
 * the text as written, as a missing parameter does.
 */
@Injectable()
export class PluralParser extends TranslateDefaultParser {
  override templateMatcher = /{{\s?([^{}\s|]*(?:\|[^{}|]*)*?)\s?}}/g;

  protected override getInterpolationReplacement(
    params: InterpolationParameters,
    key: string,
    context?: InterpolationContext,
  ): string | undefined {
    const [name = "", ...forms] = key.split("|");
    const value = super.getInterpolationReplacement(params, name, context);
    if (forms.length !== 2 || value === undefined) return value;
    const [one, other] = forms;
    return value === "1" || value === "-1" ? one : other;
  }
}

/** The texts' service with the plural parser: the app's, and a spec's that
 * reads a text with counts. */
export const provideTranslations = () =>
  provideTranslateService({ parser: provideTranslateParser(PluralParser) });
