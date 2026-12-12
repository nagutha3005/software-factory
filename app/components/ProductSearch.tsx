import { getDictionary, type Locale } from "@/app/lib/i18n";
import type { ProductSearchValues } from "@/app/lib/productSearch";

interface Props {
  locale: Locale;
  voltages: readonly string[];
  values: ProductSearchValues;
}

export function ProductSearch({ locale, voltages, values }: Props) {
  const t = getDictionary(locale);
  return (
    // The key resets the controls when navigation changes the query; defaultValue alone would keep old input.
    <form
      key={JSON.stringify(values)}
      className="product-search"
      role="search"
      aria-label={t.searchForm}
      method="get"
      action={`/${locale}/products`}
    >
      <label>
        {t.searchTerm}
        <input type="text" name="q" defaultValue={values.q} />
      </label>
      <label>
        {t.outputVoltage}
        <select name="voltage" defaultValue={values.voltage ?? ""}>
          <option value="">{t.allVoltages}</option>
          {voltages.map((voltage) => (
            <option key={voltage} value={voltage}>
              {voltage}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t.minPower}
        <input type="number" name="min" min="0" step="any" defaultValue={values.min ?? ""} />
      </label>
      <label>
        {t.maxPower}
        <input type="number" name="max" min="0" step="any" defaultValue={values.max ?? ""} />
      </label>
      <button type="submit">{t.applySearch}</button>
    </form>
  );
}
