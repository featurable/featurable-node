import { FeaturableError } from '../errors.js';
import type { HttpClient, RequestOptions } from '../http.js';
import type { Widget, WidgetResponse } from '../types.js';

/**
 * Access to Featurable widgets and their reviews.
 *
 * Obtain an instance via {@link Featurable.widgets} rather than constructing
 * this class directly.
 */
export class Widgets {
  constructor(private readonly http: HttpClient) {}

  /**
   * Retrieve a widget and its reviews by UUID.
   *
   * @param uuid - The widget's unique identifier.
   * @param options - Optional per-request overrides.
   * @returns The widget, including its reviews, configuration, and location summary.
   *
   * @example
   * ```ts
   * const widget = await client.widgets.retrieve('4b3f...');
   * console.log(widget.reviews.length);
   * ```
   */
  async retrieve(uuid: string, options?: RequestOptions): Promise<Widget> {
    if (!uuid) {
      throw new FeaturableError('A widget `uuid` is required.');
    }
    const response = await this.http.request<WidgetResponse>({
      method: 'GET',
      path: `/widgets/${encodeURIComponent(uuid)}`,
      ...options,
    });
    return response.widget;
  }
}
